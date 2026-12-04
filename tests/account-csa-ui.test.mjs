import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import test from "node:test";
import vm from "node:vm";
import {csaTestLocks} from "./csa-lock-fixture.mjs";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const require=createRequire(import.meta.url);
const React=require("react");
const jsxRuntime=require("react/jsx-runtime");
const {renderToStaticMarkup}=require("react-dom/server");
const ts=require("typescript");
const source=path=>readFileSync(join(root,path),"utf8");
const MEMBER_A="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",MEMBER_B="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const fixtureIds=new Map();
function fixtureId(label){if(!fixtureIds.has(label))fixtureIds.set(label,`00000000-0000-4000-8000-${String(fixtureIds.size+1).padStart(12,"0")}`);return fixtureIds.get(label);}
const accountStep=tree=>[tree?.props?.children].flat(Infinity).find(node=>node?.type?.name==="AccountCsaAccountStep")??tree;
const compile=(path,jsx=false)=>ts.transpileModule(source(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:jsx?ts.JsxEmit.ReactJSX:undefined}}).outputText;

function runModule(path,requireStub,globals={}){
 const exp={};
 vm.runInNewContext(compile(path,path.endsWith(".tsx")),{exports:exp,require:id=>
  id==="@/lib/phone-number"||id.endsWith("/phone-number.ts")?runModule("src/lib/phone-number.ts",()=>({})):requireStub(id),
 React,console,URL,URLSearchParams,queueMicrotask,...globals});
 return exp;
}

const packageModel=runModule("src/screens/csa/csa-packages-model.ts",id=>{throw new Error(`Unexpected package-model import ${id}`);});
const selectionModel=runModule("src/screens/account-csa/csa-selection-model.ts",id=>{
 if(id==="../csa/csa-packages-model")return packageModel;
 throw new Error(`Unexpected selection-model import ${id}`);
});
const shippingAddressModel=runModule("src/account/shipping-address-model.ts",id=>{throw new Error(`Unexpected shipping-address-model import ${id}`);});
const pendingStorage=runModule("src/screens/account-csa/csa-pending-storage.ts",id=>{
 throw new Error(`Unexpected pending-storage import ${id}`);
});
const accountReview=runModule("src/screens/account-csa/csa-account-review.ts",id=>{
 throw new Error(`Unexpected account-review import ${id}`);
});
const dateFormat=runModule("src/lib/date-format.ts",id=>{throw new Error(`Unexpected date-format import ${id}`);});
const termsModel=runModule("src/screens/account-csa/csa-terms-model.ts",id=>{throw new Error(`Unexpected terms-model import ${id}`);});
const realUI=runModule("src/components/UI.tsx",id=>{
 if(id==="react")return React;
 if(id==="react/jsx-runtime")return jsxRuntime;
 throw new Error(`Unexpected UI import ${id}`);
});

let hookState={status:"loading",page:null,retry:()=>{}};
let termsHookState={status:"loading",document:null,retry:()=>{}};
let hookCalls=[];
let renderedButtons=[];
const UI={
 MoneyLine:realUI.MoneyLine,
 ActionLink:({children,variant,small,...props})=>{void variant;void small;return React.createElement("a",props,children);},
 Button:({children,loading,variant,small,...props})=>{void loading;void variant;void small;renderedButtons.push({children,props});return React.createElement("button",props,children);},
 DataState:({kind="empty",title,description,action})=>React.createElement("div",{"data-kind":kind},title,description,action&&React.createElement("button",{onClick:action.onClick},action.label)),
 Icon:({name})=>React.createElement("span",{"data-icon":name}),
 Section:({title,description,children,className=""})=>React.createElement("section",{className},React.createElement("h2",null,title),description&&React.createElement("p",null,description),children),
 FormField:({label,children,className})=>React.createElement("label",{className},label,children),
 FormInput:props=>React.createElement("input",props),
 FormSelect:({children,...props})=>React.createElement("select",props,children),
};

