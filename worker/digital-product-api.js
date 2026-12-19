const ORIGINS = new Set(["https://donatusedward132-cmyk.github.io", "https://localhost", "capacitor://localhost"]);
const PRODUCT_CODE = "business-starter-kit";
const MAX_BODY = 4096;

function reply(data,status,origin) {
  return new Response(JSON.stringify(data),{status,headers:{
    "Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",
    "X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer",
    "Access-Control-Allow-Origin":ORIGINS.has(origin)?origin:"null",
    "Access-Control-Allow-Credentials":"true","Vary":"Origin"
  }});
}
async function readJson(request) {
  const declared=Number(request.headers.get("Content-Length")||0);
  if(declared>MAX_BODY) throw new RangeError("Request too large.");
  const bytes=new Uint8Array(await request.arrayBuffer());
  if(bytes.byteLength>MAX_BODY) throw new RangeError("Request too large.");
  return JSON.parse(new TextDecoder().decode(bytes));
}
function poolOf(env) { return env.TRAPA_DB_POOL?.query ? env.TRAPA_DB_POOL : null; }

export async function handleDigitalProductRequest(request,env,origin) {
  const url=new URL(request.url);
  if(url.pathname!=="/api/digital-products/"+PRODUCT_CODE+"/checkout") return null;
  if(request.method!=="POST") return reply({error:"Method not allowed."},405,origin);
  if(!ORIGINS.has(origin)||request.headers.get("Origin")!==origin) return reply({error:"Approved TRAPA website origin required."},403,origin);
  if(!env.TRAPA_RATE_LIMITER?.limit) return reply({error:"Checkout protection is not configured yet."},503,origin);
  try {
    const ip=request.headers.get("CF-Connecting-IP")||"unknown";
    const limit=await env.TRAPA_RATE_LIMITER.limit({key:"digital-product-checkout:"+ip});
    if(limit?.success!==true) return reply({error:"Please wait before trying checkout again."},429,origin);
  } catch { return reply({error:"Checkout protection is temporarily unavailable."},503,origin); }
  const pool=poolOf(env);
  if(!pool) return reply({error:"Digital product checkout is not available yet."},503,origin);
  const secret=String(env.PAYSTACK_SECRET_KEY||"");
  const amount=Number(env.TRAPA_STARTER_KIT_PRICE_CENTS||0);
  if(!secret||!Number.isSafeInteger(amount)||amount<100||amount>100000000) {
    return reply({error:"The Business Starter Kit is not for sale yet. Checkout has not been activated."},503,origin);
  }
  try {
    const body=await readJson(request);
    const email=typeof body?.email==="string"?body.email.trim().toLowerCase():"";
    if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new TypeError("Enter a valid email address.");
    const reference="trapa_product_"+crypto.randomUUID().replace(/-/g,"");
    const inserted=await pool.query(
      "INSERT INTO trapa_digital_product_orders (product_code,customer_email,amount_cents,currency,payment_reference) VALUES ($1,$2,$3,'ZAR',$4) RETURNING id",
      [PRODUCT_CODE,email,amount,reference]
    );
    const order=inserted.rows?.[0];
    if(!order) return reply({error:"Checkout could not create an order. Please try again."},503,origin);
    const callbackUrl="https://donatusedward132-cmyk.github.io/TRAPA/business-starter-kit.html?payment="+encodeURIComponent(reference);
    let upstream;
    try {
      upstream=await fetch("https://api.paystack.co/transaction/initialize",{
        method:"POST",headers:{Authorization:"Bearer "+secret,"Content-Type":"application/json",Accept:"application/json"},
        body:JSON.stringify({email,amount,currency:"ZAR",reference,callback_url:callbackUrl,metadata:{trapa_product_order_id:String(order.id),product_code:PRODUCT_CODE}}),
        signal:AbortSignal.timeout(12000)
      });
    } catch {
      await pool.query("UPDATE trapa_digital_product_orders SET status='failed',updated_at=NOW() WHERE id=$1 AND status='pending'",[order.id]).catch(()=>{});
      return reply({error:"The payment provider is temporarily unavailable. No payment was taken."},503,origin);
    }
    const data=await upstream.json().catch(()=>({}));
    const checkoutUrl=data?.data?.authorization_url;
    if(!upstream.ok||data?.status!==true||typeof checkoutUrl!=="string"||!checkoutUrl.startsWith("https://checkout.paystack.com/")||data?.data?.reference!==reference) {
      await pool.query("UPDATE trapa_digital_product_orders SET status='failed',updated_at=NOW() WHERE id=$1 AND status='pending'",[order.id]).catch(()=>{});
      return reply({error:"The payment provider could not create checkout. No payment was taken."},503,origin);
    }
    const saved=await pool.query(
      "UPDATE trapa_digital_product_orders SET payment_authorization_url=$2,updated_at=NOW() WHERE id=$1 AND status='pending' RETURNING id",
      [order.id,checkoutUrl]
    );
    if(!saved.rows?.[0]) return reply({error:"Checkout could not be safely attached to the order."},409,origin);
    return reply({checkoutUrl,reference,productCode:PRODUCT_CODE,currency:"ZAR",amountCents:amount},200,origin);
  } catch(error) {
    if(error instanceof RangeError) return reply({error:"Request is too large."},413,origin);
    if(error instanceof SyntaxError||error instanceof TypeError) return reply({error:error.message},400,origin);
    return reply({error:"TRAPA could not start checkout safely. Please try again later."},503,origin);
  }
}
