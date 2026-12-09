import {loadStoreDependency} from "./helpers/load-store-module.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";
import {csaTestLocks} from "./csa-lock-fixture.mjs";
const require=createRequire(import.meta.url),ts=require("typescript");
const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),"utf8");
const compile=path=>ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
function module(path,stub=()=>({}),globals={}){
 const exports={};
 vm.runInNewContext(compile(path),{exports,require:name=>{
  if(name==="@/data/checkout-continuation-copy")return module("src/data/checkout-continuation-copy.ts");
  if(name==="@/account/checkout-continuation")return module("src/account/checkout-continuation.ts",undefined,{URL,URLSearchParams});
  if(name==="../lib/csa-navigation.ts")return module("src/lib/csa-navigation.ts",undefined,{URLSearchParams});
  if(name==="@/components/auth/AuthEntry")return {AuthEntry:"AuthEntry"};
  if(name==="@/lib/phone-number"||name.endsWith("/phone-number.ts"))return module("src/lib/phone-number.ts");
  if(name==="./store-delivery.ts"||name==="../store/store-delivery.ts")return module("src/store/store-delivery.ts");
  return loadStoreDependency(name)??stub(name);
 },...globals});
 return exports;
}
const jsx={jsx:(type,props,key)=>({type,props,key}),jsxs:(type,props,key)=>({type,props,key})};
const nodes=tree=>!tree||typeof tree!=="object"?[]:[tree,...[tree.props?.children].flat(Infinity).flatMap(nodes)];
const deferred=()=>{let resolve,reject;const promise=new Promise((done,fail)=>{resolve=done;reject=fail});return {promise,resolve,reject}};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const MEMBER_A="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",MEMBER_B="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PACKAGE_A="cccccccc-cccc-4ccc-8ccc-cccccccccccc",PACKAGE_B="dddddddd-dddd-4ddd-8ddd-dddddddddddd",OPTION_A="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const accountStep=tree=>nodes(tree).find(node=>node.type?.name==="AccountCsaAccountStep")??tree;

const defaultCsaVoucher={ready:true,loading:false,code:"",change:()=>{},clear:()=>{},apply:async()=>{}};
const shippingAddress={name:"Recipient",phone:"+84901234567",provinceCode:"66",wardCode:"22015",detail:"12 Láng",city:"Hà Nội",ward:"Phường Láng",isSupported:true,updatedAt:"2026-11-21T01:23:45.123456+00:00",shippingAddressVersion:"a".repeat(64)};
const memberQuote={requestCode:"CSA-A",quoteToken:"A",expiresAt:"2099-01-01",shippingAddressUpdatedAt:shippingAddress.updatedAt,shippingAddressVersion:shippingAddress.shippingAddressVersion};
const csaAccountReview=module("src/screens/account-csa/csa-account-review.ts");
const csaNavigation=module("src/lib/csa-navigation.ts",undefined,{URLSearchParams});
const pendingStorage=module("src/screens/account-csa/csa-pending-storage.ts");

function csaRuntime(voucher=defaultCsaVoucher,localValues=new Map(),options={}){
 const quoteInputs=[],confirmInputs=[],termsEnabled=[],listeners=new Map();let packageRefreshes=0,pendingRetries=0;
 const storage=values=>({getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)});
 const sessionValues=options.sessionValues??new Map(),navigations=[];
 const window={navigator:{locks:options.locks===null?undefined:options.locks??csaTestLocks()},addEventListener(name,listener){if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name).add(listener)},removeEventListener(name,listener){listeners.get(name)?.delete(listener)},location:{pathname:`/csa/purchase/${options.locale??"vi"}`,search:options.search??(options.props?.initialSelectionResume&&options.props?.initialSelection?new URL(csaNavigation.csaPurchaseAuthHref(options.locale??"vi",options.props.initialSelection,options.props.initialPackagePage),"https://site.test").search:""),assign:href=>navigations.push(href),reload:()=>navigations.push("reload")},history:{state:null,replaceState(_state,_unused,href){const url=new URL(href,"https://site.test");window.location.pathname=url.pathname;window.location.search=url.search;}},localStorage:storage(localValues),sessionStorage:storage(sessionValues)};
 let cursor=0,states=[],deps=[],layoutEffects=[],effects=[],layoutCleanups=[],cleanups=[],tree,rawTree,mountedKey=null;
 const owner=options.subject??MEMBER_A;
 const quoteRequest=deferred(),nextQuoteRequest=deferred(),confirmRequest=deferred(),auth={status:"authenticated",session:{subject:owner,...(options.verifiedBinding?{binding:options.verifiedBinding}:{})},lastConfirmedSubject:owner};
 const context={accountSessionKey:owner,ui:{locale:options.locale??"vi",accountFetchState:{address:"ready",csa:"ready"}},data:{csa:{active:null,upcoming:[]},profile:{name:"A",phone:"0911111111",email:"a@example.test"},shippingAddress},refreshResource(){}};
 const pending={ready:true,reconciled:true,unresolved:false,submittedRequestCodes:[],error:false,value:options.pendingValue??null,readId:{},retry(){pendingRetries++;}};
 const recoveryCalls=[],recovery={upcoming:[],lookup:async code=>pending.value?.requestCode===code?pending.value:null,...options.recovery};
 const packages=options.packages??[{id:PACKAGE_A},{id:PACKAGE_B}],retryPackages=()=>{packageRefreshes++};
 const catalog={status:"ready",retry:retryPackages,page:{data:packages}};
 const queueEffect=(queue,fn,next)=>{const i=cursor++;if(!deps[i]||next.some((v,j)=>v!==deps[i][j])){deps[i]=next;queue.push({i,fn})}};
 const react={
  useState(initial){
   const index=cursor++;
   if(!(index in states)){
    const slot={
     value:typeof initial==="function"?initial():initial,
     set(value){slot.value=typeof value==="function"?value(slot.value):value},
    };
    states[index]=slot;
   }
   const slot=states[index];
   return [slot.value,slot.set];
  },
  useRef(initial){const i=cursor++;return states[i]??={current:initial}},
  useLayoutEffect(fn,next){queueEffect(layoutEffects,fn,next)},
  useEffect(fn,next){queueEffect(effects,fn,next)},
  useCallback(fn,next){const i=cursor++;if(!deps[i]||next.some((v,j)=>v!==deps[i][j])){deps[i]=next;states[i]=fn}return states[i]},useSyncExternalStore(_subscribe,get){cursor++;return get()},
 };
 const doc=options.termsDocument??{version:"v1",hash:"h",content:{sections:[]}},selection={packageId:PACKAGE_A,priceOptionId:OPTION_A,paymentPlanId:null};
 const document={activeElement:null,cookie:""};
 const pageSession=module("src/auth/public-session-context.ts",undefined,{document});
 if(options.verifiedBinding)assert.equal(pageSession.verifyPageSession(options.verifiedBinding,pageSession.browserSessionEpoch()),true);
 const pageContext=options.pageSession?{...pageSession,capturePageSession:()=>options.pageSession,isPageSessionCurrent:expected=>expected===options.pageSession}:pageSession;
 const apiModel=module("src/account/account-api.ts",name=>name==="./bff-path.ts"?module("src/account/bff-path.ts"):pageSession,{Headers,DOMException,fetch:async(...args)=>options.confirmationFetch?options.confirmationFetch(...args):confirmRequest.promise});
 const serviceModel=module("src/account/csa-service.ts",name=>name==="./account-api.ts"?apiModel:name==="../auth/public-session-context.ts"?pageSession:module("src/lib/csa-units.ts"));
 const mockPending=(subject,attempt)=>{
  const authorized=auth.status==="authenticated"&&auth.session?.subject===subject&&context.accountSessionKey===subject;
  const value=subject===owner&&authorized?pending.value:null;
  let durable=null;try{durable=pendingStorage.resolveCsaPaymentAttempt(pendingStorage.readCsaPendingSnapshot(window.localStorage,subject),{subject})}catch{}
  const local=attempt&&!['preparing','storage_blocked'].includes(attempt.phase)?{requestCode:attempt.requestCode,phase:['in_flight','unresolved'].includes(attempt.phase)?'submitted':attempt.phase}:null;
  const attempts=local?[local]:[];if(durable){const index=attempts.findIndex(item=>item.requestCode===durable.requestCode);if(index<0)attempts.push(durable);else attempts[index]=pendingStorage.conservativeCsaAttempt(attempts[index],durable)}
  const outcomes=new Map(value?[[value.requestCode,value]]:[]);
  const preparations=attempts.filter(item=>['prepared','exposed'].includes(item.phase)&&!outcomes.get(item.requestCode));
  const rejections=attempts.filter(item=>item.phase==='rejected'&&!outcomes.get(item.requestCode));
  const codes=attempts.filter(item=>item.phase==='submitted'&&!outcomes.get(item.requestCode)).map(item=>item.requestCode);
  return {...pending,snapshot:pendingStorage.readCsaPendingSnapshot(window.localStorage,subject),ready:(!subject||authorized&&pending.ready)&&!codes.length&&!preparations.length&&!rejections.length,reconciled:authorized&&pending.reconciled,value,outcomes,storageAvailable:true,open:value&&['pending','payment_confirmed'].includes(value.status)?value:null,official:value&&['pending','payment_confirmed'].includes(value.status)?value:null,memoryValue:attempt?outcomes.get(attempt.requestCode):null,durableValue:durable?outcomes.get(durable.requestCode):null,verified:value,attempts,preparations,rejections,rejected:rejections[0]??null,unresolved:pending.unresolved||codes.length>0,submittedRequestCodes:codes.length?codes:pending.submittedRequestCodes};
 };
 const recoveryModel=module("src/screens/account-csa/useCsaPendingPurchase.ts",name=>{
  if(name==="react")return react;
  if(name==="@/auth/AuthProvider")return {useAuth:()=>auth};
  if(name==="@/auth/public-session-context")return pageContext;
  if(name==="@/state/NFVContext")return {useNFV:()=>context};
  if(name==="./csa-pending-storage")return pendingStorage;
  if(name==="@/account/csa-service")return {
   async getCsaOverview(){recoveryCalls.push("overview");if(recovery.error)throw recovery.error;return recovery.overview?recovery.overview():{active:null,upcoming:recovery.upcoming}},
   async getOwnedCsaPurchaseStatus(code){recoveryCalls.push(code);return recovery.lookup(code)},
  };
  throw Error(`Unexpected recovery import ${name}`);
 },{window});
 const useRealPending=options.realRecovery?recoveryModel.useCsaPendingPurchase:null;
 const exports=module("src/screens/account-csa/AccountCsaPackageSelection.tsx",name=>{
  if(name==="react")return react;
  if(name==="react/jsx-runtime")return jsx;
  if(name==="@/auth/AuthProvider")return {useAuth:()=>auth};
  if(name==="@/auth/public-session-context")return pageContext;
  if(name==="@/state/NFVContext")return {useNFV:()=>context};
  if(name==="@/components/UI")return {DataState:"DataState",Button:"Button",Section:"Section",Icon:"Icon"};
  if(name==="@/lib/voucher-copy")return {VOUCHER_COPY:{vi:{changed:"changed"},en:{changed:"changed"}},couponErrorMessage:code=>code};
  if(name==="@/lib/csa-navigation")return csaNavigation;
  if(name==="@/auth/site-auth")return module("src/auth/site-auth.ts",undefined,{URLSearchParams});
  if(name==="@/data/account-copy")return {copyText:(_locale,key)=>key};
  if(name==="@/screens/csa/useCsaPackages")return {useCsaPackages:()=>catalog};
  if(name==="@/components/auth/SignInRequiredDialog")return {SignInRequiredDialog:"SignInRequiredDialog"};
  if(name==="@/components/account/ShippingAddressRequiredDialog")return {ShippingAddressRequiredDialog:"ShippingAddressRequiredDialog"};
  if(name==="./useCsaPendingPurchase")return {useCsaPendingPurchase:useRealPending??mockPending,readCsaRecovery:recoveryModel.readCsaRecovery,isCsaOpen:recoveryModel.isCsaOpen};
  if(name==="./useCsaVoucher")return {useCsaVoucher:()=>voucher};
  if(name==="./useCsaTerms")return {useCsaTerms:(_locale,enabled)=>{termsEnabled.push(enabled);return {document:doc,status:"ready"}}};
  if(name==="./csa-terms-model")return {csaTermsAcceptanceKey:()=>"terms"};
  if(name==="./csa-account-review")return csaAccountReview;
  if(name==="./csa-pending-storage")return pendingStorage;
  if(name==="./csa-selection-model")return options.selectionModel??{csaSelectionSummary:(_packages,selected)=>selected,createCsaSelection:()=>selection,changeCsaPackage:(_packages,current,packageId)=>({...current,packageId})};
  if(name==="@/account/csa-service")return {AccountApiError:apiModel.AccountApiError,csaConfirmationRejection:serviceModel.csaConfirmationRejection,createCsaPaymentQuote:input=>{quoteInputs.push(input);return (quoteInputs.length===1?quoteRequest:nextQuoteRequest).promise;},confirmCsaTransfer:(...input)=>{confirmInputs.push(input);return options.apiConfirmation?serviceModel.confirmCsaTransfer(...input):confirmRequest.promise}};
  return {};
 },{window,queueMicrotask:options.queueMicrotask??queueMicrotask,URL,URLSearchParams,crypto,document,HTMLElement:class HTMLElement{}});
 const selectionElement=()=>exports.AccountCsaPackageSelection(options.props);
 const dispose=()=>{layoutCleanups.forEach(fn=>fn?.());cleanups.forEach(fn=>fn?.())};
 const render=()=>{
  const element=selectionElement();
  const key=element.type===exports.CsaPurchaseSession?element.key:null;
  if(key!==mountedKey){
   dispose();
   states=[];deps=[];layoutEffects=[];effects=[];layoutCleanups=[];cleanups=[];
   mountedKey=key;
  }
  cursor=0;
  rawTree=key===null?element:element.type(element.props);
  tree=accountStep(rawTree);runEffects(layoutEffects,layoutCleanups);return tree;
 };
 const runEffects=(queue,callbacks)=>{for(const {i,fn} of queue.splice(0)){callbacks[i]?.();callbacks[i]=fn()}};
 const flush=()=>{runEffects(layoutEffects,layoutCleanups);runEffects(effects,cleanups)};
 return {auth,context,window,pending,recovery,recoveryCalls,apiModel,lookupOwned:serviceModel.getOwnedCsaPurchaseStatus,catalog,sessionValues,navigations,quoteInputs,confirmInputs,quoteRequest,nextQuoteRequest,confirmRequest,termsEnabled,localValues,get tree(){return tree},get rawTree(){return rawTree},get pendingRetries(){return pendingRetries},get packageRefreshes(){return packageRefreshes},popState(search){window.location.search=search;for(const listener of [...(listeners.get('popstate')??[])])listener({})},pageShow(persisted=true){for(const listener of [...(listeners.get('pageshow')??[])])listener({persisted})},retirePage(){pageSession.retirePageSession()},selectionElement,render,flush,dispose,async toTerms(){render();flush();await tick();render();flush();nodes(tree).find(n=>n.props?.onContinue)?.props.onContinue();render();flush();await tick();render();tree.props.onContinue();render();flush();await tick();render()}};
}

test("public CSA keeps the selected package visible while the same session is rechecked",()=>{
 const r=csaRuntime({...defaultCsaVoucher,code:"MEMBER-CODE",applied:{coupon:{code:"MEMBER-CODE"}}});
 const packageView=()=>nodes(r.render()).find(node=>node.props?.packages);
 assert.equal(packageView().props.selected.packageId,PACKAGE_A);
 packageView().props.onSelectPackage(PACKAGE_B);
 const initialKey=r.selectionElement().key;
 r.flush();

 Object.assign(r.auth,{status:"checking",session:null});
 const checking=packageView();
 assert.equal(checking?.props.selected.packageId,PACKAGE_B);
 assert.equal(r.selectionElement().key,initialKey);
 assert.equal(checking.props.onContinue,undefined);
 assert.equal(checking.props.canContinue,false);
 assert.equal(checking.props.voucher,undefined);
 assert.equal(checking.props.discounts.props.value,"");
 assert.equal(checking.props.discounts.props.disabled,true);

 Object.assign(r.auth,{status:"authenticated",session:{subject:MEMBER_A}});
 assert.equal(packageView().props.selected.packageId,PACKAGE_B);
 assert.equal(typeof packageView().props.onContinue,"function");
 r.dispose();
});

test("public CSA owner boundary changes key and hides private steps until account resources belong to the new subject",()=>{
 const r=csaRuntime();
 const first=r.selectionElement();
 r.render();r.flush();nodes(r.tree).find(node=>node.props?.onContinue).props.onContinue();
 assert.equal(r.render().props.profile.email,"a@example.test");

 Object.assign(r.auth,{status:"checking",session:null});
 assert.equal(r.selectionElement().key,first.key);
 const checking=r.render();
 assert.equal(checking.type,"DataState");assert.equal(checking.props.kind,"loading");
 assert.equal(checking.props.profile,undefined);assert.equal(checking.props.onContinue,undefined);

 Object.assign(r.auth,{status:"authenticated",session:{subject:MEMBER_B},lastConfirmedSubject:MEMBER_B});
 const next=r.selectionElement();
 assert.notEqual(next.key,first.key);assert.equal(next.props.subject,MEMBER_B);
 const waitingForB=r.render();r.flush();
 assert.equal(waitingForB.type,"DataState");assert.equal(waitingForB.props.kind,"loading");
 assert.equal(waitingForB.props.profile,undefined);assert.equal(waitingForB.props.onContinue,undefined);

 r.context.accountSessionKey=MEMBER_B;
 r.context.data.profile={...r.context.data.profile,email:"b@example.test"};
 r.render();nodes(r.tree).find(node=>node.props?.onContinue).props.onContinue();
 assert.equal(r.render().props.profile.email,"b@example.test");

 Object.assign(r.auth,{status:"guest",session:null,lastConfirmedSubject:null});
 assert.notEqual(r.selectionElement().key,next.key);
 assert.equal(r.selectionElement().props.subject,"");
 r.dispose();
});

test("CSA keeps its public terms request enabled during a session check while blocking payment",async()=>{
 const r=csaRuntime();
 await r.toTerms();
 assert.equal(r.termsEnabled.at(-1),true);

 Object.assign(r.auth,{status:"checking",session:null});
 const checking=r.render();
 assert.equal(checking.type,"DataState");
 assert.equal(checking.props.onCreatePayment,undefined);
 assert.equal(r.termsEnabled.at(-1),true);

 Object.assign(r.auth,{status:"authenticated",session:{subject:MEMBER_A}});
 assert.equal(typeof r.render().props.onCreatePayment,"function");
 assert.equal(r.termsEnabled.at(-1),true);
 assert.deepEqual(r.quoteInputs,[]);
 r.dispose();
});

test("late CSA quote response cannot recreate payment state after owner unmount",async()=>{
 const r=csaRuntime();await r.toTerms();r.tree.props.onCreatePayment();r.dispose();
 r.quoteRequest.resolve(memberQuote);await tick();
 const tree=r.render();assert.ok(tree.props.onCreatePayment);assert.equal(tree.props.quote,undefined);
});

test("late CSA confirmation cannot change its pre-dispatch reference after owner unmount",async()=>{
 const r=csaRuntime();await r.toTerms();r.tree.props.onCreatePayment();r.quoteRequest.resolve(memberQuote);await tick();r.render();
 const confirming=r.tree.props.onConfirm();r.dispose();r.confirmRequest.resolve({...csaConfirmation,recipientPhone:confirmedRecipientPhone});await confirming;
 const dispatched=JSON.parse(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A)));
 assertC04Submitted(dispatched,MEMBER_A,"CSA-A");
 const tree=r.render();assert.equal(tree.props.confirmation,undefined);
});

const csaConfirmation={id:"request-1",requestCode:"CSA-A",status:"payment_confirmed",packageName:"Gói Rau",durationMonths:6,amount:"3000000",initialPaymentAmount:"500000",expiresAt:"2099-01-01"};
const confirmedRecipientPhone="+84922222222";

test("member confirmation stores only an owner reference and renders verified recovery independently of recipient phone",async()=>{
 const r=csaRuntime();
 r.context.data.profile={...r.context.data.profile,email:null};
 await r.toTerms();
 r.tree.props.onCreatePayment();
 assert.equal("guestIdentity" in r.quoteInputs[0],false);
 r.quoteRequest.resolve(memberQuote);await tick();
 const confirming=r.render().props.onConfirm();
 r.confirmRequest.resolve({...csaConfirmation,recipientPhone:confirmedRecipientPhone});await confirming;
 r.dispose();
 const stored=JSON.parse(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A)));
 assertC04Submitted(stored,MEMBER_A,"CSA-A");
 const reloaded=csaRuntime(undefined,r.localValues,{realRecovery:true,recovery:{lookup:async code=>code==="CSA-A"?csaConfirmation:null}});
 reloaded.context.data.profile={...reloaded.context.data.profile,email:"added@example.test"};
 reloaded.context.data.shippingAddress={...shippingAddress,phone:"+84933333333"};
 await settleCsa(reloaded);
 assert.equal(reloaded.tree.props.confirmation.requestCode,"CSA-A");
 assert.deepEqual(reloaded.recoveryCalls,["overview","CSA-A"]);
 reloaded.dispose();
 const other=csaRuntime(undefined,r.localValues,{realRecovery:true,subject:MEMBER_B});
 other.context.data.shippingAddress={...shippingAddress,phone:confirmedRecipientPhone};
 await settleCsa(other);
 assert.equal(other.tree.props.confirmation,undefined);
 assert.deepEqual(other.recoveryCalls,[]);
 assert.equal(JSON.stringify(stored).includes(confirmedRecipientPhone),false);
 other.dispose();
});

test("member confirmation without a recipient phone still saves an owner-only pending reference",async()=>{
 const r=csaRuntime();
 await r.toTerms();
 r.tree.props.onCreatePayment();
 r.quoteRequest.resolve(memberQuote);await tick();
 const confirming=r.render().props.onConfirm();
 r.confirmRequest.resolve(csaConfirmation);await confirming;
 assert.equal(r.render().props.confirmation.requestCode,"CSA-A");
 assertC04Submitted(JSON.parse(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A))),MEMBER_A,"CSA-A");
 r.dispose();
});

test("CSA hides the transfer until the verified owner's address matches the quote",async()=>{
 const r=csaRuntime();
 await r.toTerms();r.tree.props.onCreatePayment();r.quoteRequest.resolve(memberQuote);await tick();
 assert.equal(r.render().props.quote.quoteToken,"A");
 Object.assign(r.auth,{status:"checking",session:null});
 assert.equal(r.render().props.quote,undefined);
 r.auth.status="error";assert.equal(r.render().props.kind,"error");

 Object.assign(r.auth,{status:"authenticated",session:{subject:MEMBER_A}});
 r.context.ui.accountFetchState.address="loading";
 assert.equal(r.render().props.quote,undefined);
 assert.equal(r.tree.props.onConfirm,undefined);
 r.context.ui.accountFetchState.address="ready";
 r.context.data.shippingAddress={...shippingAddress};
 assert.equal(r.render().props.quote.quoteToken,"A");

 r.context.data.shippingAddress={...shippingAddress,phone:"+84933333333",updatedAt:"2026-11-21T01:23:45.123457+00:00",shippingAddressVersion:"b".repeat(64)};
 assert.equal(r.render().props.quote,undefined);
 assert.equal(r.tree.props.onConfirm,undefined);
 nodes(r.tree).find(node=>typeof node.props?.action?.onClick==="function").props.action.onClick();
 assert.equal(r.navigations.length,1);assert.match(r.navigations[0],/address/);
 assert.equal(r.context.data.shippingAddress.phone,"+84933333333");
 assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,0);
 assert.equal(JSON.parse(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A))).submitted.phase,"exposed");
 assert.equal(r.render().props.quote,undefined);
 r.dispose();
});

test("CSA never shows transfer details for a quote without a verified address binding",async()=>{
 const r=csaRuntime();
 await r.toTerms();r.tree.props.onCreatePayment();
 r.quoteRequest.resolve({...memberQuote,shippingAddressVersion:undefined});await tick();
 assert.equal(r.render().props.quote,undefined);
 assert.equal(r.tree.props.onConfirm,undefined);
 r.dispose();
});

