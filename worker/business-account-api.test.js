import test from "node:test";
import assert from "node:assert/strict";
import { handleBusinessAccountRequest } from "./business-account-api.js";

const origin="https://donatusedward132-cmyk.github.io";
const token="B".repeat(43);
function request(path,method="GET",body,headers={}) {
  return new Request("https://trapa-api.example"+path,{method,headers:{Origin:origin,Cookie:"__Host-trapa_session="+token,...(body!==undefined?{"Content-Type":"application/json"}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)});
}
function pool(handler) {
  const calls=[];
  return {calls,async query(sql,params=[]){calls.push({sql,params});return handler(sql,params)||{rows:[],rowCount:0};}};
}
const activePool=()=>pool(sql=>sql.startsWith("SELECT u.id")
  ?{rows:[{id:42,email:"owner@example.com",expires_at:"2027-01-01T00:00:00Z"}],rowCount:1}
  :{rows:[],rowCount:0});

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
 const req=new Request("https://trapa-api.example/api/business/projects","POST",{headers:{"Content-Type":"application/json"},body:JSON.stringify({title:"Shop",payload:{}})});
 const response=await handleBusinessAccountRequest(req,{TRAPA_DB_POOL:activePool()},origin);
 assert.equal(response.status,403);
});
