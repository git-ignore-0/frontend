import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";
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
  if(name==="./store-limits"||name==="../store/store-limits.ts")return module("src/store/store-limits.ts");
  return stub(name);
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
 const window={addEventListener(name,listener){if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name).add(listener)},removeEventListener(name,listener){listeners.get(name)?.delete(listener)},location:{pathname:`/csa/purchase/${options.locale??"vi"}`,search:options.search??"",assign:href=>navigations.push(href),reload:()=>navigations.push("reload")},history:{state:null,replaceState(_state,_unused,href){const url=new URL(href,"https://site.test");window.location.pathname=url.pathname;window.location.search=url.search;}},localStorage:storage(localValues),sessionStorage:storage(sessionValues)};
 let cursor=0,states=[],deps=[],layoutEffects=[],effects=[],layoutCleanups=[],cleanups=[],tree,rawTree,mountedKey=null;
 const owner=options.subject??MEMBER_A;
 const quoteRequest=deferred(),nextQuoteRequest=deferred(),confirmRequest=deferred(),auth={status:"authenticated",session:{subject:owner},lastConfirmedSubject:owner};
 const context={accountSessionKey:owner,ui:{locale:options.locale??"vi",accountFetchState:{address:"ready",csa:"ready"}},data:{csa:{active:null,upcoming:[]},profile:{name:"A",phone:"0911111111",email:"a@example.test"},shippingAddress},refreshResource(){}};
 const pending={ready:true,reconciled:true,unresolved:false,submittedRequestCodes:[],error:false,value:options.pendingValue??null,readId:{},retry(){pendingRetries++;}};
 const recoveryCalls=[],recovery={upcoming:[],lookup:async()=>null,...options.recovery};
 const packages=options.packages??[{id:PACKAGE_A},{id:PACKAGE_B}],retryPackages=()=>{packageRefreshes++};
 const catalog={status:"ready",retry:retryPackages,page:{data:packages}};
 const queueEffect=(queue,fn,next)=>{const i=cursor++;if(!deps[i]||next.some((v,j)=>v!==deps[i][j])){deps[i]=next;queue.push({i,fn})}};
 const react={
  useState(initial){const i=cursor++,slots=states;if(!(i in slots))slots[i]=typeof initial==="function"?initial():initial;return [slots[i],value=>{slots[i]=typeof value==="function"?value(slots[i]):value}]},
  useRef(initial){const i=cursor++;return states[i]??={current:initial}},
  useLayoutEffect(fn,next){queueEffect(layoutEffects,fn,next)},
  useEffect(fn,next){queueEffect(effects,fn,next)},
  useCallback(fn){cursor++;return fn},useSyncExternalStore(_subscribe,get){cursor++;return get()},
 };
 const doc={version:"v1",hash:"h",content:{sections:[]}},selection={packageId:PACKAGE_A,priceOptionId:OPTION_A,paymentPlanId:null};
 const useRealPending=options.realRecovery?module("src/screens/account-csa/useCsaPendingPurchase.ts",name=>{
  if(name==="react")return react;
  if(name==="@/auth/AuthProvider")return {useAuth:()=>auth};
  if(name==="@/state/NFVContext")return {useNFV:()=>context};
  if(name==="./csa-pending-storage")return pendingStorage;
  if(name==="@/account/csa-service")return {
   async getCsaOverview(){recoveryCalls.push("overview");if(recovery.error)throw recovery.error;return {active:null,upcoming:recovery.upcoming}},
   async getOwnedCsaPurchaseStatus(code){recoveryCalls.push(code);return recovery.lookup(code)},
  };
  throw Error(`Unexpected recovery import ${name}`);
 },{window}).useCsaPendingPurchase:null;
 const exports=module("src/screens/account-csa/AccountCsaPackageSelection.tsx",name=>{
  if(name==="react")return react;
  if(name==="react/jsx-runtime")return jsx;
  if(name==="@/auth/AuthProvider")return {useAuth:()=>auth};
  if(name==="@/auth/public-session-context")return {capturePageSession:()=>options.pageSession??null,GUEST_SESSION_BINDING:"guest"};
  if(name==="@/state/NFVContext")return {useNFV:()=>context};
  if(name==="@/components/UI")return {DataState:"DataState",Button:"Button",Section:"Section"};
  if(name==="@/lib/voucher-copy")return {VOUCHER_COPY:{vi:{changed:"changed"},en:{changed:"changed"}},couponErrorMessage:code=>code};
  if(name==="@/lib/csa-navigation")return csaNavigation;
  if(name==="@/auth/site-auth")return module("src/auth/site-auth.ts",undefined,{URLSearchParams});
  if(name==="@/data/account-copy")return {copyText:(_locale,key)=>key};
  if(name==="@/screens/csa/useCsaPackages")return {useCsaPackages:()=>catalog};
  if(name==="@/components/auth/SignInRequiredDialog")return {SignInRequiredDialog:"SignInRequiredDialog"};
  if(name==="@/components/account/ShippingAddressRequiredDialog")return {ShippingAddressRequiredDialog:"ShippingAddressRequiredDialog"};
  if(name==="./useCsaPendingPurchase")return {useCsaPendingPurchase:useRealPending??(subject=>!subject?{ready:true,error:false,value:null,retry:pending.retry}:auth.status!=="authenticated"||auth.session?.subject!==subject||context.accountSessionKey!==subject?{ready:false,error:false,value:null,retry:pending.retry}:subject===owner?pending:{ready:true,reconciled:true,error:false,value:null,retry:pending.retry})};
  if(name==="./useCsaVoucher")return {useCsaVoucher:()=>voucher};
  if(name==="./useCsaTerms")return {useCsaTerms:(_locale,enabled)=>{termsEnabled.push(enabled);return {document:doc,status:"ready"}}};
  if(name==="./csa-terms-model")return {csaTermsAcceptanceKey:()=>"terms"};
  if(name==="./csa-account-review")return csaAccountReview;
  if(name==="./csa-pending-storage")return pendingStorage;
  if(name==="./csa-selection-model")return options.selectionModel??{csaSelectionSummary:(_packages,selected)=>selected,createCsaSelection:()=>selection,changeCsaPackage:(_packages,current,packageId)=>({...current,packageId})};
  if(name==="@/account/csa-service")return {AccountApiError:class extends Error{},createCsaPaymentQuote:input=>{quoteInputs.push(input);return (quoteInputs.length===1?quoteRequest:nextQuoteRequest).promise;},confirmCsaTransfer:(...input)=>{confirmInputs.push(input);return confirmRequest.promise}};
  return {};
 },{window,queueMicrotask,URL,URLSearchParams,crypto,document:{activeElement:null},HTMLElement:class HTMLElement{}});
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
 return {auth,context,window,pending,recovery,recoveryCalls,catalog,sessionValues,navigations,quoteInputs,confirmInputs,quoteRequest,nextQuoteRequest,confirmRequest,termsEnabled,localValues,get tree(){return tree},get rawTree(){return rawTree},get pendingRetries(){return pendingRetries},get packageRefreshes(){return packageRefreshes},popState(search){window.location.search=search;for(const listener of [...(listeners.get('popstate')??[])])listener({})},pageShow(persisted=true){for(const listener of [...(listeners.get('pageshow')??[])])listener({persisted})},selectionElement,render,flush,dispose,async toTerms(){render();flush();nodes(tree).find(n=>n.props?.onContinue)?.props.onContinue();render();tree.props.onContinue();render()}};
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
 assert.deepEqual(dispatched,{version:5,owner:{subject:MEMBER_A},submitted:{requestCode:"CSA-A"}});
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
 assert.deepEqual(stored,{version:5,owner:{subject:MEMBER_A},submitted:{requestCode:"CSA-A"}});
 const reloaded=csaRuntime(undefined,r.localValues,{pendingValue:csaConfirmation});
 reloaded.context.data.profile={...reloaded.context.data.profile,email:"added@example.test"};
 reloaded.context.data.shippingAddress={...shippingAddress,phone:"+84933333333"};
 reloaded.render();reloaded.flush();await tick();
 assert.equal(reloaded.render().props.confirmation.requestCode,"CSA-A");
 reloaded.dispose();
 const other=csaRuntime(undefined,r.localValues);
 other.auth.session={subject:MEMBER_B};
 other.context.accountSessionKey=MEMBER_B;
 other.context.data.shippingAddress={...shippingAddress,phone:confirmedRecipientPhone};
 other.render();other.flush();
 assert.equal(other.render().props.confirmation,undefined);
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
 assert.deepEqual(JSON.parse(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A))),{version:5,owner:{subject:MEMBER_A},submitted:{requestCode:"CSA-A"}});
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
 assert.equal(r.render().props.address.phone,"+84933333333");
 assert.equal(r.quoteInputs.length,1);
 r.tree.props.onContinue();r.render().props.onCreatePayment();
 r.nextQuoteRequest.resolve({...memberQuote,quoteToken:"new-quote",shippingAddressUpdatedAt:r.context.data.shippingAddress.updatedAt,shippingAddressVersion:r.context.data.shippingAddress.shippingAddressVersion});await tick();
 assert.equal(r.quoteInputs.length,2);
 assert.equal(r.render().props.quote.quoteToken,"new-quote");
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
  const buyer=csaRuntime(undefined,localValues,{subject,pendingValue:{...csaConfirmation,requestCode}});
  buyer.render();buyer.flush();await tick();
  assert.equal(buyer.render().props.confirmation.requestCode,requestCode);
  assert.deepEqual(JSON.parse(localValues.get(pendingStorage.csaPendingStorageKey(subject))),{version:5,owner:{subject},submitted:{requestCode}});
  buyer.dispose();
 }
});

