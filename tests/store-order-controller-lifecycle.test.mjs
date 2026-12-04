import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";
import {loadStoreModule} from "./helpers/load-store-module.mjs";

const ts=createRequire(import.meta.url)("typescript");
const src=new URL("../src/store/",import.meta.url);
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function deferred(){
 let resolve,reject;
 const promise=new Promise((done,fail)=>{resolve=done;reject=fail});
 return {promise,resolve,reject};
}
class AccountApiError extends Error{
 constructor(code,status,retryAfterMs){super(code);this.code=code;this.status=status;this.retryAfterMs=retryAfterMs}
}
const upgrade=()=>new AccountApiError("commerce_contract_upgrade_required",409);

const payment={
 bankBin:"970436",bankName:"Bank",accountNumber:"123",accountName:"NFV",transferContent:"A",
 qrPayload:{acqId:"970436",accountNo:"123",accountName:"NFV",amount:10000,addInfo:"A"},
};
const retail={
 id:"A",workflowVersion:2,status:"payment_pending",totalVnd:10000,payment,
 approvedAt:"2026-12-04T16:59:55Z",serverTime:"2026-12-04T16:59:55Z",expiresAt:"2026-12-04T17:00:00Z",
};
const csa={
 ...retail,csa:{round:{id:"round",status:"closed",deliveryDate:"2026-12-05"},
 selection:{id:"selection",state:"reselecting",reopenUntil:"2026-12-04T17:00:15Z"}},
};
const capabilities={viewPayment:true,report:true,cancel:true,cancelRefund:true,requestRefund:true,buyAgain:true,manageCsa:true};

function harness(initialOrder=retail,options={}){
 let elapsed=0,id=0;
 const timers=new Map(),reads=[],writes=[],modules=new Map();
 const window={
  setTimeout(run,delay){const key=++id;timers.set(key,{run,at:elapsed+delay});return key},
  clearTimeout(key){timers.delete(key)},
 };
 function load(name){
  if(modules.has(name))return modules.get(name);
  const file=new URL(name+".ts",src),exports={};
  const {outputText}=ts.transpileModule(readFileSync(file,"utf8"),{
   compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  });
  vm.runInNewContext(outputText,{
   exports,performance:{now:()=>elapsed},window,AbortController,crypto,queueMicrotask,
   require(path){
    if(path==="@/account/account-api")return {AccountApiError};
    if(path==="./store-order-access")return {isOrderAccessLost:reason=>reason instanceof AccountApiError&&["store_order_not_found","share_order_changed"].includes(reason.code)};
    if(path==="./store-order-deadline")return load("store-order-deadline");
    return loadStoreModule(new URL(path,file));
   },
  });
  modules.set(name,exports);
  return exports;
 }
 const access={
  identity:"owner:A",revision:"one",verification:"ready",orderId:"A",mode:"owner",capabilities,
  read(signal){
   const request={...deferred(),signal};
   reads.push(request);
   return request.promise;
  },
  mutate(action,key){
   const request={...deferred(),action,key};
   writes.push(request);
   return request.promise;
  },
  ...options,
 };
 const controller=new (load("order-detail-controller").OrderDetailController)(access,initialOrder);
 let disconnect;
 return {
  controller,access,reads,writes,timers,
  connect(connection=access){disconnect?.();disconnect=controller.connect(connection);return disconnect},
  disconnect(){disconnect?.();disconnect=undefined},
  now(value){elapsed=value;for(const [key,timer] of [...timers]){
   if(timer.at<=elapsed&&timers.delete(key))timer.run();
  }},
  state:()=>controller.getSnapshot(),
 };
}

for(const [kind,snapshot] of [["payment",retail],["CSA",csa]]){
 test(`same-access verification retains the ${kind} boundary across a delayed response`,async()=>{
  const h=harness(snapshot);h.connect();await tick();
  h.now(2000);
  h.connect({...h.access,revision:null,verification:"checking"});
  assert.equal(h.state().resource.snapshot,null);
  assert.equal(h.timers.size,0);
  h.connect({...h.access,revision:"two"});
  await tick();assert.equal(h.reads.length,1);
  h.now(6000);
  h.reads[0].resolve(snapshot);
  await tick();
  assert.equal(h.state().timing.expired,kind==="payment");
  assert.equal(h.state().timing.canReselect,false);
  if(kind==="payment"){
   assert.equal(h.state().resource.snapshot.deadline.at,5000);
   assert.equal(h.reads.length,2);
   h.reads[1].resolve(snapshot);await tick();
   assert.equal(h.state().resource.status,"ready");
   assert.equal(await h.controller.submit(h.state().scope,"report"),false);
  }
  h.now(15000);await tick();
  assert.equal(h.reads.length,kind==="payment"?2:1);
  h.disconnect();
 });
}