const paymentPresentation=runModule("src/lib/payment-presentation.ts",()=>({}));
const transferPanel=runModule("src/components/BankTransferPanel.tsx",id=>{
 if(id==="@/state/NFVContext")return {useNFV:()=>({copyToClipboard:async()=>true})};
 if(id==="@/lib/payment-presentation")return paymentPresentation;
 if(id==="react")return React;
 if(id==="react/jsx-runtime")return jsxRuntime;
 if(id==="@/components/UI")return UI;
 throw Error(`Unexpected transfer import ${id}`);
});
const shippingFields=runModule("src/components/account/ShippingAddressFields.tsx",id=>{
 if(id==="react")return React;
 if(id==="react/jsx-runtime")return jsxRuntime;
 if(id==="@/components/UI")return UI;
 if(id==="@/account/shipping-address-model")return shippingAddressModel;
 if(id==="@/components/PhoneInput")return {PhoneInput:({state,onChange,...props})=>React.createElement("input",{...props,name:"phone",value:state.value,onChange:event=>onChange({value:event.target.value,entry:"ready"})})};
 if(id==="@/data/account-copy")return {copyText:(_locale,key)=>key};
 throw Error(`Unexpected shipping fields import ${id}`);
});
const guestFields=runModule("src/components/account/GuestBuyerFields.tsx",id=>{
 if(id==="react/jsx-runtime")return jsxRuntime;
 if(id==="@/components/account/ShippingAddressFields")return shippingFields;
 if(id==="@/account/shipping-address-model")return shippingAddressModel;
 if(id==="@/data/account-copy")return {copyText:(_locale,key)=>key};
 throw Error(`Unexpected guest fields import ${id}`);
});
const voucherCopy=runModule("src/lib/voucher-copy.ts",()=>{throw Error("Unexpected voucher import");});
const siteAuth=runModule("src/auth/site-auth.ts",()=>{throw Error("Unexpected site auth import");});
const csaNavigation=runModule("src/lib/csa-navigation.ts",()=>{throw Error("Unexpected CSA navigation import");});
const discountField=runModule("src/components/DiscountCodeField.tsx",id=>id==="react/jsx-runtime"?jsxRuntime:id==="@/components/UI"?UI:voucherCopy);
const continuationModel=runModule("src/account/checkout-continuation.ts",id=>{
 if(id==="../lib/csa-navigation.ts")return csaNavigation;
 if(id==="../store/store-delivery.ts")return runModule("src/store/store-delivery.ts",()=>({}));
 if(id==="../store/store-limits.ts")return runModule("src/store/store-limits.ts",()=>({}));
 throw Error(`Unexpected continuation import ${id}`);
});
function loadComponent({hooks=React,auth={status:"authenticated",session:{subject:MEMBER_A}},csaService,context,browser,pendingState,useRealPending=false}={}){
 const publicSession=runModule("src/auth/public-session-context.ts",()=>({}));
 const stores=()=>{const values=new Map();return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)}};
 const fallbackBrowser={navigator:{locks:csaTestLocks()},addEventListener(){},removeEventListener(){},location:{pathname:"/csa/purchase/vi",search:"",assign(){}},sessionStorage:stores(),localStorage:stores(),history:{state:null,replaceState(_state,_unused,href){const url=new URL(href,"https://site.test");fallbackBrowser.location.pathname=url.pathname;fallbackBrowser.location.search=url.search;}}};
 const nfv=context??{accountSessionKey:MEMBER_A,ui:{locale:"vi",accountFetchState:{}},data:{profile:{name:"Member",phone:"0901234567",email:""},addresses:[]},patch:()=>{},refreshResource:async()=>{}};
 const pending=pendingState??{ready:true,error:false,value:null,readId:{},retry(){}};
 const pendingOwner=auth.session?.subject;
 const recoveryModel=runModule("src/screens/account-csa/useCsaPendingPurchase.ts",id=>{
  if(id==="react")return hooks;if(id==="@/auth/AuthProvider")return {useAuth:()=>auth};if(id==="@/state/NFVContext")return {useNFV:()=>nfv};
  if(id==="@/account/csa-service")return {getCsaOverview:async()=>({upcoming:[]}),getOwnedCsaPurchaseStatus:async code=>pending.value?.requestCode===code?pending.value:null,...csaService};if(id==="./csa-pending-storage")return pendingStorage;throw Error(`Unexpected pending hook import ${id}`);
 },{window:browser??fallbackBrowser});
 const useCsaPendingPurchase=useRealPending?recoveryModel.useCsaPendingPurchase:(subject,attempt)=>{
  const value=subject===pendingOwner?pending:{ready:true,error:false,value:null,retry:pending.retry};
  const evidence=attempt&&!['preparing','storage_blocked'].includes(attempt.phase)?{requestCode:attempt.requestCode,phase:['in_flight','unresolved'].includes(attempt.phase)?'submitted':attempt.phase}:null;
  const blocked=!!evidence&&!value.value;const attempts=evidence?[evidence]:[];
  const preparations=attempts.filter(item=>['prepared','exposed'].includes(item.phase));
  return {snapshot:pendingStorage.readCsaPendingSnapshot((browser??fallbackBrowser).localStorage,subject),reconciled:value.ready,storageAvailable:true,outcomes:new Map(value.value?[[value.value.requestCode,value.value]]:[]),preparations,rejections:[],open:value.value&&["pending","payment_confirmed"].includes(value.value.status)?value.value:null,unresolved:blocked&&!preparations.length,submittedRequestCodes:blocked&&!preparations.length?[attempt.requestCode]:[],attempts,official:value.value&&["pending","payment_confirmed"].includes(value.value.status)?value.value:null,verified:value.value,...value,ready:value.ready&&!blocked};
 };
 return runModule("src/screens/account-csa/AccountCsaPackageSelection.tsx",id=>{
  if(id==="@/data/checkout-continuation-copy")return runModule("src/data/checkout-continuation-copy.ts",()=>({}));
  if(id==="@/account/checkout-continuation")return continuationModel;
  if(id==="@/components/auth/AuthEntry")return {AuthEntry:()=>null};
  if(id==="@/components/auth/SignInRequiredDialog")return {SignInRequiredDialog:()=>null};
  if(id==="@/components/account/ShippingAddressRequiredDialog")return {ShippingAddressRequiredDialog:()=>null};
  if(id==="./useCsaPendingPurchase")return {useCsaPendingPurchase,readCsaRecovery:recoveryModel.readCsaRecovery,isCsaOpen:recoveryModel.isCsaOpen};
  if(id==="./useCsaVoucher")return {useCsaVoucher:()=>({code:"",ready:true,loading:false,change:()=>{},clear:()=>{},apply:async()=>{}})};
  if(id==="@/components/DiscountCodeField")return discountField;
  if(id==="@/lib/voucher-copy")return voucherCopy;
  if(id==="@/components/BankTransferPanel")return transferPanel;
  if(id==="react")return hooks;
  if(id==="react/jsx-runtime")return jsxRuntime;
  if(id==="@/components/UI")return UI;
  if(id==="@/components/account/ShippingAddressFields")return {ShippingAddressFields:({value,areas,missing=[],onChange})=>React.createElement(React.Fragment,null,
   React.createElement("input",{name:"name",value:value.name,onChange:event=>onChange({...value,name:event.target.value})}),
   React.createElement("select",{name:"ward_code",value:value.wardCode,"aria-invalid":missing.includes("wardCode"),onChange:event=>onChange({...value,wardCode:event.target.value})},areas.flatMap(area=>area.wards).map(ward=>React.createElement("option",{value:ward.code,key:ward.code},ward.name)))
  )};
  if(id==="@/data/account-copy")return {copyText:(_locale,key)=>key};
  if(id==="@/lib/date-format")return dateFormat;
  if(id==="@/auth/site-auth")return siteAuth;
  if(id==="@/lib/csa-navigation")return csaNavigation;
  if(id==="@/auth/AuthProvider")return {useAuth:()=>auth};
  if(id==="@/auth/public-session-context")return publicSession;
  if(id==="@/account/csa-service")return {AccountApiError:class extends Error{},csaConfirmationRejection:()=>null,confirmCsaTransfer:async()=>({}),createCsaPaymentQuote:async()=>({}),...csaService};
  if(id==="./useCsaTerms")return {useCsaTerms:()=>termsHookState};
  if(id==="./csa-terms-model")return termsModel;
  if(id==="@/screens/csa/csa-packages-model")return packageModel;
  if(id==="@/screens/csa/useCsaPackages")return {useCsaPackages:(locale,page)=>{hookCalls.push([locale,page]);return hookState;}};
  if(id==="@/state/NFVContext")return {useNFV:()=>nfv};
  if(id==="./csa-selection-model")return selectionModel;
	  if(id==="./csa-account-review")return accountReview;
	  if(id==="./csa-pending-storage")return pendingStorage;
  throw new Error(`Unexpected component import ${id}`);
 },{window:browser??fallbackBrowser,document:{activeElement:null},HTMLElement:class HTMLElement{}});
}

function paymentPlan(id,type,initial,count=1){
 return {id:fixtureId(id),name:id,payment_type:type,total_amount:"3600000",installment_count:count,initial_payment_amount:initial,installments:Array.from({length:count},(_,index)=>({sequence:index+1,amount:initial,cycle_count:1}))};
}
function packageRow(id,plans=[]){
 return {id:fixtureId(id),name:`Package ${id}`,description:`Description ${id}`,quota_policy:"expire",items:[{product_id:`product-${id}`,product_name:`Vegetable ${id}`,unit_size:"1.000",unit_label_vi:"bó",unit_label_en:"bunch",quota_units:10}],price_options:[{id:fixtureId(`option-${id}`),duration_months:6,monthly_price_vnd:"600000",total_price_vnd:"3600000",sort_order:0,payment_plans:plans}]};
}

