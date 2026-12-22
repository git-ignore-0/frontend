import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";

const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),"utf8");
const require=createRequire(import.meta.url),ts=require("typescript");
function load(path,resolve=()=>({}),globals={}){
 const exports={};
 vm.runInNewContext(ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{...globals,exports,URLSearchParams,require:name=>name==="react/jsx-runtime"?{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})}:resolve(name)});
 return exports;
}

test("CSA purchase and tracker are dedicated public routes",()=>{
 for(const path of ["app/csa/purchase/[locale]/page.tsx","app/csa/track/[locale]/page.tsx"])assert.equal(existsSync(new URL(`../${path}`,import.meta.url)),true,path);
 const purchase=read("app/csa/purchase/[locale]/page.tsx"),tracker=read("app/csa/track/[locale]/page.tsx");
 assert.match(purchase,/csaFlowMetadata\("purchase",locale\)/);
 assert.match(purchase,/<NFVApp initialPage="csa" initialLocale=/);
 assert.match(purchase,/<CsaPurchasePage/);
 assert.match(purchase,/initialPackagePage/);
 assert.match(tracker,/csaFlowMetadata\("track",locale\)/);
 assert.match(tracker,/<NFVApp initialPage="csa" initialLocale=/);
 assert.match(tracker,/<CsaTrackerPublicPage/);
});

test("public CSA page wrappers contain no Account navigation chrome",()=>{
 const purchase=read("src/screens/csa/CsaPurchasePage.tsx"),tracker=read("src/screens/csa/CsaTrackerPublicPage.tsx");
 assert.match(purchase,/csa-purchase-page/);
 assert.match(tracker,/csa-tracker-public-page/);
 assert.doesNotMatch(purchase+tracker,/account-side|GuestAuthActions|account-mobile-hub/);
});

test("purchase route passes exact public IDs and malformed-selection state without adopting an owner resume",async()=>{
 const navigation=load("src/lib/csa-navigation.ts"),route=load("app/csa/purchase/[locale]/page.tsx",name=>{
  if(name==="@/lib/csa-navigation")return navigation;
  if(name==="next/navigation")return {notFound(){throw Error("not-found")}};
  if(name==="../../../NFVApp")return {NFVApp:"NFVApp"};
  if(name==="@/screens/csa/CsaPurchasePage")return {CsaPurchasePage:"CsaPurchasePage"};
  return {};
 });
 const packageId="11111111-1111-4111-8111-111111111111",priceOptionId="22222222-2222-4222-8222-222222222222",paymentPlanId="33333333-3333-4333-8333-333333333333";
 const query={package:packageId,page:"3",option:priceOptionId,plan:paymentPlanId};
 const props=async searchParams=>(await route.default({params:Promise.resolve({locale:"en"}),searchParams:Promise.resolve(searchParams)})).props.children.props;
 const exact=await props(query);
 assert.equal(exact.locale,"en");assert.equal(exact.initialPackagePage,3);
 assert.equal(JSON.stringify(exact.initialSelection),JSON.stringify({packageId,priceOptionId,paymentPlanId}));
 assert.equal(exact.initialSelectionInvalid,false);assert.equal(exact.initialSelectionResume,false);
 assert.equal((await props({...query,continue:"1"})).initialSelectionResume,true);
 assert.equal((await props({...query,resume:paymentPlanId})).initialSelectionResume,false);
 assert.equal((await props({...query,continue:"1",resume:paymentPlanId})).initialSelectionInvalid,true);
 const legacy=await props({package:packageId,page:"3"});assert.equal(legacy.initialSelection,null);assert.equal(legacy.initialPackageId,packageId);assert.equal(legacy.initialSelectionResume,false);
 const invalid=await props({...query,option:[priceOptionId,priceOptionId]});assert.equal(invalid.initialSelectionInvalid,true);assert.equal(invalid.initialSelection,null);assert.equal(invalid.initialSelectionResume,false);
 await assert.rejects(()=>route.default({params:Promise.resolve({locale:"fr"}),searchParams:Promise.resolve(query)}),/not-found/);
});

test("CSA landing keeps guests on the page until they choose a dialog action",async()=>{
 const {csaPurchaseHref}=load("src/lib/csa-navigation.ts");
 for(const [locale,href] of [["vi",csaPurchaseHref("vi","aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",2)],["en",csaPurchaseHref("en","aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",2)]]){
  for(const result of ["guest","expired","authenticated","unauthorized","session_changed","error"]){
   const visits=[],trigger={},refs=[];
   let state,index,checks=0;
   const auth={status:["guest","expired"].includes(result)?result:"authenticated",expire(){auth.status="expired"}};
   const {useCsaPurchaseEntry:renderEntry}=load("src/screens/csa/useCsaPurchaseEntry.tsx",name=>{
    if(name==="react")return {
     useRef:value=>refs[index++]??={current:value},
     useState:value=>[state??value,next=>{state=next}],
     useEffect:fn=>fn()
    };
    if(name==="@/auth/AuthProvider")return {useAuth:()=>auth};
    if(name==="@/auth/auth-service")return {getSession:async()=>{
     checks++;
     if(result==="authenticated")return {subject:"member"};
     throw {code:result};
    },isUnauthorized:error=>error.code==="unauthorized"};
    if(name==="@/components/auth/SignInRequiredDialog")return {SignInRequiredDialog:"dialog"};
    if(name==="@/components/UI")return {Button:"button"};
    throw Error(name);
   },{window:{location:{assign:url=>visits.push(url)}}});
   const render=()=>{index=0;return renderEntry(locale)};
   const click=render().purchaseButton(href,"Choose").props.onClick({currentTarget:trigger});
   assert.deepEqual(visits,[]);
   await click;
   assert.equal(checks,["guest","expired"].includes(result)?0:1);
   const {dialog}=render();
   assert.deepEqual(visits,result==="authenticated"?[href]:[]);
   if(result==="authenticated"||result==="error"){assert.ok(!dialog);continue}
   assert.equal(dialog.type,"dialog");
   assert.equal(dialog.props.returnTo,href);
   assert.equal(dialog.props.returnRef.current,trigger);
   dialog.props.onClose();
   assert.ok(!render().dialog);
   assert.deepEqual(visits,[]);
  }
 }
});