test("an already reconciled payment deadline stays expired across same-credential re-verification",async()=>{
 const h=harness();h.connect();await tick();h.now(5000);
 h.reads[0].resolve({...retail,serverTime:retail.expiresAt});await tick();
 assert.equal(h.state().timing.expired,true);
 h.connect({...h.access,revision:"two"});await tick();
 h.now(6000);h.reads[1].resolve(retail);await tick();
 assert.equal(h.state().timing.expired,true);
 assert.equal(h.reads.length,2);
 h.disconnect();
});

test("an authoritative CSA delivery change can establish a new reselection deadline",async()=>{
 const h=harness(csa);h.connect();await tick();
 h.now(5000);assert.equal(h.state().timing.canReselect,false);
 h.connect({...h.access,revision:"two"});await tick();
 h.reads[0].resolve({...csa,csa:{...csa.csa,round:{...csa.csa.round,deliveryDate:"2026-12-06"}}});
 await tick();
 assert.equal(h.state().timing.canReselect,true);
 assert.equal(h.state().resource.snapshot.reselection.at,25000);
 h.now(25000);assert.equal(h.state().timing.canReselect,false);
 assert.equal(h.reads.length,1);
 h.disconnect();
});

test("a same-key refresh started after the retained deadline reconciles without a redundant GET",async()=>{
 const h=harness();h.connect();await tick();
 h.now(1000);
 h.connect({...h.access,revision:null,verification:"checking"});
 h.now(6000);
 h.connect({...h.access,revision:"two"});await tick();
 h.reads[0].resolve(retail);await tick();
 assert.equal(h.state().timing.expired,true);
 assert.equal(h.reads.length,1);
 h.disconnect();
});

for(const change of ["deadline","order","credential"]){
 test(`a new authoritative ${change} has a fresh payment boundary`,async()=>{
  const h=harness();h.connect();await tick();
  h.now(2000);
  const next={
   ...retail,
   id:change==="order"?"B":"A",
   expiresAt:change==="deadline"?"2026-12-04T17:00:10Z":retail.expiresAt,
  };
  h.connect({...h.access,revision:"two",orderId:next.id,identity:change==="deadline"?"owner:A":`new:${next.id}`});
  await tick();h.now(6000);h.reads[0].resolve(next);await tick();
  assert.equal(h.state().resource.snapshot.deadline.at,change==="deadline"?21000:11000);
  assert.equal(h.state().timing.expired,false);
  assert.equal(h.reads.length,1);
  h.disconnect();
 });
}

const cancelOrder={...retail,status:"payment_review"};

for(const [action,snapshot] of [["report",retail],["cancelRefund",cancelOrder]]){
 test(`read upgrade preserves an unknown ${action} without replaying or reopening on reconnection`,async()=>{
  const h=harness(snapshot);h.connect();await tick();
  const pending=h.controller.submit(h.state().scope,action);
  const {key}=h.writes[0];
  h.writes[0].reject(new AccountApiError("request_timeout",408));await pending;

  const background=h.controller.refresh(h.state().scope);
  h.reads[0].reject(upgrade());await background;
  assert.equal(h.state().resource.status,"upgrade");
  assert.equal(h.state().resource.snapshot,null);
  assert.equal(h.state().mutation.status,"uncertain");
  assert.equal(h.state().mutation.intent.action,action);
  assert.equal(h.state().mutation.intent.key,key);

  h.connect({...h.access,revision:null,verification:"checking"});
  h.connect({...h.access,revision:"two"});await tick();
  assert.equal(h.state().resource.status,"upgrade");
  assert.equal(h.state().resource.snapshot,null);
  assert.equal(h.state().mutation.intent.key,key);
  await h.controller.retry(h.state().scope);
  assert.equal(await h.controller.submit(h.state().scope,action),false);
  assert.equal(h.reads.length,1);
  assert.equal(h.writes.length,1);

  h.connect({...h.access,identity:"owner:B",orderId:"B"});await tick();
  h.reads[1].resolve({...snapshot,id:"B"});await tick();
  assert.equal(h.state().resource.status,"ready");
  assert.equal(h.state().resource.snapshot.order.id,"B");
  assert.equal(h.state().mutation.status,"idle");
  h.disconnect();
 });
}

test("upgrade responding to a retry keeps the exact existing key and ignores a buffered read",async()=>{
 const h=harness(cancelOrder);h.connect();await tick();
 const first=h.controller.submit(h.state().scope,"cancelRefund");
 h.writes[0].reject(Error("offline"));await first;
 const background=h.controller.refresh(h.state().scope);
 const old=h.reads[0];
 const replay=h.controller.submit(h.state().scope,"cancelRefund");
 assert.equal(old.signal.aborted,true);
 assert.equal(h.writes[1].key,h.writes[0].key);
 h.writes[1].reject(upgrade());await replay;
 old.resolve(cancelOrder);await background;
 assert.equal(h.state().resource.status,"upgrade");
 assert.equal(h.state().resource.snapshot,null);
 assert.equal(h.state().mutation.status,"uncertain");
 assert.equal(h.state().mutation.intent.key,h.writes[0].key);
 h.connect({...h.access,revision:"second"});await tick();
 assert.equal(h.state().resource.status,"upgrade");
 assert.equal(h.reads.length,1);
 assert.equal(h.writes.length,2);
 h.disconnect();
});

