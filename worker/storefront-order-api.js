import { findActiveAccountSession } from "./account-repository.js";
import { readSessionCookie } from "./account-security.js";

const ORIGINS = new Set(["https://donatusedward132-cmyk.github.io", "https://localhost", "capacitor://localhost"]);
const MAX_BODY = 12000;
const ORDER_LIMIT = 20;

function reply(data, status, origin, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Access-Control-Allow-Origin": ORIGINS.has(origin) ? origin : "null",
    "Access-Control-Allow-Credentials": "true",
    "Vary": "Origin",
    ...extra
  }});
}
async function readJson(request) {
  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > MAX_BODY) throw new RangeError("Request too large");
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError("Missing body");
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const {done,value}=await reader.read();
      if(done) break;
      size += value.byteLength;
      if(size > MAX_BODY) { await reader.cancel(); throw new RangeError("Request too large"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes=new Uint8Array(size); let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  return JSON.parse(new TextDecoder().decode(bytes));
}
function poolOf(env) { return env.TRAPA_DB_POOL?.query && env.TRAPA_DB_POOL?.connect ? env.TRAPA_DB_POOL : null; }
async function userOf(request,pool) {
  const token=readSessionCookie(request.headers.get("Cookie")||"");
  if(!token) return null;
  return findActiveAccountSession(pool,token);
}
async function limited(request,env,key) {
  if(!env.TRAPA_RATE_LIMITER?.limit) return false;
  const ip=request.headers.get("CF-Connecting-IP")||"unknown";
  const result=await env.TRAPA_RATE_LIMITER.limit({key:"orders:"+key+":"+ip});
  return result?.success===true;
}
function safeSnapshot(payload) {
  if(!payload || typeof payload!=="object" || Array.isArray(payload)) throw new TypeError("Invalid storefront");
  const fields=["business","category","tagline","location","contact","email","item1","price1","item2","price2","item3","price3"];
  const result={};
  for(const key of fields) {
    const value=payload[key] ?? "";
    if(typeof value!=="string" || value.length>300) throw new TypeError("Invalid storefront");
    result[key]=value.trim();
  }
  if(!result.business || !result.contact && !result.email) throw new TypeError("Complete the business name and a public contact method before publishing.");
  return result;
}
function cents(value) {
  if(typeof value!=="string" || !/^\d{1,8}(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const [whole,decimal=""]=value.trim().split(".");
  return Number(whole)*100+Number((decimal+"00").slice(0,2));
}
function slugBase(value) {
  const slug=String(value||"business").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,36);
  return slug||"business";
}

export async function handleStorefrontOrderRequest(request,env,origin) {
  const url=new URL(request.url), path=url.pathname, method=request.method;
  const publicMatch=path.match(/^\/api\/storefronts\/([a-z0-9]+(?:-[a-z0-9]+)*)$/);
  const orderMatch=path.match(/^\/api\/storefronts\/([a-z0-9]+(?:-[a-z0-9]+)*)\/orders$/);
  const publishMatch=path.match(/^\/api\/business\/storefronts\/([1-9][0-9]*)\/publish$/);
  const statusMatch=path.match(/^\/api\/business\/orders\/([1-9][0-9]*)$/);
  const checkoutMatch=path.match(/^\/api\/storefronts\/([a-z0-9]+(?:-[a-z0-9]+)*)\/orders\/([1-9][0-9]*)\/checkout$/);
  const known=(publicMatch&&method==="GET")||(orderMatch&&method==="POST")||(publishMatch&&method==="POST")||(path==="/api/business/orders"&&method==="GET")||(statusMatch&&method==="PATCH")||(checkoutMatch&&method==="POST");
  if(!known) return null;
  if(!ORIGINS.has(origin)) return reply({error:"Approved TRAPA website origin required."},403,origin);
  if(method!=="GET" && request.headers.get("Origin")!==origin) return reply({error:"Request origin could not be verified."},403,origin);
  const pool=poolOf(env);
  if(!pool) return reply({error:"TRAPA orders are not available yet."},503,origin);

  try {
    if(publicMatch) {
      const found=await pool.query("SELECT slug, snapshot FROM trapa_storefronts WHERE slug=$1 AND status='active' LIMIT 1",[publicMatch[1]]);
      const row=found.rows?.[0];
      return row ? reply({storefront:{slug:row.slug,...row.snapshot}},200,origin) : reply({error:"This storefront is not available."},404,origin);
    }
    if(orderMatch) {
      if(!await limited(request,env,"submit:"+orderMatch[1])) return reply({error:"Please wait before submitting another order."},429,origin);
      const body=await readJson(request);
      const found=await pool.query("SELECT id,user_id,snapshot FROM trapa_storefronts WHERE slug=$1 AND status='active' LIMIT 1",[orderMatch[1]]);
      const store=found.rows?.[0];
      if(!store) return reply({error:"This storefront is not available."},404,origin);
      const name=typeof body?.customerName==="string"?body.customerName.trim():"";
      const contact=typeof body?.customerContact==="string"?body.customerContact.trim():"";
      const note=typeof body?.note==="string"?body.note.trim():"";
      const email=typeof body?.customerEmail==="string"?body.customerEmail.trim().toLowerCase():"";
      if(!name || name.length>80 || contact.length<3 || contact.length>40 || note.length>500 || email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new TypeError("Enter your name, a valid email address, phone number, and a short optional note.");
      if(!Array.isArray(body?.items)||body.items.length<1||body.items.length>3) throw new TypeError("Choose at least one listed product or service.");
      const items=[]; let total=0; const seen=new Set();
      for(const item of body.items) {
        const key=item?.key;
        const quantity=item?.quantity;
        if(!["item1","item2","item3"].includes(key)||seen.has(key)||!Number.isInteger(quantity)||quantity<1||quantity>ORDER_LIMIT) throw new TypeError("Invalid order items.");
        seen.add(key);
        const label=store.snapshot[key];
        const unit=cents(store.snapshot["price"+key.slice(-1)]);
        if(!label||unit===null||unit<=0) throw new TypeError("One selected item does not have a valid listed price.");
        const line=unit*quantity;
        if(!Number.isSafeInteger(line)||total+line>100000000) throw new RangeError("Order total is too large.");
        total+=line; items.push({key,name:label,quantity,unitPriceCents:unit,lineTotalCents:line});
      }
      const saved=await pool.query(
        "INSERT INTO trapa_orders (storefront_id,user_id,customer_name,customer_contact,customer_email,customer_note,items,total_cents) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8) RETURNING id,created_at,status,payment_status",
        [store.id,String(store.user_id),name,contact,email,note,JSON.stringify(items),total]
      );
      return reply({accepted:true,order:saved.rows?.[0],totalCents:total,currency:"ZAR",message:"Your order request was received. Continue to secure checkout when available; no payment has been taken yet."},201,origin);
    }
    if(checkoutMatch) {
      if(!await limited(request,env,"checkout:"+checkoutMatch[2])) return reply({error:"Please wait before trying checkout again."},429,origin);
      const body=await readJson(request);
      const email=typeof body?.customerEmail==="string"?body.customerEmail.trim().toLowerCase():"";
      if(email.length>254 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) throw new TypeError("Enter the email address used for this order.");
      const secret=String(env.PAYSTACK_SECRET_KEY||"");
      if(!secret) return reply({error:"Secure card checkout is not active yet. The business can contact you to arrange payment."},503,origin);
      const found=await pool.query(
        "SELECT o.id,o.customer_email,o.total_cents,o.currency,o.status,o.payment_status,o.payment_provider,o.payment_reference,o.payment_authorization_url FROM trapa_orders o JOIN trapa_storefronts s ON s.id=o.storefront_id WHERE o.id=$1 AND s.slug=$2 LIMIT 1",
        [checkoutMatch[2],checkoutMatch[1]]
      );
      const order=found.rows?.[0];
      if(!order || order.customer_email!==email) return reply({error:"Order not found. Check the order number and email address."},404,origin);
      if(order.payment_status==="paid") return reply({paid:true,message:"This order is already marked as paid."},200,origin);
      if(order.status==="cancelled" || order.payment_status!=="unpaid") return reply({error:"This order is not available for payment."},409,origin);
      if(order.payment_provider==="paystack" && order.payment_reference && order.payment_authorization_url) {
        return reply({checkoutUrl:order.payment_authorization_url,reference:order.payment_reference,reused:true},200,origin);
      }
      const reference="trapa_"+crypto.randomUUID().replace(/-/g,"");
      const callbackUrl="https://donatusedward132-cmyk.github.io/TRAPA/storefront.html?shop="+encodeURIComponent(checkoutMatch[1])+"&payment="+encodeURIComponent(reference);
      let upstream;
      try {
        upstream=await fetch("https://api.paystack.co/transaction/initialize",{
          method:"POST",
          headers:{Authorization:"Bearer "+secret,"Content-Type":"application/json",Accept:"application/json"},
          body:JSON.stringify({email,amount:Number(order.total_cents),currency:"ZAR",reference,callback_url:callbackUrl,metadata:{trapa_order_id:String(order.id),storefront:checkoutMatch[1]}}),
          signal:AbortSignal.timeout(12000)
        });
      } catch { return reply({error:"Secure checkout is temporarily unavailable. Your order is still saved."},503,origin); }
      const initialized=await upstream.json().catch(()=>({}));
      const checkoutUrl=initialized?.data?.authorization_url;
      const providerReference=initialized?.data?.reference;
      if(!upstream.ok || initialized?.status!==true || typeof checkoutUrl!=="string" || !checkoutUrl.startsWith("https://checkout.paystack.com/") || providerReference!==reference) {
        return reply({error:"The payment provider could not create checkout. Your order is still saved."},503,origin);
      }
      const saved=await pool.query(
        "UPDATE trapa_orders SET payment_provider='paystack',payment_reference=$2,payment_authorization_url=$3,updated_at=NOW() WHERE id=$1 AND payment_status='unpaid' AND payment_reference IS NULL RETURNING id",
        [order.id,reference,checkoutUrl]
      );
      if(!saved.rows?.[0]) return reply({error:"Checkout could not be attached safely to this order. Please contact the business."},409,origin);
      return reply({checkoutUrl,reference},200,origin);
    }
    if(publishMatch) {
      const user=await userOf(request,pool);
      if(!user) return reply({error:"Please sign in to publish your storefront."},401,origin);
      const project=await pool.query("SELECT id,title,payload FROM trapa_projects WHERE id=$1 AND user_id=$2 LIMIT 1",[publishMatch[1],user.userId]);
      const row=project.rows?.[0];
      if(!row) return reply({error:"Business draft not found."},404,origin);
      const snapshot=safeSnapshot(row.payload);
      const prior=await pool.query("SELECT slug FROM trapa_storefronts WHERE project_id=$1 AND user_id=$2 LIMIT 1",[row.id,user.userId]);
      const slug=prior.rows?.[0]?.slug || slugBase(snapshot.business)+"-"+crypto.randomUUID().slice(0,8);
      const result=await pool.query(
        "INSERT INTO trapa_storefronts (user_id,project_id,slug,snapshot,status) VALUES ($1,$2,$3,$4::jsonb,'active') ON CONFLICT (project_id) DO UPDATE SET snapshot=EXCLUDED.snapshot,status='active',updated_at=NOW() WHERE trapa_storefronts.user_id=EXCLUDED.user_id RETURNING slug",
        [user.userId,row.id,slug,JSON.stringify(snapshot)]
      );
      if(!result.rows?.[0]) return reply({error:"Could not publish this storefront."},409,origin);
      return reply({published:true,slug:result.rows[0].slug,url:"https://donatusedward132-cmyk.github.io/TRAPA/storefront.html?shop="+encodeURIComponent(result.rows[0].slug)},200,origin);
    }
    if(path==="/api/business/orders") {
      const user=await userOf(request,pool);
      if(!user) return reply({error:"Please sign in to view your business orders."},401,origin);
      const result=await pool.query(
        "SELECT o.id,o.customer_name,o.customer_contact,o.customer_note,o.items,o.total_cents,o.currency,o.status,o.payment_status,o.created_at,s.slug,s.snapshot->>'business' AS business_name FROM trapa_orders o JOIN trapa_storefronts s ON s.id=o.storefront_id WHERE o.user_id=$1 ORDER BY o.created_at DESC,o.id DESC LIMIT 100",
        [user.userId]
      );
      return reply({orders:result.rows||[]},200,origin);
    }
    if(statusMatch) {
      const user=await userOf(request,pool);
      if(!user) return reply({error:"Please sign in to update your business orders."},401,origin);
      const body=await readJson(request), status=body?.status;
      if(!["accepted","fulfilled","cancelled"].includes(status)) throw new TypeError("Choose a valid order status.");
      const result=await pool.query(
        "UPDATE trapa_orders SET status=$3,updated_at=NOW() WHERE id=$1 AND user_id=$2 RETURNING id,status",
        [statusMatch[1],user.userId,status]
      );
      return result.rows?.[0] ? reply({order:result.rows[0]},200,origin) : reply({error:"Order not found."},404,origin);
    }
    return reply({error:"Method not allowed."},405,origin);
  } catch(error) {
    if(error instanceof RangeError) return reply({error:"Request or order total is too large."},413,origin);
    if(error instanceof SyntaxError||error instanceof TypeError) return reply({error:error.message||"Please check the details and try again."},400,origin);
    return reply({error:"TRAPA could not complete this order request. Please try again later."},503,origin);
  }
}
