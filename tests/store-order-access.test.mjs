import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";
import {unitProductV2} from "./helpers/load-store-module.mjs";

const ts=createRequire(import.meta.url)("typescript");
const src=new URL("../src/",import.meta.url);
const orderId="11111111-1111-4111-8111-111111111111";
const otherOrderId="22222222-2222-4222-8222-222222222222";
const binding="a1111111-1111-4111-8111-111111111111";
const owner={mode:"owner",orderId};
const lookup={mode:"lookup",orderId,entryId:1};
const unauthorized=()=>Response.json({error:"unauthorized"},{status:401});
const authenticated=(sessionBinding=binding)=>({status:"authenticated",session:{authenticated:true,subject:"owner",binding:sessionBinding},lastConfirmedSubject:"owner",error:""});
const guest={status:"guest",session:null,lastConfirmedSubject:null,error:""};
const time="2026-12-04T00:00:00Z";
const productId="33333333-3333-4333-8333-333333333333";
const sourceKey="nfv_store_buy_again_v1";
const prepared=(locale="vi",available=true)=>Response.json({data:{order_id:orderId,lines:[{
 product_id:productId,quantity:2,name:"Rau",sale_mode:"unit",reason:available?null:"unavailable",
 product:available?unitProductV2({
  id:productId,slug:"rau",sku:"RAU",name:"Rau",alternate_name:null,short_description:"",description:"",
  retail_price_vnd:40000,available_quantity:10,unit_size:"1.000",unit_label:"kg",
  category:{id:otherOrderId,slug:"rau",name:"Rau"},primary_image:null,csa_quota_group:null,suppliers:[],
  requested_locale:locale,content_locale:locale,available_locales:[locale],is_fallback:false,
 }):null,
}]}});
const orderPayload=id=>({
 id,workflow_version:2,reference_code:"SO1",status:"pending_delivery",payment_status:"not_required",locale:"en",
 lines:[],shipping_address:{recipient_name:"An",phone_number:"0901234567",province_code:"66",ward_code:"1",address:"12 Street"},
 subtotal_vnd:0,shipping_fee_vnd:0,shipping_discount_reason:null,total_vnd:0,payment:null,expires_at:null,
 refund_status:null,transfer_reported_at:null,transfer_reported_by:null,approved_at:null,approved_by:null,
 payment_received_at:null,payment_received_by:null,refund_requested_at:null,refund_requested_by:null,
 refund_request_closed_at:null,refund_request_closed_by:null,refund_request_closed_reason:null,
 refunded_at:null,refunded_by:null,refund_amount_vnd:null,refund_note:"",cancelled_by:null,delivered_by:null,
 delivered_at:null,cancelled_at:null,cancellation_reason:null,reconciliation_note:"",server_time:time,placed_at:time,payment_method:"bank_transfer",created_by_admin:false,created_at:time,updated_at:time,
});