function purchaseHarness({context,csaService,browser,useRealPending=false,pendingState}={}){
 const slots=[],effects=[],layouts=[],layoutDeps=[],layoutCleanups=[];
 let cursor=0;
 const component=loadComponent({context,csaService,browser,useRealPending,pendingState,hooks:{
  ...React,
  useState(initial){const index=cursor++;if(!(index in slots))slots[index]=typeof initial==="function"?initial():initial;return [slots[index],value=>{slots[index]=typeof value==="function"?value(slots[index]):value}]},
  useRef(value){return slots[cursor++]??={current:value}},
  useSyncExternalStore(_subscribe,getSnapshot){cursor++;return getSnapshot()},
  useCallback(fn,deps){const i=cursor++;if(!slots[i]||deps.some((value,j)=>value!==slots[i].deps[j]))slots[i]={fn,deps};return slots[i].fn;},
  useEffect(fn){effects.push(fn);},
  useLayoutEffect(fn,next){const index=cursor++;if(!layoutDeps[index]||next.some((value,i)=>!Object.is(value,layoutDeps[index][i]))){layoutDeps[index]=next;layouts.push(()=>{layoutCleanups[index]?.();layoutCleanups[index]=fn()})}},
 }});
 function render(props){
  cursor=0;
  const session=component.AccountCsaPackageSelection(props);
  const tree=session.type(session.props);
  for(const layout of layouts.splice(0))layout();
  return accountStep(tree);
 }
 return {render,flushEffects(){for(const effect of effects.splice(0))effect();}};
}

test("missing-phone review retains the selected package when returning to Choose",t=>{
 const previousPackages=hookState;
 t.after(()=>{hookState=previousPackages;});
 hookState={status:"ready",page:{data:[packageRow("first"),packageRow("second")]},retry:()=>{}};
 const address={name:"Member",phone:"",provinceCode:"66",wardCode:"22015",city:"Đắk Lắk",ward:"Tuy Hoà",detail:"12 Main Street",isSupported:true};
 const context={accountSessionKey:MEMBER_A,ui:{locale:"vi",accountFetchState:{address:"ready"}},data:{profile:{name:"Member",phone:"0901234567",email:"member@example.test"},shippingAddress:address},refreshResource:async()=>{}};
 const purchase=purchaseHarness({context});
 const render=()=>purchase.render({initialPackageId:fixtureId("first"),initialPackagePage:3});
 render().props.children[1].props.onSelectPackage(fixtureId("second"));
 render().props.children[1].props.onContinue();
 const step=render();
 assert.equal(typeof step.props.onEditProfile,"function");
 step.props.onBack();
 assert.equal(render().props.children[1].props.selected.packageId,fixtureId("second"));
});

test("exact-subject CSA references recover through the owned API independently of changed contact fields",async t=>{
 const previousPackages=hookState;t.after(()=>{hookState=previousPackages;});
 hookState={status:"ready",page:{data:[packageRow("p")]},retry:()=>{}};
 const shippingAddress={name:"Member",phone:"+84911111111",provinceCode:"66",wardCode:"22015",city:"Đắk Lắk",ward:"Tuy Hoà",detail:"12 Main Street",isSupported:true,updatedAt:"2026-11-21T01:23:45+00:00",shippingAddressVersion:"b".repeat(64)};
 for(const [version,subject,owned] of [[3,MEMBER_A,true],[4,MEMBER_A,true],[4,MEMBER_A,false],[3,MEMBER_B,true],[1,MEMBER_A,true],[2,MEMBER_A,true]]){
  const values=new Map([[pendingStorage.csaPendingStorageKey(MEMBER_A),JSON.stringify({version,owner:{subject,email:"old@example.test"},reference:{requestCode:"CSA-001"}})]]);
  const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
  const browser={navigator:{locks:csaTestLocks()},addEventListener(){},removeEventListener(){},localStorage:storage,sessionStorage:storage,location:{pathname:"/csa/purchase/vi",search:"",assign(){}},history:{state:null,replaceState(){}}};
  const context={accountSessionKey:MEMBER_A,ui:{locale:"vi",accountFetchState:{address:"ready"}},data:{profile:{name:"Member",phone:"0911111111",email:"new@example.test"},shippingAddress},refreshResource:async()=>{}};
  const status={reference_code:"CSA-001",status:"payment_confirmed",package_snapshot:{name:"Recovered package"},duration_months:6,amount:"3000000",initial_payment_amount:"500000",expires_at:"2099-11-01T00:00:00Z"};
  const calls=[];
  const accountApi=runModule("src/account/account-api.ts",id=>id==="./bff-path.ts"?runModule("src/account/bff-path.ts",()=>({})):runModule("src/auth/public-session-context.ts",()=>({})),{Headers,fetch:async(path,init)=>{
   calls.push({path,method:init.method??"GET",body:init.body});return owned?Response.json({data:status}):Response.json({errors:[{code:"csa_purchase_request_not_found"}]},{status:404});
  }});
  const service=runModule("src/account/csa-service.ts",id=>id==="./account-api.ts"?accountApi:runModule("src/lib/csa-units.ts",()=>{}));
  const csaService={...service,getCsaOverview:async()=>({upcoming:[]})};
  const purchase=purchaseHarness({context,browser,csaService,useRealPending:true});
  purchase.render();purchase.flushEffects();await new Promise(resolve=>setImmediate(resolve));
  const adopted=(version===3||version===4)&&subject===MEMBER_A;
  assert.deepEqual(calls,adopted?[{path:"/api/account/csa-purchase-requests/CSA-001",method:"GET",body:undefined}]:[]);
  const markup=renderToStaticMarkup(purchase.render());
  if(adopted&&owned)assert.match(markup,/Recovered package/);
  else assert.doesNotMatch(markup,/Recovered package|CSA-001/);
  if(adopted&&owned)assert.deepEqual(JSON.parse(values.get(pendingStorage.csaPendingStorageKey(MEMBER_A))),{version:4,owner:{subject:MEMBER_A},reference:{requestCode:"CSA-001"}});
 }
});

