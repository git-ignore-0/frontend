import assert from "node:assert/strict";
import test from "node:test";
import {loadStoreService} from "./helpers/load-store-service.mjs";

const token="ad".repeat(32), id="11111111-1111-4111-8111-111111111111", time="2026-12-04T00:00:00Z";
const payment={
 status:"unconfirmed",bank_bin:"970422",bank_name:"Bank",account_number:"0123",account_name:"Customer",
 transfer_content:"SO1",qr_payload:{acqId:"970422",accountNo:"0123",accountName:"Customer",amount:10000,addInfo:"SO1"},
 received_at:null,refunded_at:null,refund_amount_vnd:null,refund_note:"",
};
const order={
 id,workflow_version:2,reference_code:"SO1",status:"payment_pending",payment_status:"unconfirmed",locale:"en",lines:[],
 shipping_address:{recipient_name:"An",phone_number:"0901234567",province_code:"66",ward_code:"1",address:"12 Street"},
 subtotal_vnd:0,shipping_fee_vnd:10000,shipping_discount_reason:null,total_vnd:10000,payment,expires_at:null,
 refund_status:null,transfer_reported_at:null,transfer_reported_by:null,approved_at:null,approved_by:null,
 payment_received_at:null,payment_received_by:null,refund_requested_at:null,refund_requested_by:null,refund_request_closed_at:null,
 refund_request_closed_by:null,refund_request_closed_reason:null,refunded_at:null,refunded_by:null,refund_amount_vnd:null,
 refund_note:"",cancelled_by:null,delivered_by:null,delivered_at:null,cancelled_at:null,cancellation_reason:null,
 reconciliation_note:"",server_time:time,placed_at:time,payment_method:"bank_transfer",created_by_admin:false,created_at:time,updated_at:time,
};

test("Share service sends the token only in the body of the two unbound Commerce v2 POSTs",async()=>{
 const calls=[];
 const abort=new AbortController();
 const service=loadStoreService(async(url,init)=>{
  calls.push({url,init});
  return Response.json({data:order});
 },{},{
  document:{get cookie(){assert.fail("Share must not consult the current page session")}},
 });
 const lookup=await service.lookupSharedStoreOrder(token,abort.signal);
 const report=await service.reportSharedStoreTransfer(token);
 assert.equal(lookup.id,id);
 assert.equal(lookup.payment.qrPayload.amount,10000);
 assert.equal(report.id,id);
 assert.equal(report.workflowVersion,2);
 assert.deepEqual(calls.map(call=>call.url),["/api/store-orders/share/lookup","/api/store-orders/share/report-transfer"]);
 for(const {init} of calls){
  assert.equal(init.method,"POST");
  assert.equal(init.cache,"no-store");
  assert.equal(init.credentials,"omit");
  assert.equal(init.redirect,"error");
  assert.equal(init.mode,"same-origin");
  assert.equal(init.referrer,"");
  assert.equal(init.referrerPolicy,"same-origin");
  assert.deepEqual(Object.fromEntries(init.headers),{
   "content-type":"application/json","x-nfv-commerce-contract":"2","x-nfv-public-request":"1",
  });
  assert.deepEqual(JSON.parse(init.body),{share_token:token});
 }
 assert.equal(calls[0].init.signal,abort.signal);
 assert.equal(calls[1].init.signal,undefined);
});

test("bad Share token formats never reach fetch",async()=>{
 let requests=0;
 const service=loadStoreService(async()=>{requests++;return Response.json({data:order})});
 for(const invalid of [null,token.toUpperCase(),token+"\n",token.slice(1)]){
  await assert.rejects(()=>service.lookupSharedStoreOrder(invalid),{code:"invalid_request"});
  await assert.rejects(()=>service.reportSharedStoreTransfer(invalid),{code:"invalid_request"});
 }
 assert.equal(requests,0);
});

test("Share lookup aborts a pending read without converting cancellation to a network error",async()=>{
 const abort=new AbortController();
 const service=loadStoreService(async(_url,{signal})=>new Promise((_,reject)=>{
  assert.equal(signal,abort.signal);
  signal.addEventListener("abort",()=>reject(signal.reason),{once:true});
 }));
 const read=service.lookupSharedStoreOrder(token,abort.signal);
 abort.abort();
 await assert.rejects(read,{name:"AbortError"});
});