test("two members can confirm and later recover their own CSA orders on the same browser",async()=>{
 const localValues=new Map();
 for(const [subject,requestCode,recipientPhone] of [[MEMBER_A,"CSA-A",confirmedRecipientPhone],[MEMBER_B,"CSA-B","+84933333333"]]){
  const buyer=csaRuntime(undefined,localValues,{subject});
  await buyer.toTerms();buyer.tree.props.onCreatePayment();buyer.quoteRequest.resolve({...memberQuote,requestCode});await tick();
  const confirming=buyer.render().props.onConfirm();
  buyer.confirmRequest.resolve({...csaConfirmation,requestCode,recipientPhone});
  await confirming;buyer.dispose();
 }
 for(const [subject,requestCode] of [[MEMBER_A,"CSA-A"],[MEMBER_B,"CSA-B"]]){
  const key=pendingStorage.csaPendingStorageKey(subject);
  assertC04Submitted(JSON.parse(localValues.get(key)),subject,requestCode);
  const buyer=csaRuntime(undefined,localValues,{subject,realRecovery:true,recovery:{
   lookup:async code=>code===requestCode?{...csaConfirmation,requestCode}:null
  }});
  await settleCsa(buyer);
  assert.equal(buyer.tree.props.confirmation.requestCode,requestCode);
  assert.deepEqual(buyer.recoveryCalls,["overview",requestCode]);
  assert.deepEqual(JSON.parse(localValues.get(key)),{version:7,owner:{subject},reference:{requestCode}});
  buyer.dispose();
 }
});

test("catalog merge preserves cart and verified purchase fields",()=>{
 const {mergeStoreProductSnapshots}=module("src/store/store-product-snapshots.ts");
 const fresh={id:"p",retail_price_vnd:50000,available_quantity:2},old={...fresh,retail_price_vnd:40000,available_quantity:8};
 assert.equal(mergeStoreProductSnapshots({p:fresh},[old],{p:{saleMode:"unit",quantity:1}}).p,fresh);
 assert.equal(mergeStoreProductSnapshots({p:fresh},[old],{}).p,old);
 assert.equal(mergeStoreProductSnapshots({p:fresh},[old],{},{p:2}).p,fresh);
 const translated={...fresh,name:"Fresh produce"};
 assert.equal(mergeStoreProductSnapshots({p:fresh},[translated],{},{p:2}).p,translated);
 const verifiedWeight={...fresh,sale_mode:"weight",min_order_quantity:500};
 const staleWeight={...verifiedWeight,min_order_quantity:100};
 assert.equal(mergeStoreProductSnapshots({p:verifiedWeight},[staleWeight],{},{p:2}).p,verifiedWeight);
});

test("guest validator rejects names beyond the shared CSA-compatible limit",()=>{
 const {reviewShippingAddress,reviewGuestBuyer,GUEST_BUYER_NAME_MAX_LENGTH}=module("src/account/shipping-address-model.ts");
 const address={name:"a".repeat(150),phone:"0901234567",provinceCode:"66",wardCode:"1",address:"Số 12"},areas=[{code:"66",wards:[{code:"1"}]}];
 assert.equal(GUEST_BUYER_NAME_MAX_LENGTH,150);
 assert.equal(reviewGuestBuyer(address,areas).complete,true);
 assert.equal(reviewGuestBuyer({...address,name:"a".repeat(151)},areas).complete,false);
 assert.ok(reviewGuestBuyer({...address,name:"a".repeat(151)},areas).missing.includes("name"));
 assert.equal(reviewShippingAddress({...address,name:"a".repeat(180)},areas).complete,true);
 assert.equal(reviewShippingAddress({...address,name:"a".repeat(201)},areas).complete,false);
});

test("checkout intent persists exact payload by owner, and only definite rejection can release it",()=>{
 const {readCheckoutIntent,saveCheckoutIntent,clearCheckoutIntent,checkoutDefinitelyRejected}=module("src/store/checkout-intent.ts");
 const map=new Map(),storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};
 const attempt={owner:"A",payload:{delivery_date:"2026-11-14",idempotency_key:"22222222-2222-4222-8222-222222222222",locale:"vi",shipping_address_updated_at:"2026-11-01T00:00:00Z",lines:[{product_id:"11111111-1111-4111-8111-111111111111",quantity:2,use_quota:false,expected_unit_price_vnd:50000,expected_available_quantity:5,expected_quota_quantity:0}],expected_shipping_fee_vnd:23000,expected_total_vnd:123000}};
 saveCheckoutIntent(storage,attempt);
 assert.deepEqual(JSON.parse(JSON.stringify(readCheckoutIntent(storage,"A"))),attempt);
 assert.equal(readCheckoutIntent(storage,"B"),null);
 for(const status of [0,401,403,429,500,502])assert.equal(checkoutDefinitelyRejected({status}),false);
 assert.equal(checkoutDefinitelyRejected({status:409,code:"store_idempotency_conflict"}),false);
 assert.equal(checkoutDefinitelyRejected({status:409,code:"store_requote_required"}),true);
 clearCheckoutIntent(storage,"A");assert.equal(readCheckoutIntent(storage,"A"),null);
});

test("stored checkout validation rejects incomplete or malformed strict contract payloads",()=>{
 const {isCheckoutPayload,checkoutDefinitelyRejected}=module("src/store/checkout-intent.ts");
 const payload={delivery_date:"2026-11-14",idempotency_key:"22222222-2222-4222-8222-222222222222",locale:"vi",lines:[{product_id:"11111111-1111-4111-8111-111111111111",quantity:1,use_quota:false,expected_unit_price_vnd:40000,expected_available_quantity:10,expected_quota_quantity:0}],expected_shipping_fee_vnd:30000,expected_total_vnd:70000,guest:{recipient_name:"An",phone_number:"+84901234567",province_code:"66",ward_code:"22015",address:"Số 12"}};
 assert.equal(isCheckoutPayload(payload,true),true);
 for(const field of ["idempotency_key","locale","lines","expected_shipping_fee_vnd","expected_total_vnd","guest"]){const bad=structuredClone(payload);delete bad[field];assert.equal(isCheckoutPayload(bad,true),false,field)}
 for(const field of Object.keys(payload.lines[0])){const bad=structuredClone(payload);delete bad.lines[0][field];assert.equal(isCheckoutPayload(bad,true),false,field)}
 assert.equal(isCheckoutPayload({...payload,delivery_date:"2026-11-14",idempotency_key:"same-key"},true),false);
 assert.equal(isCheckoutPayload({...payload,expected_total_vnd:NaN},true),false);
 assert.equal(isCheckoutPayload({...payload,unexpected:"field"},true),false);
 assert.equal(isCheckoutPayload({...payload,lines:[{...payload.lines[0],quantity:1000}]},true),false);
 assert.equal(isCheckoutPayload(payload,false),false);
 assert.equal(checkoutDefinitelyRejected({status:400,code:"request_failed"}),false);
 assert.equal(checkoutDefinitelyRejected({status:422}),false);
});

test("guest recipient fields enforce the name limit and forward phone entry state to Store validation",()=>{
 const model=module("src/account/shipping-address-model.ts");
 const fields=module("src/components/account/ShippingAddressFields.tsx",name=>{
  if(name==="react/jsx-runtime")return jsx;
  if(name==="@/account/shipping-address-model")return model;
  if(name==="@/components/PhoneInput")return {PhoneInput:"PhoneInput"};
  return {FormField:"FormField",FormInput:"FormInput",FormSelect:"FormSelect"};
 });
 const shared=module("src/components/account/GuestBuyerFields.tsx",name=>name==="react/jsx-runtime"?jsx:name==="@/account/shipping-address-model"?model:name==="@/components/account/ShippingAddressFields"?fields:{copyText:(_locale,key)=>key});
 const props={locale:"vi",value:{name:"a".repeat(180),phone:"0901234567",provinceCode:"66",wardCode:"1",address:"Số 12"},areas:[{code:"66",name:"Tỉnh",wards:[{code:"1",name:"Phường",shippingFeeVnd:"0"}]}],loading:false,error:false,onChange(){},onRetry(){}};
 const guest=shared.GuestBuyerFields({...props,submitted:true});
 const nested=nodes(guest).find(n=>n.type===fields.ShippingAddressFields);
 const inputs=nodes(fields.ShippingAddressFields(nested.props));
 const name=inputs.find(n=>n.type==="FormInput"&&n.props.name==="name");
 assert.equal(name.props.maxLength,150);assert.equal(name.props["aria-invalid"],true);
 assert.equal(inputs.find(n=>n.type==="PhoneInput").props.required,true);
 let draft={...props.value,name:"An"};
 const phone=()=>{
  const form=shared.GuestBuyerFields({...props,value:draft,submitted:false,onChange:value=>{draft=value}});
  const shipping=nodes(form).find(n=>n.type===fields.ShippingAddressFields);
  return nodes(fields.ShippingAddressFields(shipping.props)).find(n=>n.type==="PhoneInput").props;
 };
 for(const entry of ["rejected","composing"]){
  phone().onChange({value:"0901234567",entry});
  assert.equal(draft.phone,"0901234567");assert.equal(draft.phoneEntry,entry);
  assert.equal(model.reviewGuestBuyer(draft,props.areas).complete,false);
 }
 phone().onChange({value:"0901234567",entry:"ready"});
 const accepted=model.reviewGuestBuyer(draft,props.areas);
 assert.equal(accepted.value.phone,"+84901234567");assert.equal("phoneEntry" in accepted.value,false);
});


test("pending owner blocks replacing another account's unresolved request without exposing its payload",()=>{
 const {saveCheckoutIntent,readCheckoutIntent,pendingCheckoutOwner,clearCheckoutIntent}=module("src/store/checkout-intent.ts");
 const values=new Map(),storage={get length(){return values.size},key:i=>[...values.keys()][i]??null,getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const payload={delivery_date:"2026-11-14",idempotency_key:"22222222-2222-4222-8222-222222222222",locale:"vi",shipping_address_updated_at:"2026-11-01T00:00:00Z",lines:[{product_id:"11111111-1111-4111-8111-111111111111",quantity:1,use_quota:false,expected_unit_price_vnd:50000,expected_available_quantity:5,expected_quota_quantity:0}],expected_shipping_fee_vnd:0,expected_total_vnd:50000};
 saveCheckoutIntent(storage,{owner:"A",payload});
 assert.equal(pendingCheckoutOwner(storage,"B"),"A");assert.equal(readCheckoutIntent(storage,"B"),null);
 assert.throws(()=>saveCheckoutIntent(storage,{owner:"B",payload:{...payload,delivery_date:"2026-11-14",idempotency_key:"33333333-3333-4333-8333-333333333333"}}),/conflicting_checkout_intents/);
 assert.equal(readCheckoutIntent(storage,"A").payload.idempotency_key,payload.idempotency_key);
 clearCheckoutIntent(storage,"A");assert.equal(pendingCheckoutOwner(storage,"B"),null);
});


test("CSA voucher input belongs to package selection and applied code reaches quote only after terms",async()=>{
 const summary={paymentType:"full",totalAmount:"500000",initialPaymentAmount:"400000",installmentCount:1,installments:[{sequence:1,amount:"400000",cycleCount:1}]};
 const voucher={ready:true,loading:false,code:"SAVE",applied:{coupon:{code:"SAVE",discountAmount:"100000",customerPayableTotal:"400000"},summary},invalidate:()=>{throw Error("Unexpected invalidation");}};
 const r=csaRuntime(voucher);r.render();r.flush();const choose=nodes(r.tree).find(n=>n.props?.discounts);
 assert.ok(choose);assert.equal(choose.props.discounts.props.id,"csaDiscountCode");assert.equal(r.quoteInputs.length,0);
 await r.toTerms();r.tree.props.onCreatePayment();assert.equal(r.quoteInputs.length,1);assert.equal(r.quoteInputs[0].couponCode,"SAVE");assert.equal(r.quoteInputs[0].termsVersion,"v1");
 r.quoteRequest.resolve({...memberQuote,quoteToken:"discounted",coupon:voucher.applied.coupon,summary});await tick();const payment=r.render();assert.equal(payment.props.quote.quoteToken,"discounted");assert.equal(payment.props.discounts,undefined);assert.equal(payment.props.selection,undefined);r.dispose();
});

test("a changed CSA voucher total returns to selection instead of showing the payment quote",async()=>{
 let invalidated=0;const voucher={ready:true,loading:false,code:"SAVE",applied:{coupon:{code:"SAVE",discountAmount:"100000",customerPayableTotal:"400000"},summary:{initialPaymentAmount:"400000"}},invalidate:()=>{invalidated++;}};
 const r=csaRuntime(voucher);await r.toTerms();r.tree.props.onCreatePayment();r.quoteRequest.resolve({quoteToken:"changed",coupon:{code:"SAVE",discountAmount:"50000",customerPayableTotal:"450000"},summary:{initialPaymentAmount:"450000"}});await tick();const tree=r.render();assert.equal(invalidated,1);assert.ok(nodes(tree).some(n=>n.props?.discounts));assert.equal(tree.props.quote,undefined);r.dispose();
});

test("invalidated CSA preview at terms returns to selection instead of silently stopping",async()=>{
 const voucher={ready:true,loading:false,code:"SAVE",change(){},clear(){},apply(){}};
 const r=csaRuntime(voucher);await r.toTerms();voucher.ready=false;r.context.ui.locale="en";r.render();r.tree.props.onCreatePayment();await tick();const next=r.render();
 assert.equal(r.quoteInputs.length,0);assert.ok(nodes(next).some(node=>node.props?.discounts));r.dispose();
});

const continuationModel=module('src/account/checkout-continuation.ts',undefined,{URL,URLSearchParams});
const continuationSelectionModel=module('src/screens/account-csa/csa-selection-model.ts');
const cOwner='11111111-1111-4111-8111-111111111111',cOther='22222222-2222-4222-8222-222222222222';
const cPackage='33333333-3333-4333-8333-333333333333',cOption='44444444-4444-4444-8444-444444444444',cPlan='55555555-5555-4555-8555-555555555555';
const cSecond='66666666-6666-4666-8666-666666666666',cSecondOption='77777777-7777-4777-8777-777777777777',cSecondPlan='88888888-8888-4888-8888-888888888888';
const cIntent='99999999-9999-4999-8999-999999999999';
const cPackages=[
 {id:cPackage,name:'First',items:[],price_options:[{id:cSecondOption,total_price_vnd:'600000',payment_plans:[{id:cSecondPlan,payment_type:'full',total_amount:'600000',initial_payment_amount:'600000',installment_count:1}]},{id:cOption,total_price_vnd:'3600000',payment_plans:[{id:cSecondPlan,payment_type:'full',total_amount:'3600000',initial_payment_amount:'3600000',installment_count:1},{id:cPlan,payment_type:'installment',total_amount:'3600000',initial_payment_amount:'600000',installment_count:6}]}]},
 {id:cSecond,name:'Second',items:[],price_options:[{id:cSecondOption,total_price_vnd:'900000',payment_plans:[{id:cSecondPlan,payment_type:'full',total_amount:'900000',initial_payment_amount:'900000',installment_count:1}]}]},
];
const cStorage=values=>({getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)});
function continuedCsa({voucher='',selection={packageId:cPackage,priceOptionId:cOption,paymentPlanId:cPlan},subject=cOwner,localValues=new Map(),locale='vi',pendingValue,realRecovery=false,recovery,verifiedBinding}={}){
 const sessionValues=new Map(),saved=continuationModel.saveCheckoutContinuation(cStorage(sessionValues),{owner:cOwner,returnTo:`/csa/purchase/${locale}?package=${cPackage}&page=3`,draft:{kind:'csa',selection,voucher,stage:'account'}},cIntent);
 const voucherState={...defaultCsaVoucher,change(code){voucherState.code=code;voucherState.ready=!code.trim()},clear(){voucherState.code='';voucherState.ready=true},async apply(){voucherState.ready=true}};
 const r=csaRuntime(voucherState,localValues,{subject,locale,pendingValue,realRecovery,recovery,verifiedBinding,sessionValues,search:new URL(continuationModel.checkoutResumeHref(saved),'https://site.test').search,props:{initialPackageId:cPackage,initialPackagePage:3},packages:cPackages,selectionModel:continuationSelectionModel});
 return Object.assign(r,{voucherState,saved});
}
async function settleCsa(r){r.render();for(let index=0;index<5;index++){r.flush();await tick();r.render();}}

test('CSA resume restores exact option/plan to Account review and requires fresh voucher/terms/quote',async()=>{
 const r=continuedCsa({voucher:'SAVE'});r.context.data.profile.email=null;
 try{
  await settleCsa(r);
  assert.equal(typeof r.tree.props.onRetryAddress,'function');
  assert.equal(r.tree.props.canContinue,false);assert.equal(r.voucherState.code,'SAVE');
  assert.equal(r.quoteInputs.length,0);assert.equal(r.tree.props.quote,undefined);
  const stored=JSON.parse(r.sessionValues.get(continuationModel.CHECKOUT_CONTINUATION_KEY));
  assert.deepEqual(stored.draft.selection,{packageId:cPackage,priceOptionId:cOption,paymentPlanId:cPlan});
  assert.equal(stored.draft.stage,'account');assert.equal('quoteToken' in stored.draft,false);assert.equal('terms' in stored.draft,false);
  await r.tree.props.discounts.props.onApply();r.render();assert.equal(r.tree.props.canContinue,true);
  r.tree.props.onContinue();r.render();assert.equal(typeof r.tree.props.onCreatePayment,'function');
  assert.deepEqual(Array.from(r.tree.props.acceptedTerms),[]);assert.equal(r.quoteInputs.length,0);
 }finally{r.dispose()}
});

test('removed CSA payment plan returns to Choose with feedback rather than silently substituting a default',async()=>{
 const r=continuedCsa({selection:{packageId:cPackage,priceOptionId:cOption,paymentPlanId:cIntent}});
 try{
  await settleCsa(r);const view=nodes(r.tree).find(node=>node.props?.packages);
  assert.equal(view.props.canContinue,false);assert.match(view.props.notice.props.children,/Lựa chọn trước đó không còn hợp lệ/);
  assert.equal(r.sessionValues.has(continuationModel.CHECKOUT_CONTINUATION_KEY),false);
  assert.equal(r.quoteInputs.length,0);
 }finally{r.dispose()}
});

test('changing a resumed CSA package updates stored selection and destination together before reload',async()=>{
 const r=continuedCsa();
 try{
  await settleCsa(r);r.tree.props.onBack();r.render();
  nodes(r.tree).find(node=>node.props?.packages).props.onSelectPackage(cSecond);await settleCsa(r);
  const saved=continuationModel.readCheckoutContinuation(cStorage(r.sessionValues),cOwner);
  assert.equal(saved.draft.selection.packageId,cSecond);assert.equal(saved.draft.selection.priceOptionId,cSecondOption);assert.equal(saved.draft.selection.paymentPlanId,cSecondPlan);
  assert.equal(new URL(saved.returnTo,'https://site.test').searchParams.get('package'),cSecond);
  assert.equal(new URL(saved.returnTo,'https://site.test').searchParams.get('page'),'3');
  assert.equal(continuationModel.checkoutContinuationForRoute(cStorage(r.sessionValues),cOwner,r.window.location.pathname+r.window.location.search).id,cIntent);
 }finally{r.dispose()}
});

test('different confirmed owner does not restore the previous CSA option or voucher',async()=>{
 const r=continuedCsa({voucher:'PRIVATE-CODE',subject:cOther});
 try{
  await settleCsa(r);assert.equal(r.tree.type,'DataState');assert.equal(r.tree.props.kind,'error');
  assert.match(r.tree.props.title,/hết hạn hoặc được thay thế/);assert.equal(r.voucherState.code,'');
  assert.doesNotMatch(JSON.stringify(r.tree),/PRIVATE-CODE|11111111-1111-4111-8111-111111111111/);
  assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
  assert.equal(new URLSearchParams(r.window.location.search).has('resume'),false);
  r.tree.props.action.onClick();await settleCsa(r);
  const view=nodes(r.tree).find(node=>node.props?.packages);assert.ok(view);assert.equal(view.props.selected.priceOptionId,cSecondOption);
 }finally{r.dispose()}
});