test("C03 stale address-bound quote is rejected before preparation and Account can refresh canonical contact",async t=>{
 const previousPackages=hookState,previousTerms=termsHookState;
 t.after(()=>{hookState=previousPackages;termsHookState=previousTerms;});
 hookState={status:"ready",page:{data:[packageRow("p")]},retry:()=>{}};
 termsHookState={status:"ready",document:{version:"v1",locale:"vi",hash:"a".repeat(64),content:{title:"Terms",sections:[{key:"one",paragraphs:["Terms"]}]}},retry:()=>{}};
 const address={name:"Old contact",phone:"+84901234567",provinceCode:"66",wardCode:"22015",city:"Đắk Lắk",ward:"Tuy Hoà",detail:"12 Main Street",isSupported:true,updatedAt:"2026-11-21T01:23:45+00:00",shippingAddressVersion:"a".repeat(64)};
 const freshVersion="b".repeat(64),refreshes=[];
 const context={accountSessionKey:MEMBER_A,ui:{locale:"vi",accountFetchState:{address:"ready"}},data:{profile:{name:"Member",phone:"0901234567",email:"member@example.test"},shippingAddress:address},refreshResource:async resource=>{
  refreshes.push(resource);
  context.data.shippingAddress={...address,name:"New contact",shippingAddressVersion:freshVersion};
 }};
 const quote={quoteToken:"signed-quote",expiresAt:"2099-10-25T01:00:00Z",shippingAddressUpdatedAt:address.updatedAt,shippingAddressVersion:freshVersion,requestCode:"CSA-A1",payment:{bankCode:"970422",bankName:"MB",accountNumber:"123456789",accountName:"NFV",transferContent:"CSA-A1",amount:"3600000"},summary:{paymentType:"full",initialPaymentAmount:"3600000"},qr:{acqId:"970422",accountNo:"123456789",accountName:"NFV",amount:"3600000",addInfo:"CSA-A1"}};
 const purchase=purchaseHarness({context,csaService:{createCsaPaymentQuote:async()=>quote}});
 purchase.render().props.children[1].props.onContinue();
 purchase.render().props.onContinue();
 purchase.render().props.onToggleAll(true);
 purchase.render().props.onCreatePayment();
 await new Promise(resolve=>setImmediate(resolve));

 const mismatch=purchase.render();
 const markup=renderToStaticMarkup(mismatch);
 assert.match(markup,/csa\.profileIncomplete/);
 assert.doesNotMatch(markup,/CSA-A1|csa\.confirmTransfer/);
 assert.equal(typeof mismatch.props.onRetryAddress,"function");mismatch.props.onRetryAddress();
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(refreshes,["address"]);
 assert.match(renderToStaticMarkup(purchase.render()),/New contact/);
});

test("returning to a CSA transfer with the same account keeps its quote and payment step",async t=>{
 const auth={status:"authenticated",session:{subject:MEMBER_A},lastConfirmedSubject:MEMBER_A};
 const address={name:"Member A",phone:"0901234567",provinceCode:"66",wardCode:"22015",city:"Đắk Lắk",ward:"Tuy Hoà",detail:"12 Main Street",isSupported:true,updatedAt:"2026-11-21T01:23:45+00:00",shippingAddressVersion:"a".repeat(64)};
 const context={accountSessionKey:MEMBER_A,ui:{locale:"vi",accountFetchState:{address:"ready"}},data:{profile:{name:"Member A",phone:"0901234567",email:"member-a@example.test"},shippingAddress:address},refreshResource:async()=>{}};
 const previousPackages=hookState,previousTerms=termsHookState;
 t.after(()=>{hookState=previousPackages;termsHookState=previousTerms});
 hookState={status:"ready",page:{data:[packageRow("p",[paymentPlan("full","full","3600000")])]},retry:()=>{}};
 termsHookState={status:"ready",document:{version:"v1",locale:"vi",hash:"a".repeat(64),content:{title:"Terms",sections:[{key:"one",paragraphs:["Terms"]}]}},retry:()=>{}};
 const quote={quoteToken:"signed-quote",expiresAt:"2099-10-25T01:00:00Z",shippingAddressUpdatedAt:address.updatedAt,shippingAddressVersion:address.shippingAddressVersion,requestCode:"CSA-A1",payment:{bankCode:"970422",bankName:"MB",accountNumber:"123456789",accountName:"NFV",transferContent:"CSA-A1",amount:"3600000"},summary:{paymentType:"full",initialPaymentAmount:"3600000"},qr:{acqId:"970422",accountNo:"123456789",accountName:"NFV",amount:"3600000",addInfo:"CSA-A1"}};
 let quoteCalls=0,confirmCalls=0,key,slots=[],cursor=0,layouts=[],layoutDeps=[],layoutCleanups=[];
 const hooks={
  ...React,
  useState(initial){const index=cursor++;if(!(index in slots))slots[index]=typeof initial==="function"?initial():initial;return [slots[index],value=>{slots[index]=typeof value==="function"?value(slots[index]):value}]},
  useRef(value){return slots[cursor++]??={current:value}},
  useSyncExternalStore(_subscribe,getSnapshot){cursor++;return getSnapshot()},
  useCallback(fn,deps){const i=cursor++;if(!slots[i]||deps.some((value,j)=>value!==slots[i].deps[j]))slots[i]={fn,deps};return slots[i].fn;},
  useEffect(){},
  useLayoutEffect(fn,next){const index=cursor++;if(!layoutDeps[index]||next.some((value,i)=>!Object.is(value,layoutDeps[index][i]))){layoutDeps[index]=next;layouts.push(()=>{layoutCleanups[index]?.();layoutCleanups[index]=fn()})}},
 };
 const component=loadComponent({hooks,auth,context,csaService:{
  createCsaPaymentQuote:async()=>{quoteCalls++;return quote},
  confirmCsaTransfer:async()=>{confirmCalls++},
 }});
 function renderPurchase(){
  const element=component.AccountCsaPackageSelection();
  const nextKey=element.type===component.CsaPurchaseSession?element.key:null;
  if(nextKey!==key){for(const cleanup of layoutCleanups)cleanup?.();key=nextKey;slots=[];layouts=[];layoutDeps=[];layoutCleanups=[]}
  cursor=0;
  const tree=nextKey===null?element:element.type(element.props);
  for(const layout of layouts.splice(0))layout();
  return accountStep(tree);
 }
 renderedButtons=[];
 renderToStaticMarkup(renderPurchase());
 renderedButtons.find(button=>button.props["data-csa-continue"]==="true").props.onClick();
 renderPurchase().props.onContinue();
 renderPurchase().props.onToggleAll(true);
 renderPurchase().props.onCreatePayment();
 await new Promise(resolve=>setImmediate(resolve));
 assert.match(renderToStaticMarkup(renderPurchase()),/CSA-A1/);

 Object.assign(auth,{status:"checking",session:null});
 const checking=renderToStaticMarkup(renderPurchase());
 assert.match(checking,/data-kind="loading"/);
 assert.doesNotMatch(checking,/CSA-A1|csa\.confirmTransfer/);
 Object.assign(auth,{status:"authenticated",session:{subject:MEMBER_A}});
 const resumed=renderToStaticMarkup(renderPurchase());
 assert.match(resumed,/CSA-A1/);
 assert.match(resumed,/csa\.confirmTransfer/);
 Object.assign(auth,{status:"checking",session:null});renderPurchase();
 Object.assign(auth,{status:"authenticated",session:{subject:MEMBER_B},lastConfirmedSubject:MEMBER_B});
 assert.doesNotMatch(renderToStaticMarkup(renderPurchase()),/CSA-A1|csa\.confirmTransfer/);
 context.accountSessionKey=MEMBER_B;
 assert.match(renderToStaticMarkup(renderPurchase()),/csa\.selectionTitle/);
 assert.equal(quoteCalls,1);
 assert.equal(confirmCalls,0);
});

test("Account CSA package loader renders explicit loading, error and empty states",()=>{
 const component=loadComponent();
 hookCalls=[];hookState={status:"loading",page:null,retry:()=>{}};
 assert.match(renderToStaticMarkup(React.createElement(component.AccountCsaPackageSelection)),/data-kind="loading"/);
 hookState={status:"error",page:null,retry:()=>{}};
 assert.match(renderToStaticMarkup(React.createElement(component.AccountCsaPackageSelection)),/data-kind="error"/);
 hookState={status:"ready",page:{data:[],meta:null},retry:()=>{}};
 assert.match(renderToStaticMarkup(React.createElement(component.AccountCsaPackageSelection)),/data-kind="empty"/);
 assert.deepEqual(hookCalls.map(value=>Array.from(value)),[["vi",1],["vi",1],["vi",1]]);
});

