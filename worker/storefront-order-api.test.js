import test from "node:test";
import assert from "node:assert/strict";
import { handleStorefrontOrderRequest } from "./storefront-order-api.js";

const origin="https://donatusedward132-cmyk.github.io";
function req(path,method="GET",body,headers={}) {
  return new Request("https://trapa-api.example"+path,{method,headers:{Origin:origin,...(body!==undefined?{"Content-Type":"application/json"}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)});
}
const snapshot={business:"Test Shop",category:"Retail shop",tagline:"Welcome",location:"Durban",contact:"0712345678",email:"",item1:"Soap",price1:"25.50",item2:"Oil",price2:"100",item3:"",price3:""};
function mockPool(handler) {
  const calls=[];
  const db={calls,async query(sql,params=[]){calls.push({sql,params});return handler(sql,params)||{rows:[],rowCount:0};},async connect(){return {query:db.query.bind(db),release(){}};}};
  return db;
}
const limiter={limit:async()=>({success:true})};

test("public storefront lookup returns only an active public snapshot",async()=>{
  const db=mockPool(sql=>sql.includes("FROM trapa_storefronts")?{rows:[{slug:"test-shop-abcd1234",snapshot}],rowCount:1}:null);
  const response=await handleStorefrontOrderRequest(req("/api/storefronts/test-shop-abcd1234"),{TRAPA_DB_POOL:db},origin);
  assert.equal(response.status,200);
  assert.equal((await response.json()).storefront.business,"Test Shop");
});

test("customer order uses saved catalogue prices and records payment as unpaid",async()=>{
  const db=mockPool(sql=> {
    if(sql.includes("FROM trapa_storefronts")) return {rows:[{id:7,user_id:"42",snapshot}],rowCount:1};
    if(sql.includes("INSERT INTO trapa_orders")) return {rows:[{id:"19",status:"received",payment_status:"unpaid"}],rowCount:1};
    return null;
  });
  const response=await handleStorefrontOrderRequest(req("/api/storefronts/test-shop-abcd1234/orders","POST",{
    customerName:"Alex",customerEmail:"alex@example.com",customerContact:"0711111111",note:"Please call",items:[{key:"item1",quantity:2}]
  }),{TRAPA_DB_POOL:db,TRAPA_RATE_LIMITER:limiter},origin);
  assert.equal(response.status,201);
  const body=await response.json();
  assert.equal(body.totalCents,5100);
  assert.equal(body.order.payment_status,"unpaid");
  assert.match(body.message,/no payment has been taken yet/i);
  const insert=db.calls.find(call=>call.sql.includes("INSERT INTO trapa_orders"));
  assert.equal(insert.params[7],5100);
  assert.equal(JSON.parse(insert.params[6])[0].unitPriceCents,2550);
});

test("customer cannot submit a forged price or unknown catalogue item",async()=>{
  const db=mockPool(sql=>sql.includes("FROM trapa_storefronts")?{rows:[{id:7,user_id:"42",snapshot}],rowCount:1}:null);
  const response=await handleStorefrontOrderRequest(req("/api/storefronts/test-shop-abcd1234/orders","POST",{
    customerName:"Alex",customerEmail:"alex@example.com",customerContact:"0711111111",items:[{key:"item9",quantity:1,price:0.01}]
  }),{TRAPA_DB_POOL:db,TRAPA_RATE_LIMITER:limiter},origin);
  assert.equal(response.status,400);
  assert.equal(db.calls.some(call=>call.sql.includes("INSERT INTO trapa_orders")),false);
});

test("order submission fails closed when rate limiter is unavailable",async()=>{
  const db=mockPool(()=>null);
  const response=await handleStorefrontOrderRequest(req("/api/storefronts/test-shop-abcd1234/orders","POST",{
    customerName:"Alex",customerContact:"0711111111",items:[{key:"item1",quantity:1}]
  }),{TRAPA_DB_POOL:db},origin);
  assert.equal(response.status,429);
});

test("customer order rejects unapproved browser origins",async()=>{
  const response=await handleStorefrontOrderRequest(req("/api/storefronts/test-shop-abcd1234/orders","POST",{}),{TRAPA_DB_POOL:mockPool(()=>null)},"https://attacker.example");
  assert.equal(response.status,403);
});

test("storefront publishing requires an authenticated business account",async()=>{
  const db=mockPool(()=>({rows:[],rowCount:0}));
  const response=await handleStorefrontOrderRequest(req("/api/business/storefronts/8/publish","POST",{}),{TRAPA_DB_POOL:db},origin);
  assert.equal(response.status,401);
});

test("merchant order status changes require an authenticated business account",async()=>{
  const db=mockPool(()=>({rows:[],rowCount:0}));
  const response=await handleStorefrontOrderRequest(req("/api/business/orders/19","PATCH",{status:"paid"},{Cookie:"__Host-trapa_session="+"B".repeat(43)}),{TRAPA_DB_POOL:db},origin);
  assert.equal(response.status,401);
});

test("checkout stays disabled when Paystack credentials are not configured",async()=>{
  const db=mockPool(()=>null);
  const response=await handleStorefrontOrderRequest(req("/api/storefronts/test-shop-abcd1234/orders/19/checkout","POST",{customerEmail:"alex@example.com"}),{TRAPA_DB_POOL:db,TRAPA_RATE_LIMITER:limiter},origin);
  assert.equal(response.status,503);
  assert.equal((await response.json()).error.includes("not active"),true);
});
test("checkout creates one provider reference for the matching order and email",async()=>{
  const db=mockPool(sql=>{
    if(sql.includes("SELECT o.id,o.customer_email")) return {rows:[{id:"19",customer_email:"alex@example.com",total_cents:5100,currency:"ZAR",status:"received",payment_status:"unpaid"}],rowCount:1};
    if(sql.includes("UPDATE trapa_orders SET payment_provider")) return {rows:[{id:"19"}],rowCount:1};
    return null;
  });
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async(url,options)=> {
    assert.equal(String(url),"https://api.paystack.co/transaction/initialize");
    const payload=JSON.parse(options.body);
    assert.equal(payload.amount,5100);
    assert.equal(payload.currency,"ZAR");
    return new Response(JSON.stringify({status:true,data:{authorization_url:"https://checkout.paystack.com/test-token",reference:payload.reference}}),{status:200});
  };
  try {
    const response=await handleStorefrontOrderRequest(req("/api/storefronts/test-shop-abcd1234/orders/19/checkout","POST",{customerEmail:"alex@example.com"}),{TRAPA_DB_POOL:db,TRAPA_RATE_LIMITER:limiter,PAYSTACK_SECRET_KEY:"sk_test_example"},origin);
    assert.equal(response.status,200);
    assert.equal((await response.json()).checkoutUrl,"https://checkout.paystack.com/test-token");
    assert.ok(db.calls.some(call=>call.sql.includes("UPDATE trapa_orders SET payment_provider")));
  } finally { globalThis.fetch=originalFetch; }
});
test("checkout refuses a mismatched customer email",async()=>{
  const db=mockPool(sql=>sql.includes("SELECT o.id,o.customer_email")?{rows:[{id:"19",customer_email:"alex@example.com",total_cents:5100,currency:"ZAR",status:"received",payment_status:"unpaid"}],rowCount:1}:null);
  const response=await handleStorefrontOrderRequest(req("/api/storefronts/test-shop-abcd1234/orders/19/checkout","POST",{customerEmail:"wrong@example.com"}),{TRAPA_DB_POOL:db,TRAPA_RATE_LIMITER:limiter,PAYSTACK_SECRET_KEY:"sk_test_example"},origin);
  assert.equal(response.status,404);
  assert.equal(db.calls.some(call=>call.sql.includes("UPDATE trapa_orders SET payment_provider")),false);
});