test("upgrade rejecting a first dispatch stays definitive",async()=>{
 const h=harness(cancelOrder);h.connect();await tick();
 const first=h.controller.submit(h.state().scope,"cancelRefund");
 h.writes[0].reject(upgrade());await first;
 assert.equal(h.state().resource.status,"upgrade");
 assert.equal(h.state().mutation.status,"idle");
 assert.equal(h.writes.length,1);
 h.disconnect();
});

for(const background of [true,false]){
 test(`same-scope reconnect restarts an aborted ${background?"background":"blocking"} refresh once`,async()=>{
  const h=harness();const staleCleanup=h.connect();await tick();
  const first=background?h.controller.refresh(h.state().scope):h.controller.retry(h.state().scope);
  const old=h.reads[0];
  assert.equal(h.state().resource.status,"refreshing");
  h.connect();await tick();
  assert.equal(old.signal.aborted,true);
  assert.equal(h.reads.length,2);
  assert.equal(h.state().resource.blocking,!background);
  staleCleanup();assert.equal(h.reads[1].signal.aborted,false);
  old.reject(Error("late failure"));await first;
  h.reads[1].resolve(retail);await tick();
  assert.equal(h.state().resource.status,"ready");
  assert.equal(h.timers.size,1);
  h.disconnect();assert.equal(h.timers.size,0);
 });

 test(`only the final same-scope connection restarts an interrupted ${background?"background":"blocking"} refresh`,async()=>{
  const h=harness(),connections=[];
  const accessFor=label=>({...h.access,read(signal){
   connections.push(label);
   return h.access.read(signal);
  }});
  const oldCleanup=h.connect(accessFor("old"));await tick();
  const first=background?h.controller.refresh(h.state().scope):h.controller.retry(h.state().scope);
  const old=h.reads[0];
  assert.equal(h.state().resource.status,"refreshing");
  const obsoleteCleanup=h.connect(accessFor("obsolete"));
  assert.equal(old.signal.aborted,true);
  assert.equal(h.state().resource.status,background?"ready":"error");
  h.disconnect();
  h.connect(accessFor("last"));
  assert.deepEqual(connections,["old"]);
  await tick();
  assert.deepEqual(connections,["old","last"]);
  assert.equal(h.state().resource.status,"refreshing");
  assert.equal(h.state().resource.blocking,!background);
  oldCleanup();obsoleteCleanup();
  assert.equal(h.reads[1].signal.aborted,false);
  h.reads[1].resolve({...retail,status:"delivered"});await tick();
  old.resolve(retail);await first;
  assert.equal(h.state().resource.snapshot.order.status,"delivered");
  assert.equal(h.reads.length,2);
  h.disconnect();
 });
}

test("a different identity starts its initial read without inheriting the old refresh",async()=>{
 const h=harness();h.connect();await tick();
 const first=h.controller.retry(h.state().scope);
 const old=h.reads[0];
 const obsoleteCleanup=h.connect();
 h.disconnect();
 h.connect({...h.access,identity:"owner:B",orderId:"B"});await tick();
 assert.equal(old.signal.aborted,true);
 assert.equal(h.reads.length,2);
 assert.equal(h.state().resource.status,"loading");
 assert.equal(h.state().resource.snapshot,null);
 obsoleteCleanup();
 assert.equal(h.reads[1].signal.aborted,false);
 old.resolve(retail);await first;
 h.reads[1].resolve({...retail,id:"B"});await tick();
 assert.equal(h.state().resource.snapshot.order.id,"B");
 assert.equal(h.reads.length,2);
 h.disconnect();
});

test("a mutation keeps priority over an interrupted background refresh on reconnect",async()=>{
 const h=harness(cancelOrder);h.connect();await tick();
 const first=h.controller.refresh(h.state().scope);
 h.connect();h.disconnect();h.connect();
 const mutation=h.controller.submit(h.state().scope,"cancelRefund");
 await tick();
 assert.equal(h.reads.length,1);
 assert.equal(h.reads[0].signal.aborted,true);
 assert.equal(h.writes.length,1);
 h.writes[0].resolve({...cancelOrder,status:"cancelled",expiresAt:null});
 assert.equal(await mutation,true);
 h.reads[0].resolve(cancelOrder);await first;
 assert.equal(h.state().resource.snapshot.order.status,"cancelled");
 assert.equal(h.reads.length,1);
 h.disconnect();
});

test("a pending initial load restarts on the final connection and ignores its old response",async()=>{
 const h=harness(null);h.connect();await tick();
 const initial=h.reads[0],obsoleteCleanup=h.connect();
 h.disconnect();h.connect();await tick();
 assert.equal(initial.signal.aborted,true);
 assert.equal(h.reads.length,2);
 obsoleteCleanup();
 initial.resolve(retail);await tick();
 assert.equal(h.reads[1].signal.aborted,false);
 assert.equal(h.state().resource.snapshot,null);
 h.reads[1].resolve({...retail,status:"delivered"});await tick();
 assert.equal(h.state().resource.snapshot.order.status,"delivered");
 h.disconnect();
});