test("CSA terms step renders the current Backend document and requires every dynamic clause",()=>{
 const component=loadComponent();renderedButtons=[];
 const document={version:"CSA_TERMS_V3",locale:"vi",hash:"a".repeat(64),content:{title:"Điều khoản mùa mới",sections:[{key:"delivery",heading:"Giao hàng",paragraphs:["Giao vào thứ Sáu."]},{key:"contact",heading:"Liên hệ",paragraphs:["Dùng Zalo.","Báo khi đổi địa chỉ."]}]}};
 const base={locale:"vi",document,status:"ready",acceptedTerms:["delivery"],submitted:false,busy:false,error:"",onToggle:()=>{},onToggleAll:()=>{},onBack:()=>{},onRetry:()=>{},onCreatePayment:()=>{}};
 const partial=renderToStaticMarkup(React.createElement(component.AccountCsaTermsStep,base));
 assert.match(partial,/Điều khoản mùa mới/);assert.match(partial,/Giao hàng/);assert.match(partial,/Giao vào thứ Sáu/);assert.match(partial,/Liên hệ/);assert.equal((partial.match(/type="checkbox"/g)||[]).length,3);
 assert.doesNotMatch(partial,/CSA_TERMS_V3/);
 assert.equal(renderedButtons.find(({children})=>children==="csa.createPayment").props.disabled,true);
 renderedButtons=[];
 renderToStaticMarkup(React.createElement(component.AccountCsaTermsStep,{...base,acceptedTerms:["delivery","contact"]}));
 assert.equal(renderedButtons.find(({children})=>children==="csa.createPayment").props.disabled,false);
});

test("CSA terms step exposes loading and retry states without a payment action",()=>{
 const component=loadComponent();renderedButtons=[];
 const loading=renderToStaticMarkup(React.createElement(component.AccountCsaTermsStep,{locale:"vi",document:null,status:"loading",acceptedTerms:[],submitted:false,busy:false,error:"",onToggle:()=>{},onToggleAll:()=>{},onBack:()=>{},onRetry:()=>{},onCreatePayment:()=>{}}));
 assert.match(loading,/data-kind="loading"/);
 const failed=renderToStaticMarkup(React.createElement(component.AccountCsaTermsStep,{locale:"vi",document:null,status:"error",acceptedTerms:[],submitted:false,busy:false,error:"",onToggle:()=>{},onToggleAll:()=>{},onBack:()=>{},onRetry:()=>{},onCreatePayment:()=>{}}));
 assert.match(failed,/data-kind="error"/);assert.match(failed,/common\.retry/);assert.doesNotMatch(failed,/csa\.createPayment/);
});

test("failed pending synchronization offers retry without dismissing an unresolved official purchase",()=>{
 const component=loadComponent();
 let retried=false;renderedButtons=[];
 const html=renderToStaticMarkup(React.createElement(component.AccountCsaPendingSyncError,{locale:"vi",onRetry:()=>{retried=true;}}));
 assert.match(html,/common\.retry/);
 assert.doesNotMatch(html,/csa\.discardPending/);
 const retryButton=renderedButtons.find(({children})=>children==="common.retry");
 const discardButton=renderedButtons.find(({children})=>children==="csa.discardPending");
 assert.ok(retryButton);assert.equal(discardButton,undefined);
 retryButton.props.onClick();assert.equal(retried,true);
});

test("Account CSA package view renders API cards, duration, payment choices and one selection summary",()=>{
 const component=loadComponent();
 const packages=[packageRow("real-one",[paymentPlan("pay-full","full","3600000"),paymentPlan("pay-two","installment","1800000",2)]),packageRow("real-two")];
 const selected=selectionModel.createCsaSelection(packages);
 const html=renderToStaticMarkup(React.createElement(component.AccountCsaPackageSelectionView,{locale:"vi",packages,selected,onSelectPackage:()=>{},onSelectDuration:()=>{},onSelectPayment:()=>{}}));
 assert.match(html,/Package real-one/);
 assert.match(html,/Package real-two/);
 assert.match(html,/Vegetable real-one/);
 assert.match(html,/pay-two/);
 assert.match(html,/aria-pressed="true"/);
 assert.equal((html.match(/data-csa-package-card=/g)||[]).length,2);
 assert.equal((html.match(/data-csa-selection-summary=/g)||[]).length,1);
 assert.equal((html.match(/data-csa-continue=/g)||[]).length,1);
 assert.doesNotMatch(html,/v2-purchase-brief|csa-selection-review-plan/);
 assert.match(html,/class="v2-plan-cards"/);
 assert.match(html,/class="v2-plan-card selected"/);
 assert.match(html,/class="v2-package-payment"/);
 assert.match(html,/class="payment-plan-choice-v2 selected"/);
 assert.match(html,/class="csa-selection-review"/);
 assert.doesNotMatch(html,/v2-legal-demo/);
 assert.doesNotMatch(html,/Gói CSA A|Gói CSA B|Gói CSA C|QR MẪU|Tình huống demo/);
});

test("Account CSA package view supports arbitrary package counts without hiding cards",()=>{
 const component=loadComponent();
 const packages=["one","two","three","four"].map(id=>packageRow(id));
 const html=renderToStaticMarkup(React.createElement(component.AccountCsaPackageSelectionView,{locale:"en",packages,selected:selectionModel.createCsaSelection(packages),onSelectPackage:()=>{},onSelectDuration:()=>{},onSelectPayment:()=>{}}));
 assert.equal((html.match(/data-csa-package-card=/g)||[]).length,4);
 for(const id of ["one","two","three","four"])assert.match(html,new RegExp(`Package ${id}`));
});