test('official pending CSA reference takes priority over editable selection',async()=>{
 const localValues=new Map();pendingStorage.saveCsaPending(cStorage(localValues),cOwner,{...csaConfirmation,recipientPhone:confirmedRecipientPhone});
 const r=continuedCsa({localValues,pendingValue:csaConfirmation});
 try{
  await settleCsa(r);assert.equal(r.tree.props.confirmation.requestCode,'CSA-A');
  assert.equal(r.sessionValues.has(continuationModel.CHECKOUT_CONTINUATION_KEY),false);assert.equal(r.quoteInputs.length,0);
  assert.equal(new URLSearchParams(r.window.location.search).has('resume'),false);assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});

test('same-owner session checking during confirmation retains the successful official request',async()=>{
 const r=csaRuntime();
 try{
  await r.toTerms();r.tree.props.onCreatePayment();r.quoteRequest.resolve(memberQuote);await tick();
  const confirming=r.render().props.onConfirm();
  Object.assign(r.auth,{status:'checking',session:null});r.render();r.flush();
  r.confirmRequest.resolve({...csaConfirmation,recipientPhone:confirmedRecipientPhone});await confirming;
  Object.assign(r.auth,{status:'authenticated',session:{subject:MEMBER_A}});
  assert.equal(r.render().props.confirmation.requestCode,'CSA-A');
  assert.ok(r.localValues.has(pendingStorage.csaPendingStorageKey(MEMBER_A)));assert.equal(r.quoteInputs.length,1);
 }finally{r.dispose()}
});

test('CSA expired session keeps the validated address continuation and does not become a guest purchase',async()=>{
 const r=continuedCsa({verifiedBinding:'address-session'});
 try{
  await settleCsa(r);
  const raw=r.sessionValues.get(continuationModel.CHECKOUT_CONTINUATION_KEY);
  r.retirePage();Object.assign(r.auth,{status:'expired',session:null,lastConfirmedSubject:null});
  const tree=r.render();assert.equal(tree.type,'AuthEntry');assert.equal(tree.props.expired,true);
  const target=new URL(tree.props.returnTo,'https://site.test');assert.equal(target.pathname,'/csa/purchase/vi');assert.equal(target.searchParams.get('resume'),cIntent);
  assert.equal(r.sessionValues.get(continuationModel.CHECKOUT_CONTINUATION_KEY),raw);
  r.auth.status='guest';assert.equal(r.render().type,'AuthEntry','a member continuation must not become a guest mutation after the cookie is cleared');
  assert.equal(r.quoteInputs.length,0);
 }finally{r.dispose()}
});

test('a retired member page stays behind sign-in while a fresh guest can still choose a CSA package',()=>{
 const retired=csaRuntime(defaultCsaVoucher,new Map(),{pageSession:{binding:'previous-member-family'}});
 Object.assign(retired.auth,{status:'guest',session:null,lastConfirmedSubject:null});
 assert.equal(retired.render().type,'AuthEntry');assert.equal(retired.quoteInputs.length,0);retired.dispose();
 const fresh=csaRuntime(defaultCsaVoucher,new Map(),{pageSession:{binding:'guest'}});
 Object.assign(fresh.auth,{status:'guest',session:null,lastConfirmedSubject:null});
 const view=nodes(fresh.render()).find(node=>node.props?.packages);assert.ok(view);view.props.onContinue();
 fresh.render();const dialog=nodes(fresh.rawTree).find(node=>node.type==='SignInRequiredDialog');
 assert.ok(dialog);assert.equal(dialog.props.returnTo,csaNavigation.csaPurchaseAuthHref('vi',{packageId:PACKAGE_A,priceOptionId:OPTION_A,paymentPlanId:null},1));
 assert.equal(fresh.quoteInputs.length,0);dialog.props.onClose();fresh.render();assert.equal(nodes(fresh.rawTree).some(node=>node.type==='SignInRequiredDialog'),false);fresh.dispose();
});

test('CSA Core profile action retains exact selection/page and storage failure does not navigate',async()=>{
 const r=continuedCsa();
 r.context.data.profile={...r.context.data.profile,name:shippingAddress.name,phone:''};
 r.context.data.shippingAddress={...shippingAddress,phone:''};
 try{
  await settleCsa(r);r.tree.props.onEditProfile();
  const authUrl=new URL(r.navigations.at(-1),'https://site.test');assert.equal(authUrl.pathname,'/api/auth/account');
  const target=new URL(authUrl.searchParams.get('returnTo'),'https://site.test');assert.equal(target.searchParams.get('package'),cPackage);assert.equal(target.searchParams.get('page'),'3');assert.ok(target.searchParams.get('resume'));
  r.context.data.profile={...r.context.data.profile,phone:shippingAddress.phone};
  r.context.data.shippingAddress={...shippingAddress,isSupported:false};
  await settleCsa(r);
  r.tree.props.onEditAddress();await settleCsa(r);
  const dialog=nodes(r.rawTree).find(node=>node.type==='ShippingAddressRequiredDialog');assert.ok(dialog);
  const before=r.navigations.length;r.window.sessionStorage.setItem=()=>{throw Error('blocked storage')};
  dialog.props.onEditAddress();await settleCsa(r);
  assert.equal(r.navigations.length,before);assert.match(r.tree.props.error,/Không thể giữ các lựa chọn/);
  assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});

test('bare CSA purchase routes never adopt an owner draft without its explicit nonce',async()=>{
 const r=continuedCsa({voucher:'PRIVATE-CODE'});
 const before=r.sessionValues.get(continuationModel.CHECKOUT_CONTINUATION_KEY);
 r.window.location.search=`?package=${cPackage}&page=3`;
 try{
  await settleCsa(r);const view=nodes(r.tree).find(node=>node.props?.packages);
  assert.ok(view);assert.equal(view.props.selected.priceOptionId,cSecondOption);
  assert.equal(r.voucherState.code,'');assert.equal(r.sessionValues.get(continuationModel.CHECKOUT_CONTINUATION_KEY),before);
  assert.equal(continuationModel.checkoutContinuationForRoute(cStorage(r.sessionValues),cOwner,r.window.location.pathname+r.window.location.search),null);
  assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});

test('expired malformed replaced and mismatched CSA resumes report generic feedback and allow safe restart',async()=>{
 const key=continuationModel.CHECKOUT_CONTINUATION_KEY;
 const cases=[
  r=>r.sessionValues.delete(key),
  r=>{r.window.location.search=r.window.location.search.replace(cIntent,'wrong-nonce')},
  r=>{const saved=JSON.parse(r.sessionValues.get(key));saved.createdAt=Date.now()-continuationModel.CHECKOUT_CONTINUATION_TTL-1;r.sessionValues.set(key,JSON.stringify(saved))},
  r=>r.sessionValues.set(key,'{malformed'),
  r=>{const saved=JSON.parse(r.sessionValues.get(key));saved.id=cOther;r.sessionValues.set(key,JSON.stringify(saved))},
  r=>{r.window.location.search=`?package=${cSecond}&page=3&resume=${cIntent}`},
  r=>{r.window.location.search+=`&resume=${cIntent}`},
 ];
 for(const invalidate of cases){
  const r=continuedCsa({voucher:'PRIVATE-CODE'});invalidate(r);
  try{
   await settleCsa(r);assert.equal(r.tree.type,'DataState');assert.equal(r.tree.props.kind,'error');
   assert.match(r.tree.props.title,/hết hạn hoặc được thay thế/);assert.doesNotMatch(JSON.stringify(r.tree),/PRIVATE-CODE/);
   assert.equal(r.voucherState.code,'');assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
   assert.equal(new URLSearchParams(r.window.location.search).has('resume'),false);
   assert.equal(typeof r.tree.props.action.label,'string');r.tree.props.action.onClick();await settleCsa(r);
   assert.ok(nodes(r.tree).some(node=>node.props?.packages));assert.equal(r.navigations.length,0);
  }finally{r.dispose()}
 }
});

test('CSA member resume guest and expired states block both captured quote and confirmation actions',async()=>{
 for(const status of ['guest','expired']){
  const quote=continuedCsa();
  try{
   await settleCsa(quote);quote.tree.props.onContinue();quote.render();
   const create=quote.tree.props.onCreatePayment;
   Object.assign(quote.auth,{status,session:null,lastConfirmedSubject:null});
   quote.render();quote.flush();
   create();await tick();assert.equal(quote.quoteInputs.length,0);assert.equal(quote.confirmInputs.length,0);
   const entry=quote.render();assert.equal(entry.type,'AuthEntry');assert.equal(entry.props.embedded,true);
   assert.equal(new URL(entry.props.returnTo,'https://site.test').searchParams.get('resume'),cIntent);
  }finally{quote.dispose()}
  const payment=continuedCsa();
  try{
   await settleCsa(payment);payment.tree.props.onContinue();payment.render();payment.tree.props.onCreatePayment();
   payment.quoteRequest.resolve(memberQuote);await tick();const confirm=payment.render().props.onConfirm;
   Object.assign(payment.auth,{status,session:null,lastConfirmedSubject:null});
   payment.render();payment.flush();
   await confirm();assert.equal(payment.confirmInputs.length,0);assert.equal(payment.quoteInputs.length,1);
   assert.equal(payment.render().type,'AuthEntry');assert.equal(JSON.parse(payment.localValues.get(pendingStorage.csaPendingStorageKey(cOwner))).submitted.phase,'exposed');
  }finally{payment.dispose()}
 }
});

test('CSA BFCache return and second address edit keep the latest intent and changed selection',async()=>{
 const r=continuedCsa();
 r.context.data.profile={...r.context.data.profile,name:shippingAddress.name,phone:shippingAddress.phone};
 r.context.data.shippingAddress={...shippingAddress,isSupported:false};
 const dialog=()=>nodes(r.rawTree).find(node=>node.type==='ShippingAddressRequiredDialog');
 try{
  await settleCsa(r);r.tree.props.onEditAddress();await settleCsa(r);
  const firstDialog=dialog();assert.ok(firstDialog);firstDialog.props.onEditAddress();
  const first=continuationModel.readCheckoutContinuation(cStorage(r.sessionValues),cOwner);
  assert.notEqual(first.id,cIntent);assert.equal(new URL(r.navigations.at(-1),'https://site.test').searchParams.get('checkout'),first.id);
  await settleCsa(r);r.pageShow();await settleCsa(r);
  assert.equal(typeof r.tree.props.onRetryAddress,'function');assert.equal(r.packageRefreshes,1);
  r.tree.props.onBack();await settleCsa(r);nodes(r.tree).find(node=>node.props?.packages).props.onSelectPackage(cSecond);
  await settleCsa(r);nodes(r.tree).find(node=>node.props?.packages).props.onContinue();await settleCsa(r);
  r.tree.props.onEditAddress();await settleCsa(r);
  const secondDialog=dialog();assert.ok(secondDialog);secondDialog.props.onEditAddress();
  const second=continuationModel.readCheckoutContinuation(cStorage(r.sessionValues),cOwner);
  assert.notEqual(second.id,first.id);assert.equal(second.draft.selection.packageId,cSecond);
  assert.equal(second.draft.selection.priceOptionId,cSecondOption);assert.equal(second.draft.selection.paymentPlanId,cSecondPlan);
  assert.equal(new URL(r.navigations.at(-1),'https://site.test').searchParams.get('checkout'),second.id);
  await settleCsa(r);r.pageShow();await settleCsa(r);
  assert.equal(continuationModel.checkoutContinuationForRoute(cStorage(r.sessionValues),cOwner,r.window.location.pathname+r.window.location.search).id,second.id);
  assert.equal(r.packageRefreshes,2);assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
  const stored=JSON.parse(r.sessionValues.get(continuationModel.CHECKOUT_CONTINUATION_KEY));
  assert.equal('quoteToken' in stored.draft,false);assert.equal('terms' in stored.draft,false);assert.equal('payment' in stored.draft,false);
 }finally{r.dispose()}
});

test('CSA old document cannot overwrite or clear a replacement continuation',async()=>{
 const r=continuedCsa();
 try{
  await settleCsa(r);const before=r.saved;
  const replacement=continuationModel.saveCheckoutContinuation(cStorage(r.sessionValues),{owner:cOwner,returnTo:`/csa/purchase/vi?package=${cSecond}&page=3`,draft:{kind:'csa',selection:{packageId:cSecond,priceOptionId:cSecondOption,paymentPlanId:cSecondPlan},voucher:'NEW',stage:'account'}},cOther);
  const raw=r.sessionValues.get(continuationModel.CHECKOUT_CONTINUATION_KEY);
  assert.equal(continuationModel.updateCheckoutContinuation(cStorage(r.sessionValues),before,before.draft),false);
  continuationModel.clearCheckoutContinuation(cStorage(r.sessionValues),before);
  assert.equal(r.sessionValues.get(continuationModel.CHECKOUT_CONTINUATION_KEY),raw);
  r.tree.props.onBack();r.render();nodes(r.tree).find(node=>node.props?.packages).props.onSelectPackage(cSecond);await settleCsa(r);
  assert.equal(r.tree.type,'DataState');assert.match(r.tree.props.title,/hết hạn hoặc được thay thế/);
  assert.equal(r.sessionValues.get(continuationModel.CHECKOUT_CONTINUATION_KEY),raw);
  assert.equal(continuationModel.readCheckoutContinuation(cStorage(r.sessionValues),cOwner).id,replacement.id);
  assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});

test('CSA locale changes in both directions preserve owner nonce option and plan without reusing quotes',async()=>{
 for(const [from,to] of [['vi','en'],['en','vi']]){
  const r=continuedCsa({locale:from,voucher:'SAVE'});
  try{
   await settleCsa(r);r.context.ui.locale=to;r.window.location.pathname=`/csa/purchase/${to}`;
   r.pageShow();await settleCsa(r);
   assert.equal(typeof r.tree.props.onRetryAddress,'function');assert.equal(r.tree.props.locale,to);assert.equal(r.tree.props.canContinue,false);
   const saved=continuationModel.checkoutContinuationForRoute(cStorage(r.sessionValues),cOwner,r.window.location.pathname+r.window.location.search);
   assert.equal(saved.id,cIntent);assert.equal(saved.owner,cOwner);assert.equal(new URL(saved.returnTo,'https://site.test').pathname,`/csa/purchase/${to}`);
   assert.deepEqual(JSON.parse(JSON.stringify(saved.draft.selection)),{packageId:cPackage,priceOptionId:cOption,paymentPlanId:cPlan});
   assert.equal(saved.draft.voucher,'SAVE');assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
   await r.tree.props.discounts.props.onApply();r.render();r.tree.props.onContinue();r.render();
   assert.deepEqual(Array.from(r.tree.props.acceptedTerms),[]);assert.equal(r.tree.props.quote,undefined);
  }finally{r.dispose()}
 }
});

test('same owner reauthentication restores the exact CSA continuation after member credentials disappear',async()=>{
 const r=continuedCsa({voucher:'SAVE'});
 try{
  await settleCsa(r);Object.assign(r.auth,{status:'guest',session:null,lastConfirmedSubject:null});
  const entry=r.render();r.flush();assert.equal(entry.type,'AuthEntry');assert.equal(r.quoteInputs.length,0);
  r.voucherState.change('');Object.assign(r.auth,{status:'checking',session:null,lastConfirmedSubject:cOwner});
  r.render();r.flush();assert.equal(r.voucherState.code,'');
  Object.assign(r.auth,{status:'authenticated',session:{subject:cOwner},lastConfirmedSubject:cOwner});
  await settleCsa(r);assert.equal(typeof r.tree.props.onRetryAddress,'function');assert.equal(r.voucherState.code,'SAVE');
  const saved=continuationModel.readCheckoutContinuation(cStorage(r.sessionValues),cOwner);
  assert.equal(saved.id,cIntent);assert.equal(saved.draft.selection.priceOptionId,cOption);assert.equal(saved.draft.selection.paymentPlanId,cPlan);
  assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});

test('successful CSA confirmation cleans only its editable continuation and retains official recovery',async()=>{
 const r=continuedCsa();
 try{
  await settleCsa(r);r.tree.props.onContinue();r.render();r.tree.props.onCreatePayment();
  r.quoteRequest.resolve(memberQuote);await tick();const confirming=r.render().props.onConfirm();
  r.confirmRequest.resolve({...csaConfirmation,recipientPhone:confirmedRecipientPhone});await confirming;
  assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,1);
  assert.equal(r.sessionValues.has(continuationModel.CHECKOUT_CONTINUATION_KEY),false);
  assert.equal(new URLSearchParams(r.window.location.search).has('resume'),false);
  assert.ok(r.localValues.has(pendingStorage.csaPendingStorageKey(cOwner)));
  assert.equal(r.render().props.confirmation.requestCode,'CSA-A');
 }finally{r.dispose()}
});

test('CSA quote action rejects a continuation expired or replaced after restoration without a draft edit',async()=>{
 for(const failure of ['expired','replaced']){
  const r=continuedCsa(),key=continuationModel.CHECKOUT_CONTINUATION_KEY;
  try{
   await settleCsa(r);r.tree.props.onContinue();r.render();r.flush();await tick();r.render();
   const create=r.tree.props.onCreatePayment,saved=JSON.parse(r.sessionValues.get(key));
   if(failure==='expired')saved.createdAt=Date.now()-continuationModel.CHECKOUT_CONTINUATION_TTL-1;
   else saved.id=cOther;
   r.sessionValues.set(key,JSON.stringify(saved));const replacement=r.sessionValues.get(key);
   create();await tick();r.render();
   assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
   assert.equal(r.tree.type,'DataState');assert.match(r.tree.props.title,/hết hạn hoặc được thay thế/);
   assert.equal(new URLSearchParams(r.window.location.search).has('resume'),false);
   if(failure==='replaced')assert.equal(r.sessionValues.get(key),replacement);
   assert.equal(typeof r.tree.props.action.label,'string');r.tree.props.action.onClick();await settleCsa(r);
   assert.ok(nodes(r.tree).some(node=>node.props?.packages));assert.equal(r.navigations.length,0);
  }finally{r.dispose()}
 }
});

test('terminal official CSA recovery retires the active draft and dismissal permits fresh choices without touching a newer intent',async()=>{
 for(const status of ['approved','rejected','expired']){
  const r=continuedCsa(),key=continuationModel.CHECKOUT_CONTINUATION_KEY;
  try{
   await settleCsa(r);assert.equal(typeof r.tree.props.onRetryAddress,'function');
   const newer=continuationModel.saveCheckoutContinuation(cStorage(r.sessionValues),{owner:cOwner,returnTo:`/csa/purchase/vi?package=${cSecond}&page=3`,draft:{kind:'csa',selection:{packageId:cSecond,priceOptionId:cSecondOption,paymentPlanId:cSecondPlan},voucher:'NEW',stage:'account'}},cOther);
   const raw=r.sessionValues.get(key);
   pendingStorage.saveCsaPending(cStorage(r.localValues),cOwner,{...csaConfirmation,status,recipientPhone:confirmedRecipientPhone});
   r.pending.value={...csaConfirmation,status};
   await settleCsa(r);assert.equal(r.tree.props.confirmation.status,status);assert.equal(typeof r.tree.props.onDismiss,'function');
   assert.equal(new URLSearchParams(r.window.location.search).has('resume'),false);assert.equal(r.sessionValues.get(key),raw);
   r.tree.props.onDismiss();await settleCsa(r);
   let view=nodes(r.tree).find(node=>node.props?.packages);assert.ok(view,'dismissal must return to Choose');
   view.props.onSelectPackage(cSecond);await settleCsa(r);view=nodes(r.tree).find(node=>node.props?.packages);
   assert.ok(view);assert.equal(view.props.selected.packageId,cSecond);assert.equal(view.props.canContinue,true);
   assert.ok(!view.props.notice);assert.equal(r.sessionValues.get(key),raw);
   assert.equal(continuationModel.readCheckoutContinuation(cStorage(r.sessionValues),cOwner).id,newer.id);
   assert.equal(r.localValues.has(pendingStorage.csaPendingStorageKey(cOwner)),false);
   assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
  }finally{r.dispose()}
 }
});

test('terminal CSA confirmation clears its in-memory continuation before dismissal and preserves a replacement record',async()=>{
 let authoritative=false;
 const r=continuedCsa({realRecovery:true,recovery:{lookup:async code=>authoritative?{...csaConfirmation,requestCode:code,status:'approved'}:null}}),key=continuationModel.CHECKOUT_CONTINUATION_KEY;
 try{
  await settleCsa(r);r.tree.props.onContinue();r.render();r.tree.props.onCreatePayment();
  r.quoteRequest.resolve(memberQuote);await settleCsa(r);const confirming=r.tree.props.onConfirm();
  authoritative=true;continuationModel.saveCheckoutContinuation(cStorage(r.sessionValues),{owner:r.saved.owner,returnTo:r.saved.returnTo,draft:{...r.saved.draft,voucher:'NEW'}},cOther);
  const raw=r.sessionValues.get(key);
  r.confirmRequest.resolve({...csaConfirmation,status:'approved',recipientPhone:confirmedRecipientPhone});await confirming;
  await settleCsa(r);assert.equal(r.tree.props.confirmation.status,'approved');assert.equal(r.sessionValues.get(key),raw);
  r.tree.props.onDismiss();await settleCsa(r);const view=nodes(r.tree).find(node=>node.props?.packages);assert.ok(view);
  view.props.onSelectPackage(cSecond);await settleCsa(r);
  assert.ok(nodes(r.tree).some(node=>node.props?.packages));assert.equal(r.sessionValues.get(key),raw);
  assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,1);
 }finally{r.dispose()}
});

test('public exact selection waits for owner pending discovery before account review and never creates payment',async()=>{
 const selection={packageId:cPackage,priceOptionId:cOption,paymentPlanId:cPlan};
 const href=csaNavigation.csaPurchaseAuthHref('en',selection,3);
 const r=csaRuntime(defaultCsaVoucher,new Map(),{locale:'en',subject:cOwner,search:new URL(href,'https://site.test').search,packages:cPackages,selectionModel:continuationSelectionModel,props:{initialPackageId:cPackage,initialPackagePage:3,initialSelection:selection,initialSelectionResume:true}});
 r.pending.ready=false;
 try{
  await settleCsa(r);assert.equal(r.tree.props.profile,undefined);assert.equal(r.quoteInputs.length,0);
  r.pending.ready=true;await settleCsa(r);assert.equal(typeof r.tree.props.onRetryAddress,'function');
  assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
  r.tree.props.onBack();r.render();
  assert.deepEqual(JSON.parse(JSON.stringify(nodes(r.tree).find(node=>node.props?.packages).props.selected)),selection);
 }finally{r.dispose()}
});

test('public browser navigation restores exact current-catalog choices and rejects removed or contradictory IDs',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{subject:cOwner,packages:cPackages,selectionModel:continuationSelectionModel,props:{initialPackageId:cPackage,initialPackagePage:3}});
 const selection={packageId:cPackage,priceOptionId:cOption,paymentPlanId:cPlan};
 try{
  await settleCsa(r);
  r.popState(new URL(csaNavigation.csaPurchaseHref('vi',cPackage,3,selection),'https://site.test').search);await settleCsa(r);
  assert.deepEqual(JSON.parse(JSON.stringify(nodes(r.tree).find(node=>node.props?.packages).props.selected)),selection);
  for(const search of [`?package=${cPackage}&page=3&option=${cOption}&plan=${cIntent}`,`?package=${cPackage}&page=3&option=${cOption}&plan=${cPlan}&plan=${cPlan}`]){
   r.popState(search);await settleCsa(r);const view=nodes(r.tree).find(node=>node.props?.packages);
   assert.equal(view.props.selected,null);assert.equal(view.props.canContinue,false);assert.ok(view.props.notice);
   view.props.onContinue();r.render();assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
  }
  r.popState(new URL(csaNavigation.csaPurchaseHref('vi',cPackage,4,selection),'https://site.test').search);
  assert.equal(r.navigations.at(-1),'reload','a different catalog page must load its authoritative page before restoring');
 }finally{r.dispose()}
});

test('public exact selection catalog failures show retry before selection validity is decided',async()=>{
 const selection={packageId:cPackage,priceOptionId:cOption,paymentPlanId:cPlan};
 const r=csaRuntime(defaultCsaVoucher,new Map(),{subject:cOwner,packages:cPackages,selectionModel:continuationSelectionModel,props:{initialPackageId:cPackage,initialPackagePage:3,initialSelection:selection,initialSelectionResume:true}});
 const page=r.catalog.page;r.catalog.status='error';r.catalog.page=null;
 try{
  await settleCsa(r);const error=nodes(r.tree).find(node=>node.type==='DataState');assert.equal(error.props.kind,'error');assert.equal(typeof error.props.action.onClick,'function');
  assert.doesNotMatch(JSON.stringify(r.tree),/invalidSelection/);error.props.action.onClick();assert.equal(r.packageRefreshes,1);
  r.catalog.status='ready';r.catalog.page=page;await settleCsa(r);assert.equal(typeof r.tree.props.onRetryAddress,'function');
  assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});

test('ordinary exact public links restore choices while authenticated browsing waits for explicit Continue',async()=>{
 const selection={packageId:cPackage,priceOptionId:cOption,paymentPlanId:cPlan},href=csaNavigation.csaPurchaseHref('vi',cPackage,3,selection);
 const r=csaRuntime(defaultCsaVoucher,new Map(),{subject:cOwner,search:new URL(href,'https://site.test').search,packages:cPackages,selectionModel:continuationSelectionModel,props:{initialPackageId:cPackage,initialPackagePage:3,initialSelection:selection,initialSelectionResume:false}});
 try{
  await settleCsa(r);const view=nodes(r.tree).find(node=>node.props?.packages);
  assert.deepEqual(JSON.parse(JSON.stringify(view.props.selected)),selection);
  assert.equal(r.tree.props.profile,undefined);assert.equal(nodes(r.rawTree).some(node=>node.type==='ShippingAddressRequiredDialog'),false);
  assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
  view.props.onContinue();r.render();assert.equal(typeof r.tree.props.onRetryAddress,'function');
 }finally{r.dispose()}
});

test('guest Continue opens native auth dialog with exact choice and cancel preserves it without mutation',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{packages:cPackages,selectionModel:continuationSelectionModel,props:{initialPackageId:cPackage,initialPackagePage:3}});Object.assign(r.auth,{status:'guest',session:null,lastConfirmedSubject:null});r.context.accountSessionKey='guest';
 try{
  await settleCsa(r);let view=nodes(r.tree).find(node=>node.props?.packages);view.props.onSelectPackage(cSecond);r.render();
  view=nodes(r.tree).find(node=>node.props?.packages);view.props.onContinue();r.render();
  const dialog=nodes(r.rawTree).find(node=>node.type==='SignInRequiredDialog');assert.ok(dialog);
  const parsed=csaNavigation.parseCsaPurchaseQuery(new URL(dialog.props.returnTo,'https://site.test').search);
  assert.equal(parsed.proceed,true);assert.equal(parsed.selection.packageId,cSecond);assert.equal(parsed.selection.priceOptionId,cSecondOption);assert.equal(parsed.selection.paymentPlanId,cSecondPlan);
  dialog.props.onClose();await settleCsa(r);assert.equal(nodes(r.rawTree).some(node=>node.type==='SignInRequiredDialog'),false);
  assert.equal(nodes(r.tree).find(node=>node.props?.packages).props.selected.packageId,cSecond);
  assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});
test('confirmed missing address opens one shared dialog on auth return; cancel does not reopen it',async()=>{
 const selection={packageId:cPackage,priceOptionId:cOption,paymentPlanId:cPlan};
 const r=csaRuntime(defaultCsaVoucher,new Map(),{subject:cOwner,packages:cPackages,selectionModel:continuationSelectionModel,props:{initialPackageId:cPackage,initialPackagePage:3,initialSelection:selection,initialSelectionResume:true}});
 r.context.data.shippingAddress=null;
 try{
  await settleCsa(r);const dialog=nodes(r.rawTree).find(node=>node.type==='ShippingAddressRequiredDialog');assert.ok(dialog);
  assert.equal(typeof r.tree.props.onRetryAddress,'function');dialog.props.onClose();await settleCsa(r);
  assert.equal(nodes(r.rawTree).some(node=>node.type==='ShippingAddressRequiredDialog'),false);
  assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);assert.equal(r.navigations.length,0);
  r.tree.props.onEditAddress();r.render();assert.ok(nodes(r.rawTree).some(node=>node.type==='ShippingAddressRequiredDialog'));
 }finally{r.dispose()}
});
test('unknown or failed canonical address never opens a missing-address dialog',async()=>{
 for(const state of ['loading','error']){
  const r=csaRuntime();r.context.ui.accountFetchState.address=state;r.context.data.shippingAddress=null;
  try{
   await settleCsa(r);nodes(r.tree).find(node=>node.props?.packages).props.onContinue();r.render();
   assert.equal(nodes(r.rawTree).some(node=>node.type==='ShippingAddressRequiredDialog'),false);
   assert.equal(r.tree.props.addressLoading,state==='loading');assert.equal(r.tree.props.addressError,state==='error');
   assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
  }finally{r.dispose()}
 }
});
test('same binding transient verification retains payment quote after all effects settle',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{verifiedBinding:cIntent});
 try{
  await r.toTerms();r.tree.props.onCreatePayment();r.quoteRequest.resolve(memberQuote);await tick();await settleCsa(r);
  assert.equal(r.tree.props.quote.quoteToken,'A');
  Object.assign(r.auth,{status:'checking',session:null});await settleCsa(r);assert.equal(r.tree.type,'DataState');
  Object.assign(r.auth,{status:'authenticated',session:{subject:MEMBER_A,binding:cIntent}});await settleCsa(r);
  assert.equal(r.tree.props.quote.quoteToken,'A');assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});