test("a pending replacement can be interrupted again without losing ownership",async()=>{
 const h=harness();h.connect();await tick();
 const first=h.controller.retry(h.state().scope);
 const original=h.reads[0],firstReplacementCleanup=h.connect();await tick();
 const firstReplacement=h.reads[1];
 assert.equal(h.state().resource.blocking,true);
 h.connect();await tick();
 assert.equal(firstReplacement.signal.aborted,true);
 assert.equal(h.reads.length,3);
 const latest=h.reads[2];
 firstReplacementCleanup();
 original.resolve(retail);await first;
 firstReplacement.reject(Error("obsolete failure"));await tick();
 assert.equal(latest.signal.aborted,false);
 assert.equal(h.state().resource.status,"refreshing");
 assert.equal(h.state().resource.blocking,true);
 latest.resolve({...retail,status:"delivered"});await tick();
 assert.equal(h.state().resource.snapshot.order.status,"delivered");
 assert.equal(h.reads.length,3);
 h.disconnect();
});

test("a failed replacement leaves the snapshot available for manual recovery",async()=>{
 const h=harness();h.connect();await tick();
 const first=h.controller.retry(h.state().scope);
 h.connect();h.disconnect();h.connect();await tick();
 assert.equal(h.state().resource.blocking,true);
 h.reads[1].reject(Error("offline"));await tick();
 assert.equal(h.state().resource.status,"error");
 assert.equal(h.state().resource.snapshot.order.id,"A");
 const retry=h.controller.retry(h.state().scope);
 assert.equal(h.reads.length,3);
 h.reads[0].resolve(retail);await first;
 assert.equal(h.state().resource.status,"refreshing");
 h.reads[2].resolve({...retail,status:"delivered"});await retry;
 assert.equal(h.state().resource.snapshot.order.status,"delivered");
 h.disconnect();
});

test("A → B → A across credentials dispatches only for the returned access",async()=>{
 const h=harness(),dispatches=[];
 const access=(identity,revision,label)=>({...h.access,identity,revision,read(signal){
  dispatches.push(label);
  return h.access.read(signal);
 }});
 h.connect(access("owner:A","one","initial A"));await tick();
 const first=h.controller.refresh(h.state().scope);
 const old=h.reads[0];
 h.connect(access("owner:A","one","obsolete A"));
 const otherCleanup=h.connect(access("other:A","two","obsolete B"));
 h.connect(access("owner:A","three","returned A"));await tick();
 assert.deepEqual(dispatches,["initial A","returned A"]);
 assert.equal(h.state().resource.status,"loading");
 assert.equal(h.state().resource.snapshot,null);
 otherCleanup();
 assert.equal(old.signal.aborted,true);
 assert.equal(h.reads[1].signal.aborted,false);
 old.resolve(retail);await first;
 assert.equal(h.state().resource.snapshot,null);
 h.reads[1].resolve({...retail,status:"delivered"});await tick();
 assert.equal(h.state().scope.revision,"three");
 assert.equal(h.state().resource.snapshot.order.status,"delivered");
 h.disconnect();
});

test("a deadline crossed between reconnects is reconciled by the replacement read once",async()=>{
 const h=harness();h.connect();await tick();
 const first=h.controller.refresh(h.state().scope);
 h.connect();h.disconnect();h.now(5000);h.connect();await tick();
 assert.equal(h.reads.length,2);
 assert.equal(h.state().timing.expired,true);
 assert.equal(h.state().resource.snapshot.deadline.at,5000);
 assert.equal(await h.controller.submit(h.state().scope,"report"),false);
 h.reads[1].resolve(retail);await tick();
 h.reads[0].resolve(retail);await first;
 assert.equal(h.state().timing.expired,true);
 assert.equal(h.state().resource.snapshot.deadline.at,5000);
 assert.equal(h.reads.length,2);
 assert.equal(h.writes.length,0);
 assert.equal(h.timers.size,0);
 h.disconnect();
});

test("reconnect respects the existing 429 cooldown for deadline and background reads",async()=>{
 const h=harness();h.connect();await tick();
 const rateLimited=h.controller.refresh(h.state().scope);
 h.reads[0].reject(new AccountApiError("throttled",429));await rateLimited;
 h.connect();h.disconnect();h.now(5000);h.connect();await tick();
 await h.controller.refresh(h.state().scope);
 assert.equal(h.state().timing.expired,true);
 assert.equal(h.state().resource.status,"error");
 assert.equal(h.reads.length,1);
 h.now(30_000);
 const recovered=h.controller.refresh(h.state().scope);
 assert.equal(h.reads.length,2);
 assert.equal(h.state().resource.blocking,true);
 h.reads[1].resolve(retail);await recovered;
 assert.equal(h.state().resource.status,"ready");
 assert.equal(h.reads.length,2);
 h.disconnect();
});

