import test from "node:test";
import assert from "node:assert/strict";
import { afterEach } from "node:test";
import { handleBusinessAccountRequest } from "./business-account-api.js";

const origin="https://donatusedward132-cmyk.github.io";
const token="B".repeat(43);
const originalFetch=globalThis.fetch;
afterEach(()=>{globalThis.fetch=originalFetch;});
function request(path,method="GET",body,headers={}) {
  return new Request("https://trapa-api.example"+path,{method,headers:{Origin:origin,Cookie:"__Host-trapa_session="+token,...(body!==undefined?{"Content-Type":"application/json"}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)});
}
function pool(handler) {
  const calls=[];
  return {calls,async query(sql,params=[]){calls.push({sql,params});return handler(sql,params)||{rows:[],rowCount:0};}};
}
const activePool=()=>{
 const db=pool(sql=>sql.startsWith("SELECT u.id")
  ?{rows:[{id:42,email:"owner@example.com",expires_at:"2027-01-01T00:00:00Z"}],rowCount:1}
  :{rows:[],rowCount:0});
 db.connect=async()=>({async query(){return {rows:[],rowCount:0};},release(){}});
 return db;
};

test("business cloud API refuses requests without a database",async()=>{
 const response=await handleBusinessAccountRequest(request("/api/business/projects"),{},origin);
 assert.equal(response.status,503);
});

test("business cloud API rejects unapproved origins",async()=>{
 const response=await handleBusinessAccountRequest(request("/api/business/projects"),{TRAPA_DB_POOL:activePool()},"https://attacker.example");
 assert.equal(response.status,403);
});

test("business cloud API requires a signed-in customer",async()=>{
 const response=await handleBusinessAccountRequest(new Request("https://trapa-api.example/api/business/projects",{headers:{Origin:origin}}),{TRAPA_DB_POOL:activePool()},origin);
 assert.equal(response.status,401);
});

test("business cloud list is scoped to the authenticated customer and allows credentialed CORS",async()=>{
 const db=activePool();
 db.query=async(sql,params=[])=>{
  db.calls.push({sql,params});
  if(sql.startsWith("SELECT u.id"))return {rows:[{id:42,email:"owner@example.com",expires_at:"2027-01-01T00:00:00Z"}],rowCount:1};
  if(sql.includes("FROM trapa_projects"))return {rows:[{id:9,title:"My Shop",payload:{business:"My Shop"}}],rowCount:1};
  return {rows:[],rowCount:0};
 };
 const response=await handleBusinessAccountRequest(request("/api/business/projects"),{TRAPA_DB_POOL:db},origin);
 assert.equal(response.status,200);
 assert.equal(response.headers.get("Access-Control-Allow-Credentials"),"true");
 assert.equal((await response.json()).projects[0].title,"My Shop");
 const query=db.calls.find(x=>x.sql.includes("FROM trapa_projects"));
 assert.deepEqual(query.params,["42"]);
 assert.match(query.sql,/WHERE user_id = \$1/);
});

test("business cloud create and update operations use the authenticated owner id",async()=>{
 const db=activePool();
 db.query=async(sql,params=[])=>{
  db.calls.push({sql,params});
  if(sql.startsWith("SELECT u.id"))return {rows:[{id:42,email:"owner@example.com",expires_at:"2027-01-01T00:00:00Z"}],rowCount:1};
  if(sql.includes("INSERT INTO trapa_projects"))return {rows:[{id:12,title:params[1],payload:JSON.parse(params[2])}],rowCount:1};
  if(sql.includes("UPDATE trapa_projects"))return {rows:[{id:12,title:params[2],payload:JSON.parse(params[3])}],rowCount:1};
  return {rows:[],rowCount:0};
 };
 const created=await handleBusinessAccountRequest(request("/api/business/projects","POST",{title:"My Shop",payload:{business:"My Shop"}}),{TRAPA_DB_POOL:db},origin);
 assert.equal(created.status,201);
 const updated=await handleBusinessAccountRequest(request("/api/business/projects/12","PUT",{title:"My Shop",payload:{business:"My Shop",tagline:"Fresh"}}),{TRAPA_DB_POOL:db},origin);
 assert.equal(updated.status,200);
 const insert=db.calls.find(x=>x.sql.includes("INSERT INTO trapa_projects"));
 const update=db.calls.find(x=>x.sql.includes("UPDATE trapa_projects"));
 assert.equal(insert.params[0],"42");
 assert.equal(update.params[1],"42");
});

test("state-changing account requests require an Origin header",async()=>{
 const req=new Request("https://trapa-api.example/api/business/projects",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title:"Shop",payload:{}})});
 const response=await handleBusinessAccountRequest(req,{TRAPA_DB_POOL:activePool()},origin);
 assert.equal(response.status,403);
});