test("Account step requires a known complete address and blocks missing data",()=>{
 const component=loadComponent();
 const profile={name:"Nguyễn Minh Anh",phone:"0911111111",email:null};
 const address={name:"Người nhận",phone:"+84912345678",city:"Hà Nội",ward:"Phường Láng",detail:"25 Đường Láng",provinceCode:"01",wardCode:"00001",isSupported:true};
 const complete=renderToStaticMarkup(React.createElement(component.AccountCsaAccountStep,{locale:"vi",profile,address,onBack:()=>{},onContinue:()=>{}}));
 assert.match(complete,/25 Đường Láng, Phường Láng, Hà Nội/);
 assert.match(complete,/Người nhận/);
 assert.match(complete,/0912345678/);
 assert.doesNotMatch(complete,/\+84912345678|0911111111/);
 assert.match(complete,/profile\.noEmail/);
 assert.doesNotMatch(complete,/csa\.accountIncomplete/);
 assert.match(complete,/csa\.continue/);
 assert.doesNotMatch(complete,/csa\.editAccount/);
 const unverified=renderToStaticMarkup(React.createElement(component.AccountCsaAccountStep,{locale:"en",profile:{...profile,email:"unverified@example.test",emailVerified:false},address,onBack:()=>{},onContinue:()=>{}}));
 assert.match(unverified,/csa\.continue/);
 assert.match(unverified,/unverified@example\.test/);
 assert.doesNotMatch(unverified,/csa\.accountIncomplete/);
 const unknownAddress=renderToStaticMarkup(React.createElement(component.AccountCsaAccountStep,{locale:"vi",profile,address:undefined,onEditAddress:()=>{},onBack:()=>{},onContinue:()=>{}}));
 assert.match(unknownAddress,/csa\.accountIncomplete/);
 assert.match(unknownAddress,/csa\.editAccount/);
 assert.ok(renderedButtons.some(button=>button.children==="csa.editAccount"&&typeof button.props.onClick==="function"));
 assert.doesNotMatch(unknownAddress,/csa\.continue|disabled=""/);
 const edits=[];
 const incomplete=renderToStaticMarkup(React.createElement(component.AccountCsaAccountStep,{locale:"vi",profile,address:{...address,phone:""},onEditProfile:()=>edits.push("phone"),onBack:()=>{},onContinue:()=>{}}));
 const missingName=renderToStaticMarkup(React.createElement(component.AccountCsaAccountStep,{locale:"vi",profile,address:{...address,name:""},onEditProfile:()=>edits.push("name"),onBack:()=>{},onContinue:()=>{}}));
 assert.match(missingName,/profile\.addName/);
 for(const label of ["profile.addPhone","profile.addName"])renderedButtons.find(button=>button.children===label&&typeof button.props.onClick==="function").props.onClick();
 assert.deepEqual(edits,["phone","name"]);
 assert.match(incomplete,/profile\.phoneMissing/);
 assert.match(incomplete,/profile\.addPhone/);
 assert.doesNotMatch(incomplete,/csa\.continue|disabled=""/);
});

test("Store guest buyer fields reject a ward outside the selected province list",()=>{
 const html=renderToStaticMarkup(React.createElement(guestFields.GuestBuyerFields,{locale:"vi",value:{name:"Nguyễn Văn An",phone:"0901234567",provinceCode:"66",wardCode:"99999",address:"Số 12"},submitted:true,areas:[{code:"66",name:"Đồng Tháp",wards:[{code:"22015",name:"Phường Cao Lãnh",shippingFeeVnd:"30000"}]}],loading:false,error:false,onRetry:()=>{},onChange:()=>{}}));
 assert.match(html,/csa\.guestIncomplete/);
 assert.match(html,/name="ward_code"[^>]*aria-invalid="true"/);
});

test("Account CSA styles keep wide cards equal and narrow cards in one scroll-snap row",()=>{
 const css=source("app/styles/96-account-benefits.css");
 assert.match(css,/\.account-tab-csa \.csa-account-package-selection\{[^}]*container-type:inline-size/);
 assert.match(css,/\.account-tab-csa \.v2-plan-cards\{[^}]*display:grid[^}]*grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(css,/@container account-csa \(max-width:760px\)/);
 assert.match(css,/\.account-tab-csa \.v2-plan-cards\{[^}]*display:flex[^}]*overflow-x:auto[^}]*scroll-snap-type:x mandatory/);
 assert.match(css,/\.account-tab-csa \.v2-plan-card\{[^}]*flex:0 0 min\(275px,calc\(100% - 44px\)\)[^}]*scroll-snap-align:start/);
 assert.match(css,/\.account-tab-csa \.payment-plan-list-v2\{[^}]*grid-template-columns:1fr/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)[^{]*\{[^}]*\.account-tab-csa \.v2-plan-cards\{[^}]*scroll-behavior:auto/);
});

test("Account CSA state markup follows the approved active and pending surfaces",()=>{
 const benefits=source("src/screens/AccountBenefits.tsx");
 const purchase=source("src/screens/account-csa/AccountCsaPackageSelection.tsx");
 assert.match(benefits,/<AccountCsaPlanSummary/);
 assert.match(benefits,/className="csa-contract-inline"/);
 assert.match(benefits,/contract\.downloadUrl&&contract\.number\?<MembershipContractButton/);
 assert.match(benefits,/:<Button[^>]+csa-contract-action[^>]+disabled>/);
 assert.match(benefits,/className="csa-rights"/);
 assert.match(benefits,/className="csa-rights-header"/);
 assert.match(benefits,/className="csa-rights-row"/);
 assert.match(benefits,/className="[^"]*csa-history-footer[^"]*"/);
 assert.match(benefits,/className="acc-text-link"/);
 assert.match(benefits,/navigate\("order-detail",\{productId:u\.orderId,tab:"csa"\}\)/);
 assert.match(purchase,/className="benefit-plan-title"/);
 assert.match(purchase,/className="benefit-detail-grid"/);
 assert.match(purchase,/className="csa-notice csa-condensed"/);
});

test("approved scheduled request renders its effective date instead of a loading state",()=>{
 const component=loadComponent();
 const confirmation={requestCode:"CSA-002",status:"approved",packageName:"Gói Rau",durationMonths:6,amount:"3000000",initialPaymentAmount:"3000000",expiresAt:"2026-11-01T00:00:00Z",membershipStartDate:"2026-12-01",membershipEndDate:"2027-06-01"};
 const html=renderToStaticMarkup(React.createElement(component.AccountCsaPendingStep,{locale:"vi",confirmation}));
 assert.match(html,/csa\.requestApproved/);
 assert.match(html,/csa\.membershipStarts/);
 assert.match(html,/01\/12\/2026/);
 assert.doesNotMatch(html,/2026-12-01/);
 assert.doesNotMatch(html,/state\.loadingTitle/);
});

test("payment-reported request shows the Admin-review status and links to My CSA in the current language",()=>{
 const component=loadComponent(),confirmation={requestCode:"CSA-004",status:"payment_confirmed",packageName:"Gói Rau",durationMonths:6,amount:"3000000",initialPaymentAmount:"500000",expiresAt:"2026-11-01T00:00:00Z"};
 for(const locale of ["vi","en"]){
  const html=renderToStaticMarkup(React.createElement(component.AccountCsaPendingStep,{locale,confirmation}));
  assert.match(html,/csa\.pendingTitle/);
  assert.match(html,new RegExp(`<a href="/account/${locale}\\?tab=csa">csa\\.viewMyCsa</a>`));
  assert.doesNotMatch(html,/csa\/track|csa\.openTracker|csa\.pendingDescription|csa\.pendingQuotaNote|csa\.pendingReloadNote|csa\.transferReported|csa\.paymentAmount/);
 }
});