function runtime(initialAuth=authenticated()){
 let auth=initialAuth,cursor=0,layout=[],scheduled=false,refreshes=0,expires=0;
 const hooks=[],requests=[],navigation=[],storage=new Map(),modules=new Map(),document={cookie:""};
 const window={sessionStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)}};
 const depsChanged=(previous,next)=>!previous||previous.length!==next.length||next.some((value,i)=>!Object.is(previous[i],value));
 const react={
  useState(initial){
   const slot=hooks[cursor++]??{value:typeof initial==="function"?initial():initial};
   hooks[cursor-1]=slot;
   return [slot.value,value=>{if(!Object.is(slot.value,value)){slot.value=value;scheduled=true;}}];
  },
  useRef(current){return hooks[cursor++]??={current};},
  useCallback(callback,deps){
   const i=cursor++,previous=hooks[i];
   if(depsChanged(previous?.deps,deps))hooks[i]={deps,callback};
   return hooks[i].callback;
  },
  useLayoutEffect(effect,deps){
   const i=cursor++,previous=hooks[i];
   if(depsChanged(previous?.deps,deps))layout.push(()=>{previous?.cleanup?.();hooks[i]={deps,cleanup:effect()};});
  },
 };
 const refresh=async()=>{refreshes++;};
 const expire=()=>{expires++;};
 const load=url=>{
  const file=new URL(url.href.endsWith(".ts")?url.href:`${url.href}.ts`);
  if(modules.has(file.href))return modules.get(file.href);
  const exports={};
  modules.set(file.href,exports);
  const {outputText}=ts.transpileModule(readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  vm.runInNewContext(outputText,{exports,document,window,DOMException,Headers,URL,URLSearchParams,crypto,fetch:(path,init)=>new Promise(resolve=>requests.push({path,init,resolve})),require(name){
   if(name==="react")return react;
   if(name==="@/auth/AuthProvider")return {useAuth:()=>auth};
   if(name==="@/state/NFVContext")return {useNFV:()=>({ui:{page:"order-detail",productId:orderId,locale:"en"}})};
   if(name==="next/navigation")return {useRouter:()=>({push:href=>navigation.push(href)})};
   if(name==="@/config/site-brand")return {SITE_ORIGIN:"https://naturalfarmingvietnam.com"};
   return load(name.startsWith("@/")?new URL(name.slice(2),src):new URL(name,file));
  }});
  return exports;
 };
 const accessModule=()=>load(new URL("store/store-order-access.ts",src));
 const {AccountApiError,publicJson}=load(new URL("account/account-api.ts",src));
 const page=load(new URL("auth/public-session-context.ts",src));
 const setAuth=next=>{auth={...next,refresh,expire};};
 setAuth(initialAuth);
 const render=hook=>{
  let result;
  do{cursor=0;layout=[];scheduled=false;result=hook();}while(scheduled);
  for(const effect of layout)effect();
  return result;
 };
 return {setAuth,requests,navigation,storage,AccountApiError,isOrderAccessLost:reason=>accessModule().isOrderAccessLost(reason),publicJson,page,document,refreshes:()=>refreshes,expires:()=>expires,
  render:access=>render(()=>accessModule().useOrderAccess(access)),
  renderBuyAgain:(identity,{locale="en",active=true}={})=>render(()=>load(new URL("store/use-buy-again.ts",src)).useBuyAgain(locale,active,identity)),
  verifyBinding(value){
   if(value!=="guest")document.cookie=`${page.PUBLIC_SESSION_MARKER}=${value}`;
   assert.equal(page.verifyPageSession(value,page.browserSessionEpoch()),true);
  },
 };
}

test("owner capabilities preserve guest order operations and authenticated account actions",()=>{
 const h=runtime(guest),first=h.render(owner);
 assert.equal(first.verification,"ready");
 assert.deepEqual({...first.capabilities},{viewPayment:true,report:true,cancel:true,cancelRefund:true,requestRefund:true,buyAgain:false,manageCsa:false});
 h.setAuth(authenticated());
 const member=h.render(owner);
 assert.equal(member.capabilities.buyAgain,true);
 assert.equal(member.capabilities.manageCsa,true);
 assert.notEqual(member.identity,first.identity);
});

test("same-owner verification keeps the intent identity and detects replacement bindings",async()=>{
 const h=runtime(),ready=h.render(owner);
 h.setAuth({status:"checking",session:null,lastConfirmedSubject:"owner",error:""});
 const checking=h.render(owner);
 assert.equal(checking.verification,"checking");
 assert.equal(checking.identity,ready.identity);
 assert.equal(checking.read,ready.read);
 assert.equal(checking.mutate,ready.mutate);
 h.setAuth({status:"error",session:null,lastConfirmedSubject:"owner",error:"offline"});
 const error=h.render(owner);
 assert.equal(error.verification,"error");
 assert.equal(error.identity,ready.identity);
 assert.equal(error.verificationError,"offline");
 await error.refreshVerification();
 assert.equal(h.refreshes(),1);
 h.setAuth(authenticated());
 const recovered=h.render(owner);
 assert.equal(recovered.identity,ready.identity);
 assert.notEqual(recovered.revision,ready.revision);
 h.setAuth(authenticated("another-binding"));
 assert.notEqual(h.render(owner).identity,ready.identity);
 h.setAuth({status:"expired",session:null,lastConfirmedSubject:null,error:"expired"});
 assert.equal(h.render(owner).verification,"error");
});