test("email sign-in sends the one-time token only through the email provider",async()=>{
 const calls=[];
 const client={async query(sql,params=[]){
  calls.push({sql,params});
  if(sql.includes("INSERT INTO trapa_users"))return {rows:[{id:42}],rowCount:1};
  return {rows:[],rowCount:1};
 },release(){}};
 const db={async connect(){return client;},async query(sql,params=[]){calls.push({sql,params});return {rows:[],rowCount:0};}};
 let emailPayload;
 globalThis.fetch=async(url,options)=>{
  assert.equal(url,"https://api.resend.com/emails");
  emailPayload=JSON.parse(options.body);
  return new Response("{}",{status:200});
 };
 const response=await handleBusinessAccountRequest(request("/api/account/sign-in","POST",{email:"Owner@Example.com"},{Cookie:""}),{
  TRAPA_DB_POOL:db,
  TRAPA_RATE_LIMITER:{limit:async()=>({success:true})},
  RESEND_API_KEY:"test-api-key",
  TRAPA_EMAIL_FROM:"TRAPA <login@example.com>"
 },origin);
 assert.equal(response.status,202);
 assert.match(emailPayload.text,/account.html#token=/);
 assert.deepEqual(emailPayload.to,["owner@example.com"]);
 const body=await response.text();
 assert.equal(body.includes("token"),false);
 assert.ok(calls.some(call=>call.sql.includes("INSERT INTO trapa_auth_challenges")));
});

test("one-time email verification creates a secure cross-origin session cookie",async()=>{
 const calls=[];
 const client={async query(sql,params=[]){
  calls.push({sql,params});
  if(sql.startsWith("SELECT id, user_id"))return {rows:[{id:7,user_id:42}],rowCount:1};
  if(sql.startsWith("UPDATE trapa_auth_challenges"))return {rows:[{id:7}],rowCount:1};
  return {rows:[],rowCount:1};
 },release(){}};
 const db={async connect(){return client;},async query(sql,params=[]){calls.push({sql,params});return {rows:[],rowCount:0};}};
 const response=await handleBusinessAccountRequest(request("/api/account/verify","POST",{token:"A".repeat(43)},{Cookie:""}),{TRAPA_DB_POOL:db},origin);
 assert.equal(response.status,200);
 const cookie=response.headers.get("Set-Cookie");
 assert.match(cookie,/__Host-trapa_session=/);
 assert.match(cookie,/HttpOnly/);
 assert.match(cookie,/Secure/);
 assert.match(cookie,/SameSite=None/);
 assert.doesNotMatch(cookie,/Domain=/i);
 assert.ok(calls.some(call=>call.sql.includes("INSERT INTO trapa_sessions")));
});

test("cloud project API enforces streamed body limits without Content-Length",async()=>{
 const db=activePool();
 const large={title:"Oversized",payload:{content:"x".repeat(71000)}};
 const req=new Request("https://trapa-api.example/api/business/projects",{method:"POST",headers:{Origin:origin,Cookie:"__Host-trapa_session="+token,"Content-Type":"application/json"},body:JSON.stringify(large)});
 const response=await handleBusinessAccountRequest(req,{TRAPA_DB_POOL:db},origin);
 assert.equal(response.status,413);
 assert.match((await response.json()).error,/too large/i);
});
