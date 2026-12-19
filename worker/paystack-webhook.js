import { timingSafeEqual } from "node:crypto";

const MAX_BODY = 65536;
function json(data,status=200) {
  return new Response(JSON.stringify(data),{status,headers:{
    "Content-Type":"application/json; charset=utf-8",
    "Cache-Control":"no-store",
    "X-Content-Type-Options":"nosniff",
    "Referrer-Policy":"no-referrer"
  }});
}
function poolOf(env) {
  return env.TRAPA_DB_POOL?.query && env.TRAPA_DB_POOL?.connect ? env.TRAPA_DB_POOL : null;
}
function equalHex(a,b) {
  if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length||!/^[a-f0-9]+$/i.test(a)||!/^[a-f0-9]+$/i.test(b)) return false;
  return timingSafeEqual(Buffer.from(a,"hex"),Buffer.from(b,"hex"));
}
async function readBody(request) {
  const bytes=new Uint8Array(await request.arrayBuffer());
  if(bytes.byteLength>MAX_BODY) throw new RangeError("Webhook body too large");
  return {bytes,text:new TextDecoder().decode(bytes)};
}

export async function handlePaystackWebhook(request,env) {
  const url=new URL(request.url);
  if(url.pathname!=="/api/webhooks/paystack") return null;
  if(request.method!=="POST") return json({error:"Method not allowed."},405);
  const secret=String(env.PAYSTACK_SECRET_KEY||"");
  const pool=poolOf(env);
  if(!secret||!pool) return json({error:"Payment processing is not configured."},503);

  let body;
  try { body=await readBody(request); }
  catch { return json({error:"Invalid webhook body."},413); }

  const supplied=request.headers.get("x-paystack-signature")||"";
  const expected=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-512"},false,["sign"])
    .then(key=>crypto.subtle.sign("HMAC",key,body.bytes))
    .then(mac=>Array.from(new Uint8Array(mac),b=>b.toString(16).padStart(2,"0")).join(""));
  if(!equalHex(supplied,expected)) return json({error:"Invalid webhook signature."},401);

  let event;
  try { event=JSON.parse(body.text); } catch { return json({error:"Invalid webhook JSON."},400); }
  if(event?.event==="refund.processed") {
    const refundEvent=event.data||{};
    const transactionReference=typeof refundEvent.transaction_reference==="string"?refundEvent.transaction_reference:"";
    const refundReference=typeof refundEvent.refund_reference==="string"?refundEvent.refund_reference:"";
    const refundAmount=typeof refundEvent.amount==="string"&&/^\d+$/.test(refundEvent.amount)?Number(refundEvent.amount):refundEvent.amount;
    if(!transactionReference.startsWith("trapa_product_")) return json({received:true,ignored:true},200);
    if(!refundReference||refundReference.length>128||
       !Number.isSafeInteger(refundAmount)||refundAmount<=0||refundEvent.currency!=="ZAR") {
      return json({error:"Digital product refund event details are invalid."},400);
    }
    let verifiedRefundResponse;
    try {
      const refundUrl=new URL("https://api.paystack.co/refund");
      refundUrl.searchParams.set("reference",refundReference);
      verifiedRefundResponse=await fetch(refundUrl.toString(),{
        headers:{Authorization:"Bearer "+secret,Accept:"application/json"},
        signal:AbortSignal.timeout(12000)
      });
    } catch { return json({error:"Refund verification is temporarily unavailable."},503); }
    if(!verifiedRefundResponse.ok) return json({error:"Refund verification is temporarily unavailable."},503);
    let verifiedRefunds;
    try {
      const refundText=await verifiedRefundResponse.text();
      if(refundText.length>65536) return json({error:"Refund verification response is too large."},502);
      verifiedRefunds=JSON.parse(refundText);
    } catch { return json({error:"Refund verification response was invalid."},502); }
    const verifiedRefund=(Array.isArray(verifiedRefunds?.data)?verifiedRefunds.data:[])
      .find(item=>item?.reference===refundReference);
    if(verifiedRefunds?.status!==true||!verifiedRefund||verifiedRefund.status!=="processed"||
       String(verifiedRefund.amount)!==String(refundAmount)||verifiedRefund.currency!=="ZAR"||
       !/^\d+$/.test(String(verifiedRefund.transaction??""))||!/^\d+$/.test(String(verifiedRefund.id??""))) {
      return json({error:"Refund could not be independently verified."},400);
    }
    const client=await pool.connect();
    try {
      await client.query("BEGIN");
      const found=await client.query(
        "SELECT id,product_code,amount_cents,currency,status,provider_transaction_id,payment_reference FROM trapa_digital_product_orders WHERE payment_reference=$1 FOR UPDATE",
        [transactionReference]
      );
      const order=found.rows?.[0];
      if(!order||order.product_code!=="business-starter-kit"||order.currency!=="ZAR"||
         String(order.provider_transaction_id)!==String(verifiedRefund.transaction)||
         !["paid","refunded"].includes(order.status)||refundAmount>order.amount_cents) {
        await client.query("ROLLBACK");
        return json({error:"Verified refund does not match a paid TRAPA product order."},409);
      }
      const existing=await client.query(
        "SELECT id FROM trapa_platform_revenue_refunds WHERE provider='paystack' AND (provider_refund_id=$1 OR provider_refund_reference=$2) LIMIT 1",
        [String(verifiedRefund.id),refundReference]
      );
      if(existing.rows?.[0]) {
        await client.query("COMMIT");
        return json({received:true,duplicate:true,refundProcessed:true},200);
      }
      const totals=await client.query(
        "SELECT COALESCE(SUM(refund_cents),0)::text AS refunded_cents FROM trapa_platform_revenue_refunds WHERE order_id=$1",
        [order.id]
      );
      const alreadyRefunded=Number(totals.rows?.[0]?.refunded_cents||0);
      if(!Number.isSafeInteger(alreadyRefunded)||alreadyRefunded+refundAmount>order.amount_cents) {
        await client.query("ROLLBACK");
        return json({error:"Verified refunds exceed the original product payment."},409);
      }
      const inserted=await client.query(
        "INSERT INTO trapa_platform_revenue_refunds (provider,provider_refund_id,provider_refund_reference,order_id,provider_transaction_id,refund_cents,currency,verified_at) VALUES ('paystack',$1,$2,$3,$4,$5,'ZAR',NOW()) ON CONFLICT DO NOTHING RETURNING id",
        [String(verifiedRefund.id),refundReference,order.id,String(verifiedRefund.transaction),refundAmount]
      );
      if(!inserted.rows?.[0]) {
        await client.query("COMMIT");
        return json({received:true,duplicate:true,refundProcessed:true},200);
      }
      await client.query(
        "UPDATE trapa_digital_product_orders SET status='refunded',updated_at=NOW() WHERE id=$1",
        [order.id]
      );
      await client.query(
        "UPDATE trapa_digital_product_download_tokens SET consumed_at=NOW() WHERE order_id=$1 AND consumed_at IS NULL",
        [order.id]
      );
      await client.query("COMMIT");
      return json({received:true,verified:true,refundProcessed:true},200);
    } catch {
      await client.query("ROLLBACK").catch(()=>{});
      return json({error:"TRAPA could not safely record this refund. Paystack may retry the notification."},503);
    } finally { client.release(); }
  }

  if(event?.event!=="charge.success") return json({received:true,ignored:true},200);
  const data=event.data;
  const reference=typeof data?.reference==="string"?data.reference:"";
  const transactionId=String(data?.id??"");
  if(!reference||!/^\d+$/.test(transactionId)||!Number.isSafeInteger(data?.amount)||data.amount<=0||data.currency!=="ZAR") {
    return json({error:"Payment event details are invalid."},400);
  }

  try {
    const verifiedResponse=await fetch("https://api.paystack.co/transaction/verify/"+encodeURIComponent(reference),{
      headers:{Authorization:"Bearer "+secret,Accept:"application/json"},
      signal:AbortSignal.timeout(12000)
    });
    if(!verifiedResponse.ok) return json({error:"Payment verification is temporarily unavailable."},503);
    const verified=await verifiedResponse.json();
    const payment=verified?.data;
    if(verified?.status!==true||payment?.status!=="success"||payment?.reference!==reference||
       payment?.id===undefined||String(payment.id)!==transactionId||payment?.currency!=="ZAR"||
       payment?.amount!==data.amount||!Number.isSafeInteger(payment.amount)) {
      return json({error:"Payment could not be independently verified."},400);
    }

    if(reference.startsWith("trapa_product_")) {
      const client=await pool.connect();
      try {
        await client.query("BEGIN");
        const found=await client.query(
          "SELECT id,product_code,amount_cents,currency,status,payment_provider,payment_reference FROM trapa_digital_product_orders WHERE payment_reference=$1 FOR UPDATE",
          [reference]
        );
        const order=found.rows?.[0];
        if(!order||order.payment_provider!=="paystack"||order.currency!=="ZAR"||order.amount_cents!==payment.amount) {
          await client.query("ROLLBACK");
          return json({error:"Payment does not match a TRAPA digital product order."},409);
        }
        if(order.status==="paid") {
          await client.query("COMMIT");
          return json({received:true,duplicate:true},200);
        }
        if(order.status!=="pending") {
          await client.query("ROLLBACK");
          return json({error:"Digital product order is not payable."},409);
        }
        const fee=Number.isSafeInteger(payment.fees)&&payment.fees>=0?payment.fees:0;
        if(fee>payment.amount) {
          await client.query("ROLLBACK");
          return json({error:"Verified payment fee is invalid."},400);
        }
        const ledger=await client.query(
          "INSERT INTO trapa_platform_revenue_ledger (provider,provider_transaction_id,provider_reference,revenue_type,product_code,gross_cents,provider_fee_cents,net_cents,currency,verified_at) VALUES ('paystack',$1,$2,'digital_product',$3,$4,$5,$6,'ZAR',NOW()) ON CONFLICT DO NOTHING RETURNING id",
          [transactionId,reference,order.product_code,payment.amount,fee,payment.amount-fee]
        );
        if(!ledger.rows?.[0]) {
          await client.query("ROLLBACK");
          return json({error:"This provider transaction is already recorded."},409);
        }
        await client.query(
          "UPDATE trapa_digital_product_orders SET status='paid',provider_transaction_id=$2,paid_at=NOW(),updated_at=NOW() WHERE id=$1 AND status='pending'",
          [order.id,transactionId]
        );
        await client.query("COMMIT");
        return json({received:true,verified:true,productOrder:true},200);
      } catch(error) {
        await client.query("ROLLBACK").catch(()=>{});
        throw error;
      } finally { client.release(); }
    }

    const client=await pool.connect();
    try {
      await client.query("BEGIN");
      const found=await client.query(
        "SELECT id,user_id,total_cents,currency,payment_status,payment_provider,payment_reference FROM trapa_orders WHERE payment_reference=$1 FOR UPDATE",
        [reference]
      );
      const order=found.rows?.[0];
      if(!order||order.payment_provider!=="paystack"||order.total_cents!==payment.amount||order.currency!=="ZAR") {
        await client.query("ROLLBACK");
        return json({error:"Payment does not match an open TRAPA order."},409);
      }
      if(order.payment_status==="paid") {
        await client.query("COMMIT");
        return json({received:true,duplicate:true},200);
      }
      if(order.payment_status!=="unpaid") {
        await client.query("ROLLBACK");
        return json({error:"Order is not payable."},409);
      }
      const fee=Number.isSafeInteger(payment.fees)&&payment.fees>=0?payment.fees:0;
      if(fee>payment.amount) {
        await client.query("ROLLBACK");
        return json({error:"Verified payment fee is invalid."},400);
      }
      const inserted=await client.query(
        "INSERT INTO trapa_payment_events (provider,provider_transaction_id,provider_reference,order_id,amount_cents,provider_fee_cents,currency) VALUES ('paystack',$1,$2,$3,$4,$5,'ZAR') ON CONFLICT DO NOTHING RETURNING id",
        [transactionId,reference,order.id,payment.amount,fee]
      );
      if(!inserted.rows?.[0]) {
        await client.query("COMMIT");
        return json({received:true,duplicate:true},200);
      }
      await client.query(
        "INSERT INTO trapa_payment_ledger (user_id,order_id,payment_event_id,gross_cents,provider_fee_cents,net_cents,currency) VALUES ($1,$2,$3,$4,$5,$6,'ZAR')",
        [order.user_id,order.id,inserted.rows[0].id,payment.amount,fee,payment.amount-fee]
      );
      await client.query(
        "UPDATE trapa_orders SET payment_status='paid',paid_at=NOW(),updated_at=NOW() WHERE id=$1",
        [order.id]
      );
      await client.query("COMMIT");
      return json({received:true,verified:true},200);
    } catch(error) {
      await client.query("ROLLBACK").catch(()=>{});
      throw error;
    } finally { client.release(); }
  } catch {
    return json({error:"TRAPA could not safely record this payment. The provider may retry the notification."},503);
  }
}