test('duplicate actions are single-flight and ambiguous confirmation recovers before replaying the same quote',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
 try{
  await settleCsa(r);nodes(r.tree).find(node=>node.props?.packages).props.onContinue();await settleCsa(r);r.tree.props.onContinue();await settleCsa(r);
  const create=r.tree.props.onCreatePayment;create();create();assert.equal(r.quoteInputs.length,1);
  r.quoteRequest.resolve(memberQuote);await tick();await settleCsa(r);
  const confirm=r.tree.props.onConfirm,first=confirm();confirm();assert.equal(r.confirmInputs.length,1);
  r.confirmRequest.reject(Error('lost response'));await first;await settleCsa(r);
  assert.ok(r.recoveryCalls.includes('CSA-A'));assert.equal(r.quoteInputs.length,1);
  const replay=r.tree.props.onReplay;assert.equal(typeof replay,'function');
  replay();await settleCsa(r);
  assert.deepEqual(r.confirmInputs.map(args=>Array.from(args)),[['A'],['A']]);assert.equal(r.quoteInputs.length,1);
 }finally{r.dispose()}
});
test('expired quote checks official recovery before permitting a fresh attempt',async()=>{
 const r=csaRuntime();
 try{
  await r.toTerms();r.tree.props.onCreatePayment();const expiring={...memberQuote};r.quoteRequest.resolve(expiring);await tick();r.render();
  const confirm=r.tree.props.onConfirm;expiring.expiresAt='2000-01-01';await confirm();assert.equal(r.confirmInputs.length,0);assert.equal(r.pendingRetries,1);
  r.pending.ready=false;r.render();assert.equal(nodes(r.tree).some(node=>node.type==='Button'),false);
  r.pending.ready=true;r.pending.value=csaConfirmation;r.pending.readId={};await settleCsa(r);
  assert.equal(r.tree.props.confirmation.requestCode,'CSA-A');assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});
test('new authoritative pending recovery supersedes in-memory confirmation but a failed recovery blocks replacement',async()=>{
 const r=csaRuntime();
 try{
  await r.toTerms();r.tree.props.onCreatePayment();r.quoteRequest.resolve(memberQuote);await tick();
  const first=r.render().props.onConfirm();r.confirmRequest.resolve(csaConfirmation);await first;r.render();
  assert.equal(r.tree.props.confirmation.requestCode,'CSA-A');
  r.pending.ready=false;r.pending.error=true;r.render();assert.equal(typeof r.tree.props.onRetrySync,'function');const retries=r.pendingRetries;r.tree.props.onRetrySync();assert.equal(r.pendingRetries,retries+1);assert.equal(r.tree.props.onDismiss,undefined);assert.equal(r.quoteInputs.length,1);
  r.pending.ready=true;r.pending.error=false;r.pending.value={...csaConfirmation,requestCode:'CSA-NEW'};r.pending.readId={};await settleCsa(r);
  assert.equal(r.tree.props.confirmation.requestCode,'CSA-NEW');assert.equal(r.quoteInputs.length,1);
 }finally{r.dispose()}
});

test('a successful old confirmation callback cannot overwrite a newer pending reference',async()=>{
 const r=csaRuntime();
 try{
  await r.toTerms();r.tree.props.onCreatePayment();r.quoteRequest.resolve(memberQuote);await tick();const confirming=r.render().props.onConfirm();
  const newer=JSON.stringify({version:4,owner:{subject:MEMBER_A},reference:{requestCode:'CSA-NEWER'}});
  r.localValues.set(pendingStorage.csaPendingStorageKey(MEMBER_A),newer);
  r.confirmRequest.resolve(csaConfirmation);await confirming;
  assert.equal(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A)),newer);
  assert.equal(r.render().props.confirmation.requestCode,'CSA-A');
 }finally{r.dispose()}
});
test('browser Back retires an in-flight quote before restoring a package-only legacy link',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{subject:cOwner,packages:cPackages,selectionModel:continuationSelectionModel,props:{initialPackageId:cPackage,initialPackagePage:3}});
 try{
  await r.toTerms();r.tree.props.onCreatePayment();
  r.popState(`?package=${cSecond}&page=3`);await settleCsa(r);r.quoteRequest.resolve(memberQuote);await tick();await settleCsa(r);
  const view=nodes(r.tree).find(node=>node.props?.packages);assert.equal(view.props.selected.packageId,cSecond);assert.equal(r.tree.props.quote,undefined);
  assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});

const f06Selection={packageId:cSecond,priceOptionId:cSecondOption,paymentPlanId:cSecondPlan};
const f06ExactHref=csaNavigation.csaPurchaseHref('en',cSecond,3,f06Selection);
const f06StorageKey=continuationModel.CHECKOUT_CONTINUATION_KEY;
function f06Csa({subject=cOwner,href=f06ExactHref,sessionValues=new Map(),verifiedBinding='verified-member',voucher='',...options}={}){
 const route=new URL(href,'https://site.test'),params=csaNavigation.parseCsaPurchaseQuery(route.searchParams);
 const voucherState={...defaultCsaVoucher,code:voucher,change(code){voucherState.code=code}};
 const runtime=csaRuntime(voucherState,new Map(),{subject,verifiedBinding,locale:'en',sessionValues,search:route.search,props:{initialPackageId:params.packageId??undefined,initialPackagePage:params.page,initialSelection:params.selection,initialSelectionInvalid:params.invalid,initialSelectionResume:params.proceed},packages:cPackages,selectionModel:continuationSelectionModel,...options});
 return Object.assign(runtime,{voucherState});
}
function f06Expire(runtime){
 runtime.retirePage();
 Object.assign(runtime.auth,{status:'expired',session:null,lastConfirmedSubject:null});
 const entry=runtime.render();
 assert.equal(entry.type,'AuthEntry');assert.equal(entry.props.expired,true);
 return entry.props;
}
const f06NoPayment=runtime=>{
 assert.deepEqual(runtime.quoteInputs,[]);assert.deepEqual(runtime.confirmInputs,[]);assert.equal(runtime.tree.props.quote,undefined);
};

for(const action of ['login','register'])test(`F06 explicit guest ${action} returns to exact public selection and opens review`,async()=>{
 const guest=f06Csa({verifiedBinding:'guest'});
 Object.assign(guest.auth,{status:'guest',session:null,lastConfirmedSubject:null});guest.context.accountSessionKey='guest';
 const GuestAuthActions=module('src/components/auth/GuestAuthActions.tsx',name=>name==='react/jsx-runtime'?jsx:module('src/auth/site-auth.ts',undefined,{URLSearchParams})).GuestAuthActions;
 try{
  await settleCsa(guest);
  nodes(guest.tree).find(node=>node.props?.packages).props.onContinue();guest.render();
  const dialog=nodes(guest.rawTree).find(node=>node.type==='SignInRequiredDialog');
  const actions=GuestAuthActions({locale:'en',returnTo:dialog.props.returnTo});
  const authUrl=new URL(nodes(actions).find(node=>node.type==='a'&&node.props.href.startsWith('/api/auth/'+action+'?')).props.href,'https://site.test');
  assert.equal(authUrl.searchParams.get('locale'),'en');
  const href=authUrl.searchParams.get('returnTo');
  assert.equal(href,f06ExactHref+'&continue=1');
  const returned=f06Csa({href});
  if(action==='register')returned.context.data.shippingAddress=null;
  try{
   await settleCsa(returned);assert.equal(typeof returned.tree.props.onRetryAddress,'function');
   assert.equal(returned.window.location.pathname+returned.window.location.search,f06ExactHref);
   assert.equal(returned.sessionValues.has(f06StorageKey),false);f06NoPayment(returned);
   if(action==='register'){
    const addressDialog=nodes(returned.rawTree).find(node=>node.type==='ShippingAddressRequiredDialog');
    assert.ok(addressDialog);addressDialog.props.onEditAddress();await settleCsa(returned);
    const saved=continuationModel.readCheckoutContinuation(cStorage(returned.sessionValues),cOwner);
    assert.deepEqual(JSON.parse(JSON.stringify(saved.draft.selection)),f06Selection);
    assert.equal(returned.navigations.at(-1),continuationModel.checkoutAddressHref(saved));f06NoPayment(returned);
    const resumed=f06Csa({href:continuationModel.checkoutResumeHref(saved),sessionValues:returned.sessionValues,realRecovery:true,
     termsDocument:{version:'v1',hash:'h',content:{sections:[{key:'terms'}]}}});
    try{
     await settleCsa(resumed);assert.equal(resumed.tree.props.address.detail,shippingAddress.detail);
     resumed.tree.props.onContinue();await settleCsa(resumed);
     resumed.tree.props.onCreatePayment();assert.equal(resumed.quoteInputs.length,0);
     resumed.tree.props.onToggleAll(true);await settleCsa(resumed);resumed.tree.props.onCreatePayment();
     assert.equal(resumed.quoteInputs.length,1);assert.equal(resumed.quoteInputs[0].paymentPlanId,cSecondPlan);
     resumed.quoteRequest.resolve(csaBankQuote);await settleCsa(resumed);
     assert.match(csaPresentationMarkup(resumed.tree),/QA Bank.*100000001.*CSA-A/);
     assert.equal(resumed.confirmInputs.length,0);
    }finally{resumed.dispose()}
   }
  }finally{returned.dispose()}
  f06NoPayment(guest);
 }finally{guest.dispose()}
});

for(const subject of [cOwner,cOther])test(`F06 verified member expiry resumes only for ${subject===cOwner?'the same':'the original'} owner`,async()=>{
 const original=f06Csa({voucher:'MEMBER-SAVE'});
 try{
  await original.toTerms();
  assert.equal(original.sessionValues.has(f06StorageKey),false);
  Object.assign(original.auth,{status:'checking',session:null});original.render();
  const {returnTo,notice}=f06Expire(original);
  const url=new URL(returnTo,'https://site.test'),nonce=url.searchParams.get('resume');
  assert.ok(nonce);assert.equal(notice,undefined);assert.equal(url.searchParams.has('continue'),false);
  assert.equal(original.window.location.pathname+original.window.location.search,returnTo,'retirement saves the return URL synchronously');
  const saved=continuationModel.checkoutContinuationForRoute(cStorage(original.sessionValues),cOwner,returnTo);
  assert.equal(saved.id,nonce);assert.equal(saved.owner,cOwner);assert.equal(saved.returnTo,f06ExactHref);
  assert.deepEqual(JSON.parse(JSON.stringify(saved.draft)),{kind:'csa',selection:f06Selection,voucher:'MEMBER-SAVE',stage:'account'});
  assert.doesNotMatch(original.sessionValues.get(f06StorageKey),/quoteToken|terms|bank|requestCode|verified-member|example\.test/);
  const returned=f06Csa({subject,href:returnTo,sessionValues:original.sessionValues,verifiedBinding:'replacement-login'});
  try{
   await settleCsa(returned);f06NoPayment(original);f06NoPayment(returned);
   if(subject===cOwner){
    assert.equal(typeof returned.tree.props.onRetryAddress,'function');
    assert.equal(returned.tree.props.locale,'en');assert.equal(returned.voucherState.code,'MEMBER-SAVE');
    returned.tree.props.onContinue();returned.render();assert.deepEqual(Array.from(returned.tree.props.acceptedTerms),[]);f06NoPayment(returned);
   }else{
    assert.equal(returned.tree.type,'DataState');assert.match(returned.tree.props.title,/expired or been replaced/);
    assert.equal(returned.voucherState.code,'');assert.equal(returned.window.location.search,'');
    assert.equal(continuationModel.readCheckoutContinuation(cStorage(original.sessionValues),cOwner).id,nonce);
    returned.tree.props.action.onClick();await settleCsa(returned);
    assert.equal(nodes(returned.tree).find(node=>node.props?.packages).props.selected.packageId,cPackage);
    f06NoPayment(returned);
   }
  }finally{returned.dispose()}
 }finally{original.dispose()}
});

for(const failure of ['missing verification','changed navigation','storage getter','storage read','storage write','storage readback'])test(`F06 expired member requires an explicit clean restart after ${failure}`,async()=>{
 const r=f06Csa({href:f06ExactHref+'&continue=1'});
 try{
  if(failure==='missing verification')r.auth.session.binding='other-binding';
  // Leave the auth marker pending so retirement also proves it cannot be forwarded as a public intent.
  r.context.ui.accountFetchState.address='loading';
  await settleCsa(r);
  if(failure==='changed navigation')r.window.location.search='?page=4&package='+cPackage;
  if(failure==='storage getter')Object.defineProperty(r.window,'sessionStorage',{get(){throw Error('blocked getter')}});
  if(failure==='storage read')r.window.sessionStorage.getItem=()=>{throw Error('blocked read')};
  if(failure==='storage write')r.window.sessionStorage.setItem=()=>{throw Error('blocked write')};
  if(failure==='storage readback')r.window.sessionStorage.setItem=()=>{};
  const {returnTo,notice}=f06Expire(r);
  assert.equal(returnTo,'/csa/purchase/en');assert.match(notice,/select your CSA package again/);
  assert.equal(r.window.location.search,'');assert.equal(r.sessionValues.has(f06StorageKey),false);f06NoPayment(r);
 }finally{r.dispose()}
});

test('F06 a first expired verification cannot infer an owner from the URL, last confirmed hint or browser storage',()=>{
 const r=f06Csa({href:f06ExactHref+'&continue=1'});
 const unrelated=continuationModel.saveCheckoutContinuation(cStorage(r.sessionValues),{owner:cOther,returnTo:f06ExactHref,draft:{kind:'csa',selection:f06Selection,voucher:'PRIVATE',stage:'account'}},cIntent);
 try{
  Object.assign(r.auth,{status:'expired',session:null,lastConfirmedSubject:cOwner});
  const entry=r.render();assert.equal(entry.props.returnTo,'/csa/purchase/en');assert.match(entry.props.notice,/select your CSA package again/);
  assert.equal(continuationModel.readCheckoutContinuation(cStorage(r.sessionValues),cOther).id,unrelated.id);f06NoPayment(r);
 }finally{r.dispose()}
});

test('F06 queued owner continuation never adopts selections after its page is retired',()=>{
 const sessionValues=new Map(),tasks=[];
 const saved=continuationModel.saveCheckoutContinuation(cStorage(sessionValues),{owner:cOwner,returnTo:f06ExactHref,draft:{kind:'csa',selection:f06Selection,voucher:'MEMBER-SAVE',stage:'account'}},cIntent);
 const href=continuationModel.checkoutResumeHref(saved);
 const r=f06Csa({href,sessionValues,queueMicrotask:task=>tasks.push(task)});
 try{
  r.render();r.flush();assert.ok(tasks.length);
  r.retirePage();
  for(const task of tasks.splice(0))task();
  assert.equal(r.voucherState.code,'');assert.equal(r.window.location.pathname+r.window.location.search,href);
  assert.deepEqual(JSON.parse(r.sessionValues.get(f06StorageKey)),JSON.parse(JSON.stringify(saved)));
  f06NoPayment(r);
 }finally{r.dispose()}
});

test('F06 official purchase recovery after reauthentication wins over editable state',async()=>{
 const original=f06Csa({voucher:'EDITABLE'});
 try{
  await settleCsa(original);
  const {returnTo}=f06Expire(original);
  const returned=f06Csa({href:returnTo,sessionValues:original.sessionValues,verifiedBinding:'same-owner-new-session',realRecovery:true,recovery:{upcoming:[{kind:'purchase_request',requestCode:'CSA-A'}],lookup:async code=>code==='CSA-A'?csaConfirmation:null}});
  try{
   delete returned.context.ui.accountFetchState.csa;
   await settleCsa(returned);
   assert.equal(returned.tree.props.confirmation.requestCode,'CSA-A');assert.deepEqual(returned.recoveryCalls,['overview','CSA-A']);
   assert.equal(returned.voucherState.code,'');assert.equal(returned.sessionValues.has(f06StorageKey),false);
   assert.equal(new URLSearchParams(returned.window.location.search).has('resume'),false);f06NoPayment(returned);
  }finally{returned.dispose()}
 }finally{original.dispose()}
});

// C01 integration: run the real recovery hook with the actual component lifecycle.
async function c01Payment(r,paymentQuote=memberQuote,beforePrepare=()=>{}){
 await settleCsa(r);nodes(r.tree).find(node=>node.props?.packages).props.onContinue();await settleCsa(r);
 r.tree.props.onContinue();await settleCsa(r);const create=r.tree.props.onCreatePayment;create();
 beforePrepare();r.quoteRequest.resolve(paymentQuote);await settleCsa(r);
 return {create,confirm:r.tree.props.onConfirm};
}
for(const history of ['Back','Forward']){
 test(`C01 ${history} cannot settle in-flight confirmation or release replacement after early absence`,async()=>{
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
  try{
   const actions=await c01Payment(r),confirmation=actions.confirm();
   assert.equal(r.confirmInputs.length,1);
   const raw=r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A));
   assertC04Submitted(JSON.parse(raw),MEMBER_A,'CSA-A');
   await settleCsa(r);r.popState(`?package=${history==='Back'?PACKAGE_B:PACKAGE_A}&page=1`);await settleCsa(r);
   assert.ok(r.recoveryCalls.includes('CSA-A'));assert.equal(r.tree.props.onConfirm,undefined);
   actions.create();await actions.confirm();assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,1);
   assert.equal(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A)),raw);
   const reads=r.recoveryCalls.length;r.recovery.lookup=async code=>({...csaConfirmation,requestCode:code,status:'approved'});
   r.confirmRequest.resolve({...csaConfirmation,status:'approved'});await confirmation;await settleCsa(r);
   assert.ok(r.recoveryCalls.length>reads);assert.equal(r.tree.props.confirmation.status,'approved');
   assert.equal(r.tree.props.quote,undefined);assert.equal(r.tree.props.onConfirm,undefined);assert.equal(typeof r.tree.props.onDismiss,'function');
  }finally{r.dispose()}
 });
}
for(const status of ['approved','rejected','expired']){
 test(`C01 lost response then ${status} is recovered by exact submitted code without an open overview entry`,async()=>{
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
  try{
   const actions=await c01Payment(r),confirmation=actions.confirm();await settleCsa(r);
   r.recovery.lookup=async code=>({...csaConfirmation,requestCode:code,status});
   r.confirmRequest.reject(Error('response lost after commit'));await confirmation;await settleCsa(r);
   assert.equal(r.tree.props.confirmation.status,status);assert.equal(r.tree.props.confirmation.requestCode,'CSA-A');
   assert.ok(r.recoveryCalls.includes('CSA-A'));assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,1);
   assert.deepEqual(JSON.parse(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A))),{version:7,owner:{subject:MEMBER_A},reference:{requestCode:'CSA-A'}});
  }finally{r.dispose()}
 });
}
test('C01 reload and locale navigation after dispatch reconcile terminal exact identity without a token',async()=>{
 const local=new Map(),r=csaRuntime(defaultCsaVoucher,local,{realRecovery:true});let original;
 try{
  const actions=await c01Payment(r);original=actions.confirm();await settleCsa(r);r.dispose();
  const raw=local.get(pendingStorage.csaPendingStorageKey(MEMBER_A));assert.doesNotMatch(raw,/token|phone|email|amount|address|expires/);
  const reloaded=csaRuntime(defaultCsaVoucher,local,{realRecovery:true,locale:'en',recovery:{lookup:async code=>({...csaConfirmation,requestCode:code,status:'rejected'})}});
  try{
   await settleCsa(reloaded);assert.equal(reloaded.tree.props.confirmation.status,'rejected');
   assert.equal(reloaded.quoteInputs.length,0);assert.equal(reloaded.confirmInputs.length,0);
   const newer=local.get(pendingStorage.csaPendingStorageKey(MEMBER_A));r.confirmRequest.resolve(csaConfirmation);await original;
   assert.equal(local.get(pendingStorage.csaPendingStorageKey(MEMBER_A)),newer);
  }finally{reloaded.dispose()}
 }finally{r.confirmRequest.resolve(csaConfirmation);await original;r.dispose()}
});
test('C01 dispatch with unavailable storage remains unresolved in memory after expiry and failed exact recovery',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true}),paymentQuote={...memberQuote};let original;
 try{
  const actions=await c01Payment(r,paymentQuote);original=actions.confirm();
  r.window.localStorage.getItem=()=>{throw Error('storage blocked')};await settleCsa(r);assert.ok(r.recoveryCalls.includes('CSA-A'));
  paymentQuote.expiresAt='2000-01-01';r.confirmRequest.reject(Error('lost'));await original;await settleCsa(r);
  assert.equal(nodes(r.tree).some(node=>node.type==='Button'&&node.props.children==='csa.confirmTransfer'),false);
  assert.ok(r.tree.props.requestCodes.includes('CSA-A'));assert.equal(r.tree.props.onReplay,undefined);
  actions.create();await actions.confirm();assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,1);
  r.recovery.lookup=async()=>{throw Error('network')};r.tree.props.onRetry();await settleCsa(r);
  assert.equal(typeof r.tree.props.onRetry,'function');assert.equal(r.tree.props.onDismiss,undefined);
 }finally{r.confirmRequest.resolve(csaConfirmation);await original;r.dispose()}
});
test('C01 same-owner rechecking during dispatch retains the guard and later reconciles exact outcome',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true,verifiedBinding:cIntent});
 try{
  const actions=await c01Payment(r),confirmation=actions.confirm();await settleCsa(r);
  Object.assign(r.auth,{status:'checking',session:null});await settleCsa(r);await actions.confirm();actions.create();
  Object.assign(r.auth,{status:'authenticated',session:{subject:MEMBER_A,binding:cIntent}});await settleCsa(r);
  await actions.confirm();actions.create();assert.equal(r.confirmInputs.length,1);assert.equal(r.quoteInputs.length,1);
  r.recovery.lookup=async code=>({...csaConfirmation,requestCode:code});r.confirmRequest.resolve(csaConfirmation);await confirmation;await settleCsa(r);
  assert.equal(r.tree.props.confirmation.requestCode,'CSA-A');assert.equal(r.tree.props.quote,undefined);
 }finally{r.dispose()}
});
test('C01 different owner and late response cannot adopt or overwrite dispatched ownership',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
 try{
  const actions=await c01Payment(r),confirmation=actions.confirm();await settleCsa(r);
  const oldRaw=r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A));
  const otherRaw=JSON.stringify({version:5,owner:{subject:MEMBER_B},submitted:{requestCode:'CSA-B'}});
  r.localValues.set(pendingStorage.csaPendingStorageKey(MEMBER_B),otherRaw);
  Object.assign(r.auth,{status:'authenticated',session:{subject:MEMBER_B},lastConfirmedSubject:MEMBER_B});r.context.accountSessionKey=MEMBER_B;
  await settleCsa(r);r.confirmRequest.resolve(csaConfirmation);await confirmation;await settleCsa(r);
  assert.equal(r.tree.props.confirmation,undefined);assert.equal(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A)),oldRaw);
  assert.equal(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_B)),otherRaw);
  assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,1);
 }finally{r.dispose()}
});

function c01AuthReturn(options={}){
 const selection={packageId:cPackage,priceOptionId:cOption,paymentPlanId:cPlan};
 const href=csaNavigation.csaPurchaseAuthHref('vi',selection,3);
 return csaRuntime(defaultCsaVoucher,new Map(),{subject:cOwner,search:new URL(href,'https://site.test').search,packages:cPackages,selectionModel:continuationSelectionModel,props:{initialPackageId:cPackage,initialPackagePage:3,initialSelection:selection,initialSelectionResume:true},...options});
}
const hasContinue=r=>new URLSearchParams(r.window.location.search).get('continue')==='1';
for(const dependency of ['pending-loading','pending-error','address-loading','address-error','catalog-loading','catalog-error','session-checking']){
 test(`C01 auth marker survives ${dependency}, reload and locale switch until actual review`,async()=>{
  const r=c01AuthReturn();
  try{
   if(dependency.startsWith('pending'))Object.assign(r.pending,{ready:false,reconciled:dependency!=='pending-loading',error:dependency==='pending-error'});
   if(dependency.startsWith('address'))r.context.ui.accountFetchState.address=dependency.endsWith('error')?'error':'loading';
   if(dependency.startsWith('catalog')){r.catalog.status=dependency.endsWith('error')?'error':'loading';r.catalog.page=null;}
   if(dependency==='session-checking')Object.assign(r.auth,{status:'checking',session:null});
   await settleCsa(r);assert.equal(hasContinue(r),true);
   const parsed=csaNavigation.parseCsaPurchaseQuery(r.window.location.search);assert.equal(parsed.proceed,true);assert.equal(parsed.selection.priceOptionId,cOption);assert.equal(parsed.selection.paymentPlanId,cPlan);
   const en=r.window.location.pathname.replace('/vi','/en')+r.window.location.search;assert.equal(csaNavigation.parseCsaPurchaseQuery(new URL(en,'https://site.test').search).proceed,true);
   const reloaded=c01AuthReturn({locale:'en',search:new URL(en,'https://site.test').search});
   try{await settleCsa(reloaded);assert.equal(typeof reloaded.tree.props.onRetryAddress,'function');assert.equal(hasContinue(reloaded),false);assert.equal(reloaded.quoteInputs.length,0);}finally{reloaded.dispose()}
   Object.assign(r.pending,{ready:true,reconciled:true,error:false});r.context.ui.accountFetchState.address='ready';r.catalog.status='ready';r.catalog.page={data:cPackages};Object.assign(r.auth,{status:'authenticated',session:{subject:cOwner}});
   await settleCsa(r);assert.equal(hasContinue(r),false);assert.equal(typeof r.tree.props.onRetryAddress,'function');assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
  }finally{r.dispose()}
 });
}
test('C01 authoritative pending priority consumes auth intent; authoritative removed selection requires explicit reselection',async()=>{
 const pending=c01AuthReturn();pending.pending.value=csaConfirmation;
 try{await settleCsa(pending);assert.equal(hasContinue(pending),false);assert.equal(pending.tree.props.confirmation.requestCode,'CSA-A');assert.equal(pending.quoteInputs.length,0);}finally{pending.dispose()}
 const invalid=c01AuthReturn();invalid.catalog.page={data:[cPackages[1]]};
 try{
  await settleCsa(invalid);assert.equal(hasContinue(invalid),false);const view=nodes(invalid.tree).find(node=>node.props?.packages);
  assert.equal(view.props.selected,null);assert.equal(view.props.canContinue,false);assert.ok(view.props.notice);assert.equal(invalid.quoteInputs.length,0);
 }finally{invalid.dispose()}
});