for(const [status,reason] of [["retired",new AccountApiError("store_order_not_found",404)],["upgrade",upgrade()]]){
 test(`a resource ${status} by a replacement read cannot be restored on reconnect`,async()=>{
  const h=harness();h.connect();await tick();
  const first=h.controller.refresh(h.state().scope);
  h.connect();h.disconnect();h.connect();await tick();
  assert.equal(h.reads.length,2);
  h.reads[1].reject(reason);await tick();
  assert.equal(h.state().resource.status,status);
  h.connect({...h.access,revision:"two"});await tick();
  h.reads[0].resolve(retail);await first;
  await h.controller.retry(h.state().scope);
  assert.equal(await h.controller.submit(h.state().scope,"report"),false);
  assert.equal(h.state().resource.status,status);
  assert.equal(h.state().resource.snapshot,null);
  assert.equal(h.reads.length,2);
  assert.equal(h.writes.length,0);
  assert.equal(h.timers.size,0);
  h.disconnect();
 });
}

test("unmount with a pending replacement aborts it and leaves no active refresh or timer",async()=>{
 const h=harness();h.connect();await tick();
 const first=h.controller.refresh(h.state().scope);
 h.connect();await tick();
 const replacement=h.reads[1];
 h.disconnect();
 assert.equal(h.reads[0].signal.aborted,true);
 assert.equal(replacement.signal.aborted,true);
 assert.equal(h.timers.size,0);
 assert.equal(h.state().resource.status,"ready");
 h.now(10000);
 replacement.resolve({...retail,status:"delivered"});
 h.reads[0].reject(Error("obsolete failure"));await first;await tick();
 assert.equal(h.state().resource.snapshot.order.status,"payment_pending");
 assert.equal(h.reads.length,2);
 assert.equal(h.timers.size,0);
});

test("setup and cleanup before dispatch start only the replacement initial read",async()=>{
 const h=harness();
 const controller=h.controller;
 // Clear the seed using a different order and reuse the same connection object on both setups.
 const access={...h.access,identity:"owner:B",orderId:"B"};
 const staleCleanup=controller.connect(access);staleCleanup();
 const cleanup=controller.connect(access);staleCleanup();
 await tick();
 assert.equal(h.reads.length,1);
 assert.equal(h.reads[0].signal.aborted,false);
 cleanup();
});

test("disconnect makes the dispatched mutation uncertain and old settlement cannot clear its replay",async()=>{
 const h=harness(cancelOrder);h.connect();await tick();
 const first=h.controller.submit(h.state().scope,"cancelRefund");
 h.disconnect();
 assert.equal(h.state().mutation.status,"uncertain");
 h.connect();await tick();
 const replay=h.controller.submit(h.state().scope,"cancelRefund");
 assert.equal(h.writes[1].key,h.writes[0].key);
 h.writes[0].resolve(cancelOrder);await first;
 assert.equal(h.state().mutation.status,"pending");
 assert.equal(await h.controller.submit(h.state().scope,"cancelRefund"),false);
 h.writes[1].resolve({...cancelOrder,status:"cancelled",expiresAt:null});await replay;
 assert.equal(h.state().resource.snapshot.order.status,"cancelled");
 h.disconnect();
});

const shareCapabilities={viewPayment:true,report:true,cancel:false,cancelRefund:false,requestRefund:false,buyAgain:false,manageCsa:false};
const shareAccess={mode:"share",identity:"share:1",revision:null,orderId:null,capabilities:shareCapabilities,isCurrent:()=>true};
const payableShare={...retail,expiresAt:"2026-12-04T17:10:00Z"};

for(const operation of ["read","report"]){
 test(`Share binds the first authoritative ID and retires on cross-order ${operation}`,async()=>{
  const h=harness({...payableShare,id:"OBSOLETE_SEED"},shareAccess);
  h.connect();await tick();
  assert.equal(h.reads.length,1);
  assert.equal(h.state().resource.snapshot,null);
  h.reads[0].resolve(payableShare);await tick();
  assert.equal(h.state().resource.snapshot.order.id,"A");
  assert.equal(await h.controller.submit(h.state().scope,"cancel"),false);
  if(operation==="read"){
   const read=h.controller.retry(h.state().scope);
   h.reads[1].resolve({...payableShare,id:"B"});await read;
  }else{
   const report=h.controller.submit(h.state().scope,"report");
   assert.equal(await h.controller.submit(h.state().scope,"report"),false);
   assert.equal(h.writes.length,1);
   assert.equal(h.writes[0].key,"");
   h.writes[0].resolve({...payableShare,id:"B"});
   assert.equal(await report,false);
  }
  assert.equal(h.state().resource.status,"retired");
  assert.equal(h.state().resource.snapshot,null);
  await h.controller.retry(h.state().scope);
  assert.equal(h.reads.length,operation==="read"?2:1);
  h.disconnect();
 });
}