test("lookup stays read-only through auth errors and passes cancellation to its unbound read",async()=>{
 const h=runtime();h.verifyBinding(binding);
 const first=h.render(lookup);
 h.setAuth({status:"error",session:null,lastConfirmedSubject:"owner",error:"offline"});
 const current=h.render(lookup);
 assert.equal(current.verification,"ready");
 assert.equal(current.identity,first.identity);
 assert.equal(current.revision,first.revision);
 assert.equal(current.read,first.read);
 assert.equal(current.mutate,undefined);
 assert.deepEqual({...current.capabilities},{viewPayment:false,report:false,cancel:false,cancelRefund:false,requestRefund:false,buyAgain:false,manageCsa:false});
 assert.notEqual(h.render({...lookup,entryId:2}).identity,current.identity);
 const controller=new AbortController(),pending=current.read(controller.signal,()=>true);
 assert.equal(h.requests[0].path,"/api/store-orders/lookup/current");
 assert.equal(h.requests[0].init.signal,controller.signal);
 assert.equal(h.requests[0].init.headers.has("X-NFV-Public-Session"),false);
 h.requests[0].resolve(unauthorized());
 await assert.rejects(pending,{status:401});
 assert.equal(h.expires(),0);
 assert.equal(h.page.isPageSessionCurrent(h.page.capturePageSession()),true);
});

test("lookup cookie replacement rejects a parsed snapshot for a different order",async()=>{
 const h=runtime(),access=h.render(lookup),signal=new AbortController().signal;
 const matching=access.read(signal,()=>true);
 h.requests[0].resolve(Response.json({data:orderPayload(orderId)}));
 assert.equal((await matching).id,orderId);
 const replaced=access.read(signal,()=>true);
 h.requests[1].resolve(Response.json({data:orderPayload(otherOrderId)}));
 await assert.rejects(replaced,reason=>reason.code==="lookup_session_changed"&&h.isOrderAccessLost(reason));
});

test("owner mutations preserve their payloads and retire only the current session on unauthorized",async()=>{
 const h=runtime();h.verifyBinding(binding);
 const access=h.render(owner),key="intent-1";
 for(const [action,path,body] of [
  ["report","report-transfer",{}],
  ["cancel","cancel",{idempotency_key:key,request_refund:false}],
  ["cancelRefund","cancel",{idempotency_key:key,request_refund:true}],
  ["requestRefund","request-refund",{idempotency_key:key}],
 ]){
  let current=true;
  const promise=access.mutate(action,key,()=>current),request=h.requests.at(-1);
  assert.equal(request.path,`/api/store-orders/orders/${orderId}/${path}`);
  assert.equal(request.init.method,"POST");
  assert.deepEqual(JSON.parse(request.init.body),body);
  assert.equal(request.init.headers.get("X-NFV-Public-Session"),binding);
  assert.equal(request.init.signal,undefined);
  current=false;
  request.resolve(unauthorized());
  await assert.rejects(promise,{status:401});
  assert.equal(h.expires(),0);
  assert.equal(h.page.isPageSessionCurrent(h.page.capturePageSession()),true);
 }
 const promise=access.mutate("report",key,()=>true);
 h.requests.at(-1).resolve(unauthorized());
 await assert.rejects(promise,{status:401});
 assert.equal(h.expires(),1);
 assert.equal(h.page.isPageSessionCurrent(h.page.capturePageSession()),false);
});

test("an obsolete owner read cannot retire the current page on a late unauthorized response",async()=>{
 const h=runtime();h.verifyBinding(binding);
 const controller=new AbortController(),pending=h.render(owner).read(controller.signal,()=>true);
 assert.equal(h.requests[0].init.signal,controller.signal);
 controller.abort();
 h.requests[0].resolve(unauthorized());
 await assert.rejects(pending,{name:"AbortError"});
 assert.equal(h.expires(),0);
 assert.equal(h.page.isPageSessionCurrent(h.page.capturePageSession()),true);
});

test("an obsolete request still detects an actual page session replacement",async()=>{
 const h=runtime();h.verifyBinding(binding);
 const pending=h.render(owner).read(new AbortController().signal,()=>false);
 h.document.cookie=`${h.page.PUBLIC_SESSION_MARKER}=${otherOrderId}`;
 h.requests[0].resolve(unauthorized());
 await assert.rejects(pending,{code:"session_changed"});
 assert.equal(h.page.isPageSessionCurrent(h.page.capturePageSession()),false);
});