test('C01 a retired payment screen cannot dispatch its first confirmation from a captured handler',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
 try{
  const actions=await c01Payment(r);r.popState(`?package=${PACKAGE_B}&page=1`);await settleCsa(r);
  await actions.confirm();assert.equal(r.confirmInputs.length,0);assert.equal(JSON.parse(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A))).submitted.phase,'exposed');
 }finally{r.dispose()}
});
test('C01 a newer unresolved reference written while the original HTTP is pending survives its old callback',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
 try{
  const actions=await c01Payment(r),confirmation=actions.confirm();await settleCsa(r);
  const newer=JSON.stringify({version:5,owner:{subject:MEMBER_A},submitted:{requestCode:'CSA-NEWER'}});
  r.localValues.set(pendingStorage.csaPendingStorageKey(MEMBER_A),newer);
  r.recovery.lookup=async code=>code==='CSA-A'?{...csaConfirmation,status:'approved'}:null;
  r.confirmRequest.resolve({...csaConfirmation,status:'approved'});await confirmation;await settleCsa(r);
  assert.equal(JSON.parse(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A))).submitted.requestCode,'CSA-NEWER');
  assert.equal(r.tree.props.confirmation.status,'approved');assert.equal(r.tree.props.onDismiss,undefined);
  const recovery=c03Recovery(r);assert.ok(recovery.requestCodes.includes('CSA-NEWER'));assert.equal(recovery.onReplay,undefined);assert.equal(typeof recovery.onRetry,'function');
  actions.create();await actions.confirm();assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,1);
 }finally{r.dispose()}
});

// C02 uses the component, real recovery/storage hook, API envelope parser and service classifier.
const c02Stored=r=>JSON.parse(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A)));
const c02Error=(code,status)=>Response.json({errors:[{code}]},{status});
for(const [code,status,correction] of [
 ['csa_payment_quote_identity_mismatch',404,'account'],
 ['csa_purchase_auth_account_incomplete',400,'account'],
 ['coupon_invalid',400,'voucher'],['coupon_usage_exhausted',400,'voucher'],
 ['coupon_scope_mismatch',400,'voucher'],['coupon_already_used',400,'voucher'],
 ['csa_payment_quote_unavailable',404,'quote'],['csa_payment_quote_expired',409,'quote'],
]){
 test(`C02 first authoritative ${code} preserves the bank reference without replacement instructions`,async()=>{
  const invalidations=[],r=csaRuntime({...defaultCsaVoucher,invalidate:message=>invalidations.push(message)},new Map(),{realRecovery:true,apiConfirmation:true});
  try{
   const actions=await c01Payment(r),confirmation=actions.confirm();r.confirmRequest.resolve(c02Error(code,status));await confirmation;await settleCsa(r);
   assert.equal(c02Stored(r).submitted.phase,'rejected');assert.equal(c02Stored(r).submitted.rejectionCode,code);
   assert.equal(r.tree.type.name,'AccountCsaRecoveryStep');assert.deepEqual([...r.tree.props.requestCodes],['CSA-A']);
   assert.equal(r.tree.props.rejectionCode,code);assert.equal(r.tree.props.quote,undefined);assert.equal(r.tree.props.onReplay,undefined);
   assert.equal(typeof r.tree.props.onRetry,'function');assert.equal(typeof r.tree.props.onCorrectAccount,'function');
   if(correction==='voucher'){assert.deepEqual(invalidations,[code]);assert.ok(r.tree.props.discounts)}
   actions.create();await actions.confirm();await settleCsa(r);assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,1);
   // The rejection survives reload; no token, QR, automatic confirm or new quote is reconstructed.
   const reload=csaRuntime(defaultCsaVoucher,r.localValues,{realRecovery:true});
   try{await settleCsa(reload);assert.equal(reload.tree.props.rejectionCode,code);assert.ok(reload.tree.props.requestCodes.includes('CSA-A'));assert.equal(reload.quoteInputs.length,0);assert.equal(reload.confirmInputs.length,0)}finally{reload.dispose()}
   if(correction==='account'){r.tree.props.onCorrectAccount();assert.equal(r.navigations.length,1);assert.equal(c02Stored(r).submitted.rejectionCode,code)}
  }finally{r.dispose()}
 });
}
for(const [label,response] of [
 ['BFF rejection',()=>Response.json({error:'csa_payment_quote_unavailable'},{status:404})],
 ['session rejection',()=>Response.json({error:'session_changed'},{status:409})],
 ['transport failure',()=>{throw Error('offline')}],
 ['malformed success',()=>Response.json({data:{request_code:'CSA-A'}})],
 ['unknown Backend 400',()=>c02Error('validation_error',400)],
 ['wrong status for known code',()=>c02Error('csa_payment_quote_expired',400)],
]){
 test(`C02 ${label} retains ambiguous exact dispatch`,async()=>{
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true,apiConfirmation:true,confirmationFetch:async()=>response()});
  try{
   const actions=await c01Payment(r);await actions.confirm();await settleCsa(r);
   assert.equal(c02Stored(r).submitted.phase,'submitted');assert.equal(r.tree.props.rejectionCode,undefined);
   assert.ok(r.tree.props.requestCodes.includes('CSA-A'));assert.equal(typeof r.tree.props.onReplay,'function');
   assert.equal(r.tree.props.quote,undefined);assert.equal(r.tree.props.onDismiss,undefined);assert.equal(r.quoteInputs.length,1);
  }finally{r.dispose()}
 });
}
for(const [code,status] of [['csa_payment_quote_identity_mismatch',404],['csa_payment_quote_expired',409],['coupon_invalid',400]]){
 test(`C02 replay ${code} never settles a preceding ambiguous dispatch`,async()=>{
  let calls=0;const replay=deferred();
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true,apiConfirmation:true,confirmationFetch:async()=>{if(++calls===1)throw Error('lost first response');return replay.promise}});
  try{
   const actions=await c01Payment(r);await actions.confirm();await settleCsa(r);
   const replayAction=r.tree.props.onReplay;assert.equal(typeof replayAction,'function');replayAction();replayAction();
   assert.equal(r.confirmInputs.length,2);replay.resolve(c02Error(code,status));await settleCsa(r);
   assert.equal(c02Stored(r).submitted.phase,'submitted');assert.equal(r.tree.props.rejectionCode,undefined);assert.ok(r.tree.props.requestCodes.includes('CSA-A'));assert.equal(r.quoteInputs.length,1);
  }finally{replay.resolve(c02Error(code,status));r.dispose()}
 });
}
test('C02 open purchase conflict shows official authority and keeps the other exact unresolved code',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true,apiConfirmation:true});
 try{
  const actions=await c01Payment(r),confirmation=actions.confirm();
  r.recovery.upcoming=[{kind:'purchase_request',requestCode:'CSA-OPEN'}];r.recovery.lookup=async code=>code==='CSA-OPEN'?{...csaConfirmation,requestCode:code}:null;
  r.confirmRequest.resolve(c02Error('csa_purchase_request_open_exists',409));await confirmation;await settleCsa(r);
  assert.equal(r.tree.props.confirmation.requestCode,'CSA-OPEN');assert.deepEqual([...r.tree.props.recovery.props.requestCodes],['CSA-A']);
  assert.equal(r.tree.props.recovery.props.onReplay,undefined);assert.equal(r.tree.props.onDismiss,undefined);assert.equal(c02Stored(r).submitted.requestCode,'CSA-A');
 }finally{r.dispose()}
});
test('C02 definitive older rejection cannot overwrite a newer submitted reference',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true,apiConfirmation:true});
 try{
  const actions=await c01Payment(r),confirmation=actions.confirm();
  const newer=JSON.stringify({version:5,owner:{subject:MEMBER_A},submitted:{requestCode:'CSA-NEWER'}});
  r.localValues.set(pendingStorage.csaPendingStorageKey(MEMBER_A),newer);
  r.confirmRequest.resolve(c02Error('csa_purchase_auth_account_incomplete',400));await confirmation;await settleCsa(r);
  assert.equal(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A)),newer);
  assert.ok(r.tree.props.requestCodes.includes('CSA-NEWER'));assert.ok(r.tree.props.requestCodes.includes('CSA-A'));assert.equal(r.tree.props.onReplay,undefined);
 }finally{r.dispose()}
});
for(const failure of ['read','write','quota','silent write','readback conflict']){
 test(`C02 ${failure} failure before payment details blocks dispatch and preserves retry/support reference`,async()=>{
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
  const original={...r.window.localStorage};let newer;
  try{
   await c01Payment(r,memberQuote,()=>{
    if(failure==='read')r.window.localStorage.getItem=()=>{throw Error('read denied')};
    else if(failure==='silent write')r.window.localStorage.setItem=()=>{};
    else if(failure==='readback conflict')r.window.localStorage.setItem=(key)=>{newer=JSON.stringify({version:5,owner:{subject:MEMBER_A},submitted:{requestCode:'CSA-NEWER'}});r.localValues.set(key,newer)};
    else r.window.localStorage.setItem=()=>{throw Error(failure==='quota'?'QuotaExceededError':'write denied')};
   });
   assert.equal(r.tree.type.name,'AccountCsaRecoveryStep');assert.equal(r.tree.props.storageError,true);assert.ok(r.tree.props.requestCodes.includes('CSA-A'));
   assert.equal(r.tree.props.quote,undefined);assert.equal(r.tree.props.onConfirm,undefined);assert.equal(r.confirmInputs.length,0);
   if(failure==='readback conflict')assert.equal(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A)),newer);
   else{
    Object.assign(r.window.localStorage,original);r.tree.props.onRetry();await settleCsa(r);
    assert.equal(r.tree.props.quote.quoteToken,'A');assert.equal(c02Stored(r).submitted.phase,'exposed');assert.equal(r.quoteInputs.length,1);
   }
  }finally{r.dispose()}
 });
}
for(const failure of ['write','compare']){
 test(`C02 ${failure} failure after successful preparation blocks confirm HTTP`,async()=>{
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
  try{
   const actions=await c01Payment(r);assert.equal(c02Stored(r).submitted.phase,'exposed');
   const newer=JSON.stringify({version:5,owner:{subject:MEMBER_A},submitted:{requestCode:'CSA-NEWER'}});
   const originalSetItem=r.window.localStorage.setItem;
   if(failure==='write')r.window.localStorage.setItem=()=>{throw Error('quota after preparation')};
   else r.localValues.set(pendingStorage.csaPendingStorageKey(MEMBER_A),newer);
   await actions.confirm();await settleCsa(r);assert.equal(r.confirmInputs.length,0);assert.equal(r.tree.props.storageError,true);assert.equal(r.tree.props.onReplay,undefined);
   if(failure==='compare')assert.equal(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A)),newer);
   else{
    r.window.localStorage.setItem=originalSetItem;r.tree.props.onRetry();await settleCsa(r);
    assert.equal(r.tree.props.quote.quoteToken,'A');assert.equal(c02Stored(r).submitted.phase,'exposed');
    assert.equal(r.confirmInputs.length,0);assert.equal(r.quoteInputs.length,1);
   }
  }finally{r.dispose()}
 });
}
test('C02 prepared durable reference reloads without a token and cannot produce replacement payment',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
 try{
  await c01Payment(r);assert.equal(c02Stored(r).submitted.phase,'exposed');
  const reload=csaRuntime(defaultCsaVoucher,r.localValues,{realRecovery:true});
  try{await settleCsa(reload);assert.ok(reload.tree.props.requestCodes.includes('CSA-A'));assert.equal(reload.tree.props.onReplay,undefined);assert.equal(reload.quoteInputs.length,0);assert.equal(reload.confirmInputs.length,0)}finally{reload.dispose()}
 }finally{r.dispose()}
});
for(const historical of ['approved','rejected','expired']){
 test(`C02 historical ${historical} never hides matching unresolved replay or its support code`,async()=>{
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
  try{
   const actions=await c01Payment(r),confirmation=actions.confirm();
   const record=c02Stored(r);record.reference={requestCode:'CSA-PREVIOUS'};r.localValues.set(pendingStorage.csaPendingStorageKey(MEMBER_A),JSON.stringify(record));
   r.recovery.lookup=async code=>code==='CSA-PREVIOUS'?{...csaConfirmation,requestCode:code,status:historical}:null;
   r.confirmRequest.reject(Error('response lost'));await confirmation;await settleCsa(r);
   assert.equal(r.tree.type.name,'AccountCsaRecoveryStep');assert.ok(r.tree.props.requestCodes.includes('CSA-A'));assert.equal(typeof r.tree.props.onReplay,'function');assert.equal(r.tree.props.confirmation,undefined);
   const key=pendingStorage.csaPendingStorageKey(MEMBER_A),beforeRetry=r.localValues.get(key);
   assert.equal(c02Stored(r).submitted.phase,'submitted');assert.equal(c02Stored(r).submitted.requestCode,'CSA-A');
   r.recovery.error=Error('recovery offline');r.tree.props.onRetry();await settleCsa(r);
   assert.equal(r.tree.props.recovery?.type.name,'AccountCsaRecoveryStep');
   const recovery=c03Recovery(r);
   assert.ok(recovery.requestCodes.includes('CSA-A'));assert.equal(typeof recovery.onRetry,'function');
   assert.equal(typeof r.tree.props.onRetrySync,'function');assert.equal(recovery.onReplay,undefined);assert.equal(r.tree.props.onDismiss,undefined);
   assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,1);assert.equal(r.localValues.get(key),beforeRetry);
  }finally{r.dispose()}
 });
}
test('C02 support uses the existing contact anchor and renders each unresolved exact code',()=>{
 const r=csaRuntime();try{
  // Render the actual presentation function, without replacing its code or navigation.
  const component=r.selectionElement();assert.ok(component);
  const view=module('src/screens/account-csa/AccountCsaPackageSelection.tsx',name=>name==='react'?{useState:value=>[value,()=>{}]}:name==='react/jsx-runtime'?jsx:name==='@/components/UI'?{Section:'Section',DataState:'DataState',Button:'Button',ActionLink:'ActionLink'}:name==='@/data/account-copy'?{copyText:(_locale,key)=>key}:{});
  const tree=view.AccountCsaRecoveryStep({locale:'vi',requestCodes:['CSA-A','CSA-NEWER'],onRetry(){}});
  assert.ok(nodes(tree).some(node=>node.props?.href==='#site-contact'));
  assert.ok(nodes(tree).some(node=>node.type==='strong'&&node.props.children==='CSA-A'));
  assert.ok(nodes(tree).some(node=>node.type==='strong'&&node.props.children==='CSA-NEWER'));
 }finally{r.dispose()}
});

const c02First={packageId:cPackage,priceOptionId:cOption,paymentPlanId:cPlan};
const c02Second={packageId:cSecond,priceOptionId:cSecondOption,paymentPlanId:cSecondPlan};
const c02Search=(selection,proceed=false)=>new URL(proceed?csaNavigation.csaPurchaseAuthHref('vi',selection,3):csaNavigation.csaPurchaseHref('vi',selection.packageId,3,selection),'https://site.test').search;
for(const dependency of ['pending','address']){
 test(`C02 Back to ordinary selection retires initial auth intent before ${dependency} readiness`,async()=>{
  const r=c01AuthReturn({realRecovery:true});
  try{
   if(dependency==='pending')r.context.ui.accountFetchState.csa='loading';else r.context.ui.accountFetchState.address='loading';
   await settleCsa(r);assert.equal(hasContinue(r),true);
   r.popState(c02Search(c02Second));await settleCsa(r);
   r.context.ui.accountFetchState.csa='ready';r.context.ui.accountFetchState.address='ready';await settleCsa(r);
   const view=nodes(r.tree).find(node=>node.props?.packages);assert.ok(view);assert.equal(view.props.selected.packageId,cSecond);assert.equal(view.props.selected.priceOptionId,cSecondOption);
   assert.equal(hasContinue(r),false);assert.equal(r.tree.props.onRetryAddress,undefined);assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
  }finally{r.dispose()}
 });
}
test('C02 Forward adopts new explicit intent from current URL and restores the second exact selection',async()=>{
 const r=c01AuthReturn({realRecovery:true,search:c02Search(c02First),props:{initialPackageId:cPackage,initialPackagePage:3,initialSelection:c02First,initialSelectionResume:false}});
 try{
  await settleCsa(r);assert.ok(nodes(r.tree).find(node=>node.props?.packages));
  r.context.ui.accountFetchState.address='error';r.popState(c02Search(c02Second,true));await settleCsa(r);
  assert.equal(hasContinue(r),true);assert.equal(r.tree.props.onRetryAddress,undefined);
  const reload=c01AuthReturn({realRecovery:true,locale:'en',search:r.window.location.search,props:{initialPackageId:cSecond,initialPackagePage:3,initialSelection:c02Second,initialSelectionResume:true}});
  try{await settleCsa(reload);assert.equal(hasContinue(reload),false);assert.equal(typeof reload.tree.props.onRetryAddress,'function');assert.equal(reload.window.location.pathname,'/csa/purchase/en');assert.equal(reload.quoteInputs.length,0)}finally{reload.dispose()}
  r.context.ui.accountFetchState.address='ready';await settleCsa(r);
  assert.equal(hasContinue(r),false);assert.equal(typeof r.tree.props.onRetryAddress,'function');
  const parsed=csaNavigation.parseCsaPurchaseQuery(r.window.location.search);assert.equal(parsed.selection.packageId,cSecond);assert.equal(parsed.selection.priceOptionId,cSecondOption);assert.equal(parsed.selection.paymentPlanId,cSecondPlan);
  r.tree.props.onBack();await settleCsa(r);assert.equal(nodes(r.tree).find(node=>node.props?.packages).props.selected.packageId,cSecond);assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});
test('C02 an old queued resume cannot consume another route before React rerenders',async()=>{
 const queued=[],r=c01AuthReturn({queueMicrotask:fn=>queued.push(fn)});
 const drain=async()=>{for(let pass=0;pass<6;pass++){for(const fn of queued.splice(0))fn();r.render();r.flush();await tick()}};
 try{
  r.render();r.flush();assert.ok(queued.length>0);
  const ordinary=c02Search(c02Second);r.popState(ordinary);
  for(const fn of queued.splice(0))fn();assert.equal(r.window.location.search,ordinary);
  await drain();assert.ok(nodes(r.tree).find(node=>node.props?.packages));assert.equal(r.tree.props.onRetryAddress,undefined);
  r.popState(c02Search(c02First,true));r.render();r.flush();assert.equal(hasContinue(r),true);
  // Navigate again before the newly queued callback runs, then Forward to a different explicit choice.
  r.popState(ordinary);for(const fn of queued.splice(0))fn();assert.equal(r.window.location.search,ordinary);
  await drain();r.popState(c02Search(c02Second,true));await drain();
  assert.equal(hasContinue(r),false);assert.equal(typeof r.tree.props.onRetryAddress,'function');assert.equal(csaNavigation.parseCsaPurchaseQuery(r.window.location.search).selection.packageId,cSecond);
  assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});
test('C02 Forward missing-address continuation consumes once and dismissal never creates a quote',async()=>{
 const r=c01AuthReturn({realRecovery:true,search:c02Search(c02First),props:{initialPackageId:cPackage,initialPackagePage:3,initialSelection:c02First}});
 try{
  await settleCsa(r);r.context.data.shippingAddress=null;r.popState(c02Search(c02Second,true));await settleCsa(r);
  const dialog=nodes(r.rawTree).find(node=>node.type==='ShippingAddressRequiredDialog');assert.ok(dialog);assert.equal(hasContinue(r),false);
  dialog.props.onClose();await settleCsa(r);assert.equal(nodes(r.rawTree).some(node=>node.type==='ShippingAddressRequiredDialog'),false);
  assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});

test('C02 later exact terminal authority supersedes a local creation rejection and allows exact cleanup',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true,apiConfirmation:true});
 try{
  const actions=await c01Payment(r),confirmation=actions.confirm();r.confirmRequest.resolve(c02Error('csa_payment_quote_identity_mismatch',404));await confirmation;await settleCsa(r);
  assert.equal(r.tree.props.rejectionCode,'csa_payment_quote_identity_mismatch');
  r.recovery.lookup=async code=>({...csaConfirmation,requestCode:code,status:'approved'});r.tree.props.onRetry();await settleCsa(r);
  assert.equal(r.tree.props.confirmation.requestCode,'CSA-A');assert.equal(r.tree.props.confirmation.status,'approved');assert.equal(typeof r.tree.props.onDismiss,'function');
  assert.equal(c02Stored(r).version,7);assert.equal(c02Stored(r).submitted,undefined);
  r.tree.props.onDismiss();await settleCsa(r);
  assert.ok(nodes(r.tree).some(node=>node.props?.packages));
  assert.deepEqual(c02Stored(r),{version:7,owner:{subject:MEMBER_A}});
  assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,1);
 }finally{r.dispose()}
});
test('C02 BFCache adopts the actual ordinary route instead of an obsolete queued auth intent',async()=>{
 const queued=[],r=c01AuthReturn({queueMicrotask:fn=>queued.push(fn)});
 try{
  r.render();r.flush();r.window.location.search=c02Search(c02Second);r.pageShow();
  for(const fn of queued.splice(0))fn();
  assert.equal(r.window.location.search,c02Search(c02Second));
  for(let pass=0;pass<5;pass++){r.render();r.flush();for(const fn of queued.splice(0))fn();await tick()}
  const view=nodes(r.render()).find(node=>node.props?.packages);assert.ok(view);assert.equal(view.props.selected.packageId,cSecond);assert.equal(hasContinue(r),false);assert.equal(r.quoteInputs.length,0);
 }finally{r.dispose()}
});

test('C03 already expired quote response returns to review without a durable preparation or confirmation',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
 try{
  await c01Payment(r,{...memberQuote,expiresAt:'2000-01-01'});
  assert.equal(typeof r.tree.props.onRetryAddress,'function');assert.equal(r.tree.props.quote,undefined);assert.equal(r.localValues.has(pendingStorage.csaPendingStorageKey(MEMBER_A)),false);assert.equal(r.confirmInputs.length,0);assert.equal(r.quoteInputs.length,1);
 }finally{r.dispose()}
});

// C03 integration keeps the real component/recovery/storage pipeline; only remote APIs/native locks are fixtures.
const c03Recovery=r=>r.tree.props.recovery?.props??r.tree.props;
const c03AssertNoDispatch=r=>{assert.equal(r.confirmInputs.length,0);assert.equal(r.tree.props.onConfirm,undefined)};

// Mount the selected presentation with real React and the common UI components.
function csaPresentationMarkup(tree){
 const React=require('react'),jsxRuntime=require('react/jsx-runtime');
 const {renderToStaticMarkup}=require('react-dom/server');
 const reactImports=name=>name==='react'?React:name==='react/jsx-runtime'?jsxRuntime:undefined;
 const ui=module('src/components/UI.tsx',reactImports);
 const copy=module('src/data/account-copy.ts');
 const bank=module('src/components/BankTransferPanel.tsx',name=>reactImports(name)??{
  '@/components/UI':ui,'@/state/NFVContext':{useNFV:()=>({copyToClipboard:async()=>true})},
 }[name]);
 const dependencies={
  '@/components/UI':ui,'@/components/BankTransferPanel':bank,'@/lib/csa-navigation':csaNavigation,
  '@/data/account-copy':copy,'@/lib/date-format':module('src/lib/date-format.ts'),
  '@/screens/csa/csa-packages-model':module('src/screens/csa/csa-packages-model.ts'),
 };
 const view=module('src/screens/account-csa/AccountCsaPackageSelection.tsx',name=>reactImports(name)??dependencies[name],{URLSearchParams});
 const element=(node,index)=>{
  if(Array.isArray(node))return node.map(element);
  if(!node?.props)return node;
  const {children,recovery,title,...props}=node.props;
  if(node.type?.name==='Steps')return element(node.type(node.props),index);
  const type=typeof node.type==='function'?view[node.type.name]:ui[node.type]??node.type;
  const translatedTitle=typeof title==='string'?copy.copyText('vi',title):title;
  return React.createElement(type,{...props,title:translatedTitle,...(recovery?{recovery:element(recovery)}:{}),key:node.key??index},element(children));
 };
 return renderToStaticMarkup(element(tree));
}