test("Share A → B → A isolates old reads, reports and cleanup",async()=>{
 let live=true;
 const h=harness(undefined,{...shareAccess,isCurrent:()=>live});
 const cleanup=h.connect();await tick();
 const firstRead=h.reads[0];
 firstRead.resolve(payableShare);await tick();
 const firstScope=h.state().scope;
 const firstReport=h.controller.submit(firstScope,"report");
 assert.equal(h.writes.length,1);
 live=false;
 assert.equal(h.controller.canView(firstScope),false);
 h.connect({...h.access,identity:"share:2",isCurrent:()=>true});await tick();
 const readB=h.reads[1];
 h.connect({...h.access,identity:"share:3",isCurrent:()=>true});await tick();
 cleanup();
 assert.equal(readB.signal.aborted,true);
 assert.equal(h.reads[2].signal.aborted,false);
 readB.resolve({...payableShare,id:"B"});await tick();
 assert.equal(h.state().resource.snapshot,null);
 h.reads[2].resolve(payableShare);await tick();
 const report=h.controller.submit(h.state().scope,"report");
 h.writes[0].reject(new AccountApiError("store_order_not_found",404));
 assert.equal(await firstReport,false);
 assert.equal(h.state().mutation.status,"pending");
 assert.equal(await h.controller.submit(h.state().scope,"report"),false);
 h.writes[1].resolve({...payableShare,status:"payment_review"});assert.equal(await report,true);
 assert.equal(h.state().resource.snapshot.order.status,"payment_review");
 assert.equal(h.reads.length,3);
 h.disconnect();
 assert.equal(h.timers.size,0);
});

test("Share focus cadence and Retry-After survive reconnect and preserve manual recovery",async()=>{
 const h=harness(undefined,shareAccess);
 h.connect();await tick();h.reads[0].resolve(payableShare);await tick();
 await h.controller.refresh(h.state().scope);
 assert.equal(h.reads.length,1);
 h.now(30_000);
 const bg=h.controller.refresh(h.state().scope);
 await h.controller.refresh(h.state().scope);
 assert.equal(h.reads.length,2);
 h.reads[1].reject(new AccountApiError("throttled",429,75_000));await bg;
 h.connect();h.disconnect();h.connect();await tick();
 h.now(104_999);await h.controller.refresh(h.state().scope);
 assert.equal(h.reads.length,2);
 const manual=h.controller.retry(h.state().scope);
 assert.equal(h.reads.length,3);
 h.reads[2].resolve(payableShare);await manual;
 h.now(134_998);await h.controller.refresh(h.state().scope);
 assert.equal(h.reads.length,3);
 h.now(134_999);
 const next=h.controller.refresh(h.state().scope);
 assert.equal(h.reads.length,4);
 h.reads[3].resolve(payableShare);await next;
 h.disconnect();
});

test("Share rate-limited replay retains the report intent and stops automatic reads at the deadline",async()=>{
 const h=harness(undefined,shareAccess);
 h.connect();await tick();h.reads[0].resolve(retail);await tick();
 h.writes.length=0;
 const submit=h.controller.submit(h.state().scope,"report");
 h.writes[0].reject(new AccountApiError("request_timeout",408));assert.equal(await submit,false);
 const intent=h.state().mutation.intent;
 const retry=h.controller.submit(h.state().scope,"report");
 h.writes[1].reject(new AccountApiError("throttled",429,60_000));assert.equal(await retry,false);
 assert.equal(h.state().mutation.intent,intent);
 h.now(5000);await tick();
 assert.equal(h.state().timing.expired,true);
 assert.equal(h.reads.length,1);
 h.now(59_999);await h.controller.refresh(h.state().scope);
 assert.equal(h.reads.length,1);
 assert.equal(h.writes.length,2);
 const recovered=h.controller.submit(h.state().scope,"report");
 h.writes[2].resolve({...retail,status:"payment_review",expiresAt:null});
 assert.equal(await recovered,true);
 assert.equal(h.reads.length,1);
 h.disconnect();
});

test("Share conflict reconciles through one read and upgrade preserves an unresolved report",async()=>{
 const h=harness(undefined,shareAccess);
 h.connect();await tick();h.reads[0].resolve(payableShare);await tick();
 const report=h.controller.submit(h.state().scope,"report");
 h.writes[0].reject(new AccountApiError("store_order_state_conflict",409));
 assert.equal(await report,true);
 assert.equal(h.reads.length,2);
 assert.equal(h.state().resource.status,"refreshing");
 assert.equal(h.state().resource.blocking,true);
 h.reads[1].resolve(payableShare);await tick();
 assert.equal(h.state().resource.status,"ready");
 const lost=h.controller.submit(h.state().scope,"report");
 h.writes[1].reject(new AccountApiError("upstream_unavailable",502));assert.equal(await lost,false);
 const intent=h.state().mutation.intent;
 const retry=h.controller.submit(h.state().scope,"report");
 h.writes[2].reject(upgrade());assert.equal(await retry,false);
 assert.equal(h.state().resource.status,"upgrade");
 assert.equal(h.state().resource.snapshot,null);
 assert.equal(h.state().mutation.intent,intent);
 h.connect();await tick();h.now(120_000);
 await h.controller.refresh(h.state().scope);
 assert.equal(await h.controller.submit(h.state().scope,"report"),false);
 assert.equal(h.writes.length,3);
 assert.equal(h.reads.length,2);
 h.disconnect();
});

