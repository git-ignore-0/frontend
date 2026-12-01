import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import vm from "node:vm";
import test from "node:test";
import {csaTestLocks} from "./csa-lock-fixture.mjs";
const require=createRequire(import.meta.url),ts=require("typescript"),root=resolve(new URL("..",import.meta.url).pathname);
const owner="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",other="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const source=file=>readFileSync(resolve(root,file),"utf8");
const compile=file=>ts.transpileModule(source(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
function storage(){const values=new Map();return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)}}
function pendingStorage(){const exports={};vm.runInNewContext(compile("src/screens/account-csa/csa-pending-storage.ts"),{exports,require,JSON});return exports}
const pending=pendingStorage();
function recovery({upcoming=[],cached=true,fail=false,stored=null,legacy=null,blockedStorage=false,lookup}={}){
 let cursor=0,effects=[],states=[],refs=[],slots=[],calls=[];
 const events=new Map(),local=storage(),sessionStorage=storage();
 if(stored!==null)local.setItem(pending.csaPendingStorageKey(owner),stored);
 if(legacy!==null)local.setItem(pending.CSA_PENDING_STORAGE_KEY,legacy);
 const browser={navigator:{locks:csaTestLocks()},localStorage:blockedStorage?{getItem(){throw Error("blocked")},setItem(){throw Error("blocked")},removeItem(){throw Error("blocked")}}:local,sessionStorage,addEventListener:(name,fn)=>events.set(name,fn),removeEventListener:name=>events.delete(name)};
 const auth={status:"authenticated",session:{subject:owner,binding:"current-login"},lastConfirmedSubject:owner},nfv={ui:{locale:"vi",accountFetchState:{csa:cached?"ready":"error"}},data:{csa:cached?{active:null,upcoming}:null},accountSessionKey:owner};
 let overview={active:null,upcoming},submitted=null,active=true;
 const pageActive=()=>active;
 const react={useRef:value=>{const i=cursor++;return refs[i]??={current:value}},useState:value=>{const i=cursor++;if(!(i in states))states[i]=typeof value==="function"?value():value;return [states[i],next=>{states[i]=typeof next==="function"?next(states[i]):next}]},useEffect:(effect,deps)=>{const i=cursor++;if(!slots[i]||deps.some((v,j)=>v!==slots[i].deps[j])){effects.push(()=>{slots[i]?.cleanup?.();slots[i]={deps,cleanup:effect()}})}}};
 react.useLayoutEffect=react.useEffect;
 react.useCallback=(fn)=>{const i=cursor++;return refs[i]??=fn};
 const exports={};vm.runInNewContext(compile("src/screens/account-csa/useCsaPendingPurchase.ts"),{exports,window:browser,require(name){if(name==="react")return react;if(name==="@/auth/AuthProvider")return {useAuth:()=>auth};if(name==="@/state/NFVContext")return {useNFV:()=>nfv};if(name==="./csa-pending-storage")return pending;if(name==="@/account/csa-service")return {getCsaOverview:async()=>{calls.push("overview");if(fail)throw fail===true?Error("offline"):fail;return overview},getOwnedCsaPurchaseStatus:async code=>{calls.push(code);return lookup?lookup(code):{requestCode:code,status:"payment_confirmed"}}};throw Error(name)}});
 return {auth,nfv,calls,local,events,browser,locks:browser.navigator.locks,failGuestCleanup(){sessionStorage.getItem=()=>{throw Error("session storage blocked")}},
  render(){cursor=0;const result=exports.useCsaPendingPurchase(auth.session?.subject??auth.lastConfirmedSubject??"",submitted,pageActive);const run=effects;effects=[];run.forEach(effect=>effect());return result},
  directRead(extraCode){return exports.readCsaRecovery(browser,owner,"vi",submitted,null,extraCode,pageActive)},
  setOverview(value){overview=value},setOverviewFailure(value){fail=value},setSubmitted(value){submitted=value},retirePage(){active=false},dispose(){slots.forEach(slot=>slot?.cleanup?.())}};
}
async function settle(hook){await new Promise(resolve=>setImmediate(resolve));return hook.render()}

