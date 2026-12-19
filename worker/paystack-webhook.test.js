import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { handlePaystackWebhook } from "./paystack-webhook.js";

const secret="test_secret_key";
const event={event:"charge.success",data:{id:123456,reference:"TRAPA-ORDER-42",amount:2550,currency:"ZAR"}};
function signedRequest(payload=event,signatureSecret=secret) {
  const raw=JSON.stringify(payload);
  const signature=createHmac("sha512",signatureSecret).update(raw).digest("hex");
  return new Request("https://api.example/api/webhooks/paystack",{method:"POST",headers:{"Content-Type":"application/json","x-paystack-signature":signature},body:raw});
}
function db() {
  const calls=[];
  const client={async query(sql,params=[]){calls.push({sql,params});if(sql.includes("SELECT id,user_id,total_cents"))return {rows:[{id:"42",user_id:"9",total_cents:2550,currency:"ZAR",payment_status:"unpaid",payment_provider:"paystack",payment_reference:event.data.reference}]};if(sql.includes("INSERT INTO trapa_payment_events"))return {rows:[{id:"7"}]};return {rows:[]};},release(){}};
  return {calls,async query(){return {rows:[]}},async connect(){return client}};
}
test("Paystack webhook rejects an invalid signature before touching the database",async()=>{
  const pool=db();
  const req=new Request("https://api.example/api/webhooks/paystack",{method:"POST",headers:{"x-paystack-signature":"00"},body:JSON.stringify(event)});
  const response=await handlePaystackWebhook(req,{PAYSTACK_SECRET_KEY:secret,TRAPA_DB_POOL:pool});
  assert.equal(response.status,401);
  assert.equal(pool.calls.length,0);
});
test("non-payment Paystack events are acknowledged without changing orders",async()=>{
  const pool=db(), payload={event:"customer.created",data:{}};
  const response=await handlePaystackWebhook(signedRequest(payload),{PAYSTACK_SECRET_KEY:secret,TRAPA_DB_POOL:pool});
  assert.equal(response.status,200);
  assert.equal(pool.calls.length,0);
});
test("successful charge is independently verified and written atomically",async()=>{
  const pool=db();
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>new Response(JSON.stringify({status:true,data:{...event.data,status:"success",fees:100}}),{status:200,headers:{"Content-Type":"application/json"}});
  try {
    const response=await handlePaystackWebhook(signedRequest(),{PAYSTACK_SECRET_KEY:secret,TRAPA_DB_POOL:pool});
    assert.equal(response.status,200);
    assert.equal((await response.json()).verified,true);
    assert.ok(pool.calls.some(c=>c.sql.includes("INSERT INTO trapa_payment_ledger")&&c.params[5]===2450));
    assert.ok(pool.calls.some(c=>c.sql.includes("UPDATE trapa_orders SET payment_status='paid'")));
    assert.equal(pool.calls.at(-1).sql,"COMMIT");
  } finally { globalThis.fetch=originalFetch; }
});
test("provider verification failure never marks an order paid",async()=>{
  const pool=db(), originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>new Response(JSON.stringify({status:false}),{status:200});
  try {
    const response=await handlePaystackWebhook(signedRequest(),{PAYSTACK_SECRET_KEY:secret,TRAPA_DB_POOL:pool});
    assert.equal(response.status,400);
    assert.equal(pool.calls.length,0);
  } finally { globalThis.fetch=originalFetch; }
});
test("webhook route ignores unrelated paths",async()=>{
  assert.equal(await handlePaystackWebhook(new Request("https://api.example/health"),{}),null);
});

test("verified TRAPA digital product purchase enters platform revenue ledger, not merchant ledger",async()=>{
  const payload={event:"charge.success",data:{id:987654,reference:"trapa_product_test123",amount:25000,currency:"ZAR"}};
  const calls=[];
  const client={
    async query(sql,params=[]){
      calls.push({sql,params});
      if(sql.includes("FROM trapa_digital_product_orders")) return {rows:[{id:"5",product_code:"business-starter-kit",amount_cents:25000,currency:"ZAR",status:"pending",payment_provider:"paystack",payment_reference:payload.data.reference}]};
      if(sql.includes("INSERT INTO trapa_platform_revenue_ledger")) return {rows:[{id:"77"}]};
      return {rows:[]};
    },release(){}
  };
  const pool={async query(){return {rows:[]};},async connect(){return client;}};
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>new Response(JSON.stringify({status:true,data:{...payload.data,status:"success",fees:150}}),{status:200});
  try {
    const response=await handlePaystackWebhook(signedRequest(payload),{PAYSTACK_SECRET_KEY:secret,TRAPA_DB_POOL:pool});
    assert.equal(response.status,200);
    assert.equal((await response.json()).productOrder,true);
    assert.ok(calls.some(x=>x.sql.includes("INSERT INTO trapa_platform_revenue_ledger")&&x.params[3]===25000&&x.params[4]===150&&x.params[5]===24850));
    assert.ok(calls.some(x=>x.sql.includes("UPDATE trapa_digital_product_orders SET status='paid'")));
    assert.equal(calls.some(x=>x.sql.includes("INSERT INTO trapa_payment_ledger")),false);
    assert.equal(calls.at(-1).sql,"COMMIT");
  } finally {globalThis.fetch=originalFetch;}
});


