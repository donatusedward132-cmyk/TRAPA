import test from "node:test";
import assert from "node:assert/strict";
import { handleDigitalProductRequest } from "./digital-product-api.js";

const origin="https://donatusedward132-cmyk.github.io";
function request(body,headers={}) {
  return new Request("https://api.example/api/digital-products/business-starter-kit/checkout",{
    method:"POST",headers:{Origin:origin,"Content-Type":"application/json",...headers},body:JSON.stringify(body)
  });
}
const limiter={limit:async()=>({success:true})};
function pool(handler) {
  const calls=[];
  return {calls,async query(sql,params=[]){calls.push({sql,params});return handler(sql,params)||{rows:[]};}};
}
test("unrelated paths are ignored",async()=>assert.equal(await handleDigitalProductRequest(new Request("https://api.example/health"),{},origin),null));
test("checkout is not active without a configured price and Paystack key",async()=>{
 const db=pool(()=>({rows:[]}));
 const response=await handleDigitalProductRequest(request({email:"buyer@example.com"}),{TRAPA_DB_POOL:db,TRAPA_RATE_LIMITER:limiter},origin);
 assert.equal(response.status,503);
 assert.match((await response.json()).error,/not for sale yet/i);
 assert.equal(db.calls.length,0);
});
test("checkout fails closed without abuse protection",async()=>{
 const response=await handleDigitalProductRequest(request({email:"buyer@example.com"}),{TRAPA_DB_POOL:pool(()=>null),PAYSTACK_SECRET_KEY:"test",TRAPA_STARTER_KIT_PRICE_CENTS:"25000"},origin);
 assert.equal(response.status,503);
});
test("checkout uses server-configured price and validates provider URL",async()=>{
 const db=pool(sql=>sql.includes("INSERT INTO trapa_digital_product_orders")?{rows:[{id:"5"}]}:sql.includes("UPDATE trapa_digital_product_orders SET payment_authorization_url")?{rows:[{id:"5"}]}:null);
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async(url,options)=>{
  const payload=JSON.parse(options.body);
  assert.equal(payload.amount,25000);assert.equal(payload.currency,"ZAR");assert.equal(payload.email,"buyer@example.com");
  return new Response(JSON.stringify({status:true,data:{authorization_url:"https://checkout.paystack.com/session",reference:payload.reference}}),{status:200});
 };
 try {
  const response=await handleDigitalProductRequest(request({email:"Buyer@Example.com"}),{TRAPA_DB_POOL:db,TRAPA_RATE_LIMITER:limiter,PAYSTACK_SECRET_KEY:"sk_test",TRAPA_STARTER_KIT_PRICE_CENTS:"25000"},origin);
  assert.equal(response.status,200);
  const body=await response.json();assert.equal(body.amountCents,25000);assert.match(body.reference,/^trapa_product_/);
  assert.ok(db.calls.some(x=>x.sql.includes("INSERT INTO trapa_digital_product_orders")));
 } finally {globalThis.fetch=originalFetch;}
});
test("checkout rejects unapproved origin",async()=>{
 const response=await handleDigitalProductRequest(request({email:"buyer@example.com"}),{TRAPA_DB_POOL:pool(()=>null),TRAPA_RATE_LIMITER:limiter},"https://attacker.example");
 assert.equal(response.status,403);
});
test("invalid customer email is rejected",async()=>{
 const db=pool(()=>({rows:[]}));
 const response=await handleDigitalProductRequest(request({email:"not-an-email"}),{TRAPA_DB_POOL:db,TRAPA_RATE_LIMITER:limiter,PAYSTACK_SECRET_KEY:"sk_test",TRAPA_STARTER_KIT_PRICE_CENTS:"25000"},origin);
 assert.equal(response.status,400);
 assert.equal(db.calls.length,0);
});
