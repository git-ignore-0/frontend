import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import vm from "node:vm";
import test from "node:test";
const require=createRequire(import.meta.url),ts=require("typescript"),root=resolve(new URL("..",import.meta.url).pathname);
const owner="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",other="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const source=file=>readFileSync(resolve(root,file),"utf8");
const compile=file=>ts.transpileModule(source(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
function storage(){const values=new Map();return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)}}
function pendingStorage(){const exports={};vm.runInNewContext(compile("src/screens/account-csa/csa-pending-storage.ts"),{exports,require,JSON});return exports}
const pending=pendingStorage();
function recovery({upcoming=[],cached=true,fail=false,stored=null,blockedStorage=false,lookup}={}){
 let cursor=0,effects=[],states=[],refs=[],slots=[],calls=[];
 const events=new Map(),local=storage(),sessionStorage=storage();
 if(stored)local.setItem(pending.csaPendingStorageKey(owner),stored);
 const browser={localStorage:blockedStorage?{getItem(){throw Error("blocked")},setItem(){throw Error("blocked")},removeItem(){throw Error("blocked")}}:local,sessionStorage,addEventListener:(name,fn)=>events.set(name,fn),removeEventListener:name=>events.delete(name)};
 const auth={status:"authenticated",session:{subject:owner},lastConfirmedSubject:owner},nfv={ui:{locale:"vi",accountFetchState:{csa:cached?"ready":"error"}},data:{csa:cached?{active:null,upcoming}:null},accountSessionKey:owner};
 let overview={active:null,upcoming};
 const react={useRef:value=>{const i=cursor++;return refs[i]??={current:value}},useState:value=>{const i=cursor++;if(!(i in states))states[i]=typeof value==="function"?value():value;return [states[i],next=>{states[i]=typeof next==="function"?next(states[i]):next}]},useEffect:(effect,deps)=>{const i=cursor++;if(!slots[i]||deps.some((v,j)=>v!==slots[i].deps[j])){effects.push(()=>{slots[i]?.cleanup?.();slots[i]={deps,cleanup:effect()}})}}};
 react.useLayoutEffect=react.useEffect;
 const exports={};vm.runInNewContext(compile("src/screens/account-csa/useCsaPendingPurchase.ts"),{exports,window:browser,require(name){if(name==="react")return react;if(name==="@/auth/AuthProvider")return {useAuth:()=>auth};if(name==="@/state/NFVContext")return {useNFV:()=>nfv};if(name==="./csa-pending-storage")return pending;if(name==="@/account/csa-service")return {getCsaOverview:async()=>{calls.push("overview");if(fail)throw Error("offline");return overview},getOwnedCsaPurchaseStatus:async code=>{calls.push(code);return lookup?lookup(code):{requestCode:code,status:"payment_confirmed"}}};throw Error(name)}});
 return {auth,nfv,calls,local,events,render(){cursor=0;const result=exports.useCsaPendingPurchase(auth.session?.subject??auth.lastConfirmedSubject??"");const run=effects;effects=[];run.forEach(effect=>effect());return result},setOverview(value){overview=value},dispose(){slots.forEach(slot=>slot?.cleanup?.())}};
}
async function settle(hook){await new Promise(resolve=>setImmediate(resolve));return hook.render()}

test("official pending is recovered without storage and without usage/contract/quota reads",async()=>{
 const h=recovery({upcoming:[{kind:"purchase_request",requestCode:"CSA-OFFICIAL",status:"pending"}],blockedStorage:true});
 assert.equal(h.render().ready,false);const result=await settle(h);
 assert.equal(result.ready,true);assert.equal(result.value.requestCode,"CSA-OFFICIAL");assert.deepEqual(h.calls,["CSA-OFFICIAL"]);
 h.dispose();
});
test("scheduled membership alone never blocks a new owner purchase",async()=>{
 const h=recovery({upcoming:[{kind:"membership",id:"future",status:"scheduled"}]});h.render();const result=await settle(h);
 assert.equal(result.ready,true);assert.equal(result.value,null);assert.deepEqual(h.calls,[]);h.dispose();
});
test("official pending beats a stale terminal browser reference",async()=>{
 const stored=JSON.stringify({version:4,owner:{subject:owner},reference:{requestCode:"CSA-OLD"}});
 const h=recovery({stored,upcoming:[{kind:"purchase_request",requestCode:"CSA-NEW"}]});h.render();const result=await settle(h);
 assert.equal(result.value.requestCode,"CSA-NEW");assert.deepEqual(h.calls,["CSA-NEW"]);h.dispose();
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
 const s=source("src/screens/Checkout.tsx");assert.match(s,/addressPrerequisite\?requestAddress\(\):submit\(\)/);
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