test("Share reconnect replaces interrupted background reads without bypassing server cooldown",async()=>{
 const h=harness(undefined,shareAccess);
 h.connect();await tick();h.reads[0].resolve(payableShare);await tick();
 h.now(30_000);
 const bg=h.controller.refresh(h.state().scope);
 const old=h.reads[1];
 h.connect();h.disconnect();h.connect();await tick();
 assert.equal(old.signal.aborted,true);
 assert.equal(h.reads.length,3);
 assert.equal(h.state().resource.blocking,false);
 old.resolve({...payableShare,id:"WRONG"});await bg;
 h.reads[2].reject(new AccountApiError("throttled",429,75_000));await tick();
 h.connect();h.disconnect();h.connect();await tick();
 h.now(104_999);await h.controller.refresh(h.state().scope);
 assert.equal(h.reads.length,3);
 h.now(105_000);
 const next=h.controller.refresh(h.state().scope);
 assert.equal(h.reads.length,4);
 h.reads[3].resolve(payableShare);await next;
 assert.equal(h.state().resource.status,"ready");
 h.disconnect();
});

test("Share cleanup retires a revoked entry instead of retaining a snapshot or recovery intent",async()=>{
 let live=true;
 const h=harness(undefined,{...shareAccess,isCurrent:()=>live});
 h.connect();await tick();h.reads[0].resolve(payableShare);await tick();
 const report=h.controller.submit(h.state().scope,"report");
 live=false;
 h.disconnect();
 assert.equal(h.state().resource.status,"retired");
 assert.equal(h.state().resource.snapshot,null);
 assert.equal(h.state().mutation.status,"idle");
 h.writes[0].resolve({...payableShare,status:"payment_review"});assert.equal(await report,false);
 assert.equal(h.timers.size,0);
});

test("Share focus reconciles an overdue deadline once the server cooldown ends, even inside the focus cadence",async()=>{
 const snapshot={...retail,expiresAt:"2026-12-04T17:00:05Z"};
 const h=harness(undefined,shareAccess);
 h.connect();await tick();h.reads[0].resolve(snapshot);await tick();
 h.now(8000);
 const report=h.controller.submit(h.state().scope,"report");
 h.writes[0].reject(new AccountApiError("throttled",429,10_000));assert.equal(await report,false);
 h.now(10_000);await tick();
 assert.equal(h.state().timing.expired,true);
 h.now(17_999);await h.controller.refresh(h.state().scope);
 assert.equal(h.reads.length,1);
 h.now(18_000);
 const recovery=h.controller.refresh(h.state().scope);
 assert.equal(h.reads.length,2);
 assert.equal(h.state().resource.blocking,true);
 h.reads[1].resolve(snapshot);await recovery;
 assert.equal(h.state().timing.expired,true);
 await h.controller.refresh(h.state().scope);
 assert.equal(h.reads.length,2);
 h.disconnect();
});

for(const readType of ["initial","background"]){
 for(const late of ["resolve","reject"]){
  test(`Share ignores a late ${readType} ${late} across A → B → A`,async()=>{
   let current=true;
   const h=harness(undefined,{...shareAccess,isCurrent:()=>current});
   const oldCleanup=h.connect();await tick();
   if(readType==="background"){
    h.reads[0].resolve(payableShare);await tick();h.now(30_000);
    void h.controller.refresh(h.state().scope);
   }
   const old=h.reads.at(-1),oldScope=h.state().scope;
   current=false;
   assert.equal(h.controller.canView(oldScope),false);
   const accessB={...h.access,identity:"share:2",isCurrent:()=>true};
   h.connect(accessB);await tick();
   h.connect({...h.access,identity:"share:3",isCurrent:()=>true});await tick();
   assert.equal(h.reads.length,readType==="initial"?3:4);
   const replacement=h.reads.at(-1);
   assert.equal(old.signal.aborted,true);
   oldCleanup();
   assert.equal(replacement.signal.aborted,false);
   if(late==="resolve")old.resolve({...payableShare,id:"OLD-ORDER"});
   else old.reject(new AccountApiError("store_order_not_found",404));
   await tick();
   assert.equal(h.state().resource.status,"loading");
   assert.equal(h.state().resource.snapshot,null);
   assert.equal(h.state().mutation.status,"idle");
   replacement.resolve(payableShare);await tick();
   assert.equal(h.state().resource.snapshot.order.id,"A");
   assert.equal(h.reads.length,readType==="initial"?3:4);
   h.disconnect();
  });
 }
}