test("bound API response preserves a current session after operation retirement",async()=>{
 const h=runtime();h.verifyBinding(binding);
 let current=true;
 const pending=h.publicJson("/api/store-orders/orders/example",undefined,true,()=>current);
 current=false;
 h.requests[0].resolve(unauthorized());
 await assert.rejects(pending,{status:401});
 assert.equal(h.page.isPageSessionCurrent(h.page.capturePageSession()),true);
});

for(const change of ["order access","credential binding"]){
 test(`an obsolete Buy Again response cannot retire the session after ${change} changes`,async()=>{
  const h=runtime();h.verifyBinding(binding);
  const started=h.renderBuyAgain("original").start(orderId);
  assert.equal(h.requests[0].path,`/api/store-orders/user-orders/${orderId}/buy-again?locale=en`);
  if(change==="credential binding")h.setAuth(authenticated("another-binding"));
  const currentIdentity=change==="order access"?"replacement":"original";
  assert.equal(h.renderBuyAgain(currentIdentity).busy,null);
  h.requests[0].resolve(unauthorized());
  await started;
  assert.equal(h.renderBuyAgain(currentIdentity).error,"");
  assert.equal(h.expires(),0);
  assert.equal(h.page.isPageSessionCurrent(h.page.capturePageSession()),true);
 });
}

const buyAgainView=(h,identity=orderId,options)=>h.renderBuyAgain(identity,{locale:"vi",...options});
function assertBuyAgainIdle({busy,error,chooseAgain}){
 assert.deepEqual({busy,error,chooseAgain},{busy:null,error:"",chooseAgain:false});
}

for(const [transition,leave,lateResponse] of [
 ["same-credential verification",h=>{
  h.setAuth({status:"checking",session:null,lastConfirmedSubject:"owner",error:""});
  const checking=buyAgainView(h);
  h.setAuth(authenticated());
  return checking;
 },unauthorized],
 ["inactive order actions",h=>buyAgainView(h,orderId,{active:false}),prepared],
 ["another order",h=>buyAgainView(h,otherOrderId),prepared],
 ["another locale",h=>buyAgainView(h,orderId,{locale:"en"}),unauthorized],
]){
 test(`Buy Again pending before ${transition} stays retired after returning`,async()=>{
  const h=runtime();h.verifyBinding(binding);
  const old=buyAgainView(h).start(orderId);
  assert.equal(buyAgainView(h).busy,orderId);
  assertBuyAgainIdle(leave(h));
  const restored=buyAgainView(h);
  assertBuyAgainIdle(restored);

  const current=restored.start(orderId);
  const duplicate=restored.start(orderId);
  assert.equal(h.requests.length,2,"duplicate clicks must be blocked before the next render");
  await duplicate;
  h.requests[0].resolve(lateResponse());
  await old;
  assert.equal(buyAgainView(h).busy,orderId);
  assert.equal(buyAgainView(h).error,"");
  assert.equal(buyAgainView(h).chooseAgain,false);
  const lateDuplicate=buyAgainView(h).start(orderId);
  assert.equal(h.requests.length,2,"old finally must leave the new operation locked");
  await lateDuplicate;
  assert.equal(h.storage.size,0);
  assert.deepEqual(h.navigation,[]);
  assert.equal(h.expires(),0);
  assert.equal(h.page.isPageSessionCurrent(h.page.capturePageSession()),true);

  h.requests[1].resolve(prepared());
  await current;
  assertBuyAgainIdle(buyAgainView(h));
  assert.equal(JSON.parse(h.storage.get(sourceKey)).orderId,orderId);
  assert.deepEqual(h.navigation,["/store/checkout/vi?source=buy-again"]);
 });

 test(`Buy Again error and product selection stay cleared after ${transition}`,async()=>{
  const h=runtime();h.verifyBinding(binding);
  const operation=buyAgainView(h).start(orderId);
  h.requests[0].resolve(prepared("vi",false));
  await operation;
  const unavailable=buyAgainView(h);
  assert.match(unavailable.error,/Rau không còn được bán/);
  assert.equal(unavailable.chooseAgain,true);
  assertBuyAgainIdle(leave(h));
  assertBuyAgainIdle(buyAgainView(h));
 });
}