test("rejected and expired requests show their terminal result and a choose-again action",()=>{
 const component=loadComponent();
 const base={requestCode:"CSA-003",packageName:"Gói Rau",durationMonths:6,amount:"3000000",initialPaymentAmount:"500000",expiresAt:"2026-11-01T00:00:00Z"};
 const rejected=renderToStaticMarkup(React.createElement(component.AccountCsaPendingStep,{locale:"vi",confirmation:{...base,status:"rejected",rejectionReason:"Không tìm thấy giao dịch"},onDismiss:()=>{}}));
 assert.match(rejected,/csa\.requestRejected/);
 assert.match(rejected,/Không tìm thấy giao dịch/);
 assert.match(rejected,/csa\.dismissStatus/);
 const expired=renderToStaticMarkup(React.createElement(component.AccountCsaPendingStep,{locale:"vi",confirmation:{...base,status:"expired"},onDismiss:()=>{}}));
 assert.match(expired,/csa\.requestExpired/);
 assert.match(expired,/csa\.dismissStatus/);
});

test("Contract action renders a file icon instead of the fallback leaf",()=>{
 const file=renderToStaticMarkup(React.createElement(realUI.Icon,{name:"file",size:14}));
 const fallback=renderToStaticMarkup(React.createElement(realUI.Icon,{name:"leaf",size:14}));
 assert.notEqual(file,fallback);
});

test("Account CSA reuses Account primitives without legacy or overriding styles",()=>{
 const css=source("app/styles/96-account-benefits.css");
 const benefits=source("src/screens/AccountBenefits.tsx");
 for(const selector of [
  "csa-selection-steps","csa-package-toolbar","csa-plan-cards","csa-plan-card",
  "csa-plan-allocation","csa-duration-group","csa-payment-selection",
  "csa-payment-options","csa-selection-summary","csa-account-details",
  "csa-pending-summary","csa-qr-layout","csa-current-card","csa-terms-accept","csa-step-actions",
 ])assert.doesNotMatch(css,new RegExp(`\\.${selector}(?:[^a-z0-9-]|$)`));
 assert.doesNotMatch(css,/!important/);
 assert.doesNotMatch(css,/\.csa-purchase-step\s*\{[^}]*padding:/);
 assert.doesNotMatch(css,/\.csa-package-selection-section[^}]*>\.acc-heading h2\s*\{/);
 assert.match(benefits,/import \{ActionLink,Button,DataState,Icon,Section,localized\} from "@\/components\/UI"/);
});

test("VietQR URL uses only a validated Backend payment payload",()=>{
 const component=loadComponent();
 const quote={payment:{amount:"500000",bankCode:"970422",bankName:"MB",accountNumber:"123456789",accountName:"NFV",transferContent:"CSA-1"},summary:{initialPaymentAmount:"500000"},qr:{acqId:"970422",accountNo:"123456789",accountName:"NFV",amount:"500000",addInfo:"CSA-1",format:"text",template:"compact2"}};
 const html=value=>renderToStaticMarkup(React.createElement(component.AccountCsaPaymentStep,{locale:"en",quote:value,onBack:()=>{},onConfirm:()=>{}}));
 assert.match(html(quote),/https:\/\/img\.vietqr\.io\/image\/970422-123456789-qr_only\.png\?amount=500000/);
 const invalid=html({...quote,qr:{...quote.qr,amount:"1"}});
 assert.doesNotMatch(invalid,/img\.vietqr\.io/);
 assert.match(invalid,/csa\.qrUnavailable/);
 const inconsistent=html({...quote,summary:{initialPaymentAmount:"1"}});
 assert.doesNotMatch(inconsistent,/img\.vietqr\.io/);
 assert.match(inconsistent,/>MB<.*>123456789<.*>NFV<.*>CSA-1</);
 assert.match(inconsistent,/<button[^>]*disabled=""[^>]*>csa\.confirmTransfer<\/button>/);
});

test("payment step keeps Backend totals, installments and transfer fallback when QR is unavailable",()=>{
 const component=loadComponent();
 const quote={quoteToken:"signed",expiresAt:"2099-10-25T01:00:00Z",requestCode:"CSA-1",payment:{amount:"500000",bankCode:"970422",bankName:"MB",accountNumber:"123456789",accountName:"NFV",transferContent:"CSA-1"},summary:{paymentType:"installment",totalAmount:"3000000",initialPaymentAmount:"500000",installmentCount:2,installments:[{sequence:1,amount:"500000",cycleCount:1},{sequence:2,amount:"2500000",cycleCount:5}]},terms:{version:"v1",locale:"vi",hash:"abc"},qr:{acqId:"970422",accountNo:"123456789",accountName:"NFV",amount:"1",addInfo:"CSA-1",format:"text",template:"compact2"}};
 const html=renderToStaticMarkup(React.createElement(component.AccountCsaPaymentStep,{locale:"vi",quote,onBack:()=>{},onConfirm:()=>{}}));
 assert.match(html,/csa\.contractTotal/);
 assert.match(html,/csa\.firstPayment/);
 assert.match(html,/500\.000.*3\.000\.000/);
 assert.doesNotMatch(html,/csa-bank-details|csa\.installmentSchedule/);
 assert.match(html,/csa\.copyAccountNumber/);
 assert.match(html,/csa\.copyTransferContent/);
 assert.match(html,/csa\.qrUnavailable/);
 assert.match(html,/>MB<.*>123456789<.*>NFV<.*>CSA-1</);
 assert.match(html,/25\/10\/2099 08:00/);
 assert.doesNotMatch(html,/csa\.paymentDescription/);
 assert.equal((html.match(/csa\.firstPayment/g)||[]).length,1);
 assert.equal((html.match(/csa\.contractTotal/g)||[]).length,1);
 assert.doesNotMatch(html,/disabled=""/);
 const discounted={...quote,coupon:{customerPayableTotal:"2700000"},payment:{...quote.payment,amount:"200000"},summary:{...quote.summary,initialPaymentAmount:"200000"},qr:{...quote.qr,amount:"200000"}};
 const discountedHtml=renderToStaticMarkup(React.createElement(component.AccountCsaPaymentStep,{locale:"vi",quote:discounted,onBack:()=>{},onConfirm:()=>{}}));
 assert.match(discountedHtml,/200\.000.*Tổng cần thanh toán.*2\.700\.000/);
 assert.match(discountedHtml,/amount=200000/);
 assert.doesNotMatch(discountedHtml,/3\.000\.000|csa\.contractTotal|role="alert"/);
 const zero={...discounted,coupon:{customerPayableTotal:"2500000"},payment:{...quote.payment,amount:"0"},
  summary:{...quote.summary,initialPaymentAmount:"0",installments:[{...quote.summary.installments[0],amount:"0"},quote.summary.installments[1]]},
  qr:{...quote.qr,amount:"0"}};
 const zeroHtml=renderToStaticMarkup(React.createElement(component.AccountCsaPaymentStep,{locale:"vi",quote:zero,onBack:()=>{},onConfirm:()=>{}}));
 assert.doesNotMatch(zeroHtml,/img\.vietqr\.io|disabled=""/);
 assert.match(zeroHtml,/csa\.qrUnavailable/);
 assert.match(zeroHtml,/csa\.confirmTransfer/);
});