for(const status of [429,0,502]){
 test(`Share deadline failure ${status} leaves a blocked snapshot and waits for normal recovery`,async()=>{
  const h=harness(undefined,shareAccess);
  h.connect();await tick();h.reads[0].resolve(retail);await tick();
  h.now(5000);
  assert.equal(h.reads.length,2);
  assert.equal(h.state().resource.trigger,"deadline");
  assert.equal(h.state().resource.blocking,true);
  assert.equal(h.state().timing.expired,true);
  h.reads[1].reject(new AccountApiError("read_failed",status,status===429?60_000:undefined));await tick();
  assert.equal(h.state().resource.status,"error");
  assert.equal(h.state().resource.snapshot.order.id,"A");
  assert.equal(h.state().mutation.status,"idle");
  assert.equal(await h.controller.submit(h.state().scope,"report"),false);
  assert.equal(h.timers.size,0);
  const nextAt=status===429?65_000:35_000;
  h.now(nextAt-1);h.connect();await tick();
  await h.controller.refresh(h.state().scope);
  assert.equal(h.reads.length,2);
  h.now(nextAt);
  const recover=h.controller.refresh(h.state().scope);
  assert.equal(h.reads.length,3);
  assert.equal(h.state().resource.trigger,"background");
  assert.equal(h.state().resource.blocking,true);
  h.reads[2].resolve(retail);await recover;
  assert.equal(h.state().resource.status,"ready");
  assert.equal(h.state().timing.expired,true);
  assert.equal(h.reads.length,3);
  assert.equal(h.timers.size,0);
  h.disconnect();
 });
}

for(const busy of ["read","report"]){
 test(`Share deadline waits for the current ${busy} and dispatches one reconciliation`,async()=>{
  const h=harness(undefined,shareAccess);
  h.connect();await tick();h.reads[0].resolve(retail);await tick();
  h.now(4000);
  const pending=busy==="read"?h.controller.retry(h.state().scope):h.controller.submit(h.state().scope,"report");
  h.now(5000);
  const priorCount=busy==="read"?2:1;
  assert.equal(h.reads.length,priorCount);
  assert.equal(h.state().timing.expired,true);
  assert.equal(h.state().mutation.status,busy==="read"?"idle":"pending");
  assert.equal(await h.controller.submit(h.state().scope,"report"),false);
  if(busy==="read")h.reads[1].resolve(retail);
  else h.writes[0].reject(new AccountApiError("upstream_unavailable",502));
  await pending;
  assert.equal(h.reads.length,priorCount+1);
  assert.equal(h.state().resource.trigger,"deadline");
  assert.equal(h.state().resource.blocking,true);
  const intent=h.state().mutation.intent;
  h.reads.at(-1).resolve(retail);await tick();
  assert.equal(h.state().mutation.intent,intent);
  assert.equal(h.state().mutation.status,busy==="read"?"idle":"uncertain");
  assert.equal(h.reads.length,priorCount+1);
  assert.equal(h.timers.size,0);
  h.disconnect();
 });
}

test("Share conflict inside Retry-After waits instead of dispatching an automatic read",async()=>{
 const h=harness(undefined,shareAccess);
 h.connect();await tick();h.reads[0].resolve(payableShare);await tick();
 const report=h.controller.submit(h.state().scope,"report");
 h.writes[0].reject(new AccountApiError("throttled",429,60_000));assert.equal(await report,false);
 const second=h.controller.submit(h.state().scope,"report");
 h.writes[1].reject(new AccountApiError("store_order_state_conflict",409));assert.equal(await second,false);
 assert.equal(h.reads.length,1);
 assert.equal(h.state().resource.status,"error");
 assert.equal(h.state().mutation.status,"idle");
 assert.equal(await h.controller.submit(h.state().scope,"report"),false);
 h.now(59_999);await h.controller.refresh(h.state().scope);assert.equal(h.reads.length,1);
 h.now(60_000);
 const recovery=h.controller.refresh(h.state().scope);
 assert.equal(h.reads.length,2);
 assert.equal(h.state().resource.blocking,true);
 h.reads[1].resolve(payableShare);await recovery;
 assert.equal(h.state().resource.status,"ready");
 assert.equal(h.writes.length,2);
 h.disconnect();
});

test("Share reconnect carries an interrupted deadline read through consecutive cleanup cycles",async()=>{
 const h=harness(undefined,shareAccess);
 const oldest=h.connect();await tick();h.reads[0].resolve(retail);await tick();
 h.now(5000);
 const expired=h.reads[1];
 assert.equal(h.state().resource.trigger,"deadline");
 h.connect();h.disconnect();h.connect();await tick();
 assert.equal(h.reads.length,3);
 assert.equal(expired.signal.aborted,true);
 assert.equal(h.state().resource.trigger,"deadline");
 oldest();expired.reject(new AccountApiError("read_failed",502));await tick();
 assert.equal(h.reads[2].signal.aborted,false);
 assert.equal(h.state().resource.status,"refreshing");
 h.reads[2].resolve(retail);await tick();
 assert.equal(h.state().resource.status,"ready");
 assert.equal(h.state().timing.expired,true);
 assert.equal(h.reads.length,3);
 h.disconnect();
});
