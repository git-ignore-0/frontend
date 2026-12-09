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
  id:"4e9ff605-7cbd-4422-adb2-325b381ae79d",status:"pending_review",
  serverTime:"2026-12-04T12:45:00Z",...overrides,
});

const csaOrder=(round={},selection={},overrides={})=>order({
  status:"pending_delivery",serverTime:"2026-12-04T16:59:50Z",
  csa:{round:{status:"closed",deliveryDate:"2026-12-05",...round},
    selection:{state:"reselecting",reopenUntil:"2026-12-04T17:00:20Z",...selection}},...overrides,
});

test("CSA reselection stops at Vietnam delivery midnight or the reopen deadline, whichever comes first",()=>{
  const {orderReselectionDeadline}=load(deadlinePath);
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

test("reselection uses server time and ignores later jumps of the device wall clock",()=>{
  let elapsed=250,wallTime=9_000_000;
  const {orderClock,orderReselectionDeadline}=load(deadlinePath,{
    performance:{now:()=>elapsed},
    Date:class extends Date{static now(){return wallTime;}},
  });
  const deadline=orderReselectionDeadline(csaOrder(),orderClock());
  assert.equal(deadline.at,10250);
  wallTime=-99_000;
  elapsed=10249;
  assert.ok(orderClock()<deadline.at);
  elapsed=10250;
  assert.ok(orderClock()>=deadline.at);
});

test("a fresh snapshot reanchors elapsed time while retaining the reselection identity",()=>{
  const {orderReselectionDeadline}=load(deadlinePath);
  const first=orderReselectionDeadline(csaOrder(),250);
  const refresh=orderReselectionDeadline(csaOrder({},{},{serverTime:"2026-12-04T16:59:53Z"}),3300);
  assert.equal(refresh.key,first.key);
  assert.equal(refresh.at,10300);
});