test("catalog merge preserves cart price/stock while verified refresh is allowed to replace it",()=>{
 const {mergeStoreProductSnapshots}=module("src/store/store-product-snapshots.ts");
 const fresh={id:"p",retail_price_vnd:50000,available_quantity:2},old={...fresh,retail_price_vnd:40000,available_quantity:8};
 assert.equal(mergeStoreProductSnapshots({p:fresh},[old],{p:1}).p,fresh);
 assert.equal(mergeStoreProductSnapshots({p:fresh},[old],{p:1},"verified").p,old);
 assert.equal(mergeStoreProductSnapshots({p:fresh},[old],{}).p,old);
 assert.match(read("src/state/NFVContext.tsx"),/mergeStoreProductSnapshots\(state.storeProducts,products,ui.cart,source\)/);
 assert.match(read("src/screens/Checkout.tsx"),/cacheStoreProducts\([\s\S]*?,"verified"\)/);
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
function continuedCsa({voucher='',selection={packageId:cPackage,priceOptionId:cOption,paymentPlanId:cPlan},subject=cOwner,localValues=new Map(),locale='vi',pendingValue,realRecovery=false,recovery}={}){
 const sessionValues=new Map(),saved=continuationModel.saveCheckoutContinuation(cStorage(sessionValues),{owner:cOwner,returnTo:`/csa/purchase/${locale}?package=${cPackage}&page=3`,draft:{kind:'csa',selection,voucher,stage:'account'}},cIntent);
 const voucherState={...defaultCsaVoucher,change(code){voucherState.code=code;voucherState.ready=!code.trim()},clear(){voucherState.code='';voucherState.ready=true},async apply(){voucherState.ready=true}};
 const r=csaRuntime(voucherState,localValues,{subject,locale,pendingValue,realRecovery,recovery,sessionValues,search:new URL(continuationModel.checkoutResumeHref(saved),'https://site.test').search,props:{initialPackageId:cPackage,initialPackagePage:3},packages:cPackages,selectionModel:continuationSelectionModel});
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

test('CSA expired session keeps the validated continuation URL and does not become a guest purchase',async()=>{
 const r=continuedCsa();
 try{
  await settleCsa(r);Object.assign(r.auth,{status:'expired',session:null,lastConfirmedSubject:null});
  const tree=r.render();assert.equal(tree.type,'AuthEntry');assert.equal(tree.props.expired,true);
  const target=new URL(tree.props.returnTo,'https://site.test');assert.equal(target.pathname,'/csa/purchase/vi');assert.equal(target.searchParams.get('resume'),cIntent);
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
 const r=continuedCsa();r.context.data.shippingAddress={...shippingAddress,phone:''};
 try{
  await settleCsa(r);r.tree.props.onEditProfile();
  const authUrl=new URL(r.navigations.at(-1),'https://site.test');assert.equal(authUrl.pathname,'/api/auth/account');
  const target=new URL(authUrl.searchParams.get('returnTo'),'https://site.test');assert.equal(target.searchParams.get('package'),cPackage);assert.equal(target.searchParams.get('page'),'3');assert.ok(target.searchParams.get('resume'));
  const before=r.navigations.length;r.window.sessionStorage.setItem=()=>{throw Error('blocked storage')};
  r.tree.props.onEditAddress();r.render();nodes(r.rawTree).find(node=>node.type==='ShippingAddressRequiredDialog').props.onEditAddress();r.render();assert.equal(r.navigations.length,before);assert.match(r.tree.props.error,/Không thể giữ các lựa chọn/);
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
   assert.equal(payment.render().type,'AuthEntry');assert.equal(payment.localValues.size,0);
  }finally{payment.dispose()}
 }
});

test('CSA BFCache return and second address edit keep the latest intent and changed selection',async()=>{
 const r=continuedCsa();
 try{
  await settleCsa(r);r.tree.props.onEditAddress();r.render();nodes(r.rawTree).find(node=>node.type==='ShippingAddressRequiredDialog').props.onEditAddress();
  const first=continuationModel.readCheckoutContinuation(cStorage(r.sessionValues),cOwner);
  assert.notEqual(first.id,cIntent);assert.equal(new URL(r.navigations.at(-1),'https://site.test').searchParams.get('checkout'),first.id);
  r.render();r.flush();r.pageShow();await settleCsa(r);
  assert.equal(typeof r.tree.props.onRetryAddress,'function');assert.equal(r.packageRefreshes,1);
  r.tree.props.onBack();r.render();nodes(r.tree).find(node=>node.props?.packages).props.onSelectPackage(cSecond);
  await settleCsa(r);nodes(r.tree).find(node=>node.props?.packages).props.onContinue();r.render();r.tree.props.onEditAddress();r.render();nodes(r.rawTree).find(node=>node.type==='ShippingAddressRequiredDialog').props.onEditAddress();
  const second=continuationModel.readCheckoutContinuation(cStorage(r.sessionValues),cOwner);
  assert.notEqual(second.id,first.id);assert.equal(second.draft.selection.packageId,cSecond);
  assert.equal(second.draft.selection.priceOptionId,cSecondOption);assert.equal(second.draft.selection.paymentPlanId,cSecondPlan);
  r.render();r.flush();r.pageShow();await settleCsa(r);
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
 const r=continuedCsa({realRecovery:true,recovery:{lookup:async code=>({...csaConfirmation,requestCode:code,status:'approved'})}}),key=continuationModel.CHECKOUT_CONTINUATION_KEY;
 try{
  await settleCsa(r);r.tree.props.onContinue();r.render();r.tree.props.onCreatePayment();
  r.quoteRequest.resolve(memberQuote);await tick();const confirming=r.render().props.onConfirm();
  continuationModel.saveCheckoutContinuation(cStorage(r.sessionValues),{owner:r.saved.owner,returnTo:r.saved.returnTo,draft:{...r.saved.draft,voucher:'NEW'}},cOther);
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
 const r=csaRuntime();r.auth.session.binding=cIntent;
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
  const replay=nodes(r.tree).find(node=>node.type==='Button'&&node.props.children==='csa.confirmTransfer');assert.ok(replay);
  await replay.props.onClick();await settleCsa(r);
  assert.deepEqual(r.confirmInputs.map(args=>Array.from(args)),[['A'],['A']]);assert.equal(r.quoteInputs.length,1);
 }finally{r.dispose()}
});
test('expired quote checks official recovery before permitting a fresh attempt',async()=>{
 const r=csaRuntime();
 try{
  await r.toTerms();r.tree.props.onCreatePayment();r.quoteRequest.resolve({...memberQuote,expiresAt:'2000-01-01'});await tick();r.render();
  await r.tree.props.onConfirm();assert.equal(r.confirmInputs.length,0);assert.equal(r.pendingRetries,1);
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
  r.pending.ready=false;r.pending.error=true;r.render();assert.equal(typeof r.tree.props.onRetry,'function');assert.equal(r.tree.props.onDismiss,undefined);assert.equal(r.quoteInputs.length,1);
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

test('expired member reauthentication keeps exact choices and explicitly returns to account review',()=>{
 const selection={packageId:cPackage,priceOptionId:cOption,paymentPlanId:cPlan};
 const r=csaRuntime(defaultCsaVoucher,new Map(),{props:{initialPackageId:cPackage,initialPackagePage:3,initialSelection:selection},search:new URL(csaNavigation.csaPurchaseHref('vi',cPackage,3,selection),'https://site.test').search});
 try{
  Object.assign(r.auth,{status:'expired',session:null,lastConfirmedSubject:null});const entry=r.render();
  assert.equal(entry.type,'AuthEntry');assert.equal(entry.props.expired,true);
  const context=csaNavigation.parseCsaPurchaseQuery(new URL(entry.props.returnTo,'https://site.test').search);
  assert.equal(context.proceed,true);assert.deepEqual(JSON.parse(JSON.stringify(context.selection)),selection);
  assert.equal(r.quoteInputs.length,0);assert.equal(r.confirmInputs.length,0);
 }finally{r.dispose()}
});

// C01 integration: run the real recovery hook with the actual component lifecycle.
async function c01Payment(r,paymentQuote=memberQuote){
 await settleCsa(r);nodes(r.tree).find(node=>node.props?.packages).props.onContinue();await settleCsa(r);
 r.tree.props.onContinue();await settleCsa(r);const create=r.tree.props.onCreatePayment;create();
 r.quoteRequest.resolve(paymentQuote);await settleCsa(r);
 return {create,confirm:r.tree.props.onConfirm};
}
for(const history of ['Back','Forward']){
 test(`C01 ${history} cannot settle in-flight confirmation or release replacement after early absence`,async()=>{
  const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
  try{
   const actions=await c01Payment(r),confirmation=actions.confirm();
   assert.equal(r.confirmInputs.length,1);
   const raw=r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A));
   assert.deepEqual(JSON.parse(raw),{version:5,owner:{subject:MEMBER_A},submitted:{requestCode:'CSA-A'}});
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
   assert.deepEqual(JSON.parse(r.localValues.get(pendingStorage.csaPendingStorageKey(MEMBER_A))),{version:4,owner:{subject:MEMBER_A},reference:{requestCode:'CSA-A'}});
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
  const actions=await c01Payment(r,paymentQuote);r.window.localStorage.getItem=()=>{throw Error('storage blocked')};
  original=actions.confirm();await settleCsa(r);assert.ok(r.recoveryCalls.includes('CSA-A'));
  paymentQuote.expiresAt='2000-01-01';r.confirmRequest.reject(Error('lost'));await original;await settleCsa(r);
  assert.equal(nodes(r.tree).some(node=>node.type==='Button'&&node.props.children==='csa.confirmTransfer'),false);
  assert.ok(nodes(r.tree).some(node=>node.type==='DataState'&&node.props.description==='csa.submittedUnresolved'));
  actions.create();await actions.confirm();assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,1);
  r.recovery.lookup=async()=>{throw Error('network')};nodes(r.tree).find(node=>node.type==='DataState').props.action.onClick();await settleCsa(r);
  assert.equal(typeof r.tree.props.onRetry,'function');assert.equal(r.tree.props.onDismiss,undefined);
 }finally{r.confirmRequest.resolve(csaConfirmation);await original;r.dispose()}
});
test('C01 same-owner reauthentication during dispatch retains the guard and later reconciles exact outcome',async()=>{
 const r=csaRuntime(defaultCsaVoucher,new Map(),{realRecovery:true});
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
  await actions.confirm();assert.equal(r.confirmInputs.length,0);assert.equal(r.localValues.size,0);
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
  assert.equal(r.tree.props.confirmation.status,'approved');assert.equal(r.tree.props.onDismiss,undefined);assert.equal(typeof r.tree.props.onRetryRecovery,'function');
  actions.create();await actions.confirm();assert.equal(r.quoteInputs.length,1);assert.equal(r.confirmInputs.length,1);
 }finally{r.dispose()}
});