test("processed product refund is independently verified, recorded and revokes outstanding downloads",async()=>{
  const reference="trapa_product_refundtest1234567890123456";
  const refundReference="trapa-refund-001";
  const payload={event:"refund.processed",data:{transaction_reference:reference,refund_reference:refundReference,amount:"25000",currency:"ZAR"}};
  const calls=[];
  const client={
    async query(sql,params=[]){
      calls.push({sql,params});
      if(sql.includes("SELECT id,product_code,amount_cents,currency,status,provider_transaction_id")) {
        return {rows:[{id:"5",product_code:"business-starter-kit",amount_cents:25000,currency:"ZAR",status:"paid",provider_transaction_id:"987654",payment_reference:reference}]};
      }
      if(sql.includes("SELECT id FROM trapa_platform_revenue_refunds")) return {rows:[]};
      if(sql.includes("SELECT COALESCE(SUM(refund_cents)")) return {rows:[{refunded_cents:"0"}]};
      if(sql.includes("INSERT INTO trapa_platform_revenue_refunds")) return {rows:[{id:"8"}]};
      return {rows:[]};
    },release(){}
  };
  const pool={async query(){return {rows:[]};},async connect(){return client;}};
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async url=>{
    assert.match(String(url),/\/refund\?reference=trapa-refund-001$/);
    return new Response(JSON.stringify({status:true,data:[{id:456789,reference:refundReference,status:"processed",amount:25000,currency:"ZAR",transaction:987654}]}),{status:200});
  };
  try{
    const response=await handlePaystackWebhook(signedRequest(payload),{PAYSTACK_SECRET_KEY:secret,TRAPA_DB_POOL:pool});
    assert.equal(response.status,200);
    assert.equal((await response.json()).refundProcessed,true);
    assert.ok(calls.some(x=>x.sql.includes("INSERT INTO trapa_platform_revenue_refunds")&&x.params[4]===25000));
    assert.ok(calls.some(x=>x.sql.includes("UPDATE trapa_digital_product_orders SET status='refunded'")));
    assert.ok(calls.some(x=>x.sql.includes("UPDATE trapa_digital_product_download_tokens SET consumed_at=NOW()")));
    assert.equal(calls.at(-1).sql,"COMMIT");
  }finally{globalThis.fetch=originalFetch;}
});

test("duplicate processed product refund does not create another accounting entry",async()=>{
  const reference="trapa_product_refundtest1234567890123456";
  const refundReference="trapa-refund-duplicate";
  const payload={event:"refund.processed",data:{transaction_reference:reference,refund_reference:refundReference,amount:"5000",currency:"ZAR"}};
  const calls=[];
  const client={
    async query(sql,params=[]){
      calls.push({sql,params});
      if(sql.includes("SELECT id,product_code,amount_cents,currency,status,provider_transaction_id")) {
        return {rows:[{id:"5",product_code:"business-starter-kit",amount_cents:25000,currency:"ZAR",status:"refunded",provider_transaction_id:"987654",payment_reference:reference}]};
      }
      if(sql.includes("SELECT id FROM trapa_platform_revenue_refunds")) return {rows:[{id:"8"}]};
      return {rows:[]};
    },release(){}
  };
  const pool={async query(){return {rows:[]};},async connect(){return client;}};
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>new Response(JSON.stringify({status:true,data:[{id:456790,reference:refundReference,status:"processed",amount:5000,currency:"ZAR",transaction:987654}]}),{status:200});
  try{
    const response=await handlePaystackWebhook(signedRequest(payload),{PAYSTACK_SECRET_KEY:secret,TRAPA_DB_POOL:pool});
    assert.equal(response.status,200);
    assert.equal((await response.json()).duplicate,true);
    assert.equal(calls.some(x=>x.sql.includes("INSERT INTO trapa_platform_revenue_refunds")),false);
    assert.equal(calls.some(x=>x.sql.includes("UPDATE trapa_digital_product_download_tokens")),false);
  }finally{globalThis.fetch=originalFetch;}
});

test("unverified refund never changes product access or founder accounting",async()=>{
  const pool=db();
  const payload={event:"refund.processed",data:{transaction_reference:"trapa_product_refundtest1234567890123456",refund_reference:"refund-unverified",amount:"25000",currency:"ZAR"}};
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>new Response(JSON.stringify({status:true,data:[]}),{status:200});
  try{
    const response=await handlePaystackWebhook(signedRequest(payload),{PAYSTACK_SECRET_KEY:secret,TRAPA_DB_POOL:pool});
    assert.equal(response.status,400);
    assert.equal(pool.calls.length,0);
  }finally{globalThis.fetch=originalFetch;}
});


test("refunds for merchant storefront orders are acknowledged without touching TRAPA product accounting",async()=>{
  const pool=db();
  const payload={event:"refund.processed",data:{transaction_reference:"MERCHANT-ORDER-77",refund_reference:"merchant-refund-77",amount:"2500",currency:"ZAR"}};
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>{throw new Error("Unrelated merchant refund must not be looked up here");};
  try{
    const response=await handlePaystackWebhook(signedRequest(payload),{PAYSTACK_SECRET_KEY:secret,TRAPA_DB_POOL:pool});
    assert.equal(response.status,200);
    assert.equal((await response.json()).ignored,true);
    assert.equal(pool.calls.length,0);
  }finally{globalThis.fetch=originalFetch;}
});