test("a retired Buy Again view blocks prepare before dispatch",async()=>{
 const h=runtime();h.verifyBinding(binding);
 const operation=buyAgainView(h).start(orderId,()=>false);
 assert.equal(h.requests.length,0);
 await operation;
 assertBuyAgainIdle(buyAgainView(h));
});

for(const [result,response] of [["success",prepared],["unauthorized",unauthorized]]){
 test(`live view retirement discards Buy Again ${result} before React renders again`,async()=>{
  const h=runtime();h.verifyBinding(binding);
  let current=true;
  const operation=buyAgainView(h).start(orderId,()=>current);
  assert.equal(buyAgainView(h).busy,orderId);
  current=false;
  h.requests[0].resolve(response());
  await operation;
  assertBuyAgainIdle(buyAgainView(h));
  assert.equal(h.storage.size,0);
  assert.deepEqual(h.navigation,[]);
  assert.equal(h.expires(),0);
  assert.equal(h.page.isPageSessionCurrent(h.page.capturePageSession()),true);
 });
}

test("a current Buy Again unauthorized response expires the bound page session",async()=>{
 const h=runtime();h.verifyBinding(binding);
 const operation=buyAgainView(h).start(orderId,()=>true);
 h.requests[0].resolve(unauthorized());
 await operation;
 assert.equal(h.expires(),1);
 assert.equal(h.page.isPageSessionCurrent(h.page.capturePageSession()),false);
 assert.equal(h.storage.size,0);
 assert.deepEqual(h.navigation,[]);
});

test("access loss requires authorization or a semantic order denial",()=>{
 const h=runtime();
 for(const [code,status,want] of [
  ["unauthorized",401,true],["store_order_not_found",404,true],["lookup_session_changed",404,true],
  ["session_changed",0,true],["insufficient_scope",403,true],["not_found",404,false],
  ["request_failed",404,false],["request_failed",403,false],["csrf_failed",403,false],
  ["invalid_origin",403,false],["rate_limited",429,false],["network_error",0,false],
 ]){
  assert.equal(h.isOrderAccessLost(new h.AccountApiError(code,status)),want,code);
 }
});

test("Share is unbound to auth and only dispatches the two Share operations",async()=>{
 const h=runtime();h.verifyBinding(binding);
 const token="a".repeat(64),access={mode:"share",entryId:1,token,isCurrent:()=>true};
 const first=h.render(access);
 const denied=["cancel","cancelRefund","requestRefund"];
 for(const auth of [guest,{status:"checking"},{status:"error"},{status:"expired"},{...authenticated(),session:{subject:"OTHER",binding:"other"}},authenticated()]){
  h.setAuth(auth);
  const adapter=h.render(access);
  assert.equal(adapter.verification,"ready");
  assert.equal(adapter.orderId,null);
  assert.equal(adapter.identity,first.identity);
  assert.equal(adapter.revision,first.revision);
  assert.equal(adapter.read,first.read);
  assert.equal(adapter.mutate,first.mutate);
  assert.ok(!adapter.identity.includes(token));
  assert.deepEqual({...adapter.capabilities},{viewPayment:true,report:true,cancel:false,cancelRefund:false,requestRefund:false,buyAgain:false,manageCsa:false});
  for(const action of denied)await assert.rejects(adapter.mutate(action,"never",()=>true));
 }
 assert.equal(h.requests.length,0);
 const signal=new AbortController().signal;
 const read=first.read(signal,()=>true);
 assert.equal(h.requests[0].init.signal,signal);
 h.requests[0].resolve(Response.json({data:orderPayload(orderId)}));
 assert.equal((await read).id,orderId);
 const report=first.mutate("report","never-forward",()=>true);
 h.requests[1].resolve(unauthorized());
 await assert.rejects(report,{status:401});
 for(const [index,action] of ["lookup","report-transfer"].entries()){
  const {path,init}=h.requests[index];
  assert.equal(path,`/api/store-orders/share/${action}`);
  assert.equal(init.credentials,"omit");
  assert.equal(init.headers.has("X-NFV-Public-Session"),false);
  assert.deepEqual(JSON.parse(init.body),{share_token:token});
 }
 assert.equal(h.expires(),0);
 assert.equal(h.refreshes(),0);
 assert.notEqual(h.render({...access,entryId:2}).identity,first.identity);
});
