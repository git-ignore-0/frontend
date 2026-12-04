import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";
import {loadStoreModule} from "./helpers/load-store-module.mjs";

const ts=createRequire(import.meta.url)("typescript");
const src=new URL("../src/",import.meta.url);
const deadlinePath="store/store-order-deadline.ts";

function load(path,globals={}){
  const url=new URL(path,src),exports={};
  const {outputText}=ts.transpileModule(readFileSync(url,"utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},
  });
  vm.runInNewContext(outputText,{exports,require:name=>loadStoreModule(new URL(name,url)),...globals});
  return exports;
}

const order=(overrides={})=>({
  id:"4e9ff605-7cbd-4422-adb2-325b381ae79d",status:"payment_pending",
  serverTime:"2026-12-04T12:45:00Z",expiresAt:"2026-12-04T20:00:05+07:15",...overrides,
});

test("payment expiry uses server time and expires at the exact monotonic boundary",()=>{
  let elapsed=250,wallTime=9_000_000;
  const {orderClock,orderDeadline}=load(deadlinePath,{
    performance:{now:()=>elapsed},
    Date:class extends Date{static now(){return wallTime;}},
  });
  const deadline=orderDeadline(order(),orderClock());
  assert.equal(deadline.at,5250);
  wallTime=-99_000;
  elapsed=5249;
  assert.ok(orderClock()<deadline.at);
  elapsed=5250;
  assert.ok(orderClock()>=deadline.at);
});

test("fresh snapshots reanchor elapsed time while retaining the deadline identity",()=>{
  const {orderDeadline}=load(deadlinePath);
  const first=orderDeadline(order(),250);
  const refresh=orderDeadline(order({serverTime:"2026-12-04T12:45:03Z"}),3300);
  assert.equal(refresh.key,first.key);
  assert.equal(refresh.at,5300);
  assert.notEqual(orderDeadline(order({status:"payment_review"}),250).key,first.key);
  assert.notEqual(orderDeadline(order({expiresAt:"2026-12-04T12:45:10Z"}),250).key,first.key);
  assert.notEqual(orderDeadline(order({id:"5363a606-be51-44b7-9dae-ab481fb26258"}),250).key,first.key);
});

test("invalid applicable payment timestamps expire immediately and an inapplicable deadline is absent",()=>{
  const {orderDeadline}=load(deadlinePath);
  for(const [snapshot,receivedAt] of [
    [order({serverTime:"2026-12-04T12:45:00"}),250],
    [order({serverTime:"2026-02-30T12:45:00Z"}),250],
    [order({expiresAt:"later"}),250],
    [order(),NaN],
  ]){
    assert.ok(orderDeadline(snapshot,receivedAt).at<250);
  }
  assert.equal(orderDeadline(order({status:"delivered"}),250),null);
});

const csaOrder=(round={},selection={},overrides={})=>order({
  status:"pending_delivery",serverTime:"2026-12-04T16:59:50Z",
  csa:{round:{status:"closed",deliveryDate:"2026-12-05",...round},
    selection:{state:"reselecting",reopenUntil:"2026-12-04T17:00:20Z",...selection}},...overrides,
});

test("CSA reselection stops at Vietnam delivery midnight or the reopen deadline, whichever comes first",()=>{
  const {orderDeadline,orderReselectionDeadline}=load(deadlinePath);
  assert.equal(orderDeadline(csaOrder(),500),null);
  assert.equal(orderReselectionDeadline(csaOrder(),500).at,10500);
  assert.equal(orderReselectionDeadline(csaOrder({},{reopenUntil:"2026-12-04T16:59:55Z"}),500).at,5500);
  assert.equal(orderReselectionDeadline(csaOrder({},{},{serverTime:"2026-12-04T17:00:00Z"}),500).at,500);
});

test("ineligible CSA orders and invalid reselection timestamps have no boundary",()=>{
  const {orderReselectionDeadline}=load(deadlinePath);
  for(const snapshot of [
    order(),csaOrder({},{},{status:"cancelled"}),csaOrder({},{},{status:"delivered"}),
    csaOrder({status:"cancelled"}),csaOrder({},{state:"confirmed"}),
    csaOrder({},{reopenUntil:null}),csaOrder({},{reopenUntil:"2026-12-04T17:00:20"}),
    csaOrder({deliveryDate:"2026-02-30"}),
  ]){
    assert.equal(orderReselectionDeadline(snapshot,500),null);
  }
});

test("countdown formatting floors seconds and preserves hours beyond one day",()=>{
  const {formatOrderCountdown}=load(deadlinePath);
  assert.equal(formatOrderCountdown(90061999),"25:01:01");
  assert.equal(formatOrderCountdown(1),"00:00:00");
});

test("countdown updates its text as time elapses and stops scheduling at expiry",()=>{
  let time=100,shown,initialize=true,start,cleanup;
  const timers=new Map();
  const schedule=(run,delay)=>{
    const id=Symbol();
    timers.set(id,{run,at:time+delay});
    return id;
  };
  const advanceTo=(at)=>{
    time=at;
    for(const [id,timer] of timers){
      if(timer.at>at)continue;
      timers.delete(id);
      timer.run();
    }
    return render();
  };
  const deadline=load(deadlinePath,{performance:{now:()=>time}});
  const {StoreOrderCountdown}=load("components/store/StoreOrderCountdown.tsx",{
    window:{setTimeout:schedule,clearTimeout:id=>timers.delete(id)},
    require(name){
      if(name==="react")return {
        useState(init){
          if(initialize){shown=init();initialize=false;}
          return [shown,value=>{shown=typeof value==="function"?value(shown):value;}];
        },
        useEffect(effect){start??=effect;},
      };
      return deadline;
    },
  });
  const render=()=>StoreOrderCountdown({at:2600,expiredLabel:"Expired"});
  assert.equal(render(),"00:00:02");
  cleanup=start();
  assert.equal(advanceTo(1100),"00:00:01");
  assert.equal(advanceTo(2100),"00:00:00");
  assert.equal(advanceTo(2600),"Expired");
  assert.equal(timers.size,0);
  cleanup?.();
});