const csaBankQuote={...memberQuote,
 payment:{bankCode:'970422',bankName:'QA Bank',accountNumber:'100000001',accountName:'QA NFV',transferContent:'CSA-A',amount:'500000'},
 qr:{acqId:'970422',accountNo:'100000001',accountName:'QA NFV',amount:'500000',addInfo:'CSA-A'},
 summary:{paymentType:'full',initialPaymentAmount:'500000',totalAmount:'500000'},
};

async function openCsaCancellation(r){
 assert.equal(r.tree.type.name,'AccountCsaPaymentStep');
 r.tree.props.onBack();await settleCsa(r);
 assert.equal(r.tree.type.name,'AccountCsaRecoveryStep');
 assert.equal(typeof r.tree.props.onCancel,'function');
 return r.tree.props.onCancel;
}
test('C03 exposed QR cannot be cancelled without no-transfer acknowledgement; explicit cancellation returns to review',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
 try{
  const actions=await c01Payment(r,csaBankQuote);assert.equal(r.tree.props.quote.quoteToken,'A');assert.equal(c02Stored(r).submitted.phase,'exposed');
  assert.equal(r.tree.props.recovery,undefined);assert.ok(!r.tree.props.error);
  const qr=csaPresentationMarkup(r.tree);
  assert.match(qr,/Chuyển khoản CSA.*csa-qr-code.*500\.000.*QA Bank.*100000001.*QA NFV.*CSA-A/);
  assert.doesNotMatch(qr,/role="alert"|type="checkbox"|Thử lại|Hủy lần chuẩn bị/);
  assert.match(qr,/draggable="false"/);
  const raw=r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A));
  const cancel=await openCsaCancellation(r);
  assert.equal(r.tree.type.name,'AccountCsaRecoveryStep');assert.equal(r.tree.props.quote,undefined);
  const cancellation=csaPresentationMarkup(r.tree);
  assert.match(cancellation,/CSA-A.*type="checkbox".*disabled=""[^>]*>.*Hủy/);
  assert.doesNotMatch(cancellation,/csa-qr-code|QA Bank|100000001/);
  assert.equal(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A)),raw);
  cancel(false);await settleCsa(r);
  assert.equal(c02Stored(r).submitted.phase,'exposed');assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,0);
  c03Recovery(r).onCancel(true);await settleCsa(r);
  assert.equal(c02Stored(r).submitted.phase,'cancelled');assert.equal(typeof r.tree.props.onRetryAddress,'function');assert.equal(r.tree.props.quote,undefined);
  await actions.confirm();actions.create();assert.equal(r.confirmInputs.length,0);assert.equal(r.quoteInputs.length,1);
  r.tree.props.onContinue();await settleCsa(r);assert.deepEqual([...r.tree.props.acceptedTerms],[]);
  r.tree.props.onCreatePayment();r.nextQuoteRequest.resolve({...memberQuote,requestCode:'CSA-NEW',quoteToken:'NEW'});await settleCsa(r);
  assert.equal(r.quoteInputs.length,2);assert.equal(r.tree.props.quote.requestCode,'CSA-NEW');assert.equal(c02Stored(r).submitted.requestCode,'CSA-NEW');assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});

test('FE-CSA-04 an exposed quote that expires shows an expiry screen before safe cancellation',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true}),quote={...memberQuote};
 try{
  const actions=await c01Payment(r,quote);const raw=r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A));
  quote.expiresAt='2000-01-01';await settleCsa(r);
  const expiry=nodes(r.tree).find(node=>node.props?.title==='csa.quoteExpiredError');
  assert.ok(expiry);assert.equal(r.tree.props.quote,undefined);assert.equal(r.tree.props.onCancel,undefined);
  const expired=csaPresentationMarkup(r.tree);assert.match(expired,/role="alert".*đã hết hạn/);
  assert.doesNotMatch(expired,/bank-transfer|csa-qr-code|I have transferred|Tôi đã chuyển khoản/);
  await actions.confirm();assert.equal(r.confirmInputs.length,0);
  expiry.props.action.onClick();await settleCsa(r);
  assert.deepEqual([...r.tree.props.requestCodes],['CSA-A']);assert.equal(typeof r.tree.props.onCancel,'function');
  assert.equal(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A)),raw);
  assert.equal(r.quoteInputs.length,1);
 }finally{r.dispose()}
});

for(const result of ['payment_confirmed','timeout']){
 test(`FE-CSA-04 confirmation leaves the QR for processing, then ${result}`,async()=>{
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
  try{
   const {confirm}=await c01Payment(r,csaBankQuote),back=r.tree.props.onBack;
   const confirmation=confirm();await confirm();back();await settleCsa(r);
   const processing=csaPresentationMarkup(r.tree);
   assert.match(processing,/aria-busy="true".*Đang xác nhận chuyển khoản CSA/);
   assert.doesNotMatch(processing,/bank-transfer|type="checkbox"|Tôi đã chuyển khoản/);
   assert.equal(r.confirmInputs.length,1);
   if(result==='timeout')r.confirmRequest.reject(new DOMException('Request timed out','TimeoutError'));
   else r.confirmRequest.resolve(csaConfirmation);
   await confirmation;await settleCsa(r);
   const outcome=csaPresentationMarkup(r.tree);
   assert.match(outcome,/CSA-A/);
   assert.doesNotMatch(outcome,/bank-transfer|100000001|type="checkbox"/);
   if(result==='timeout'){
    assert.equal(r.tree.type.name,'AccountCsaRecoveryStep');
    assert.match(outcome,/Thử lại/);assert.equal(c02Stored(r).submitted.phase,'submitted');
   }else{
    assert.equal(r.tree.props.confirmation.status,result);
    assert.match(outcome,/Xem CSA của tôi/);
   }
   assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,1);
  }finally{r.dispose()}
 });
}
for(const transition of ['Back','expiry','reload','locale','session-refresh','address-correction']){
 test(`C03 ${transition} preserves explicit cancellation and never creates a replacement transfer`,async()=>{
  const local=new Map(),quote={...memberQuote};let r=csaRuntime(defaultCsaVoucher,local,{realRecovery:true});
  try{
   const actions=await c01Payment(r,quote);
   if(transition==='Back')r.tree.props.onBack();
   if(transition==='expiry'){
    quote.expiresAt='2000-01-01';await settleCsa(r);
    const expiry=nodes(r.tree).find(node=>node.props?.title==='csa.quoteExpiredError');assert.ok(expiry);
    expiry.props.action.onClick();
   }
   if(transition==='reload'||transition==='locale'){r.dispose();r=csaRuntime(defaultCsaVoucher,local,{realRecovery:true,locale:transition==='locale'?'en':'vi'})}
   if(transition==='session-refresh'){Object.assign(r.auth,{status:'checking',session:null});await settleCsa(r);Object.assign(r.auth,{status:'authenticated',session:{subject:MEMBER_A}})}
   if(transition==='address-correction')r.context.data.shippingAddress={...shippingAddress,shippingAddressVersion:'b'.repeat(64)};
   await settleCsa(r);
   // Address correction can open the existing editor; cancellation is available after Back/reload too.
   if(transition==='address-correction'){nodes(r.tree).find(node=>node.props?.action).props.action.onClick();assert.equal(r.navigations.length,1);r.popState(r.window.location.search);await settleCsa(r)}
   if(transition==='session-refresh')await openCsaCancellation(r);
   const recovery=c03Recovery(r);assert.equal(typeof recovery.onCancel,'function');assert.equal(recovery.onReplay,undefined);recovery.onCancel(true);await settleCsa(r);
   assert.equal(c02Stored(r).submitted.phase,'cancelled');assert.equal(typeof r.tree.props.onRetryAddress,'function');assert.equal(r.tree.props.quote,undefined);assert.equal(r.confirmInputs.length,0);
   await actions.confirm();assert.equal(r.confirmInputs.length,0);assert.equal(r.quoteInputs.length,transition==='reload'||transition==='locale'?0:1);
  }finally{r.dispose()}
 });
}
test('C03 submitted or ambiguous attempt cannot use a captured prepared cancellation',async()=>{
 const values=new Map(),r=csaRuntime(defaultCsaVoucher,values,{realRecovery:true});
 try{
  const actions=await c01Payment(r),cancel=await openCsaCancellation(r);
  const key=pendingStorage.csaPendingStorageKey(MEMBER_A),raw=values.get(key);
  // A second document reserves dispatch after this page has opened its cancellation screen.
  assert.equal(pendingStorage.saveCsaSubmitted(r.window.localStorage,MEMBER_A,'CSA-A',raw,'submitted',undefined,crypto.randomUUID()),true);
  const submitted=values.get(key);
  cancel(true);await settleCsa(r);assert.equal(values.get(key),submitted);assert.equal(r.tree.props.onCancel,undefined);
  assert.deepEqual([...r.tree.props.requestCodes],['CSA-A']);
  cancel(true);await actions.confirm();await settleCsa(r);
  assert.equal(values.get(key),submitted);assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});
for(const conflict of ['owner','newer-record']){
 test(`C03 captured cancellation preserves ${conflict}`,async()=>{
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
  try{
   await c01Payment(r);const cancel=await openCsaCancellation(r),previous=r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A));
   const newer=JSON.stringify({version:7,owner:{subject:MEMBER_A},submitted:{requestCode:'CSA-NEWER',phase:'submitted'}});
   if(conflict==='owner'){Object.assign(r.auth,{status:'authenticated',session:{subject:MEMBER_B},lastConfirmedSubject:MEMBER_B});r.context.accountSessionKey=MEMBER_B;await settleCsa(r)}
   else r.localValues.set(pendingStorage.csaPendingStorageKey(MEMBER_A),newer);
   cancel(true);await settleCsa(r);assert.equal(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A)),conflict==='owner'?previous:newer);assert.equal(r.confirmInputs.length,0);
  }finally{r.dispose()}
 });
}
test('C03 partial unexposed write followed by readback failure is cancellable and is never replayed as submission',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});const original={...r.window.localStorage};let fail=false;
 try{
  await c01Payment(r,memberQuote,()=>{
   r.window.localStorage.setItem=(key,value)=>{original.setItem(key,value);if(JSON.parse(value).submitted?.phase==='prepared')fail=true};
   r.window.localStorage.getItem=key=>{if(fail){fail=false;throw Error('readback failed')}return original.getItem(key)};
  });
  assert.equal(c02Stored(r).submitted.phase,'prepared');assert.equal(r.tree.props.prepared,true);assert.equal(r.tree.props.onReplay,undefined);c03AssertNoDispatch(r);
  Object.assign(r.window.localStorage,original);r.tree.props.onCancel(false);await settleCsa(r);assert.equal(c02Stored(r).submitted.phase,'cancelled');assert.equal(typeof r.tree.props.onRetryAddress,'function');assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});
for(const change of ['address','navigation','owner']){
 test(`C03 quote response after ${change} change never commits preparation`,async()=>{
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
  try{
   await settleCsa(r);nodes(r.tree).find(node=>node.props?.packages).props.onContinue();await settleCsa(r);r.tree.props.onContinue();await settleCsa(r);r.tree.props.onCreatePayment();
   if(change==='address')r.context.data.shippingAddress={...shippingAddress,shippingAddressVersion:'b'.repeat(64),updatedAt:'2099-01-01'};
   if(change==='navigation')r.popState(`?package=${PACKAGE_B}&page=1`);
   if(change==='owner'){r.auth.session={subject:MEMBER_B};r.auth.lastConfirmedSubject=MEMBER_B;r.context.accountSessionKey=MEMBER_B}
   await settleCsa(r);r.quoteRequest.resolve(memberQuote);await settleCsa(r);
   assert.equal(r.localValues.has(pendingStorage.csaPendingStorageKey(MEMBER_A)),false);c03AssertNoDispatch(r);assert.equal(r.tree.props.quote,undefined);
  }finally{r.dispose()}
 });
}
test('C03 fresh official authority discovered before preparation never leaves a false reference',async()=>{
 let status='payment_confirmed';const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true,recovery:{lookup:async code=>code==='CSA-OFFICIAL'?{...csaConfirmation,requestCode:code,status}:null}});
 try{
  await c01Payment(r,memberQuote,()=>{r.recovery.upcoming=[{kind:'purchase_request',requestCode:'CSA-OFFICIAL'}]});
  assert.equal(r.tree.props.confirmation.requestCode,'CSA-OFFICIAL');assert.equal(c02Stored(r).submitted,undefined);assert.equal(r.tree.props.quote,undefined);assert.equal(r.confirmInputs.length,0);
  status='approved';r.pageShow();await settleCsa(r);assert.equal(typeof r.tree.props.onDismiss,'function');r.tree.props.onDismiss();await settleCsa(r);
  assert.ok(nodes(r.tree).find(node=>node.props?.packages));assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});
for(const status of ['approved','rejected','expired']){
 for(const memory of [false,true]){
  test(`C03 stale open overview with exact ${status} dismisses with memory=${memory}`,async()=>{
   let terminal=false;const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true,recovery:{lookup:async code=>terminal&&code==='CSA-A'?{...csaConfirmation,requestCode:code,status}:null}});
   try{
    if(memory){const actions=await c01Payment(r),confirmation=actions.confirm();r.confirmRequest.resolve({...csaConfirmation,status});await confirmation}
    else await settleCsa(r); // Attach the actual pageshow listener before delivering the event.
    terminal=true;r.recovery.upcoming=[{kind:'purchase_request',requestCode:'CSA-A'}];r.pageShow();await settleCsa(r);
    assert.equal(r.tree.props.confirmation.status,status);assert.equal(typeof r.tree.props.onDismiss,'function');r.tree.props.onDismiss();await settleCsa(r);
    const choose=nodes(r.tree).find(node=>node.props?.packages);assert.ok(choose);choose.props.onSelectPackage(PACKAGE_B);await settleCsa(r);
    assert.equal(csaNavigation.parseCsaPurchaseQuery(r.window.location.search).selection.packageId,PACKAGE_B);assert.equal(r.confirmInputs.length,memory?1:0);
    nodes(r.tree).find(node=>node.props?.packages).props.onContinue();await settleCsa(r);r.tree.props.onContinue();await settleCsa(r);r.tree.props.onCreatePayment();
    (memory?r.nextQuoteRequest:r.quoteRequest).resolve({...memberQuote,requestCode:'CSA-NEXT',quoteToken:'NEXT'});await settleCsa(r);assert.equal(r.tree.props.quote.requestCode,'CSA-NEXT');
   }finally{r.dispose()}
  });
 }
}

for(const failure of ['remove','write']){
 test(`C03 terminal ${failure} failure remains visible and retry performs real cleanup`,async()=>{
  const values=new Map(),key=pendingStorage.csaPendingStorageKey(MEMBER_A);
  if(failure==='write')values.set(key,JSON.stringify({version:7,owner:{subject:MEMBER_A},reference:{requestCode:'CSA-A'}}));
  const r=csaRuntime(defaultCsaVoucher,values,{realRecovery:true,recovery:{lookup:async code=>({...csaConfirmation,requestCode:code,status:'approved'})}});
  const original={...r.window.localStorage};
  try{
   r.context.data.csa.upcoming=[{kind:'purchase_request',requestCode:'CSA-A'}];await settleCsa(r);
   if(failure==='remove')r.window.localStorage.removeItem=()=>{throw Error('remove denied')};
   else r.window.localStorage.setItem=()=>{throw Error('write denied')};
   r.tree.props.onDismiss();await settleCsa(r);assert.equal(r.tree.props.confirmation.status,'approved');assert.equal(r.tree.props.error,'csa.recoveryActionFailed');assert.equal(typeof r.tree.props.onRetrySync,'function');
   Object.assign(r.window.localStorage,original);r.tree.props.onRetrySync();await settleCsa(r);assert.equal(typeof r.tree.props.onDismiss,'function');r.tree.props.onDismiss();await settleCsa(r);assert.ok(nodes(r.tree).find(node=>node.props?.packages));assert.equal(r.confirmInputs.length,0);
  }finally{r.dispose()}
 });
}
test('C03 a newer durable submission written during terminal dismissal survives the older callback',async()=>{
 const finish=deferred();let delayed=false;
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true,recovery:{lookup:async code=>code==='CSA-A'?delayed?finish.promise:{...csaConfirmation,status:'approved'}:null}});
 try{
  r.context.data.csa.upcoming=[{kind:'purchase_request',requestCode:'CSA-A'}];await settleCsa(r);
  delayed=true;r.tree.props.onDismiss();await tick();
  r.localValues.set(pendingStorage.csaPendingStorageKey(MEMBER_A),JSON.stringify({version:7,owner:{subject:MEMBER_A},submitted:{requestCode:'CSA-NEWER',phase:'submitted'}}));
  finish.resolve({...csaConfirmation,status:'approved'});await settleCsa(r);
  assert.equal(c02Stored(r).submitted.requestCode,'CSA-NEWER');assert.equal(c02Stored(r).submitted.phase,'submitted');
  assert.equal(r.tree.props.confirmation.status,'approved');assert.equal(r.tree.props.onDismiss,undefined);
  assert.ok(c03Recovery(r).requestCodes.includes('CSA-NEWER'));
 }finally{finish.resolve({...csaConfirmation,status:'approved'});r.dispose()}
});
test('C03 an actually open owned request is never hidden by an earlier terminal dismissal',async()=>{
 let status='approved';const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true,recovery:{lookup:async code=>({...csaConfirmation,requestCode:code,status})}});
 try{
  r.context.data.csa.upcoming=[{kind:'purchase_request',requestCode:'CSA-A'}];r.recovery.upcoming=r.context.data.csa.upcoming;await settleCsa(r);
  r.tree.props.onDismiss();await settleCsa(r);assert.ok(nodes(r.tree).find(node=>node.props?.packages));
  status='payment_confirmed';r.pageShow();await settleCsa(r);assert.equal(r.tree.props.confirmation.requestCode,'CSA-A');assert.equal(r.tree.props.confirmation.status,status);assert.equal(r.tree.props.onDismiss,undefined);assert.equal(r.quoteInputs.length,0);
 }finally{r.dispose()}
});
test('C03 owner continuation cleanup then new selection updates actual URL through dismissal refresh and locale',async()=>{
 let terminal=false;const r=continuedCsa({realRecovery:true,recovery:{lookup:async code=>terminal&&code==='CSA-A'?{...csaConfirmation,status:'approved'}:null}});
 try{
  await settleCsa(r);assert.equal(new URLSearchParams(r.window.location.search).has('resume'),true);
  terminal=true;r.recovery.upcoming=[{kind:'purchase_request',requestCode:'CSA-A'}];r.pageShow();await settleCsa(r);
  assert.equal(new URLSearchParams(r.window.location.search).has('resume'),false);r.tree.props.onDismiss();await settleCsa(r);
  let view=nodes(r.tree).find(node=>node.props?.packages);assert.ok(view);view.props.onSelectPackage(cSecond);await settleCsa(r);
  view=nodes(r.tree).find(node=>node.props?.packages);view.props.onSelectDuration(cSecond,cSecondOption);await settleCsa(r);
  view=nodes(r.tree).find(node=>node.props?.packages);view.props.onSelectPayment(cSecondPlan);await settleCsa(r);
  const parsed=csaNavigation.parseCsaPurchaseQuery(r.window.location.search);assert.deepEqual(JSON.parse(JSON.stringify(parsed.selection)),c02Second);assert.equal(parsed.page,3);assert.equal(parsed.resumeId,null);assert.equal(parsed.proceed,false);
  for(const locale of ['vi','en']){
   const reload=csaRuntime(defaultCsaVoucher,r.localValues,{subject:cOwner,locale,search:r.window.location.search,realRecovery:true,packages:cPackages,selectionModel:continuationSelectionModel,props:{initialPackageId:cSecond,initialPackagePage:3,initialSelection:c02Second}});
   try{await settleCsa(reload);const selected=nodes(reload.tree).find(node=>node.props?.packages).props.selected;assert.deepEqual(JSON.parse(JSON.stringify(selected)),c02Second);assert.equal(reload.window.location.pathname,`/csa/purchase/${locale}`);assert.equal(reload.quoteInputs.length,0);assert.equal(reload.confirmInputs.length,0)}finally{reload.dispose()}
  }
 }finally{r.dispose()}
});
test('C03 fresh preparation authority stays loading until exact lookup settles and is reused for first exposure',async()=>{
 const lookup=deferred();let waiting=false;
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true,recovery:{lookup:async()=>waiting?lookup.promise:null}});
 try{
  await settleCsa(r);nodes(r.tree).find(node=>node.props?.packages).props.onContinue();await settleCsa(r);r.tree.props.onContinue();await settleCsa(r);
  waiting=true;r.tree.props.onCreatePayment();r.quoteRequest.resolve(memberQuote);await tick();r.render();r.flush();
  assert.equal(r.tree.props.quote,undefined);assert.equal(r.tree.props.onConfirm,undefined);assert.equal(r.localValues.has(pendingStorage.csaPendingStorageKey(MEMBER_A)),false);assert.equal(r.confirmInputs.length,0);
  lookup.resolve(null);await settleCsa(r);assert.equal(r.tree.props.quote.quoteToken,'A');assert.deepEqual(r.recoveryCalls,['overview','CSA-A']);assert.equal(r.confirmInputs.length,0);
 }finally{lookup.resolve(null);r.dispose()}
});
test('C03 native coordination unavailable blocks new bank details and a busy owner lock blocks confirmation',async()=>{
 const unavailable=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true,locks:null});
 try{await c01Payment(unavailable);c03AssertNoDispatch(unavailable);assert.equal(unavailable.tree.props.quote,undefined);assert.equal(unavailable.localValues.size,0);assert.equal(typeof unavailable.tree.props.onCancel,'function');unavailable.tree.props.onCancel(false);await settleCsa(unavailable);assert.equal(typeof unavailable.tree.props.onRetryAddress,'function');assert.equal(unavailable.confirmInputs.length,0)}finally{unavailable.dispose()}
 const locks=csaTestLocks(),r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true,locks});
 try{
  const actions=await c01Payment(r);locks.held.add(`nfv:csa-attempt:${MEMBER_A}`);await actions.confirm();await settleCsa(r);
  assert.equal(r.confirmInputs.length,0);assert.equal(c02Stored(r).submitted.phase,'exposed');locks.held.clear();
  c03Recovery(r).onCancel(true);await settleCsa(r);await actions.confirm();assert.equal(r.confirmInputs.length,0);assert.equal(c02Stored(r).submitted.phase,'cancelled');
 }finally{r.dispose()}
});

test('C03 no-transfer acknowledgement is required for the exact exposed code and is not reused for another code',()=>{
 let state={code:'',checked:false};const cancelled=[];
 const view=module('src/screens/account-csa/AccountCsaPackageSelection.tsx',name=>name==='react'?{useState:()=>[state,value=>{state=value}]}:name==='react/jsx-runtime'?jsx:name==='@/components/UI'?{Section:'Section',DataState:'DataState',Button:'Button',ActionLink:'ActionLink'}:name==='@/data/account-copy'?{copyText:(_locale,key)=>key}:{});
 const render=code=>view.AccountCsaRecoveryStep({locale:'vi',prepared:true,requestCodes:[code],cancellationCode:code,cancellationExposed:true,onCancel:value=>cancelled.push(value),onRetry(){}});
 let tree=render('CSA-A'),button=nodes(tree).find(node=>node.type==='Button'&&node.props.children==='csa.cancelPrepared');assert.equal(button.props.disabled,true);
 nodes(tree).find(node=>node.type==='input').props.onChange({target:{checked:true}});tree=render('CSA-A');button=nodes(tree).find(node=>node.type==='Button'&&node.props.children==='csa.cancelPrepared');assert.equal(button.props.disabled,false);button.props.onClick();assert.deepEqual(cancelled,[true]);
 tree=render('CSA-B');assert.equal(nodes(tree).find(node=>node.type==='Button'&&node.props.children==='csa.cancelPrepared').props.disabled,true);assert.equal(nodes(tree).find(node=>node.type==='input').props.checked,false);
});

test('C03 legacy v6 exposed reference keeps support and has no unsafe cancellation or replay',async()=>{
 const values=new Map([[pendingStorage.csaPendingStorageKey(MEMBER_A),JSON.stringify({version:6,owner:{subject:MEMBER_A},submitted:{requestCode:'CSA-LEGACY',phase:'prepared'}})]]);
 const r=csaRuntime(defaultCsaVoucher,values,{realRecovery:true});
 try{await settleCsa(r);assert.equal(r.tree.props.prepared,true);assert.ok(r.tree.props.requestCodes.includes('CSA-LEGACY'));assert.equal(r.tree.props.onCancel,undefined);assert.equal(r.tree.props.onReplay,undefined);assert.equal(r.tree.props.quote,undefined);assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0)}finally{r.dispose()}
});

