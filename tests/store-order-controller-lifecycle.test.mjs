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
 constructor(code,status){super(code);this.code=code;this.status=status}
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
    if(path==="./store-order-access")return {isOrderAccessLost:reason=>reason instanceof AccountApiError&&reason.code==="store_order_not_found"};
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