test("both Share operations fail closed on invalid workflow and payment snapshots",async()=>{
 let payload;
 const service=loadStoreService(async()=>Response.json(payload));
 for(payload of [null,{data:{...order,workflow_version:3}},{data:{...order,payment:{...payment,qr_payload:{...payment.qr_payload,amount:1}}}}]){
  await assert.rejects(()=>service.lookupSharedStoreOrder(token),{code:"invalid_response",status:502});
  await assert.rejects(()=>service.reportSharedStoreTransfer(token),{code:"invalid_response",status:502});
 }
});

test("Share errors keep safe backend semantics and leave a verified account session active",async()=>{
 let status=401, payload={errors:[{code:"invalid_token",context:{private:token}}]};
 const sessionCalls=[];
 const service=loadStoreService(async()=>Response.json(payload,{status}),{
  "../auth/public-session-context.ts":{
   capturePageSession:()=>{sessionCalls.push("capture");return {binding:"member"}},
   isPageSessionCurrent:()=>true,retirePageSession:()=>sessionCalls.push("retire"),
   GUEST_SESSION_BINDING:"guest",PUBLIC_SESSION_HEADER:"X-NFV-Public-Session",
  },
 },{document:{}});
 await assert.rejects(()=>service.lookupSharedStoreOrder(token),{status:401,source:"backend",context:undefined});
 for(const [code,expectedStatus] of [
  ["store_order_not_found",404],["store_order_expired",409],["store_order_state_conflict",409],
  ["commerce_contract_upgrade_required",409],["permission_denied",403],["insufficient_scope",403],
 ]){
  status=expectedStatus;payload={errors:[{code,context:{private:token}}]};
  await assert.rejects(()=>service.reportSharedStoreTransfer(token),{code,status,source:"backend",context:undefined});
 }
 status=404;payload={error:"not_found"};
 await assert.rejects(()=>service.lookupSharedStoreOrder(token),{code:"not_found",status,source:"bff"});
 status=403;payload={error:"invalid_origin"};
 await assert.rejects(()=>service.lookupSharedStoreOrder(token),{code:"invalid_origin",status,source:"bff"});
 status=500;payload={errors:[{code:token,context:{private:token}}]};
 await assert.rejects(()=>service.lookupSharedStoreOrder(token),{code:"request_failed",status,context:undefined});
 assert.deepEqual(sessionCalls,[]);
});

test("Share rate limits expose only valid Retry-After delays and leave other requests unchanged",async()=>{
 const now=Date.parse("Sun, 06 Dec 2026 08:49:00 GMT");
 class FixedDate extends Date{static now(){return now}}
 let retryAfter;
 const calls=[];
 const service=loadStoreService(async(url,init)=>{
  calls.push({url,init});
  return Response.json({detail:"Request was throttled."},{status:429,headers:retryAfter===null?{}:{"Retry-After":retryAfter}});
 },{},{Date:FixedDate});
 for(const [header,delay] of [
  ["0",0],["27",27000],["Sun, 06 Dec 2026 08:49:37 GMT",37000],
  ["Sunday, 06-Dec-26 08:49:37 GMT",37000],["Sun Dec  6 08:49:37 2026",37000],
  ["Sun, 06 Dec 2026 08:48:46 GMT",0],["1.5",undefined],["30, 60",undefined],
  ["Sun, 31 Dec 2026 08:49:37 GMT",undefined],["2026-12-07",undefined],["-1",undefined],[null,undefined],
 ]){
  retryAfter=header;
  await assert.rejects(()=>service.lookupSharedStoreOrder(token),{status:429,retryAfterMs:delay});
 }
 retryAfter="37";
 await assert.rejects(()=>service.reportSharedStoreTransfer(token),{status:429,retryAfterMs:37000});
 await assert.rejects(()=>service.lookupStoreOrder("SO1","0901234567"),error=>error.status===429&&error.retryAfterMs===undefined);
 assert.equal(calls.at(-1).init.credentials,"same-origin");
 assert.equal(calls.at(-1).init.redirect,undefined);
 assert.equal(calls.at(-1).init.mode,undefined);
 assert.equal(calls.at(-1).init.referrerPolicy,undefined);
});