test('C03 current storage snapshot hides an exposed panel immediately when another tab reserved submission',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
 try{
  const actions=await c01Payment(r);assert.equal(r.tree.props.quote.requestCode,'CSA-A');
  r.localValues.set(pendingStorage.csaPendingStorageKey(MEMBER_A),JSON.stringify({version:7,owner:{subject:MEMBER_A},submitted:{requestCode:'CSA-A',phase:'submitted'}}));
  r.render();assert.equal(r.tree.props.quote,undefined);assert.equal(r.tree.props.onConfirm,undefined);
  await actions.confirm();await settleCsa(r);assert.equal(r.confirmInputs.length,0);assert.equal(c02Stored(r).submitted.phase,'submitted');
 }finally{r.dispose()}
});

// C04: these interactions use the real recovery hook/storage with mocked events and native locks.
// They do not establish actual browser scheduling, compatibility or Backend transaction behavior.
function assertC04Submitted(value,subject,requestCode){
 assert.match(value.submitted.operationId,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
 assert.deepEqual(value,{version:7,owner:{subject},submitted:{requestCode,phase:'submitted',operationId:value.submitted.operationId}});
}
async function c04FailedReservation(r,readNumber){
 const actions=await c01Payment(r),storage=r.window.localStorage,original={...storage};let written=false,reads=0;
 storage.setItem=(key,value)=>{original.setItem(key,value);if(JSON.parse(value).submitted?.phase==='submitted')written=true};
 storage.getItem=key=>{if(written&&++reads===readNumber)throw Error('readback unavailable');return original.getItem(key)};
 await actions.confirm();Object.assign(storage,original);await settleCsa(r);
 assert.equal(r.confirmInputs.length,0);assert.equal(c02Stored(r).submitted.phase,'submitted');
 assert.equal(c03Recovery(r).undispatched,true);assert.equal(typeof c03Recovery(r).onRetry,'function');
 return {actions,raw:r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A))};
}
for(const readNumber of [1,2]){
 test(`C04 submitted write then validation read ${readNumber} fails: exact live retry restores original exposure only`,async()=>{
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
  try{
   await c04FailedReservation(r,readNumber);const retry=c03Recovery(r).onRetry;retry();retry();await settleCsa(r);
   assert.equal(c02Stored(r).submitted.phase,'exposed');assert.equal(r.tree.props.quote.quoteToken,'A');assert.equal(r.tree.props.quote.requestCode,'CSA-A');
   assert.equal(r.confirmInputs.length,0);assert.equal(r.quoteInputs.length,1);
   // Existing exact exposed/no-transfer cancellation is still required after restoring the reservation.
   const cancel=await openCsaCancellation(r);assert.equal(r.tree.props.cancellationExposed,true);cancel(true);await settleCsa(r);
   assert.equal(c02Stored(r).submitted.phase,'cancelled');assert.equal(r.confirmInputs.length,0);
  }finally{r.dispose()}
 });
}
for(const conflict of ['newer reference','other tab same code','owner binding']){
 test(`C04 live pre-dispatch retry preserves ${conflict}`,async()=>{
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
  try{
   const {raw}=await c04FailedReservation(r,1),captured=c03Recovery(r).onRetry;
   let newer=raw;
   if(conflict==='owner binding')r.auth.session={subject:MEMBER_A,binding:'new-login'};
   else {const value=JSON.parse(raw);if(conflict==='newer reference')value.reference={requestCode:'CSA-NEWER'};else value.submitted.operationId=MEMBER_B;newer=JSON.stringify(value);r.localValues.set(pendingStorage.csaPendingStorageKey(MEMBER_A),newer)}
   r.render();r.flush();captured();await settleCsa(r);
   assert.equal(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A)),newer);assert.equal(r.confirmInputs.length,0);assert.equal(r.quoteInputs.length,1);
  }finally{r.dispose()}
 });
}
test('C04 reload loses never-invoked proof and cannot restore durable submitted evidence',async()=>{
 const values=new Map(),r=csaRuntime(defaultCsaVoucher,values,{realRecovery:true});
 try{
  const {raw}=await c04FailedReservation(r,2);r.dispose();
  const reload=csaRuntime(defaultCsaVoucher,values,{realRecovery:true});
  try{await settleCsa(reload);assert.equal(c03Recovery(reload).undispatched,false);c03Recovery(reload).onRetry();await settleCsa(reload);assert.equal(values.get(pendingStorage.csaPendingStorageKey(MEMBER_A)),raw);assert.equal(reload.confirmInputs.length,0);assert.equal(reload.quoteInputs.length,0);assert.equal(c03Recovery(reload).onCancel,undefined)}finally{reload.dispose()}
 }finally{r.dispose()}
});
test('C04 genuinely dispatched network ambiguity cannot use the never-invoked restore path',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
 try{
  const actions=await c01Payment(r),flight=actions.confirm();assert.equal(r.confirmInputs.length,1);
  r.confirmRequest.reject(Error('lost response'));await flight;await settleCsa(r);
  const raw=r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A));assert.equal(c03Recovery(r).undispatched,false);assert.equal(c03Recovery(r).onCancel,undefined);
  c03Recovery(r).onRetry();await settleCsa(r);assert.equal(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A)),raw);assert.equal(r.confirmInputs.length,1);
 }finally{r.dispose()}
});
for(const failure of ['overview','lookup']){
 test(`C04 confirmed result keeps sync error and working retry after ${failure} failure`,async()=>{
  let failed=false;
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true,recovery:{overview:async()=>{if(failed&&failure==='overview')throw Error('offline');return {active:null,upcoming:[]}},lookup:async code=>{if(failed&&failure==='lookup')throw Error('offline');return failed?null:{...csaConfirmation,requestCode:code,status:'approved'}}}});
  try{
   // Preparation must see absence; only confirmation establishes this terminal result.
   r.recovery.lookup=async()=>null;const actions=await c01Payment(r),flight=actions.confirm();
   failed=true;r.recovery.lookup=async()=>{throw Error('offline')};r.confirmRequest.resolve({...csaConfirmation,status:'approved'});await flight;await settleCsa(r);
   assert.equal(r.tree.props.confirmation.status,'approved');assert.equal(typeof r.tree.props.onRetrySync,'function');assert.equal(r.tree.props.onDismiss,undefined);assert.equal(r.tree.props.onCreatePayment,undefined);actions.create();assert.equal(r.quoteInputs.length,1);
   assert.equal(c03Recovery(r).requestCodes?.includes('CSA-A')??false,false);
   failed=false;r.recovery.lookup=async code=>({...csaConfirmation,requestCode:code,status:'approved'});const reads=r.recoveryCalls.length;r.tree.props.onRetrySync();await settleCsa(r);
   assert.ok(r.recoveryCalls.length>reads);assert.equal(r.tree.props.confirmation.requestCode,'CSA-A');assert.equal(r.tree.props.onRetrySync,undefined);assert.equal(typeof r.tree.props.onDismiss,'function');assert.equal(r.quoteInputs.length,1);
  }finally{r.dispose()}
 });
}
for(const status of ['payment_confirmed','approved']){
 test(`C04 partial exact recovery keeps known ${status}, independent unknown code and sync retry`,async()=>{
  const values=new Map([[pendingStorage.csaPendingStorageKey(MEMBER_A),JSON.stringify({version:7,owner:{subject:MEMBER_A},reference:{requestCode:'CSA-A'},submitted:{requestCode:'CSA-B',phase:'submitted'}})]]);
  let failing=true;const r=csaRuntime(defaultCsaVoucher,values,{realRecovery:true,recovery:{lookup:async code=>{if(code==='CSA-B'&&failing)throw Error('offline B');return {...csaConfirmation,requestCode:code,status:code==='CSA-A'?status:'approved'}}}});
  try{
   r.context.data.csa.upcoming=[{kind:'purchase_request',requestCode:'CSA-A'}];r.recovery.upcoming=r.context.data.csa.upcoming;
   await settleCsa(r);assert.equal(r.tree.props.confirmation.requestCode,'CSA-A');assert.equal(typeof r.tree.props.onRetrySync,'function');assert.equal(r.tree.props.onDismiss,undefined);assert.equal(r.tree.props.onCreatePayment,undefined);
   assert.deepEqual([...c03Recovery(r).requestCodes],['CSA-B']);
   failing=false;r.tree.props.onRetrySync();await settleCsa(r);assert.equal(r.tree.props.confirmation.requestCode,status==='payment_confirmed'?'CSA-A':'CSA-B');assert.equal(r.tree.props.onRetrySync,undefined);assert.equal(r.quoteInputs.length,0);
   if(status==='payment_confirmed')assert.equal(r.tree.props.onDismiss,undefined);
  }finally{r.dispose()}
 });
}
async function c04RetryPreparation(){
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
 await c01Payment(r,memberQuote,()=>{r.recovery.error=Error('offline')});
 const retry=c03Recovery(r).onRetry;r.recovery.error=null;return {r,retry};
}
test('C04 preparation retry is locally single-flight while its fresh exact lookup is deferred',async()=>{
 const {r,retry}=await c04RetryPreparation(),lookup=deferred();r.recovery.lookup=async()=>lookup.promise;
 try{
  const reads=r.recoveryCalls.length;retry();retry();retry();await tick();r.render();r.flush();
  assert.equal(r.recoveryCalls.slice(reads).filter(value=>value==='overview').length,1);assert.equal(r.recoveryCalls.slice(reads).filter(value=>value==='CSA-A').length,1);
  assert.equal(r.tree.props.onConfirm,undefined);assert.equal(r.confirmInputs.length,0);
  lookup.resolve(null);await settleCsa(r);assert.equal(r.tree.props.quote.quoteToken,'A');assert.equal(typeof r.tree.props.onConfirm,'function');assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,0);
 }finally{lookup.resolve(null);r.dispose()}
});
test('C04 preparation lock contention leaves retry available without mutating durable evidence',async()=>{
 const {r,retry}=await c04RetryPreparation(),locks=r.window.navigator.locks;
 try{
  const reads=r.recoveryCalls.length;locks.held.add(`nfv:csa-attempt:${MEMBER_A}`);retry();retry();await settleCsa(r);
  assert.equal(c03Recovery(r).busy,false);assert.equal(r.localValues.size,0);assert.equal(r.recoveryCalls.slice(reads).filter(value=>value==='CSA-A').length,0);
  locks.held.clear();c03Recovery(r).onRetry();await settleCsa(r);assert.equal(r.tree.props.quote.quoteToken,'A');assert.equal(r.confirmInputs.length,0);
 }finally{locks.held.clear();r.dispose()}
});
for(const direction of ['Back','Forward']){
 test(`C04 ${direction} retires preparation; its late completion cannot clear a newer quote generation`,async()=>{
  const {r,retry}=await c04RetryPreparation(),lookup=deferred();r.recovery.lookup=async()=>lookup.promise;
  try{
   retry();await tick();r.render();r.flush();r.popState(`?package=${direction==='Back'?PACKAGE_B:PACKAGE_A}&page=1`);await settleCsa(r);
   // Generated-only retirement does not touch storage, even while the old owner lock is held.
   const retired=c03Recovery(r);assert.equal(retired.busy,false);assert.equal(typeof retired.onCancel,'function');retired.onCancel(false);await settleCsa(r);
   assert.equal(typeof r.tree.props.onRetryAddress,'function');r.tree.props.onContinue();await settleCsa(r);assert.equal(typeof r.tree.props.onCreatePayment,'function');
   r.tree.props.onCreatePayment();r.render();r.flush();assert.equal(r.tree.props.busy,true);assert.equal(r.quoteInputs.length,2);
   lookup.resolve(null);await settleCsa(r);assert.equal(r.tree.props.busy,true);assert.equal(typeof r.tree.props.onCreatePayment,'function');assert.equal(r.tree.props.quote,undefined);assert.equal(r.localValues.size,0);
   r.recovery.lookup=async()=>null;r.nextQuoteRequest.resolve({...memberQuote,requestCode:'CSA-NEW',quoteToken:'NEW'});await settleCsa(r);
   assert.equal(r.tree.props.quote.quoteToken,'NEW');assert.equal(typeof r.tree.props.onConfirm,'function');assert.equal(c02Stored(r).submitted.requestCode,'CSA-NEW');assert.equal(r.confirmInputs.length,0);
  }finally{lookup.resolve(null);r.dispose()}
 });
}
test('C04 busy recovery omits its local retry action; known status sync failure uses generic error copy',()=>{
 const view=module('src/screens/account-csa/AccountCsaPackageSelection.tsx',name=>{
  if(name==='react')return {useState:value=>[value,()=>{}]};
  if(name==='react/jsx-runtime')return jsx;
  if(name==='@/components/UI')return {Section:'Section',DataState:'DataState',Button:'Button',ActionLink:'ActionLink'};
  if(name==='@/data/account-copy')return {copyText:(_locale,key)=>key};
  if(name==='@/lib/csa-navigation')return csaNavigation;
  return {};
 });
 let retries=0;const recovery=view.AccountCsaRecoveryStep({locale:'vi',requestCodes:['CSA-A'],busy:true,onRetry:()=>retries++});assert.equal(nodes(recovery).find(node=>node.type==='DataState').props.action,undefined);
 const known=view.AccountCsaPendingStep({locale:'vi',confirmation:csaConfirmation,onRetrySync:()=>retries++});const sync=nodes(known).find(node=>node.type==='DataState');assert.equal(sync.props.description,'state.failedDesc');sync.props.action.onClick();assert.equal(retries,1);
});

test('C04 captured never-invoked retry fresh-checks actual open authority under the owner lock',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
 try{
  const {raw}=await c04FailedReservation(r,1),retry=c03Recovery(r).onRetry,locks=r.window.navigator.locks;
  const locksDuringRead=[];
  r.recovery.overview=async()=>{
   locksDuringRead.push(locks.held.has(`nfv:csa-attempt:${MEMBER_A}`));
   return {active:null,upcoming:[{kind:'purchase_request',requestCode:'CSA-OPEN'}]};
  };
  r.recovery.lookup=async code=>code==='CSA-OPEN'?{...csaConfirmation,requestCode:code}:null;
  retry();await settleCsa(r);
  assert.equal(locksDuringRead[0],true);
  assert.ok(locksDuringRead.includes(false));
  assert.equal(c02Stored(r).submitted.phase,'submitted');assert.equal(c02Stored(r).submitted.operationId,JSON.parse(raw).submitted.operationId);
  assert.equal(r.tree.props.confirmation.requestCode,'CSA-OPEN');assert.equal(r.confirmInputs.length,0);assert.equal(r.quoteInputs.length,1);
 }finally{r.dispose()}
});
test('C04 live reservation repair keeps owner-lock contention conservative and remains retryable',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
 try{
  const {raw}=await c04FailedReservation(r,2),locks=r.window.navigator.locks;locks.held.add(`nfv:csa-attempt:${MEMBER_A}`);
  c03Recovery(r).onRetry();await settleCsa(r);assert.equal(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A)),raw);assert.equal(c03Recovery(r).busy,false);
  locks.held.clear();c03Recovery(r).onRetry();await settleCsa(r);assert.equal(c02Stored(r).submitted.phase,'exposed');assert.equal(r.confirmInputs.length,0);
 }finally{r.window.navigator.locks.held.clear();r.dispose()}
});

for(const invalidation of ['same-URL BFCache','same-owner session checking']){
 test(`R01 ${invalidation} retires the old preparation and makes recovery actionable`,async()=>{
  const {r,retry}=await c04RetryPreparation(),lookup=deferred();
  r.recovery.lookup=async()=>lookup.promise;
  try{
   retry();await tick();r.render();r.flush();
   assert.equal(r.tree.props.onConfirm,undefined);
   if(invalidation==='same-URL BFCache')r.pageShow();
   else {Object.assign(r.auth,{status:'checking',session:null});r.render();r.flush();}
   await settleCsa(r);
   lookup.resolve(null);await settleCsa(r);
   if(invalidation==='same-owner session checking'){
    Object.assign(r.auth,{status:'authenticated',session:{subject:MEMBER_A}});await settleCsa(r);
   }
   const recovery=c03Recovery(r);
   assert.equal(recovery.busy,false);
   assert.equal(typeof recovery.onRetry,'function');
   assert.equal(typeof recovery.onCancel,'function');
   assert.equal(r.tree.props.quote,undefined);
   recovery.onRetry();await settleCsa(r);
   if(invalidation==='same-URL BFCache'){
    assert.equal(typeof c03Recovery(r).onCancel,'function');
    c03Recovery(r).onCancel(false);await settleCsa(r);
    assert.equal(typeof r.tree.props.onRetryAddress,'function');
   }else assert.equal(r.tree.props.quote.quoteToken,'A');
   assert.equal(r.confirmInputs.length,0);assert.equal(r.quoteInputs.length,1);
  }finally{lookup.resolve(null);r.dispose()}
 });
}

test('R01 a late preparation cannot enter the next owner checkout or overwrite its new durable quote',async()=>{
 const {r,retry}=await c04RetryPreparation(),lookup=deferred(),key=pendingStorage.csaPendingStorageKey(MEMBER_A);
 const newer=JSON.stringify({version:7,owner:{subject:MEMBER_A},submitted:{requestCode:'CSA-OTHER',phase:'submitted'}});
 r.recovery.lookup=async code=>code==='CSA-A'?lookup.promise:null;
 try{
  retry();await tick();r.render();r.flush();r.localValues.set(key,newer);
  Object.assign(r.auth,{session:{subject:MEMBER_B},lastConfirmedSubject:MEMBER_B});r.context.accountSessionKey=MEMBER_B;
  await settleCsa(r);assert.ok(nodes(r.tree).some(node=>node.props?.packages));
  lookup.resolve(null);await settleCsa(r);
  assert.ok(nodes(r.tree).some(node=>node.props?.packages));assert.equal(r.localValues.get(key),newer);
  assert.equal(r.localValues.has(pendingStorage.csaPendingStorageKey(MEMBER_B)),false);assert.equal(r.confirmInputs.length,0);
 }finally{lookup.resolve(null);r.dispose()}
});

for(const evidence of ['none','official','ambiguous']){
 test(`R02 throwing localStorage getter preserves ${evidence} authority and recovers after retry`,async()=>{
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true}),storage=r.window.localStorage;
  let blocked=true;
  try{
   if(evidence==='ambiguous'){
    const actions=await c01Payment(r),flight=actions.confirm();
    r.confirmRequest.reject(Error('lost response'));await flight;await settleCsa(r);
   }
   if(evidence==='official'){
    r.recovery.upcoming=[{kind:'purchase_request',requestCode:'CSA-A'}];r.recovery.lookup=async()=>csaConfirmation;
   }
   Object.defineProperty(r.window,'localStorage',{get(){if(blocked)throw new DOMException('denied','SecurityError');return storage}});
   await settleCsa(r);r.pageShow();await settleCsa(r);
   if(evidence==='official')assert.equal(r.tree.props.confirmation.requestCode,'CSA-A');
   else if(evidence==='ambiguous'){
    assert.equal(c03Recovery(r).storageError,true);
    assert.deepEqual([...c03Recovery(r).requestCodes],['CSA-A']);assert.equal(c03Recovery(r).onReplay,undefined);
   }else {assert.equal(r.tree.type.name,'AccountCsaPendingSyncError');assert.equal(r.tree.props.storageError,true);}
   assert.equal(r.tree.props.onConfirm,undefined);assert.equal(r.tree.props.onCreatePayment,undefined);
   const retry=r.tree.props.onRetrySync??c03Recovery(r).onRetry;
   assert.equal(typeof retry,'function');blocked=false;retry();await settleCsa(r);
   if(evidence==='official')assert.equal(r.tree.props.onRetrySync,undefined);
   else if(evidence==='ambiguous'){
    assert.equal(c02Stored(r).submitted.phase,'submitted');assert.equal(typeof c03Recovery(r).onReplay,'function');
   }else assert.ok(nodes(r.tree).some(node=>node.props?.packages));
   assert.equal(r.confirmInputs.length,evidence==='ambiguous'?1:0);
  }finally{blocked=false;r.dispose()}
 });
}

test('CSA Back to a package-only URL waits for catalog readiness before validating it',async()=>{
 const r=c01AuthReturn({realRecovery:true,search:c02Search(c02First),props:{initialPackageId:cPackage,initialPackagePage:3,initialSelection:c02First}});
 try{
  await settleCsa(r);r.catalog.status='loading';r.catalog.page=null;r.render();r.flush();
  r.popState(`?package=${cSecond}&page=3`);await settleCsa(r);
  r.catalog.status='ready';r.catalog.page={data:cPackages};await settleCsa(r);
  const view=nodes(r.tree).find(node=>node.props?.packages);
  assert.equal(view.props.selected.packageId,cSecond);assert.equal(view.props.canContinue,true);
  assert.equal(csaNavigation.parseCsaPurchaseQuery(r.window.location.search).selection.packageId,cSecond);
  assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});

test('CSA legacy link to a removed package shows invalid selection without selecting another package',async()=>{
 const missing='f0000000-0000-4000-8000-000000000000';
 const r=c01AuthReturn({realRecovery:true,search:`?package=${missing}&page=3`,props:{initialPackageId:missing,initialPackagePage:3}});
 try{
  await settleCsa(r);const view=nodes(r.tree).find(node=>node.props?.packages);
  assert.equal(view.props.selected,null);assert.equal(view.props.canContinue,false);
  assert.equal(view.props.notice.props.role,'alert');assert.equal(r.quoteInputs.length,0);
 }finally{r.dispose()}
});

test('CSA auth continuation with an address error offers Retry without consuming the marker',async()=>{
 const r=c01AuthReturn({realRecovery:true});
 let retries=0;r.context.ui.accountFetchState.address='error';
 r.context.refreshResource=async resource=>{assert.equal(resource,'address');retries++;r.context.ui.accountFetchState.address='ready'};
 try{
  await settleCsa(r);assert.equal(hasContinue(r),true);
  const view=nodes(r.tree).find(node=>node.props?.packages);
  assert.equal(view.props.notice.type,'DataState');view.props.notice.props.action.onClick();
  await settleCsa(r);assert.equal(retries,1);assert.equal(hasContinue(r),false);
  assert.equal(typeof r.tree.props.onRetryAddress,'function');assert.equal(r.quoteInputs.length,0);
 }finally{r.dispose()}
});

test('CSA voucher sign-in returns to the exact Choose selection while purchase Continue resumes Account',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
 Object.assign(r.auth,{status:'guest',session:null,lastConfirmedSubject:null});r.context.accountSessionKey='guest';
 try{
  await settleCsa(r);const before=nodes(r.tree).find(node=>node.props?.packages);
  const signIn=new URL(before.props.discounts.props.signInHref,'https://site.test');
  const returnsTo=href=>csaNavigation.parseCsaPurchaseQuery(new URL(href,'https://site.test').search);
  const voucherReturn=returnsTo(signIn.searchParams.get('returnTo'));
  assert.equal(voucherReturn.proceed,false);assert.equal(voucherReturn.selection.packageId,PACKAGE_A);
  before.props.onContinue();await settleCsa(r);
  const prompt=nodes(r.tree).find(node=>node.type==='SignInRequiredDialog');
  assert.equal(returnsTo(prompt.props.returnTo).proceed,true);
  assert.equal(r.quoteInputs.length,0);
 }finally{r.dispose()}
});

test('guest CSA visit retires only obsolete browser guest references without any private recovery calls',async()=>{
 const guestRecord=JSON.stringify({version:2,owner:{email:''},reference:{requestCode:'CSA-OLD',phone:'+84901234567'}});
 const key=pendingStorage.CSA_PENDING_STORAGE_KEY,memberKey=pendingStorage.csaPendingStorageKey(MEMBER_A);
 const memberRecord=JSON.stringify({version:7,owner:{subject:MEMBER_A},submitted:{requestCode:'CSA-KEPT',phase:'submitted'}});
 const r=csaRuntime(defaultCsaVoucher,new Map([[key,guestRecord],[memberKey,memberRecord]]),{realRecovery:true,sessionValues:new Map([[key,guestRecord]])});
 Object.assign(r.auth,{status:'guest',session:null,lastConfirmedSubject:null});r.context.accountSessionKey='guest';
 try{
  await settleCsa(r);
  assert.equal(r.localValues.get(key),undefined);assert.equal(r.sessionValues.get(key),undefined);
  assert.equal(r.localValues.get(memberKey),memberRecord);assert.deepEqual(r.recoveryCalls,[]);
 }finally{r.dispose()}
});

