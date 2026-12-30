import {loadStoreDependency,loadStoreModule} from "./helpers/load-store-module.mjs";
import {createHmac} from "node:crypto";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";

const require=createRequire(import.meta.url),ts=require("typescript");
const source=readFileSync(new URL("../app/api/store-orders/[...path]/route.ts",import.meta.url),"utf8");
const UUID="11111111-1111-4111-8111-111111111111";
const SHARE_TOKEN="ab".repeat(32);
const shareBody={share_token:SHARE_TOKEN};

class TestNextResponse extends Response{
  static json(value,init){const response=new TestNextResponse(JSON.stringify(value),init);response.cookies={values:[],set(...args){this.values.push(args)}};return response}
}

function routeHarness({cookieJar={},guestOrders={},storedSession=null,currentSession=storedSession,upstream,authError,clientIdentity={},identityEnv}={}){
  const exports={},calls=[],clears=[],sessionCalls=[],cookieReads=[];
  const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  vm.runInNewContext(compiled,{exports,URL,Headers,Response,AbortSignal,DOMException,process:{env:{NODE_ENV:"test"}},fetch:async(url,init)=>{calls.push({url:String(url),init});return upstream?upstream(url,init):new Response(JSON.stringify({data:{id:UUID}}),{status:200,headers:{"content-type":"application/json"}})},require:name=>{
    const dependency=loadStoreDependency(name);if(dependency)return dependency;
    if(name==="next/server")return {NextResponse:TestNextResponse};
    if(name==="@/store/order-bff"){
      const helpers={};
      vm.runInNewContext(ts.transpileModule(readFileSync("src/store/order-bff.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:helpers});
      return helpers;
    }
    if(name==="@/lib/public-request")return loadStoreModule(new URL("../src/lib/public-request.ts",import.meta.url));
    if(name==="@/store/store-order-share-token")return loadStoreModule(new URL("../src/store/store-order-share-token.ts",import.meta.url));
    if(name==="@/store/store-proxy-identity"){
      if(!identityEnv)return {storeLookupIdentityHeaders:()=>clientIdentity};
      const helpers={};
      const compiledIdentity=ts.transpileModule(readFileSync("src/store/store-proxy-identity.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
      vm.runInNewContext(compiledIdentity,{exports:helpers,process:{env:identityEnv},require:id=>id==="server-only"?{}:require(id)});
      return helpers;
    }
    if(name==="@/auth/server/config")return {authOrigin:()=>"https://auth.test",publicSiteOrigin:()=>"https://site.test"};
    if(name==="@/auth/server/oauth"){
      class AuthServiceUnavailableError extends Error{}
      return {AuthServiceUnavailableError,currentPublicSession:async()=>{sessionCalls.push("refresh");if(authError)throw authError;return currentSession},sessionTokensChanged:()=>false};
    }
    if(name==="@/auth/public-session-context")return {PUBLIC_SESSION_HEADER:"X-NFV-Public-Session",GUEST_SESSION_BINDING:"guest"};
    if(name==="@/auth/server/session")return {publicSessionBinding:value=>value?.sessionId??(value?"member":"guest"),readSession:async()=>{sessionCalls.push("read");return storedSession},clearSession:async()=>{clears.push(true)},writeSession:async()=>{sessionCalls.push("write")}};
    if(name==="@/store/store-order-session"){
      const helpers={};
      const compiledSession=ts.transpileModule(readFileSync("src/store/store-order-session.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
      vm.runInNewContext(compiledSession,{exports:helpers,require:id=>id==="server-only"?{}:{seal:JSON.stringify,unseal:value=>{try{return JSON.parse(value)}catch{return null}}}});
      return helpers;
    }
    return {};
  }});
  const request=(path,{method="GET",body,raw,formData,origin=true,marker=true,binding=storedSession?.sessionId??(storedSession?"member":"guest"),query="",version,saleConfiguration,cookie=JSON.stringify({orders:guestOrders}),signal=new AbortController().signal,headers={}}={})=>({
    url:`https://site.test/api/store-orders/${path.join("/")}${query}`,
    method,signal,
    headers:new Headers({...(version?{"X-NFV-Commerce-Contract":version}:{}),...(saleConfiguration?{"X-NFV-Store-Sale-Configuration":saleConfiguration}:{}),...(origin&&method==="POST"?{origin:"https://site.test",...(marker?{"x-nfv-public-request":"1"}:{})}:{}),...(binding?{"x-nfv-public-session":binding}:{}),...headers}),
    cookies:{get:name=>{cookieReads.push(name);return cookieJar[name]?{value:cookieJar[name]}:name==="nfv_store_guest_orders"&&cookie?{value:cookie}:undefined}},
    formData,
    json:async()=>raw===undefined?body??{}:JSON.parse(raw),
    text:async()=>raw??JSON.stringify(body??{}),
  });
  const call=(path,options)=>{
    const method=options?.method??"GET";
    const handler=exports[method]??(method==="HEAD"?exports.GET:null);
    if(handler)return handler(request(path,options),{params:Promise.resolve({path})});
    return method==="OPTIONS"?new Response(null,{status:204,headers:{Allow:"GET, HEAD, OPTIONS, POST"}}):new Response(null,{status:405});
  };
  return {call,calls,clears,sessionCalls,cookieReads};
}

function shareRequest(options={}){
 return {method:"POST",version:"2",body:shareBody,...options};
}

test("Share BFF accepts only its exact Commerce v2 lookup destination",async()=>{
 const h=routeHarness();
 for(const action of ["lookup"]){
  assert.equal((await h.call(["share",action],shareRequest())).status,200);
  for(const method of ["GET","HEAD","OPTIONS"]){
   const result=await h.call(["share",action],shareRequest({method}));
   assert.equal(result.status,404);
   assert.equal(result.headers.get("cache-control"),"private, no-store");
  }
  assert.equal((await h.call(["share",action],shareRequest({method:"PUT"}))).status,405);
  for(const options of [{version:undefined},{version:"1"},{version:"2, 1"},{version:"3"},{saleConfiguration:"1"}]){
   assert.equal((await h.call(["share",action],shareRequest(options))).status,400);
  }
  for(const path of [["share",action,"extra"],["share"],["share","cancel"],["share","report-transfer"]]){
   assert.equal((await h.call(path,shareRequest())).status,404);
  }
  assert.equal((await h.call(["share",action],shareRequest({query:"?locale=vi"}))).status,404);
 }
 assert.deepEqual(h.calls.map(({url,init})=>[url,init.method]),[
  ["https://auth.test/api/v1/public/store-order-shares/lookup","POST"],
 ]);
 const nonShareOptions=await h.call(["lookup"],{method:"OPTIONS"});
 assert.equal(nonShareOptions.status,204);
 assert.equal(nonShareOptions.headers.get("Allow"),"GET, HEAD, OPTIONS, POST");
});

test("Share BFF rejects cross-origin requests and missing public markers without forwarding",async()=>{
 const h=routeHarness();
 for(const action of ["lookup"]){
  for(const options of [{origin:false},{marker:false},{headers:{origin:"null"}},{headers:{origin:"https://elsewhere.test"}}]){
   const result=await h.call(["share",action],shareRequest(options));
   assert.equal(result.status,403);
   assert.deepEqual(await result.json(),{error:"invalid_origin"});
   assert.equal(result.headers.get("cache-control"),"private, no-store");
   assert.equal(result.headers.get("pragma"),"no-cache");
  }
 }
 assert.equal(h.calls.length,0);
});

test("Share BFF rejects malformed bodies and extra fields without echoing the credential",async()=>{
 const h=routeHarness();
 const invalid=["","{","null","[]","1",'""',"{}",...[
  null,7,SHARE_TOKEN.toUpperCase(),SHARE_TOKEN+"\n"," "+SHARE_TOKEN,SHARE_TOKEN.slice(1),
 ].map(share_token=>JSON.stringify({share_token})),...[
  "access_token","order_id","reference_code","phone_number","idempotency_key","__proto__",
 ].map(key=>JSON.stringify({...shareBody,[key]:"unexpected"}))];
 for(const action of ["lookup"]){
  for(const raw of invalid){
   const result=await h.call(["share",action],shareRequest({raw}));
   assert.equal(result.status,400);
   assert.deepEqual(await result.json(),{error:"invalid_request"});
   assert.equal(result.headers.get("cache-control"),"private, no-store");
   assert.equal(result.headers.get("pragma"),"no-cache");
  }
 }
 assert.equal(h.calls.length,0);
});

test("Share lookup forwards the token and signed edge IP without consulting account or order cookies",async()=>{
 const sharedSecret="fixture-secret-".repeat(3),ip="198.51.100.43";
 for(const status of [200,401]){
  const h=routeHarness({
   storedSession:{accessToken:status===200?"oauth-token":"expired"},
   authError:status===401?new Error("expired"):undefined,
   cookieJar:{nfv_store_lookup:"manual-cookie",nfv_store_guest_orders:"guest-cookie"},
   identityEnv:{STORE_BFF_SHARED_SECRET:sharedSecret,STORE_CLIENT_IP_HEADER:"x-edge-ip"},
   upstream:()=>Response.json({data:{id:UUID}},{status,headers:{"Set-Cookie":"nfv_store_lookup=from-core; Path=/","Cache-Control":"public, max-age=60"}}),
  });
  for(const action of ["lookup"]){
   const response=await h.call(["share",action],shareRequest({headers:{
    "x-edge-ip":ip,"x-nfv-store-client-ip":"192.0.2.5","x-nfv-store-client-time":"123","x-nfv-store-client-signature":"untrusted",
    "x-forwarded-for":"192.0.2.17","authorization":"Bearer attacker","x-store-access-token":"browser-guest-token",
    "cookie":"unrelated=value",
   }}));
   assert.equal(response.status,status);
   assert.equal(response.headers.get("set-cookie"),null);
   assert.equal(response.headers.get("cache-control"),"private, no-store");
   assert.equal(response.headers.get("pragma"),"no-cache");
  }
  assert.deepEqual(h.sessionCalls,[]);
  assert.deepEqual(h.clears,[]);
  assert.deepEqual(h.cookieReads,[]);
  assert.equal(h.calls.length,1);
  for(const {init} of h.calls){
   const timestamp=init.headers["X-NFV-Store-Client-Time"];
   assert.match(timestamp,/^\d+$/);
   const signature=createHmac("sha256",sharedSecret).update(`store-guest-lookup:v1\n${timestamp}\n${ip}`).digest("hex");
   assert.deepEqual(JSON.parse(JSON.stringify(init.headers)),{
    Accept:"application/json","Content-Type":"application/json","X-NFV-Commerce-Contract":"2","X-NFV-Store-Client-IP":ip,
    "X-NFV-Store-Client-Time":timestamp,"X-NFV-Store-Client-Signature":signature,
   });
   assert.deepEqual(JSON.parse(init.body),shareBody);
   assert.equal(init.cache,"no-store");
   assert.equal(init.redirect,"error");
  }
 }
});

test("Share and Manual Lookup fail closed for invalid signed identity configuration",async()=>{
 for(const identityEnv of [{STORE_CLIENT_IP_HEADER:"x-edge-ip"},{STORE_BFF_SHARED_SECRET:"short",STORE_CLIENT_IP_HEADER:"x-edge-ip"},
   {STORE_BFF_SHARED_SECRET:"a".repeat(32),STORE_CLIENT_IP_HEADER:"x-edge-ip"}]){
  const h=routeHarness({identityEnv});
  for(const path of [["share","lookup"],["lookup"]]){
   const response=await h.call(path,shareRequest({headers:{"x-forwarded-for":"198.51.100.42"}}));
   assert.equal(response.status,503);
   assert.deepEqual(await response.json(),{error:"upstream_unavailable"});
  }
  assert.equal(h.calls.length,0);
 }
});

test("Share preserves upstream errors, content type and only valid Retry-After values",async()=>{
 for(const [status,payload,retryAfter,want] of [
  [200,{data:{id:UUID}},"12","12"],
  [404,{errors:[{code:"store_order_not_found"}]}],
  [409,{errors:[{code:"store_order_state_conflict"}]}],
  [429,{detail:"Request was throttled."},"37","37"],
  [429,{detail:"Request was throttled."},"Sun, 06 Dec 2026 08:49:37 GMT","Sun, 06 Dec 2026 08:49:37 GMT"],
  [429,{detail:"Request was throttled."},"1.5"],
  [429,{detail:"Request was throttled."}],
  [503,{errors:[{code:"upstream_unavailable"}]}],
 ]){
  const headers={"content-type":"application/problem+json","Set-Cookie":"unexpected=1"};
  if(retryAfter!==undefined)headers["Retry-After"]=retryAfter;
  const h=routeHarness({upstream:()=>Response.json(payload,{status,headers})});
  const response=await h.call(["share","lookup"],shareRequest());
  assert.equal(h.calls.length,1);
  assert.equal(response.status,status);
  assert.equal(response.headers.get("content-type"),"application/problem+json");
  assert.equal(response.headers.get("Cache-Control"),"private, no-store");
  assert.equal(response.headers.get("Pragma"),"no-cache");
  assert.equal(response.headers.get("Set-Cookie"),null);
  assert.equal(response.headers.get("Retry-After"),want??null);
  assert.deepEqual(await response.json(),payload);
 }
});

test("Share rejects redirects without relaying location or replaying the credential",async()=>{
 const h=routeHarness({upstream:()=>new Response(null,{status:307,headers:{Location:"https://elsewhere.test/receive"}})});
 const response=await h.call(["share","lookup"],shareRequest());
 assert.equal(h.calls.length,1);
 assert.equal(h.calls[0].init.redirect,"error");
 assert.equal(response.status,502);
 assert.equal(response.headers.get("Location"),null);
 assert.deepEqual(await response.json(),{error:"upstream_unavailable"});
});

test("Share uses the upstream timeout and propagates cancellation",async()=>{
 const timedOut=routeHarness({upstream:()=>{throw new DOMException("timeout","TimeoutError")}});
 const timeout=await timedOut.call(["share","lookup"],shareRequest());
 assert.equal(timeout.status,504);
 assert.equal(timedOut.calls.length,1);
 assert.equal(timeout.headers.get("Cache-Control"),"private, no-store");
 assert.deepEqual(await timeout.json(),{error:"upstream_timeout"});

 const controller=new AbortController();
 const aborted=routeHarness({upstream:(_url,{signal})=>new Promise((_,reject)=>{
  assert.equal(signal.aborted,false);
  controller.abort();
  assert.equal(signal.aborted,true);
  reject(signal.reason);
 })});
 const response=await aborted.call(["share","lookup"],shareRequest({signal:controller.signal}));
 assert.equal(response.status,504);
 assert.equal(aborted.calls.length,1);
});

test("checkout leaves quantity precision validation to Backend without rounding the JSON",async()=>{
 const raw='{"lines":[{"expected_available_quantity":9007199254740990.6}]}';
 const body={errors:[{code:"validation_error"}]};
 const h=routeHarness({upstream:()=>Response.json(body,{status:400})});
 const response=await h.call(["checkout"],{method:"POST",raw});
 assert.equal(response.status,400);
 assert.deepEqual(await response.json(),body);
 assert.equal(h.calls[0].init.body,raw);
});

test("checkout rejects browser-provided order access tokens before forwarding",async()=>{
 const h=routeHarness();
 const response=await h.call(["checkout"],{method:"POST",body:{lines:[],access_token:"unexpected"}});
 assert.equal(response.status,400);
 assert.equal(h.calls.length,0);
});

test("an old authenticated or guest checkout never uses a replacement session",async()=>{
  for(const binding of ["session-A","guest",null]){
    const harness=routeHarness({storedSession:{sessionId:"session-B",accessToken:"token-B"}});
    const response=await harness.call(["checkout"],{method:"POST",body:{lines:[]},binding});
    assert.equal(response.status,409);
    assert.deepEqual(await response.json(),{error:"session_changed"});
    assert.equal(harness.calls.length,0);
  }
});

test("matching guest-order cookie remains the authority before and after OAuth login",async()=>{
  for(const storedSession of [null,{accessToken:"oauth-token"}]){
    const harness=routeHarness({guestOrders:{[UUID]:"guest-secret"},storedSession});
    await harness.call(["orders",UUID]);
    assert.equal(harness.calls.length,1);
    assert.equal(harness.calls[0].init.headers["X-Store-Access-Token"],"guest-secret");
    assert.equal(harness.calls[0].init.headers.Authorization,undefined);
  }
});

test("guest authority injects only the matching order token into the cancel body",async()=>{
  const harness=routeHarness({guestOrders:{[UUID]:"guest-secret","22222222-2222-4222-8222-222222222222":"other-secret"},storedSession:{accessToken:"oauth-token"}});
  const clientBody={idempotency_key:"33333333-3333-4333-8333-333333333333"};
  await harness.call(["orders",UUID,"cancel"],{method:"POST",body:clientBody});
  assert.deepEqual(JSON.parse(harness.calls[0].init.body),{...clientBody,access_token:"guest-secret"});
  assert.equal(harness.calls[0].init.headers.Authorization,undefined);
  for(const action of ["report-transfer","request-refund"]){
    assert.equal((await harness.call(["orders",UUID,action],{method:"POST",body:clientBody})).status,404);
  }
  assert.equal(harness.calls.length,1);
});

test("OAuth owner authority is preserved when no matching guest token exists",async()=>{
  for(const status of [200,404]){
    const harness=routeHarness({guestOrders:{"22222222-2222-4222-8222-222222222222":"wrong-order"},storedSession:{accessToken:"owner-token"},upstream:()=>new Response("{}",{status})});
    const response=await harness.call(["orders",UUID]);
    assert.equal(harness.calls[0].init.headers.Authorization,"Bearer owner-token");
    assert.equal(harness.calls[0].init.headers["X-Store-Access-Token"],undefined);
    assert.equal(response.status,status);
  }
});

test("an unrelated expired OAuth session does not block a matching guest-order cookie",async()=>{
  const harness=routeHarness({guestOrders:{[UUID]:"guest-secret"},storedSession:{accessToken:"expired"},authError:new Error("expired")});
  const response=await harness.call(["orders",UUID]);
  assert.equal(response.status,200);
  assert.equal(harness.calls[0].init.headers["X-Store-Access-Token"],"guest-secret");
  assert.equal(harness.clears.length,0);
});

test("missing or wrong guest token never grants anonymous access",async()=>{
  for(const guestOrders of [{},{"22222222-2222-4222-8222-222222222222":"wrong"}]){
    const harness=routeHarness({guestOrders,upstream:(_url,init)=>{
      assert.equal(init.headers["X-Store-Access-Token"],undefined);
      return new Response("{}",{status:404});
    }});
    assert.equal((await harness.call(["orders",UUID])).status,404);
  }
});

test("a client-supplied guest token is never accepted or forwarded",async()=>{
  const harness=routeHarness({upstream:(_url,init)=>{
    assert.deepEqual(JSON.parse(init.body),{idempotency_key:UUID});
    return new Response("{}",{status:404});
  }});
  const response=await harness.call(["orders",UUID,"cancel"],{method:"POST",body:{idempotency_key:UUID,access_token:"attacker-token"}});
  assert.equal(response.status,404);
});

test("guest checkout strips the access token and sets an HttpOnly cookie",async()=>{
  const harness=routeHarness({upstream:()=>new Response(JSON.stringify({data:{id:UUID,guest_access_token:"secret",reference_code:"SO1"}}),{status:201,headers:{"content-type":"application/json"}})});
  const response=await harness.call(["checkout"],{method:"POST",body:{lines:[]}});
  const payload=await response.json();
  assert.equal(response.status,201);
  assert.equal(payload.data.guest_access_token,undefined);
  assert.equal(JSON.stringify(payload).includes("secret"),false);
  assert.equal(response.cookies.values[0][2].httpOnly,true);
  assert.equal(response.cookies.values[0][2].path,`/api/store-orders/orders/${UUID}`);
});

test("mutation origin and CSRF header checks run before upstream access",async()=>{
  const harness=routeHarness({guestOrders:{[UUID]:"guest-secret"}});
  const response=await harness.call(["orders",UUID,"cancel"],{method:"POST",body:{},origin:false});
  assert.equal(response.status,403);
  assert.equal(harness.calls.length,0);
});


test("lookup forwards only server-generated client identity and rejects misconfiguration",async()=>{
 const identity={"X-NFV-Store-Client-IP":"198.51.100.1","X-NFV-Store-Client-Time":"123","X-NFV-Store-Client-Signature":"signed"};
 const ready=routeHarness({clientIdentity:identity});await ready.call(["lookup"],{method:"POST"});
 assert.equal(ready.calls[0].init.headers["X-NFV-Store-Client-Signature"],"signed");
 const invalid=routeHarness({clientIdentity:null});const response=await invalid.call(["lookup"],{method:"POST"});
 assert.equal(response.status,503);assert.equal(invalid.calls.length,0);
});


test("concurrent guest checkout responses retain both orders in either arrival order",async()=>{
 const ids=[UUID,"22222222-2222-4222-8222-222222222222"];
 const responses=await Promise.all(ids.map(id=>routeHarness({upstream:()=>Response.json({data:{id,guest_access_token:`token-${id}`}})}).call(["checkout"],{method:"POST"})));
 for(const ordered of [responses,[...responses].reverse()]){
  const cookieJar={};
  for(const response of ordered){for(const [name,value]of response.cookies.values)cookieJar[name]=value;assert.equal((await response.clone().json()).data.guest_access_token,undefined)}
  for(const id of ids){
   const harness=routeHarness({cookieJar,storedSession:{accessToken:"expired"},authError:new Error("expired")});
   await harness.call(["orders",id]);
   assert.equal(harness.calls[0].init.headers["X-Store-Access-Token"],`token-${id}`);
   await harness.call(["orders",id,"cancel"],{method:"POST",body:{idempotency_key:id}});
   assert.equal(JSON.parse(harness.calls[1].init.body).access_token,`token-${id}`);
  }
 }
});

test("a dedicated order cookie never grants access to another order",async()=>{
 const other="22222222-2222-4222-8222-222222222222";
 const created=await routeHarness({upstream:()=>Response.json({data:{id:UUID,guest_access_token:"secret"}})}).call(["checkout"],{method:"POST"});
 const [name,value]=created.cookies.values[0];
 const harness=routeHarness({cookieJar:{[name]:value,[name.replace(UUID,other)]:value},upstream:(_url,init)=>{
  assert.equal(init.headers["X-Store-Access-Token"],undefined);return new Response("{}",{status:404});
 }});
 assert.equal((await harness.call(["orders",other])).status,404);
});


test("voucher preview enforces exact route, query, Origin marker and Core session before fetching",async()=>{
 for(const [options,status] of [[{method:"GET"},404],[{method:"POST",query:"?locale=vi"},404],[{method:"POST",origin:false},403],[{method:"POST",marker:false},403]]){
  const harness=routeHarness({guestOrders:{[UUID]:"guest-secret"}});
  assert.equal((await harness.call(["quote"],options)).status,status);
  assert.equal(harness.calls.length,0);
 }
 const harness=routeHarness({storedSession:{accessToken:"owner-token"}}),body={locale:"vi",coupon_code:"STORE30",lines:[]};
 const result=await harness.call(["quote"],{method:"POST",body});
 assert.equal(result.status,200);assert.equal(harness.calls[0].url,"https://auth.test/api/v1/public/store-quotes");assert.equal(harness.calls[0].init.headers.Authorization,"Bearer owner-token");assert.deepEqual(JSON.parse(harness.calls[0].init.body),body);assert.equal(result.headers.get("Cache-Control"),"private, no-store");
});
test("voucher BFF preserves backend errors and maps transport failure without inventing business rejection",async()=>{
 const body={errors:[{code:"coupon_expired"}]};
 const rejected=routeHarness({storedSession:{accessToken:"owner-token"},upstream:()=>Response.json(body,{status:400})});const result=await rejected.call(["quote"],{method:"POST"});assert.equal(result.status,400);assert.deepEqual(await result.json(),body);
 for(const [reason,status,code] of [[Error("offline"),502,"upstream_unavailable"],[new DOMException("timeout","TimeoutError"),504,"upstream_timeout"]]){
  const failed=routeHarness({storedSession:{accessToken:"owner-token"},upstream:()=>{throw reason;}});const response=await failed.call(["quote"],{method:"POST"});assert.equal(response.status,status);assert.equal((await response.json()).error,code);
 }
});

test("quote and checkout preserve Backend stock conflicts for both guest and member",async()=>{
 for(const [route,upstreamPath,code] of [["quote","store-quotes","store_stock_changed"],["checkout","store-checkouts","store_requote_required"]]){
  for(const storedSession of [null,{accessToken:"owner-token"}]){
   const error={errors:[{code,context:{reason:"stock_changed",product_id:UUID,available_quantity:3_000_000_000}}]};
   const harness=routeHarness({storedSession,upstream:()=>Response.json(error,{status:409})});
   const body={locale:"vi",lines:[{product_id:UUID,quantity:7,use_quota:false}]};
   const response=await harness.call([route],{method:"POST",body});
   assert.equal(response.status,409);assert.deepEqual(await response.json(),error);
   assert.equal(response.headers.get("Cache-Control"),"private, no-store");
   assert.equal(harness.calls[0].url,`https://auth.test/api/v1/public/${upstreamPath}`);
   assert.deepEqual(JSON.parse(harness.calls[0].init.body),body);
  }
 }
});

test('calendar and shared quote forward optional buyer session, stay private and never downgrade expired sessions',async()=>{
 for(const [path,method,upstreamPath] of [[['delivery-dates'],'GET','store-delivery-dates'],[['quote'],'POST','store-quotes']]){
  for(const session of [null,{accessToken:'owner-token'}]){
   const h=routeHarness({storedSession:session});const response=await h.call(path,{method,body:{delivery_date:'2026-11-14',lines:[]}});
   assert.equal(response.status,200);assert.equal(response.headers.get('Cache-Control'),'private, no-store');assert.equal(h.calls[0].init.cache,'no-store');assert.equal(h.calls[0].url,`https://auth.test/api/v1/public/${upstreamPath}`);assert.equal(h.calls[0].init.headers.Authorization,session?'Bearer owner-token':undefined);
  }
  const expired=routeHarness({storedSession:{accessToken:'old'},authError:Error('expired')});assert.equal((await expired.call(path,{method})).status,401);assert.equal(expired.calls.length,0);
  const query=routeHarness();assert.equal((await query.call(path,{method,query:'?locale=vi'})).status,404);assert.equal(query.calls.length,0);
  assert.equal((await routeHarness().call([...path,'extra'],{method})).status,404);
 }
});
test('cancellation never accepts browser guest authority and refund requests are not forwarded',async()=>{
 const h=routeHarness({guestOrders:{[UUID]:'guest'}});
 await h.call(['orders',UUID,'cancel'],{method:'POST',body:{idempotency_key:UUID,access_token:'evil'}});
 assert.deepEqual(JSON.parse(h.calls[0].init.body),{idempotency_key:UUID,access_token:'guest'});
 assert.equal((await h.call(['orders',UUID,'request-refund'],{method:'POST',body:{idempotency_key:UUID,access_token:'evil'}})).status,404);
 assert.equal(h.calls.length,1);
});


test("cancellation payload reaches upstream unchanged apart from guest authority",async()=>{
 for(const guest of [true,false]){
  const h=routeHarness({guestOrders:guest?{[UUID]:"guest-secret"}:{},storedSession:guest?null:{accessToken:"owner-token"}});
  const body={idempotency_key:"33333333-3333-4333-8333-333333333333"};
  const response=await h.call(["orders",UUID,"cancel"],{method:"POST",body:{...body,access_token:"evil"}});
  assert.equal(response.status,200);assert.equal(h.calls.length,1);
  assert.deepEqual(JSON.parse(h.calls[0].init.body),guest?{...body,access_token:"guest-secret"}:body);
  assert.equal(h.calls[0].init.headers.Authorization,guest?undefined:"Bearer owner-token");
 }
});

test("Commerce v2 leaves quote and checkout numbers to Core and rejects combined versions",async()=>{
 const raw='{"lines":[{"sale_mode":"weight","quantity":535,"expected_available_quantity":9007199254740990.6}]}';
 for(const route of ["quote","checkout"]){
  const h=routeHarness({upstream:()=>Response.json({errors:[{code:"invalid_request"}]},{status:400})});
  const response=await h.call([route],{method:"POST",raw,version:"2"});
  assert.equal(response.status,400);
  assert.equal(h.calls[0].init.headers["X-NFV-Commerce-Contract"],"2");
  assert.equal(h.calls[0].init.body,raw);
  const invalid=await h.call([route],{method:"POST",raw,version:"2, 1"});
  assert.equal(invalid.status,400);
  assert.equal(h.calls.length,1);
 }
});


test("the sale configuration opt-in is forwarded only for the two guarded purchase targets",async()=>{
 const cases=[
  ["quote","/api/v1/public/store-quotes"],
  ["checkout","/api/v1/public/store-checkouts"],
 ];
 const raw='{  "lines":[{"expected_sale_configuration_fingerprint":"'+"a".repeat(64)+'"}]}';
 for(const [target,path] of cases){
  const h=routeHarness({storedSession:{accessToken:"owner-token"}});
  const result=await h.call([target],{method:"POST",version:"2",saleConfiguration:"1",raw});
  assert.equal(result.status,200);
  assert.equal(h.calls[0].url,"https://auth.test"+path);
  assert.equal(h.calls[0].init.headers["X-NFV-Commerce-Contract"],"2");
  assert.equal(h.calls[0].init.headers["X-NFV-Store-Sale-Configuration"],"1");
  assert.equal(h.calls[0].init.body,raw);
 }
 const removed=routeHarness({storedSession:{accessToken:"owner-token"}});
 assert.equal((await removed.call(["voucher-preview"],{method:"POST",version:"2",saleConfiguration:"1",raw})).status,404);
 assert.equal(removed.calls.length,0);
 for(const [path,version,saleConfiguration] of [[["quote"],undefined,"1"],[["quote"],"2","2"],[["lookup"],"2","1"],[["shipping-quote"],undefined,"1"]]){
  const h=routeHarness();
  assert.equal((await h.call(path,{method:"POST",version,saleConfiguration,raw})).status,400);
  assert.equal(h.calls.length,0);
 }
 const legacy=routeHarness({storedSession:{accessToken:"owner-token"}});
 await legacy.call(["checkout"],{method:"POST",version:"2",raw:"{}"});
 assert.equal(legacy.calls[0].init.headers["X-NFV-Store-Sale-Configuration"],undefined);
});

test("detail and Buy Again 401 responses never retire the shared cookie family",async()=>{
 const storedSession={sessionId:"session-A",accessToken:"owner-token"};
 const routes=[
  [["orders",UUID],"GET"],
  [["orders",UUID,"cancel"],"POST"],
  [["user-orders",UUID,"buy-again"],"GET"],
 ];
 for(const [path,method] of routes){
  const upstream=routeHarness({storedSession,upstream:()=>Response.json({errors:[{code:"invalid_token"}]},{status:401})});
  const response=await upstream.call(path,{method});
  assert.equal(response.status,401);
  assert.equal(upstream.calls[0].init.headers.Authorization,"Bearer owner-token");
  assert.deepEqual(upstream.clears,[]);

  const verification=routeHarness({storedSession,authError:Error("credential invalid")});
  const denied=await verification.call(path,{method});
  assert.equal(denied.status,401);
  assert.deepEqual(await denied.json(),{error:"session_expired"});
  assert.equal(verification.calls.length,0);
  assert.deepEqual(verification.clears,[]);
 }
});

test("Store order list retains session retirement on authenticated 401",async()=>{
 const h=routeHarness({storedSession:{accessToken:"owner-token"},upstream:()=>Response.json({errors:[{code:"invalid_token"}]},{status:401})});
 assert.equal((await h.call(["user-orders"])).status,401);
 assert.deepEqual(h.clears,[true]);
});

test("a return request passes through as multipart with the buyer's token",async()=>{
 const form=new FormData();form.set("reason","Dập");form.set("lines",'[{"line_id":"l1","quantity":300}]');
 const harness=routeHarness({storedSession:{sessionId:"s",accessToken:"token"}});
 const path=["user-orders",UUID,"return-request"];
 const request={method:"POST",version:"2",headers:{"content-length":"1000"},formData:async()=>form};
 assert.equal((await harness.call(path,{...request,origin:false})).status,403);
 assert.equal((await harness.call(path,{...request,binding:"other"})).status,409);
 assert.equal((await harness.call(path,request)).status,200);
 const [{url,init}]=harness.calls;
 assert.equal(url,`https://auth.test/api/v1/store-orders/${UUID}/return-request`);
 assert.equal(init.body,form);
 assert.equal(init.body.get("lines"),'[{"line_id":"l1","quantity":300}]');
 assert.equal(init.headers.Authorization,"Bearer token");
 assert.equal(init.headers["Content-Type"],undefined);
 assert.equal((await routeHarness().call(path,request)).status,401);
});

test("an oversized or unsized upload is refused before it is read",async()=>{
 const harness=routeHarness({storedSession:{sessionId:"s",accessToken:"token"}});
 let reads=0;
 for(const headers of [{"content-length":String(26*1024*1024)},{}]){
  const response=await harness.call(["user-orders",UUID,"return-request"],{method:"POST",version:"2",headers,formData:async()=>{reads+=1;return new FormData()}});
  assert.equal(response.status,413);
  assert.deepEqual(await response.json(),{error:"payload_too_large"});
 }
 assert.equal(reads,0);
 assert.equal(harness.calls.length,0);
});