test("official pending is recovered without storage and without usage/contract/quota reads",async()=>{
 const h=recovery({upcoming:[{kind:"purchase_request",requestCode:"CSA-OFFICIAL",status:"pending"}],blockedStorage:true});
 assert.equal(h.render().ready,false);const result=await settle(h);
 assert.equal(result.ready,false);assert.equal(result.error,true);assert.equal(result.storageAvailable,false);assert.equal(result.value.requestCode,"CSA-OFFICIAL");assert.deepEqual(h.calls,["CSA-OFFICIAL"]);
 h.dispose();
});
test("scheduled membership alone never blocks a new owner purchase",async()=>{
 const h=recovery({upcoming:[{kind:"membership",id:"future",status:"scheduled"}]});h.render();const result=await settle(h);
 assert.equal(result.ready,true);assert.equal(result.value,null);assert.deepEqual(h.calls,[]);h.dispose();
});
test("official pending beats a stale terminal browser reference",async()=>{
 const stored=JSON.stringify({version:4,owner:{subject:owner},reference:{requestCode:"CSA-OLD"}});
 const h=recovery({stored,upcoming:[{kind:"purchase_request",requestCode:"CSA-NEW"}],lookup:async code=>({requestCode:code,status:code==="CSA-OLD"?"expired":"payment_confirmed"})});h.render();const result=await settle(h);
 assert.equal(result.value.requestCode,"CSA-NEW");assert.deepEqual(h.calls,["CSA-NEW","CSA-OLD"]);h.dispose();
});
test("owned 404 differs from network failure and errors never authorize replacement",async()=>{
 const stored=JSON.stringify({version:4,owner:{subject:owner},reference:{requestCode:"CSA-OLD"}});
 const absent=recovery({stored,lookup:async()=>null});absent.render();const a=await settle(absent);assert.equal(a.ready,true);assert.equal(a.value,null);absent.dispose();
 const failed=recovery({stored,lookup:async()=>{throw Error("offline")}});failed.render();const f=await settle(failed);assert.equal(f.ready,false);assert.equal(f.error,true);failed.dispose();
 const overview=recovery({cached:false,fail:true});overview.render();const o=await settle(overview);assert.equal(o.error,true);assert.equal(o.ready,false);overview.dispose();
});
test("a fresh recovery cannot overwrite a newer browser reference or adopt another subject",async()=>{
 let resolveLookup;const response=new Promise(resolve=>{resolveLookup=resolve});
 const h=recovery({upcoming:[{kind:"purchase_request",requestCode:"CSA-OLD"}],lookup:()=>response});h.render();
 const newer=JSON.stringify({version:4,owner:{subject:owner},reference:{requestCode:"CSA-NEWER"}});h.local.setItem(pending.csaPendingStorageKey(owner),newer);
 resolveLookup({requestCode:"CSA-OLD",status:"pending"});await settle(h);
 assert.equal(h.local.getItem(pending.csaPendingStorageKey(owner)),newer);
 h.auth.session={subject:other};h.nfv.accountSessionKey=other;h.nfv.data.csa={active:null,upcoming:[]};assert.equal(h.render().value,null);await settle(h);h.dispose();
});
test("new dialogs compose the existing overlay and actions without IO or mutations",()=>{
 for(const file of ["src/components/auth/SignInRequiredDialog.tsx","src/components/account/ShippingAddressRequiredDialog.tsx"]){
  const s=source(file);assert.match(s,/<ResponsiveDialog/);assert.match(s,/returnRef/);assert.match(s,/descriptionId/);assert.doesNotMatch(s,/fetch\(|accountApi|useNFV|localStorage|setInterval|style=/);
 }
 assert.match(source("src/components/auth/SignInRequiredDialog.tsx"),/<GuestAuthActions locale=\{locale\} returnTo=\{returnTo\}/);
 const copy=source("src/data/purchase-prerequisite-copy.ts");assert.match(copy,/Đăng nhập để tiếp tục/);assert.match(copy,/Sign in to continue/);
});
test("Store address prerequisite is separate from guarded real submit",()=>{
 const s=source("src/screens/Checkout.tsx");assert.match(s,/addressPrerequisite\?requestAddress\(true\):submit\(\)/);
 assert.match(s,/if\(!ready\|\|!selectedDay\|\|delivery.invalidDate\|\|delivery.calendarError\|\|!voucherReady\|\|voucherLoading\|\|requote\)return/);
 assert.match(s,/addressState===\"ready\"/);assert.match(s,/<ShippingAddressRequiredDialog/);assert.match(s,/:<GuestBuyerFields/);
});

test("dialog actions preserve exact auth destination and only invoke caller navigation on address action",()=>{
 const jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};
 const modules=new Map();
 const load=file=>{
  if(modules.has(file))return modules.get(file);const exports={};modules.set(file,exports);
  vm.runInNewContext(compile(file),{exports,URLSearchParams,require(name){
   if(name==="react/jsx-runtime")return jsx;
   if(name==="react")return {useId:()=>"description"};
   if(name==="@/components/overlays/OverlayPrimitives")return {ResponsiveDialog:"ResponsiveDialog"};
   if(name==="@/components/UI")return {Button:"Button"};
   const path=name==="./GuestAuthActions"?"src/components/auth/GuestAuthActions.tsx":name==="@/auth/site-auth"?"src/auth/site-auth.ts":name==="@/data/purchase-prerequisite-copy"?"src/data/purchase-prerequisite-copy.ts":null;
   if(path)return load(path);throw Error(name);
  }});return exports;
 };
 const walk=node=>!node||typeof node!=="object"?[]:[node,...(typeof node.type==="function"?walk(node.type(node.props)):[node.props?.children].flat(Infinity).flatMap(walk))];
 const exact="/csa/purchase/en?package=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa&page=2&option=bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb&plan=none";
 let close=0,edit=0;const ref={current:{}};
 const auth=load("src/components/auth/SignInRequiredDialog.tsx").SignInRequiredDialog({locale:"en",returnTo:exact,onClose:()=>close++,returnRef:ref});
 assert.equal(auth.type,"ResponsiveDialog");assert.equal(auth.props.returnRef,ref);assert.equal(auth.props.descriptionId,"description");
 const links=walk(auth).filter(node=>node.type==="a");assert.equal(links.length,2);
 assert.equal(new URL(links[0].props.href,"https://site.invalid").searchParams.get("returnTo"),exact);
 assert.equal(new URL(links[1].props.href,"https://site.invalid").pathname,"/api/auth/register");
 auth.props.onClose();assert.equal(close,1);
 const address=load("src/components/account/ShippingAddressRequiredDialog.tsx").ShippingAddressRequiredDialog({locale:"vi",onEditAddress:()=>edit++,onClose:()=>close++,returnRef:ref});
 const buttons=walk(address).filter(node=>node.type==="Button");buttons[1].props.onClick();assert.equal(edit,0);buttons[0].props.onClick();assert.equal(edit,1);assert.equal(close,2);
});

test("changed overview source blocks ready synchronously and same-owner checking cannot reuse its old result",async()=>{
 const h=recovery();h.render();assert.equal((await settle(h)).ready,true);
 h.nfv.ui.accountFetchState.csa="loading";
 assert.equal(h.render().ready,false);assert.equal(h.render().value,null);assert.deepEqual(h.calls,[]);
 h.nfv.ui.accountFetchState.csa="ready";h.nfv.data.csa={active:null,upcoming:[{kind:"purchase_request",requestCode:"CSA-FRESH"}]};
 assert.equal(h.render().ready,false);assert.equal((await settle(h)).value.requestCode,"CSA-FRESH");
 h.auth.status="checking";h.auth.session=null;assert.equal(h.render().ready,false);assert.equal(h.render().value,null);
 h.auth.status="authenticated";h.auth.session={subject:owner};assert.equal(h.render().ready,false);
 assert.equal((await settle(h)).value.requestCode,"CSA-FRESH");h.dispose();
});
test("unrelated owner storage events do not re-read this owner's overview; relevant events require fresh authority",async()=>{
 const h=recovery();h.render();await settle(h);
 h.events.get("storage")({key:pending.csaPendingStorageKey(other)});assert.equal(h.render().ready,true);assert.deepEqual(h.calls,[]);
 h.setOverview({active:null,upcoming:[{kind:"purchase_request",requestCode:"CSA-CROSS-TAB"}]});
 h.events.get("storage")({key:pending.csaPendingStorageKey(owner)});assert.equal(h.render().ready,false);
 const result=await settle(h);assert.equal(result.value.requestCode,"CSA-CROSS-TAB");assert.deepEqual(h.calls,["overview","CSA-CROSS-TAB"]);h.dispose();
});
test("a delayed old-owner lookup cannot write storage or expose private status after the owner changes",async()=>{
 let resolveLookup;const response=new Promise(resolve=>{resolveLookup=resolve});
 const h=recovery({upcoming:[{kind:"purchase_request",requestCode:"CSA-OLD-OWNER"}],lookup:()=>response});h.render();
 h.auth.session={subject:other};h.nfv.accountSessionKey=other;h.nfv.data.csa={active:null,upcoming:[]};h.render();
 resolveLookup({requestCode:"CSA-OLD-OWNER",status:"pending"});const result=await settle(h);
 assert.equal(result.value,null);assert.equal(h.local.getItem(pending.csaPendingStorageKey(owner)),null);h.dispose();
});

for(const status of ["approved","rejected","expired"]){
 test(`reload discovers exact dispatched ${status} request when overview has no open purchase`,async()=>{
  const stored=JSON.stringify({version:5,owner:{subject:owner},submitted:{requestCode:"CSA-SUBMITTED"}});
  const h=recovery({stored,lookup:async code=>({requestCode:code,status})});h.render();const result=await settle(h);
  assert.equal(result.ready,true);assert.equal(result.value.status,status);assert.deepEqual(h.calls,["overview","CSA-SUBMITTED"]);
  assert.deepEqual(JSON.parse(h.local.getItem(pending.csaPendingStorageKey(owner))),{version:4,owner:{subject:owner},reference:{requestCode:"CSA-SUBMITTED"}});h.dispose();
 });
}
test("submitted 404 stays unresolved, while an unexpected failure remains a retryable error",async()=>{
 const stored=JSON.stringify({version:5,owner:{subject:owner},submitted:{requestCode:"CSA-SUBMITTED"}});
 const absent=recovery({stored,lookup:async()=>null});absent.render();const a=await settle(absent);
 assert.equal(a.reconciled,true);assert.equal(a.ready,false);assert.equal(a.unresolved,true);assert.equal(a.error,false);
 assert.equal(absent.local.getItem(pending.csaPendingStorageKey(owner)),stored);absent.dispose();
 const failed=recovery({stored,lookup:async()=>{throw Error("offline")}});failed.render();const f=await settle(failed);
 assert.equal(f.reconciled,false);assert.equal(f.ready,false);assert.equal(f.error,true);failed.dispose();
});
test("official open, submitted attempt and previous hint are all reconciled without abandoning a missing dispatch",async()=>{
 const stored=JSON.stringify({version:5,owner:{subject:owner},reference:{requestCode:"CSA-PREVIOUS"},submitted:{requestCode:"CSA-SUBMITTED"}});
 const h=recovery({stored,upcoming:[{kind:"purchase_request",requestCode:"CSA-OPEN"}],lookup:async code=>code==="CSA-SUBMITTED"?null:{requestCode:code,status:code==="CSA-OPEN"?"payment_confirmed":"expired"}});
 h.render();const result=await settle(h);
 assert.equal(result.value.requestCode,"CSA-OPEN");assert.equal(result.ready,false);assert.equal(result.unresolved,true);
 assert.deepEqual(h.calls,["overview","CSA-OPEN","CSA-SUBMITTED","CSA-PREVIOUS"]);
 assert.equal(JSON.parse(h.local.getItem(pending.csaPendingStorageKey(owner))).submitted.requestCode,"CSA-SUBMITTED");h.dispose();
});
test("unavailable storage keeps the current-document exact attempt and cannot authorize absence",async()=>{
 const h=recovery({blockedStorage:true,lookup:async()=>null});h.setSubmitted({requestCode:"CSA-MEMORY",phase:"in_flight"});h.render();let result=await settle(h);
 assert.equal(result.ready,false);assert.equal(result.unresolved,true);assert.ok(h.calls.includes("CSA-MEMORY"));
 h.setSubmitted({requestCode:"CSA-MEMORY",phase:"unresolved"});h.render();result=await settle(h);
 assert.equal(result.ready,false);assert.equal(result.unresolved,true);h.dispose();
});
test("early exact success cannot release the single-flight boundary until HTTP confirmation settles",async()=>{
 const h=recovery({lookup:async code=>({requestCode:code,status:"approved"})});h.setSubmitted({requestCode:"CSA-MEMORY",phase:"in_flight"});h.render();let result=await settle(h);
 assert.equal(result.value.status,"approved");assert.equal(result.ready,false);assert.equal(result.unresolved,false);
 h.setSubmitted({requestCode:"CSA-MEMORY",phase:"unresolved"});h.render();result=await settle(h);
 assert.equal(result.ready,true);assert.equal(result.value.status,"approved");h.dispose();
});

test("blocked owner storage without an exact memory code cannot prove safe absence on reload",async()=>{
 const h=recovery({blockedStorage:true});h.render();const result=await settle(h);
 assert.equal(result.ready,false);assert.equal(result.error,true);assert.equal(result.value,null);h.dispose();
});
test("failed guest session storage cleanup does not hide a readable durable owner dispatch",async()=>{
 const stored=JSON.stringify({version:5,owner:{subject:owner},submitted:{requestCode:"CSA-DURABLE"}});
 const h=recovery({stored,lookup:async code=>({requestCode:code,status:"approved"})});
 // The real hook must isolate cleanup errors from the owner-reference read.
 h.failGuestCleanup();h.render();const result=await settle(h);
 assert.equal(result.value.requestCode,"CSA-DURABLE");assert.equal(result.value.status,"approved");assert.ok(h.calls.includes("CSA-DURABLE"));h.dispose();
});

for(const status of ['approved','rejected','expired']){
 test(`C02 ${status} history stays distinct from the newer unresolved attempt`,async()=>{
  const stored=JSON.stringify({version:6,owner:{subject:owner},reference:{requestCode:'CSA-HISTORY'},submitted:{requestCode:'CSA-NEW',phase:'submitted'}});
  const h=recovery({stored,lookup:async code=>code==='CSA-HISTORY'?{requestCode:code,status}:null});
  try{
   h.render();const result=await settle(h);assert.equal(result.historical.requestCode,'CSA-HISTORY');assert.equal(result.official,null);assert.equal(result.verified,null);
   assert.equal(result.ready,false);assert.equal(result.unresolved,true);assert.deepEqual([...result.submittedRequestCodes],['CSA-NEW']);assert.equal(result.reconciled,true);
   assert.equal(pending.resolveCsaPaymentAttempt(h.local.getItem(pending.csaPendingStorageKey(owner)),{subject:owner}).requestCode,'CSA-NEW');
  }finally{h.dispose()}
 });
}
for(const phase of ['prepared','rejected']){
 test(`C02 durable ${phase} phase survives memory loss and remains separate from authoritative existence`,async()=>{
  const code='csa_payment_quote_identity_mismatch';
  const stored=JSON.stringify({version:7,owner:{subject:owner},submitted:{requestCode:'CSA-EXACT',phase,...(phase==='rejected'?{rejectionCode:code}:{})}});
  const h=recovery({stored,lookup:async()=>null});
  try{
   h.render();const result=await settle(h);assert.equal(result.ready,false);assert.equal(result.reconciled,true);assert.equal(result.value,null);
   assert.equal(result.attempts[0].phase,phase);assert.equal(result.unresolved,false);assert.equal(result.rejected?.rejectionCode??null,phase==='rejected'?code:null);
   assert.equal(h.local.getItem(pending.csaPendingStorageKey(owner)),stored);
  }finally{h.dispose()}
 });
}
test('C02 same-owner storage refresh keeps both distinct attempts while another owner cannot adopt them',async()=>{
 const h=recovery({lookup:async()=>null});
 try{
  h.setSubmitted({requestCode:'CSA-MEMORY',phase:'unresolved'});h.render();await settle(h);
  const newer=JSON.stringify({version:5,owner:{subject:owner},submitted:{requestCode:'CSA-NEWER'}});h.local.setItem(pending.csaPendingStorageKey(owner),newer);
  h.events.get('storage')({key:pending.csaPendingStorageKey(owner)});h.render();let result=await settle(h);
  assert.deepEqual([...result.submittedRequestCodes],['CSA-MEMORY','CSA-NEWER']);assert.equal(result.ready,false);assert.equal(h.local.getItem(pending.csaPendingStorageKey(owner)),newer);
  h.setSubmitted(null);h.auth.session={subject:other};h.nfv.accountSessionKey=other;h.render();result=await settle(h);
  assert.equal(result.ready,true);assert.deepEqual([...result.submittedRequestCodes],[]);assert.equal(result.rejected,null);
 }finally{h.dispose()}
});

// C03: use the real hook and actual storage helpers for every independent exact outcome.
for(const [a,b] of [['approved','approved'],['approved','rejected'],['rejected','approved'],['approved',null],[null,'approved'],[null,null]]){
 test(`C03 older memory A ${a} and newer durable B ${b} retain the correct exact outcome`,async()=>{
  const stored=JSON.stringify({version:7,owner:{subject:owner},submitted:{requestCode:'CSA-B',phase:'submitted'}});
  const h=recovery({stored,lookup:async code=>{const status=code==='CSA-A'?a:b;return status?{requestCode:code,status}:null}});
  try{
   h.setSubmitted({requestCode:'CSA-A',phase:'unresolved'});h.render();let result=await settle(h);
   assert.equal(result.memoryValue?.status??null,a);assert.equal(result.durableValue?.status??null,b);
   assert.deepEqual([...result.submittedRequestCodes],[...(!a?['CSA-A']:[]),...(!b?['CSA-B']:[])]);
   let raw=JSON.parse(h.local.getItem(pending.csaPendingStorageKey(owner)));
   if(b){assert.equal(raw.reference.requestCode,'CSA-B');assert.equal(raw.submitted?.requestCode??null,a?null:'CSA-A')}
   else assert.equal(raw.submitted.requestCode,'CSA-B');
   h.events.get('storage')({key:pending.csaPendingStorageKey(owner)});h.render();result=await settle(h);
   raw=JSON.parse(h.local.getItem(pending.csaPendingStorageKey(owner)));
   if(b){assert.equal(raw.reference.requestCode,'CSA-B');if(a)assert.equal(result.value.requestCode,'CSA-B')}
   assert.equal(result.ready,!!a&&!!b);
  }finally{h.dispose()}
 });
}
for(const [official,other] of [['CSA-A','approved'],['CSA-A',null],['CSA-B','rejected']]){
 test(`C03 official open ${official} and the other exact ${other} never label verified codes as unresolved`,async()=>{
  const stored=JSON.stringify({version:7,owner:{subject:owner},submitted:{requestCode:'CSA-B',phase:'submitted'}});
  const h=recovery({stored,upcoming:[{kind:'purchase_request',requestCode:official}],lookup:async code=>{const status=code===official?'payment_confirmed':other;return status?{requestCode:code,status}:null}});
  try{
   h.setSubmitted({requestCode:'CSA-A',phase:'unresolved'});h.render();const result=await settle(h);
   assert.equal(result.open.requestCode,official);assert.equal(result.value.requestCode,official);
   assert.deepEqual([...result.submittedRequestCodes],other?[]:[official==='CSA-A'?'CSA-B':'CSA-A']);
   const raw=JSON.parse(h.local.getItem(pending.csaPendingStorageKey(owner)));
   if(official==='CSA-A'&&other)assert.equal(raw.reference.requestCode,'CSA-B');
   else if(!other)assert.equal(raw.submitted.requestCode,'CSA-B');
  }finally{h.dispose()}
 });
}
for(const memoryPhase of ['prepared','exposed','rejected']){
 test(`C03 durable submitted dominates same-code memory ${memoryPhase}`,async()=>{
  const stored=JSON.stringify({version:7,owner:{subject:owner},submitted:{requestCode:'CSA-SAME',phase:'submitted'}});
  const h=recovery({stored,lookup:async()=>null});
  try{
   h.setSubmitted({requestCode:'CSA-SAME',phase:memoryPhase,...(memoryPhase==='rejected'?{rejectionCode:'coupon_invalid'}:{})});h.render();const result=await settle(h);
   assert.equal(result.attempts[0].phase,'submitted');assert.deepEqual([...result.submittedRequestCodes],['CSA-SAME']);assert.deepEqual([...result.preparations],[]);assert.equal(result.rejected,null);assert.equal(result.ready,false);assert.equal(h.local.getItem(pending.csaPendingStorageKey(owner)),stored);
  }finally{h.dispose()}
 });
}
test('C03 a stale verified read cannot authorize checkout after a newer write',async()=>{
 let finish;const delayed=new Promise(resolve=>{finish=resolve});
 const h=recovery({stored:JSON.stringify({version:7,owner:{subject:owner},submitted:{requestCode:'CSA-OLD',phase:'submitted'}}),lookup:()=>delayed});
 try{
  h.render();const newer=JSON.stringify({version:7,owner:{subject:owner},submitted:{requestCode:'CSA-NEW',phase:'submitted'}});h.local.setItem(pending.csaPendingStorageKey(owner),newer);
  finish({requestCode:'CSA-OLD',status:'approved'});const result=await settle(h);
  assert.equal(h.local.getItem(pending.csaPendingStorageKey(owner)),newer);assert.equal(result.ready,false);assert.equal(result.error,true);
 }finally{h.dispose()}
});
test('C03 an unexposed partial preparation is retired when fresh authority finds another open purchase',async()=>{
 const stored=JSON.stringify({version:7,owner:{subject:owner},submitted:{requestCode:'CSA-UNEXPOSED',phase:'prepared'}});
 const h=recovery({stored,upcoming:[{kind:'purchase_request',requestCode:'CSA-OPEN'}],lookup:async code=>code==='CSA-OPEN'?{requestCode:code,status:'payment_confirmed'}:null});
 try{
  h.render();const result=await settle(h);assert.equal(result.open.requestCode,'CSA-OPEN');assert.deepEqual([...result.preparations],[]);
  const raw=JSON.parse(h.local.getItem(pending.csaPendingStorageKey(owner)));assert.equal(raw.submitted.phase,'cancelled');assert.equal(raw.submitted.requestCode,'CSA-UNEXPOSED');assert.equal(raw.reference.requestCode,'CSA-OPEN');
 }finally{h.dispose()}
});

test('C03 memory submission cannot be downgraded by same-code durable rejection',async()=>{
 const stored=JSON.stringify({version:7,owner:{subject:owner},submitted:{requestCode:'CSA-SAME',phase:'rejected',rejectionCode:'coupon_invalid'}});
 const h=recovery({stored,lookup:async()=>null});
 try{h.setSubmitted({requestCode:'CSA-SAME',phase:'unresolved'});h.render();const result=await settle(h);assert.equal(result.attempts[0].phase,'submitted');assert.equal(result.rejected,null);assert.deepEqual([...result.submittedRequestCodes],['CSA-SAME']);assert.equal(result.ready,false);assert.equal(h.local.getItem(pending.csaPendingStorageKey(owner)),stored)}finally{h.dispose()}
});

test('C03 recovery writer shares the cancellation lock and cannot resurrect an exposed reference',async()=>{
 const stored=JSON.stringify({version:7,owner:{subject:owner},submitted:{requestCode:'CSA-PREPARED',phase:'exposed'}});
 const h=recovery({stored,upcoming:[{kind:'purchase_request',requestCode:'CSA-OPEN'}],lookup:async code=>code==='CSA-OPEN'?{requestCode:code,status:'payment_confirmed'}:null});
 try{
  const lockName=`nfv:csa-attempt:${owner}`;h.locks.held.add(lockName);h.render();const result=await settle(h);
  assert.equal(result.cleanupError,true);assert.equal(h.local.getItem(pending.csaPendingStorageKey(owner)),stored);
  // The other document owning this lock abandons the exact undispatched quote.
  assert.equal(pending.cancelCsaPrepared(h.local,owner,'CSA-PREPARED',stored,true),true);h.locks.held.delete(lockName);
  h.events.get('storage')({key:pending.csaPendingStorageKey(owner)});h.render();await settle(h);
  const raw=JSON.parse(h.local.getItem(pending.csaPendingStorageKey(owner)));assert.equal(raw.submitted.phase,'cancelled');assert.equal(raw.submitted.requestCode,'CSA-PREPARED');assert.equal(raw.reference.requestCode,'CSA-OPEN');
 }finally{h.dispose()}
});

test('malformed v7 phase cannot be treated as authoritative absence',async()=>{
 const stored=JSON.stringify({version:7,owner:{subject:owner},submitted:{requestCode:'CSA-001',phase:['submitted']}});
 const h=recovery({stored,lookup:async()=>null});
 try{
  h.render();const result=await settle(h);
  assert.equal(result.ready,false);assert.equal(result.error,true);
  assert.equal(h.local.getItem(pending.csaPendingStorageKey(owner)),stored);
 }finally{h.dispose()}
});

const scopedOwnerKey=pending.csaPendingStorageKey(owner);
const ownerRecord=(fields,version=7)=>JSON.stringify({version,owner:{subject:owner},...fields});
const officialOverview=[{kind:"purchase_request",requestCode:"CSA-OPEN"}];
const ownerStatus=(requestCode,status="approved")=>({requestCode,status});

for(const [problem,stored,codes] of [
 ["invalid_json","{",[]],
 ["invalid_submitted_reference",ownerRecord({reference:{requestCode:"CSA-HISTORY"},submitted:{requestCode:"CSA-ATTEMPT",phase:["submitted"]}}),["CSA-ATTEMPT","CSA-HISTORY"]],
 ["invalid_reference",ownerRecord({reference:{requestCode:"../foreign"},submitted:{requestCode:"CSA-ATTEMPT",phase:"submitted"}}),["CSA-ATTEMPT"]],
 ["invalid_rejected_reference",ownerRecord({reference:{requestCode:"CSA-HISTORY"},submitted:{requestCode:"CSA-ATTEMPT",phase:"rejected",rejectionCode:["coupon_invalid"]}}),["CSA-ATTEMPT","CSA-HISTORY"]],
 ["invalid_submitted_operation",ownerRecord({submitted:{requestCode:"CSA-ATTEMPT",phase:"submitted",operationId:"wrong"}}),["CSA-ATTEMPT"]],
 ["invalid_owner_envelope",JSON.stringify({version:7,owner:{subject:other},reference:{requestCode:"CSA-FOREIGN"}}),[]],
]){
 test(`C06 F01 ${problem} preserves official open authority and independent same-owner codes`,async()=>{
  const h=recovery({stored,upcoming:officialOverview,lookup:async code=>code==="CSA-OPEN"?ownerStatus(code,"payment_confirmed"):null});
  try{
   let writes=0;h.local.setItem=()=>writes++;h.local.removeItem=()=>writes++;
   h.render();const result=await settle(h);
   assert.deepEqual(h.calls,["overview","CSA-OPEN",...codes]);
   assert.equal(result.value.requestCode,"CSA-OPEN");assert.equal(result.open.status,"payment_confirmed");
   assert.equal(result.storageAvailable,true);assert.equal(result.storageProblem,problem);
   assert.equal(result.ready,false);assert.equal(result.reconciled,false);assert.equal(result.error,true);
   assert.equal(writes,0);assert.equal(h.local.getItem(scopedOwnerKey),stored);
  }finally{h.dispose()}
 });
}

for(const [stored,problem,codes] of [
 ["{","invalid_json",[]],
 [ownerRecord({reference:{requestCode:"CSA-FUTURE"},submitted:{requestCode:"CSA-MAYBE",phase:"future"}},9),"unsupported_version",["CSA-MAYBE","CSA-FUTURE"]],
]){
 test(`C06 F01 ${problem} without an official purchase blocks replacement until repaired`,async()=>{
  const h=recovery({stored,lookup:async()=>null});
  try{
   h.render();const result=await settle(h);
   assert.deepEqual(h.calls,["overview",...codes]);
   assert.equal(result.value,null);assert.equal(result.ready,false);assert.equal(result.error,true);
   assert.equal(result.storageProblem,problem);assert.equal(h.local.getItem(scopedOwnerKey),stored);
  }finally{h.dispose()}
 });
}

test("C06 F01 verified memory evidence stays visible alongside malformed storage",async()=>{
 const h=recovery({stored:"",lookup:async code=>ownerStatus(code)});
 try{
  h.setSubmitted({requestCode:"CSA-MEMORY",phase:"unresolved",operationId:owner});h.render();
  const result=await settle(h);
  assert.deepEqual(h.calls,["overview","CSA-MEMORY"]);
  assert.equal(result.memoryValue.requestCode,"CSA-MEMORY");assert.equal(result.value.status,"approved");
  assert.equal(result.attempts[0].operationId,owner);assert.equal(result.unresolved,false);assert.equal(result.ready,false);
  assert.equal(result.storageProblem,"invalid_json");assert.equal(h.local.getItem(scopedOwnerKey),"");
 }finally{h.dispose()}
});

test("C06 F01 direct fresh reconciliation keeps official authority when the localStorage getter throws",async()=>{
 const h=recovery({upcoming:officialOverview,lookup:async code=>code==="CSA-OPEN"?ownerStatus(code,"pending"):null});
 try{
  Object.defineProperty(h.browser,"localStorage",{get(){throw Error("storage getter denied")}});
  const result=await h.directRead("CSA-EXACT");
  assert.deepEqual(h.calls,["overview","CSA-OPEN","CSA-EXACT"]);
  assert.equal(result.storageAvailable,false);assert.equal(result.storageProblem,"unavailable");
  assert.equal(result.error,true);assert.equal(result.value.requestCode,"CSA-OPEN");assert.equal(result.outcomes.get("CSA-EXACT"),null);
 }finally{h.dispose()}
});

for(const failure of ["write","readback"]){
 test(`C06 F01 ${failure} failure preserves known authority, blocks actions and recovers on Retry`,async()=>{
  const h=recovery({upcoming:officialOverview,lookup:async code=>ownerStatus(code,"pending")});
  try{
   const original={...h.local};let written=false,writes=0;
   h.local.setItem=(key,value)=>{writes++;if(failure==="write")throw Error("write unavailable");original.setItem(key,value);written=true};
   h.local.getItem=key=>{if(written&&key===scopedOwnerKey)throw Error("readback unavailable");return original.getItem(key)};
   h.render();const failed=await settle(h);
   assert.equal(failed.value.requestCode,"CSA-OPEN");assert.equal(failed.cleanupError,true);assert.equal(failed.ready,false);
   assert.equal(writes,1);assert.equal(original.getItem(scopedOwnerKey)!==null,failure==="readback");
   Object.assign(h.local,original);
   failed.retry();assert.equal(failed.isCurrent(),false);h.render();const recovered=await settle(h);
   assert.equal(recovered.cleanupError,false);assert.equal(recovered.error,false);assert.equal(recovered.open.requestCode,"CSA-OPEN");
   assert.equal(JSON.parse(h.local.getItem(scopedOwnerKey)).reference.requestCode,"CSA-OPEN");
  }finally{h.dispose()}
 });
}

test("C06 F01 unrelated fallback owner survives while the current owner can reconcile",async()=>{
 const legacy=JSON.stringify({version:7,owner:{subject:other},submitted:{requestCode:"CSA-FOREIGN",phase:"submitted"}});
 const h=recovery({legacy,lookup:async code=>ownerStatus(code,"pending")});
 try{
  h.render();const initial=await settle(h);
  assert.equal(initial.ready,true);assert.equal(initial.storageProblem,null);assert.deepEqual(h.calls,[]);
  h.setOverview({active:null,upcoming:officialOverview});initial.retry();h.render();const result=await settle(h);
  assert.deepEqual(h.calls,["overview","CSA-OPEN"]);assert.equal(result.value.requestCode,"CSA-OPEN");
  assert.equal(h.local.getItem(pending.CSA_PENDING_STORAGE_KEY),legacy);
  assert.equal(JSON.parse(h.local.getItem(scopedOwnerKey)).owner.subject,owner);
 }finally{h.dispose()}
});

for(const [stored,status,role] of [
 [ownerRecord({reference:{requestCode:"CSA-EXACT"}}),"pending","historical"],
 [ownerRecord({submitted:{requestCode:"CSA-EXACT",phase:"submitted"}}),"approved","durableValue"],
]){
 test(`C06 F02 overview 502 still reconciles ${role} and Retry persists only complete recovery`,async()=>{
  const error=Object.assign(Error("upstream_unavailable"),{status:502,source:"backend"});
  const h=recovery({stored,cached:false,fail:error,lookup:async code=>ownerStatus(code,status)});
  try{
   h.render();const partial=await settle(h);
   assert.deepEqual(h.calls,["overview","CSA-EXACT"]);
   assert.equal(partial[role].requestCode,"CSA-EXACT");assert.equal(partial.value.status,status);
   assert.equal(partial.error,true);assert.equal(partial.ready,false);assert.equal(h.local.getItem(scopedOwnerKey),stored);
   h.setOverviewFailure(false);partial.retry();h.render();const recovered=await settle(h);
   assert.deepEqual(h.calls,["overview","CSA-EXACT","overview","CSA-EXACT"]);
   assert.equal(recovered.error,false);assert.equal(recovered.reconciled,true);
   assert.equal(JSON.parse(h.local.getItem(scopedOwnerKey)).reference.requestCode,"CSA-EXACT");
  }finally{h.dispose()}
 });
}

test("C06 F02 a failed first exact read leaves later authority visible without overwriting durable evidence",async()=>{
 const stored=ownerRecord({reference:{requestCode:"CSA-HISTORY"},submitted:{requestCode:"CSA-DURABLE",phase:"submitted"}});
 const h=recovery({stored,lookup:async code=>{
  if(code==="CSA-MEMORY")throw Object.assign(Error("not_found"),{status:404,source:"bff"});
  return code==="CSA-DURABLE"?ownerStatus(code):null;
 }});
 try{
  h.setSubmitted({requestCode:"CSA-MEMORY",phase:"unresolved"});h.render();const result=await settle(h);
  assert.deepEqual(h.calls,["overview","CSA-MEMORY","CSA-DURABLE","CSA-HISTORY"]);
  assert.equal(result.outcomes.has("CSA-MEMORY"),false);assert.equal(result.outcomes.get("CSA-HISTORY"),null);
  assert.equal(result.verified.requestCode,"CSA-DURABLE");assert.equal(result.value.status,"approved");
  assert.deepEqual([...result.submittedRequestCodes],["CSA-MEMORY"]);
  assert.equal(result.ready,false);assert.equal(result.error,true);assert.equal(h.local.getItem(scopedOwnerKey),stored);
 }finally{h.dispose()}
});

test("C06 F02 actual official open evidence wins after an independent historical lookup fails",async()=>{
 const stored=ownerRecord({reference:{requestCode:"CSA-HISTORY"}});
 const h=recovery({stored,upcoming:officialOverview,lookup:async code=>{
  if(code==="CSA-HISTORY")throw Error("invalid_response");
  return ownerStatus(code,"payment_confirmed");
 }});
 try{
  h.render();const result=await settle(h);
  assert.deepEqual(h.calls,["CSA-OPEN","CSA-HISTORY"]);
  assert.equal(result.official.requestCode,"CSA-OPEN");assert.equal(result.value.requestCode,"CSA-OPEN");assert.equal(result.error,true);
  assert.equal(result.ready,false);assert.equal(h.local.getItem(scopedOwnerKey),stored);
 }finally{h.dispose()}
});

test("C06 F02 a code shared across every evidence source has one authenticated lookup",async()=>{
 const stored=ownerRecord({reference:{requestCode:"CSA-SAME"},submitted:{requestCode:"csa-same",phase:"submitted"}});
 const h=recovery({stored,upcoming:[{kind:"purchase_request",requestCode:"CSA-SAME"}],lookup:async code=>ownerStatus(code,"pending")});
 try{
  h.setSubmitted({requestCode:"csa-SAME",phase:"unresolved"});
  const result=await h.directRead("CSA-SAME");
  assert.deepEqual(h.calls,["overview","CSA-SAME"]);assert.equal(result.error,false);
  for(const role of ["official","open","memoryValue","durableValue","historical","verified","value"])assert.equal(result[role].requestCode,"CSA-SAME");
 }finally{h.dispose()}
});

for(const interruption of ["binding","owner","pagehide","retired document","retry"]){
 test(`C06 F02 ${interruption} stops later exact reads from the old reconciliation`,async()=>{
  let finish;const first=new Promise(resolve=>{finish=resolve});
  const stored=ownerRecord({reference:{requestCode:"CSA-HISTORY"}});
  const h=recovery({stored,upcoming:officialOverview,lookup:()=>first});
  try{
   const old=h.render();assert.deepEqual(h.calls,["CSA-OPEN"]);
   if(interruption==="pagehide")h.events.get("pagehide")();
   else if(interruption==="retired document")h.retirePage();
   else if(interruption==="retry")old.retry();
   else{
    h.auth.session={subject:interruption==="binding"?owner:other,binding:"different-login"};
    h.nfv.accountSessionKey=h.auth.session.subject;
    h.nfv.ui.accountFetchState.csa="loading";h.render();
   }
   finish(ownerStatus("CSA-OPEN","payment_confirmed"));await new Promise(resolve=>setImmediate(resolve));
   assert.deepEqual(h.calls,["CSA-OPEN"]);assert.equal(h.local.getItem(scopedOwnerKey),stored);
  }finally{h.dispose()}
 });
}

test("C06 F02 direct recovery drops private authority when its captured session retires mid-pass",async()=>{
 let finish;const first=new Promise(resolve=>{finish=resolve});
 let startLookup;const lookupStarted=new Promise(resolve=>{startLookup=resolve});
 const h=recovery({upcoming:officialOverview,lookup:code=>{startLookup(code);return first}});
 try{
  const read=h.directRead("CSA-NEXT");
  const started=await Promise.race([lookupStarted,read.then(()=>assert.fail("Recovery finished before starting the exact lookup"))]);
  assert.equal(started,"CSA-OPEN");
  assert.deepEqual(h.calls,["overview","CSA-OPEN"]);h.retirePage();finish(ownerStatus("CSA-OPEN","pending"));
  const result=await read;
  assert.deepEqual(h.calls,["overview","CSA-OPEN"]);assert.equal(result.outcomes.size,0);assert.equal(result.value,null);assert.equal(result.error,true);
 }finally{h.dispose()}
});

test("C06 F02 an unrelated historical terminal cannot replace the current exact memory outcome",async()=>{
 const stored=ownerRecord({reference:{requestCode:"CSA-HISTORY"}});
 const h=recovery({stored,lookup:async code=>ownerStatus(code,code==="CSA-HISTORY"?"expired":"approved")});
 try{
  h.setSubmitted({requestCode:"CSA-MEMORY",phase:"unresolved"});h.render();const result=await settle(h);
  assert.equal(result.historical.requestCode,"CSA-HISTORY");assert.equal(result.verified.requestCode,"CSA-MEMORY");
  assert.equal(result.value.requestCode,"CSA-MEMORY");assert.equal(result.ready,true);
  assert.equal(JSON.parse(h.local.getItem(scopedOwnerKey)).reference.requestCode,"CSA-MEMORY");
 }finally{h.dispose()}
});