test('CSA sessionStorage getter failure cannot hide a known owner purchase or enable a new quote',async()=>{
 const terminal={...csaConfirmation,status:'approved'},r=continuedCsa({realRecovery:true});
 Object.defineProperty(r.window,'sessionStorage',{get(){throw new DOMException('denied','SecurityError')}});
 try{
  await settleCsa(r);assert.equal(r.tree.type,'DataState');assert.equal(r.tree.props.kind,'error');
  assert.equal(r.tree.props.onCreatePayment,undefined);
  r.recovery.upcoming=[{kind:'purchase_request',requestCode:'CSA-A'}];r.recovery.lookup=async()=>terminal;r.pageShow();await settleCsa(r);
  assert.equal(r.tree.props.confirmation.requestCode,'CSA-A');assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});

test('CSA address prerequisite returns dialog focus to the rendered Account edit control',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
 r.context.data.shippingAddress=null;
 try{
  await settleCsa(r);nodes(r.tree).find(node=>node.props?.packages).props.onContinue();await settleCsa(r);
  const dialog=nodes(r.rawTree).find(node=>node.type==='ShippingAddressRequiredDialog');
  assert.ok(dialog);assert.ok(r.tree.props.addressEditRef);
  assert.equal(dialog.props.returnRef,r.tree.props.addressEditRef);
  assert.equal(r.quoteInputs.length,0);
 }finally{r.dispose()}
});

for(const change of ['reference','operation']){
 test(`C06 captured ${change==='reference'?'confirmation':'replay'} rejects a same-code same-phase snapshot change`,async()=>{
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
  const key=pendingStorage.csaPendingStorageKey(MEMBER_A);
  try{
   const actions=await c01Payment(r);
   let invoke=actions.confirm,expectedCalls=0;
   if(change==='operation'){
    const flight=actions.confirm();r.confirmRequest.reject(Error('lost response'));await flight;await settleCsa(r);
    invoke=c03Recovery(r).onReplay;expectedCalls=1;
   }
   assert.equal(typeof invoke,'function');
   const original=c02Stored(r),next=change==='reference'
    ?{...original,reference:{requestCode:'CSA-HISTORY'}}
    :{...original,submitted:{...original.submitted,operationId:crypto.randomUUID()}};
   const replacement=JSON.stringify(next);r.localValues.set(key,replacement);
   await invoke();await settleCsa(r);
   assert.equal(r.confirmInputs.length,expectedCalls);
   assert.equal(r.quoteInputs.length,1);
   assert.equal(r.localValues.get(key),replacement);
   if(change==='operation')assert.equal(c03Recovery(r).onReplay,undefined);
  }finally{r.dispose()}
 });
}
for(const failure of ['getter','cleanup']){
 test(`C06 captured exposed confirmation cannot dispatch during ${failure} failure`,async()=>{
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
  const storage=r.window.localStorage,key=pendingStorage.csaPendingStorageKey(MEMBER_A),originalSet=storage.setItem;
  try{
   const actions=await c01Payment(r);
   if(failure==='getter'){
    Object.defineProperty(r.window,'localStorage',{configurable:true,get(){throw new DOMException('denied','SecurityError')}});
   }else{
    // A known terminal hint requires reconciliation persistence; the same quote remains exposed.
    r.localValues.set(key,JSON.stringify({...c02Stored(r),reference:{requestCode:'CSA-HISTORY'}}));
    r.recovery.lookup=async code=>code==='CSA-HISTORY'?{...csaConfirmation,requestCode:code,status:'approved'}:null;
    storage.setItem=()=>{throw Error('write denied')};
   }
   r.pageShow();await settleCsa(r);
   assert.equal(r.tree.props.onConfirm,undefined);
   assert.equal(typeof (r.tree.props.onRetrySync??c03Recovery(r).onRetry),'function');
   await actions.confirm();assert.equal(r.confirmInputs.length,0);
   assert.equal(c02Stored(r).submitted.phase,'exposed');assert.equal(r.quoteInputs.length,1);
  }finally{
   Object.defineProperty(r.window,'localStorage',{value:storage,writable:true,configurable:true});
   storage.setItem=originalSet;r.dispose();
  }
 });
}
test('C06 same operation post-reservation metadata conflict never dispatches or repairs the replacement',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true}),storage=r.window.localStorage;
 const key=pendingStorage.csaPendingStorageKey(MEMBER_A),original={...storage};
 let written=false,reads=0,replacement;
 try{
  const actions=await c01Payment(r);
  storage.setItem=(k,value)=>{original.setItem(k,value);if(JSON.parse(value).submitted?.phase==='submitted')written=true};
  storage.getItem=k=>{
   if(written&&k===key&&++reads===2){
    replacement=JSON.stringify({...c02Stored(r),reference:{requestCode:'CSA-HISTORY'}});
    original.setItem(key,replacement);
   }
   return original.getItem(k);
  };
  await actions.confirm();Object.assign(storage,original);await settleCsa(r);
  assert.ok(replacement);assert.equal(r.localValues.get(key),replacement);
  assert.equal(r.confirmInputs.length,0);assert.equal(c03Recovery(r).undispatched,false);
  assert.equal(c03Recovery(r).onReplay,undefined);
 }finally{Object.assign(storage,original);r.dispose()}
});
test('C06 captured create stops when latest authority is incomplete, even before another render',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
 try{
  await r.toTerms();await settleCsa(r);
  const create=r.tree.props.onCreatePayment;
  r.recovery.error=Error('overview offline');r.pageShow();create();
  await settleCsa(r);
  assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
  assert.equal(typeof r.tree.props.onRetry,'function');
 }finally{r.dispose()}
});
for(const change of ['navigation','binding','expiry','address']){
 test(`C06 confirmation rechecks ${change} after obtaining the owner lock`,async()=>{
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true}),hold=deferred();
  const locks=r.window.navigator.locks,original=locks.request;
  const quote={...memberQuote};
  try{
   const actions=await c01Payment(r,quote),raw=r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A));
   let first=true;
   locks.request=(name,options,work)=>{
    const wait=first;first=false;
    return original(name,options,async lock=>{if(wait)await hold.promise;return work(lock)});
   };
   r.confirmRequest.resolve(csaConfirmation);
   const flight=actions.confirm();
   if(change==='navigation')r.popState(`?package=${PACKAGE_B}&page=1`);
   if(change==='binding')r.auth.session={subject:MEMBER_A,binding:'new-binding'};
   if(change==='expiry')quote.expiresAt='2000-01-01';
   if(change==='address')r.context.data.shippingAddress={...shippingAddress,shippingAddressVersion:'b'.repeat(64)};
   r.render();r.flush();hold.resolve();await flight;await settleCsa(r);
   assert.equal(r.confirmInputs.length,0);assert.equal(r.quoteInputs.length,1);
   assert.equal(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A)),raw);
  }finally{hold.resolve();locks.request=original;r.dispose()}
 });
}
test('C06 complete authority allows exactly one initial dispatch and an explicit replay of that operation',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
 try{
  const {confirm}=await c01Payment(r),flight=confirm();await confirm();
  const reserved=c02Stored(r);
  assert.deepEqual(r.confirmInputs.map(args=>Array.from(args)),[['A']]);
  r.confirmRequest.reject(Error('lost response'));await flight;await settleCsa(r);
  const replay=c03Recovery(r).onReplay;assert.equal(typeof replay,'function');
  replay();replay();await settleCsa(r);
  assert.deepEqual(r.confirmInputs.map(args=>Array.from(args)),[['A'],['A']]);
  assert.deepEqual(c02Stored(r),reserved);assert.equal(r.quoteInputs.length,1);
 }finally{r.dispose()}
});
for(const retirement of ['loading','error','ready address','Core contact','BFCache','owner','official']){
 test(`C06 CSA prerequisite retires on ${retirement} and cannot navigate from its old edit callback`,async()=>{
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
  const dialog=()=>nodes(r.rawTree).find(node=>node.type==='ShippingAddressRequiredDialog');
  r.context.data.shippingAddress=null;
  try{
   await settleCsa(r);nodes(r.tree).find(node=>node.props?.packages).props.onContinue();await settleCsa(r);
   const old=dialog();assert.ok(old);assert.equal(old.props.returnRef,r.tree.props.addressEditRef);
   if(retirement==='loading'||retirement==='error')r.context.ui.accountFetchState.address=retirement;
   if(retirement==='ready address')r.context.data.shippingAddress=shippingAddress;
   if(retirement==='Core contact')r.context.data.profile={...r.context.data.profile,phone:''};
   if(retirement==='BFCache')r.pageShow();
   if(retirement==='owner'){
    r.auth.session={subject:MEMBER_B};r.auth.lastConfirmedSubject=MEMBER_B;r.context.accountSessionKey=MEMBER_B;
   }
   if(retirement==='official'){
    r.recovery.upcoming=[{kind:'purchase_request',requestCode:'CSA-A'}];r.recovery.lookup=async()=>csaConfirmation;r.pageShow();
   }
   await settleCsa(r);assert.equal(dialog(),undefined);old.props.onEditAddress();await settleCsa(r);
   assert.deepEqual(r.navigations,[]);assert.equal(r.sessionValues.size,0);
   assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
   if(retirement==='loading'||retirement==='error'){
    r.context.ui.accountFetchState.address='ready';await settleCsa(r);assert.equal(dialog(),undefined);
    r.tree.props.onEditAddress();await settleCsa(r);assert.ok(dialog());
    dialog().props.onClose();await settleCsa(r);assert.equal(dialog(),undefined);
    old.props.onEditAddress();assert.deepEqual(r.navigations,[]);
   }
  }finally{r.dispose()}
 });
}

for(const problem of ['invalid JSON','invalid phase','unknown version']){
 test(`C06 ${problem} cannot unlock a quote and does not hide an official open purchase`,async()=>{
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
  const key=pendingStorage.csaPendingStorageKey(MEMBER_A);
  const raw=problem==='invalid JSON'?'{':JSON.stringify({version:problem==='unknown version'?99:7,
   owner:{subject:MEMBER_A},submitted:{requestCode:'CSA-OLD',phase:problem==='invalid phase'?['submitted']:'submitted'}});
  try{
   await r.toTerms();await settleCsa(r);
   const oldCreate=r.tree.props.onCreatePayment;
   r.localValues.set(key,raw);oldCreate();await settleCsa(r);
   assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
   assert.equal(r.localValues.get(key),raw);
   r.recovery.upcoming=[{kind:'purchase_request',requestCode:'CSA-A'}];
   r.recovery.lookup=async code=>code==='CSA-A'?csaConfirmation:null;
   r.pageShow();await settleCsa(r);
   assert.equal(r.tree.props.confirmation.requestCode,'CSA-A');
   assert.equal(typeof r.tree.props.onRetrySync,'function');
   assert.equal(r.tree.props.onDismiss,undefined);assert.equal(c03Recovery(r).onReplay,undefined);
   assert.equal(r.localValues.get(key),raw);
  }finally{r.dispose()}
 });
}

test('C06 automatic member retirement preserves an existing Store continuation',async()=>{
 const saved=continuationModel.saveCheckoutContinuation(cStorage(new Map()),{
  owner:cOwner,returnTo:'/store/checkout/en',draft:{kind:'store',mode:'cart',buyAgainSessionId:null,
   deliveryDate:'',quota:{}}
 },cIntent);
 const raw=JSON.stringify(saved),sessionValues=new Map([[f06StorageKey,raw]]);
 const r=f06Csa({sessionValues});
 try{
  await settleCsa(r);const entry=f06Expire(r);
  assert.equal(entry.returnTo,'/csa/purchase/en');assert.equal(sessionValues.get(f06StorageKey),raw);
  f06NoPayment(r);
 }finally{r.dispose()}
});

test('C06 keeps an open result discovered during preparation even if another exact read and the next overview fail',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
 const key=pendingStorage.csaPendingStorageKey(MEMBER_A);
 const raw=JSON.stringify({version:7,owner:{subject:MEMBER_A},reference:{requestCode:'CSA-HISTORY'}});
 let reads=0;
 try{
  await c01Payment(r,memberQuote,()=>{
   r.localValues.set(key,raw);
   r.recovery.overview=async()=>{
    if(++reads>1)throw Error('overview offline');
    return {active:null,upcoming:[{kind:'purchase_request',requestCode:'CSA-OPEN'}]};
   };
   r.recovery.lookup=async code=>{
    if(code==='CSA-HISTORY')throw Error('history offline');
    return code==='CSA-OPEN'?{...csaConfirmation,requestCode:code}:null;
   };
  });
  assert.equal(r.tree.props.confirmation.requestCode,'CSA-OPEN');
  assert.equal(typeof r.tree.props.onRetrySync,'function');
  assert.equal(r.tree.props.onDismiss,undefined);
  assert.equal(r.confirmInputs.length,0);assert.equal(r.quoteInputs.length,1);
  assert.equal(r.localValues.get(key),raw);
  assert.deepEqual(r.recoveryCalls.slice(-3),['overview','CSA-HISTORY','CSA-OPEN']);
  const before=r.recoveryCalls.length;
  r.tree.props.onRetrySync();await settleCsa(r);
  assert.deepEqual(r.recoveryCalls.slice(before),['overview','CSA-HISTORY','CSA-OPEN']);
  assert.equal(r.tree.props.confirmation.requestCode,'CSA-OPEN');
  assert.equal(r.tree.props.onDismiss,undefined);
  assert.equal(r.localValues.get(key),raw);
  assert.equal(r.confirmInputs.length,0);assert.equal(r.quoteInputs.length,1);
  r.recovery.overview=async()=>({active:null,upcoming:[]});
  r.recovery.lookup=async code=>({...csaConfirmation,requestCode:code,status:code==='CSA-OPEN'?'expired':'approved'});
  const recovered=r.recoveryCalls.length;
  r.tree.props.onRetrySync();await settleCsa(r);
  assert.deepEqual(r.recoveryCalls.slice(recovered),['overview','CSA-HISTORY','CSA-OPEN']);
  assert.equal(r.tree.props.confirmation.requestCode,'CSA-OPEN');
  assert.equal(r.tree.props.confirmation.status,'expired');
  assert.equal(r.tree.props.onRetrySync,undefined);assert.equal(typeof r.tree.props.onDismiss,'function');
  assert.equal(JSON.parse(r.localValues.get(key)).reference.requestCode,'CSA-OPEN');
  assert.equal(r.confirmInputs.length,0);assert.equal(r.quoteInputs.length,1);
 }finally{r.dispose()}
});

const r01Code='CSA-OFFICIAL';
const r01History='CSA-HISTORY';
const r01Key=pendingStorage.csaPendingStorageKey(MEMBER_A);
const r01Overview={active:null,upcoming:[{kind:'purchase_request',requestCode:r01Code}]};
const r01EmptyOverview={active:null,upcoming:[]};
const r01Value=(requestCode,status)=>({...csaConfirmation,requestCode,status});
function r01Runtime({submitted,pageSession,confirmationFetch}={}){
 const raw=JSON.stringify({version:7,owner:{subject:MEMBER_A},reference:{requestCode:r01History},...(submitted?{submitted}:{})});
 const r=csaRuntime(defaultCsaVoucher,new Map([[r01Key,raw]]),{realRecovery:true,pageSession,verifiedBinding:pageSession?.binding,confirmationFetch,recovery:{
  upcoming:r01Overview.upcoming,lookup:async code=>{
   if(code===r01History)throw Error('history offline');
   return code===r01Code?r01Value(code,'pending'):null;
  },
 }});
 r.context.ui.accountFetchState.csa='error';
 return {r,raw};
}
async function r01Retry(r,expected=['overview',r01History,r01Code]){
 const before=r.recoveryCalls.length;
 assert.equal(typeof r.tree.props.onRetrySync,'function');
 r.tree.props.onRetrySync();await settleCsa(r);
 assert.deepEqual(r.recoveryCalls.slice(before),expected);
}
function r01Blocked(r,raw,status='pending'){
 assert.equal(r.tree.props.confirmation.requestCode,r01Code);
 assert.equal(r.tree.props.confirmation.status,status);
 assert.equal(typeof r.tree.props.onRetrySync,'function');
 assert.equal(r.tree.props.onDismiss,undefined);assert.equal(r.tree.props.onCreatePayment,undefined);
 assert.equal(c03Recovery(r).onReplay,undefined);
 assert.equal(r.localValues.get(r01Key),raw);
 assert.deepEqual(r.quoteInputs,[]);assert.deepEqual(r.confirmInputs,[]);
}

test('C06 R01 repeated recovery keeps a verified open request through independent overview and exact failures',async()=>{
 const http=[];
 const {r,raw}=r01Runtime({confirmationFetch:async(path,init)=>{
  http.push([path,init.method??'GET']);
  return Response.json({errors:[{code:'csa_purchase_request_not_found'}]},{status:404});
 }});
 try{
  await settleCsa(r);
  assert.deepEqual(r.recoveryCalls,['overview',r01Code,r01History]);r01Blocked(r,raw);
  r.recovery.error=Error('overview offline');
  r.recovery.lookup=async code=>r01Value(code,code===r01Code?'payment_confirmed':'expired');
  await r01Retry(r);r01Blocked(r,raw,'payment_confirmed');
  r.recovery.error=null;r.recovery.upcoming=[];
  r.recovery.lookup=async code=>{if(code===r01Code)throw Error('official offline');return r01Value(code,'expired')};
  await r01Retry(r);r01Blocked(r,raw,'payment_confirmed');
  await r01Retry(r);r01Blocked(r,raw,'payment_confirmed');
  r.recovery.upcoming=[{kind:'purchase_request',requestCode:r01Code.toLowerCase()}];
  await r01Retry(r,['overview',r01Code,r01History]);r01Blocked(r,raw,'payment_confirmed');
  r.recovery.upcoming=[];r.recovery.lookup=async code=>code===r01Code?r.lookupOwned(code):r01Value(code,'expired');
  await r01Retry(r);r01Blocked(r,raw,'payment_confirmed');
  assert.deepEqual(http,[[`/api/account/csa-purchase-requests/${r01Code}`,'GET']]);
 }finally{r.dispose()}
});

test('C06 R01 a fresh open purchase wins over the terminal outcome of the previously verified request',async()=>{
 const {r,raw}=r01Runtime(),open='CSA-NEW-OPEN';
 try{
  await settleCsa(r);r01Blocked(r,raw);
  r.recovery.upcoming=[{kind:'purchase_request',requestCode:open}];
  r.recovery.lookup=async code=>r01Value(code,code===open?'pending':'expired');
  await r01Retry(r,['overview',open,r01History,r01Code]);
  assert.equal(r.tree.props.confirmation.requestCode,open);
  assert.equal(r.tree.props.onRetrySync,undefined);assert.equal(r.tree.props.onDismiss,undefined);
  assert.equal(JSON.parse(r.localValues.get(r01Key)).reference.requestCode,open);
  assert.deepEqual(r.quoteInputs,[]);assert.deepEqual(r.confirmInputs,[]);
 }finally{r.dispose()}
});

for(const status of ['approved','rejected','expired']){
 test(`C06 R01 an exact ${status} outcome outside overview replaces the stale open result and historical hint`,async()=>{
  const {r,raw}=r01Runtime();
  try{
   await settleCsa(r);r01Blocked(r,raw);
   r.recovery.upcoming=[];
   r.recovery.lookup=async code=>{if(code===r01History)throw Error('history offline');return r01Value(code,status)};
   await r01Retry(r);r01Blocked(r,raw,status);
   r.recovery.lookup=async code=>r01Value(code,code===r01Code?status:'approved');
   await r01Retry(r);
   const persisted=r.localValues.get(r01Key);
   assert.equal(JSON.parse(persisted).reference.requestCode,r01Code);
   assert.equal(r.tree.props.confirmation.status,status);
   assert.equal(r.tree.props.onRetrySync,undefined);
   assert.equal(r.tree.props.onCreatePayment,undefined);assert.equal(c03Recovery(r).onReplay,undefined);
   assert.deepEqual(r.quoteInputs,[]);assert.deepEqual(r.confirmInputs,[]);
   if(status!=='approved')return;

   const dismiss=r.tree.props.onDismiss;
   assert.equal(typeof dismiss,'function');
   r.recovery.error=Error('overview offline');
   const failed=r.recoveryCalls.length;
   dismiss();await settleCsa(r);
   assert.deepEqual(r.recoveryCalls.slice(failed),['overview',r01Code,'overview',r01Code]);
   r01Blocked(r,persisted,status);

   r.recovery.error=null;
   await r01Retry(r,['overview',r01Code]);
   const before=r.recoveryCalls.length;
   r.tree.props.onDismiss();await settleCsa(r);
   assert.deepEqual(r.recoveryCalls.slice(before),['overview',r01Code,'overview']);
   const retired=r.localValues.get(r01Key);
   assert.deepEqual(JSON.parse(retired),{version:7,owner:{subject:MEMBER_A}});
   let next=r.recoveryCalls.length;
   r.recovery.upcoming=r01Overview.upcoming;r.pageShow();await settleCsa(r);
   assert.deepEqual(r.recoveryCalls.slice(next),['overview',r01Code]);
   assert.equal(r.localValues.get(r01Key),retired);
   assert.equal(r.tree.props.confirmation,undefined);
   r.recovery.upcoming=[];next=r.recoveryCalls.length;
   r.pageShow();await settleCsa(r);
   assert.deepEqual(r.recoveryCalls.slice(next),['overview']);
   const choose=nodes(r.tree).find(node=>node.props?.packages);assert.ok(choose);
   choose.props.onContinue();await settleCsa(r);r.tree.props.onContinue();await settleCsa(r);
   r.tree.props.onCreatePayment();
   assert.equal(r.quoteInputs.length,1);assert.deepEqual(r.confirmInputs,[]);
  }finally{r.dispose()}
 });
}

for(const failure of ['write','readback']){
 test(`C06 R01 ${failure} failure keeps the current outcome read-only and retries its exact code`,async()=>{
  const {r,raw}=r01Runtime();
  try{
   await settleCsa(r);r01Blocked(r,raw);
   const storage=r.window.localStorage,original=storage.setItem;
   storage.setItem=(key,value)=>{
    if(key!==r01Key)return original(key,value);
    if(failure==='write')throw Error('write denied');
    // A write that returns without persisting fails the existing readback check.
   };
   r.recovery.upcoming=[];r.recovery.lookup=async code=>r01Value(code,code===r01Code?'approved':'expired');
   await r01Retry(r);r01Blocked(r,raw,'approved');
   storage.setItem=original;
   await r01Retry(r);
   assert.equal(r.tree.props.confirmation.status,'approved');
   assert.equal(r.tree.props.onRetrySync,undefined);assert.equal(typeof r.tree.props.onDismiss,'function');
   assert.equal(JSON.parse(r.localValues.get(r01Key)).reference.requestCode,r01Code);
  }finally{r.dispose()}
 });
}

test('C06 R01 durable unresolved evidence survives persistence of a newer official outcome',async()=>{
 const submitted={requestCode:'CSA-UNRESOLVED',phase:'submitted',operationId:cIntent};
 const {r,raw}=r01Runtime({submitted});
 try{
  await settleCsa(r);r01Blocked(r,raw);
  r.recovery.upcoming=[];
  r.recovery.lookup=async code=>code===submitted.requestCode?null:r01Value(code,code===r01Code?'payment_confirmed':'expired');
  await r01Retry(r,['overview',submitted.requestCode,r01History,r01Code]);
  assert.equal(r.tree.props.confirmation.requestCode,r01Code);
  assert.deepEqual([...c03Recovery(r).requestCodes],[submitted.requestCode]);
  assert.equal(r.tree.props.onDismiss,undefined);assert.equal(c03Recovery(r).onReplay,undefined);
  assert.deepEqual(JSON.parse(r.localValues.get(r01Key)),{version:7,owner:{subject:MEMBER_A},reference:{requestCode:r01Code},submitted});
  assert.deepEqual(r.quoteInputs,[]);assert.deepEqual(r.confirmInputs,[]);
 }finally{r.dispose()}
});

for(const replacement of ['owner','binding']){
 test(`C06 R01 ${replacement} replacement retires last-known private recovery evidence`,async()=>{
  const pageSession={binding:'member-family'};
  const {r,raw}=r01Runtime({pageSession});
  try{
   await settleCsa(r);r01Blocked(r,raw);
   const reply=deferred();
   r.recovery.upcoming=r01Overview.upcoming;
   r.recovery.lookup=async code=>code===r01Code?reply.promise:r01Value(code,'expired');
   r.tree.props.onRetrySync();await settleCsa(r);
   assert.deepEqual(r.recoveryCalls.slice(-2),['overview',r01Code]);
   const before=r.recoveryCalls.length;
   const owner=replacement==='owner'?MEMBER_B:MEMBER_A;
   pageSession.binding='replacement-family';r.context.accountSessionKey=owner;
   Object.assign(r.auth,{session:{subject:owner,binding:pageSession.binding},lastConfirmedSubject:owner});
   r.recovery.overview=async()=>r01EmptyOverview;
   r.render();assert.equal(r.tree.props.confirmation,undefined);
   reply.resolve(r01Value(r01Code,'approved'));await settleCsa(r);
   assert.deepEqual(r.recoveryCalls.slice(before),replacement==='owner'?['overview']:['overview',r01History]);
   assert.notEqual(r.tree.props.confirmation?.requestCode,r01Code);
   assert.deepEqual(r.quoteInputs,[]);assert.deepEqual(r.confirmInputs,[]);
  }finally{r.dispose()}
 });
}