test("payment step presents a branded QR and compact accessible copy actions",()=>{
 const component=loadComponent();
 const quote={quoteToken:"signed",expiresAt:"2099-10-25T01:00:00Z",requestCode:"CSA-1",payment:{amount:"500000",bankCode:"970422",bankName:"MB",accountNumber:"123456789",accountName:"NFV",transferContent:"CSA-1"},summary:{paymentType:"full",totalAmount:"500000",initialPaymentAmount:"500000",installmentCount:1,installments:[{sequence:1,amount:"500000",cycleCount:1}]},terms:{version:"v1",locale:"vi",hash:"abc"},qr:{acqId:"970422",accountNo:"123456789",accountName:"NFV",amount:"500000",addInfo:"CSA-1",format:"text",template:"compact2"}};
 const html=renderToStaticMarkup(React.createElement(component.AccountCsaPaymentStep,{locale:"vi",quote,onBack:()=>{},onConfirm:()=>{}}));
 assert.match(html,/class="csa-qr-frame"/);
 assert.match(html,/class="csa-qr-image"/);
 assert.match(html,/class="csa-qr-logo"[^>]* src="\/images\/logo-mark\.png"/);
 assert.equal((html.match(/class="csa-copy-button"/g)||[]).length,2);
 assert.match(html,/aria-label="csa\.copyAccountNumber"[^>]*><span data-icon="copy"><\/span><\/button>/);
 assert.match(html,/aria-label="csa\.copyTransferContent"[^>]*><span data-icon="copy"><\/span><\/button>/);
 assert.match(html,/>MB<.*>123456789<.*>NFV<.*>CSA-1</);
 assert.match(html,/aria-current="step".*csa\.step\.payment/);
 assert.match(html,/csa\.back.*csa\.confirmTransfer/);
 assert.doesNotMatch(html,/role="alert"|type="checkbox"|csa\.(paymentDescription|contractTotal|preparedTitle|submittedUnresolved|confirmNoTransfer|cancelPrepared)|common\.retry/);
 assert.equal((html.match(/csa\.paymentAmount/g)||[]).length,1);
});

test("payment detail rows reserve the same value height with or without a copy action",()=>{
 const css=source("app/styles/17-bank-transfer.css");
 assert.match(css,/\.bank-transfer \.csa-transfer-row dd\{[^}]*min-height:34px/);
});

test("quote expiry helper rejects expired and malformed Backend timestamps",()=>{
 const component=loadComponent();
 const now=Date.parse("2026-10-25T01:00:00Z");
 assert.equal(component.csaQuoteExpired("2026-10-25T01:00:00Z",now),true);
 assert.equal(component.csaQuoteExpired("2026-10-25T01:00:01Z",now),false);
 assert.equal(component.csaQuoteExpired("not-a-date",now),true);
});


test("CSA quota rows render available, held and consumed units rather than placeholders",()=>{
 const component=runModule("src/screens/AccountBenefits.tsx",id=>{
  if(id==="react")return React;
  if(id==="react/jsx-runtime")return jsxRuntime;
  if(id==="@/state/NFVContext")return {useNFV:()=>({ui:{locale:"vi"}})};
  if(id==="@/components/UI")return {localized:(value,key)=>value[key]};
  return {};
 });
 const html=renderToStaticMarkup(React.createElement(component.QuotaRow,{quota:{productName:"Gia vị",total:10,remaining:7,reserved:2,used:1,unit:"Túi"}}));
 assert.deepEqual([...html.matchAll(/<strong>(.*?)<\/strong>/g)].map(match=>match[1]),["Gia vị","7","2","1"]);
 assert.doesNotMatch(html,/—/);
 const empty=renderToStaticMarkup(React.createElement(component.QuotaRow,{quota:{productName:"Rau",total:10,remaining:10,reserved:0,used:0,unit:"Túi"}}));
 assert.deepEqual([...empty.matchAll(/<strong>(.*?)<\/strong>/g)].map(match=>match[1]),["Rau","10","0","0"]);
});

test("points history opens the linked Store order and omits details for unlinked legacy usage",()=>{
 const id="12345678-1234-4123-8123-123456789012",navigation=[];
 const context={data:{csa:{active:{planName:"CSA",status:"active",quotas:[],usage:[{id:"new",orderId:id,productName:"Rau",date:"2026-11-01",quantity:2,unit:"điểm"},{id:"old",productName:"Rau",date:"2026-10-01",quantity:1,unit:"điểm"}]}}},ui:{locale:"vi",accountFetchState:{csa:"ready"},busyKeys:[]},navigate:(...args)=>navigation.push(args)};
 const jsx=(type,props)=>typeof type==="function"?type(props):({type,props});
 const component=runModule("src/screens/AccountBenefits.tsx",name=>{
  if(name==="react")return {useEffect:()=>{},useState:value=>[value,()=>{}],useRef:value=>({current:value})};
  if(name==="react/jsx-runtime")return {jsx,jsxs:jsx};
  if(name==="@/state/NFVContext")return {useNFV:()=>context};
  if(name==="@/components/account/PagedList")return {PagedList:({items,render})=>jsx("div",{children:items.map(render)})};
  if(name==="@/components/UI")return {localized:(value,key)=>value[key]};
  if(name==="@/data/account-copy")return {copyText:(_locale,key)=>key==="csa.viewOrder"?"Chi tiết":key};
  if(name==="@/lib/format")return {dateLabel:value=>value};
  if(name==="@/lib/csa-navigation")return {csaLandingHref:()=>"/csa/vi"};
  return {};
 });
 const all=tree=>Array.isArray(tree)?tree.flatMap(all):!tree||typeof tree!=="object"?[]:[tree,...all(tree.props?.children)];
 const tree=component.BenefitsView({kind:"csa"}),buttons=all(tree).filter(node=>node.type==="button");
 assert.equal(buttons.length,1);
 assert.equal(buttons[0].props.children[0],"Chi tiết");
 buttons[0].props.onClick();
 assert.equal(navigation.length,1);assert.equal(navigation[0][0],"order-detail");assert.equal(navigation[0][1].productId,id);assert.equal(navigation[0][1].tab,"csa");
});

test("empty CSA usage history has an English label",()=>{
 const {copyText}=runModule("src/data/account-copy.ts",()=>{throw Error("Unexpected copy import");});
 assert.equal(copyText("en","csa.noUsage"),"No quota used yet");
});

test("missing canonical contact without an address routes to Core Account rather than the address editor",()=>{
 const component=loadComponent();
 for(const [field,label] of [["phone","profile.addPhone"],["name","profile.addName"]]){
  const calls=[];renderedButtons=[];
  const html=renderToStaticMarkup(React.createElement(component.AccountCsaAccountStep,{locale:"vi",profile:{name:"Member",phone:"0901234567",email:null,[field]:""},address:undefined,onBack(){},onContinue(){},onEditProfile:()=>calls.push("core"),onEditAddress:()=>calls.push("address")}));
  assert.match(html,new RegExp(label.replace(".","\\.")));assert.doesNotMatch(html,/csa\.editAccount/);
  renderedButtons.find(button=>button.children===label).props.onClick();assert.deepEqual(calls,["core"]);
 }
});
