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
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done});return {promise,resolve}};
const tick=()=>new Promise(resolve=>setImmediate(resolve));

const defaultCsaVoucher={ready:true,loading:false,code:"",change:()=>{},clear:()=>{},apply:async()=>{}};
const shippingAddress={name:"Recipient",phone:"+84901234567",provinceCode:"66",wardCode:"22015",detail:"12 Láng",city:"Hà Nội",ward:"Phường Láng",isSupported:true,updatedAt:"2026-11-21T01:23:45.123456+00:00",shippingAddressVersion:"a".repeat(64)};
const memberQuote={quoteToken:"A",expiresAt:"2099-01-01",shippingAddressUpdatedAt:shippingAddress.updatedAt,shippingAddressVersion:shippingAddress.shippingAddressVersion};
const csaAccountReview=module("src/screens/account-csa/csa-account-review.ts");
const csaNavigation=module("src/lib/csa-navigation.ts",undefined,{URLSearchParams});
const pendingStorage=module("src/screens/account-csa/csa-pending-storage.ts");

function csaRuntime(voucher=defaultCsaVoucher,localValues=new Map(),options={}){
 const quoteInputs=[],confirmInputs=[],lookups=[],termsEnabled=[],listeners=new Map();let packageRefreshes=0;
 const storage=values=>({getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)});
 const sessionValues=options.sessionValues??new Map(),navigations=[];
 const window={addEventListener(name,listener){if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name).add(listener)},removeEventListener(name,listener){listeners.get(name)?.delete(listener)},location:{pathname:`/csa/purchase/${options.locale??"vi"}`,search:options.search??"",assign:href=>navigations.push(href)},history:{state:null,replaceState(_state,_unused,href){const url=new URL(href,"https://site.test");window.location.pathname=url.pathname;window.location.search=url.search;}},localStorage:storage(localValues),sessionStorage:storage(sessionValues)};
 let cursor=0,states=[],deps=[],layoutEffects=[],effects=[],layoutCleanups=[],cleanups=[],tree,mountedKey=null;
 const quoteRequest=deferred(),nextQuoteRequest=deferred(),confirmRequest=deferred(),auth={status:"authenticated",session:{subject:options.subject??"A"},lastConfirmedSubject:options.subject??"A"};
 const context={accountSessionKey:options.subject??"A",ui:{locale:options.locale??"vi",accountFetchState:{address:"ready"}},data:{profile:{name:"A",phone:"0911111111",email:"a@example.test"},shippingAddress},refreshResource(){}};
 const packages=options.packages??[{id:"p"},{id:"second"}],retryPackages=()=>{packageRefreshes++};
 const queueEffect=(queue,fn,next)=>{const i=cursor++;if(!deps[i]||next.some((v,j)=>v!==deps[i][j])){deps[i]=next;queue.push({i,fn})}};
 const react={
  useState(initial){const i=cursor++,slots=states;if(!(i in slots))slots[i]=typeof initial==="function"?initial():initial;return [slots[i],value=>{slots[i]=typeof value==="function"?value(slots[i]):value}]},
  useRef(initial){const i=cursor++;return states[i]??={current:initial}},
  useLayoutEffect(fn,next){queueEffect(layoutEffects,fn,next)},
  useEffect(fn,next){queueEffect(effects,fn,next)},
  useCallback(fn){cursor++;return fn},useSyncExternalStore(_subscribe,get){cursor++;return get()},
 };
 const doc={version:"v1",hash:"h",content:{sections:[]}},selection={packageId:"p"};
 const exports=module("src/screens/account-csa/AccountCsaPackageSelection.tsx",name=>{
  if(name==="react")return react;
  if(name==="react/jsx-runtime")return jsx;
  if(name==="@/auth/AuthProvider")return {useAuth:()=>auth};
  if(name==="@/auth/public-session-context")return {capturePageSession:()=>options.pageSession??null,GUEST_SESSION_BINDING:"guest"};
  if(name==="@/state/NFVContext")return {useNFV:()=>context};
  if(name==="@/components/UI")return {DataState:"DataState"};
  if(name==="@/lib/voucher-copy")return {VOUCHER_COPY:{vi:{changed:"changed"},en:{changed:"changed"}},couponErrorMessage:code=>code};
  if(name==="@/lib/csa-navigation")return csaNavigation;
  if(name==="@/auth/site-auth")return module("src/auth/site-auth.ts",undefined,{URLSearchParams});
  if(name==="@/data/account-copy")return {copyText:(_locale,key)=>key};
  if(name==="@/screens/csa/useCsaPackages")return {useCsaPackages:()=>({status:"ready",retry:retryPackages,page:{data:packages}})};
  if(name==="@/hooks/useSupportedShippingAreas")return {useSupportedShippingAreas:()=>({areas:[],loading:false,error:false})};
  if(name==="./useCsaVoucher")return {useCsaVoucher:()=>voucher};
  if(name==="./useCsaTerms")return {useCsaTerms:(_locale,enabled)=>{termsEnabled.push(enabled);return {document:doc,status:"ready"}}};
  if(name==="./csa-terms-model")return {csaTermsAcceptanceKey:()=>"terms"};
  if(name==="./csa-guest-buyer")return {EMPTY_CSA_GUEST_BUYER:{},csaGuestBuyerReview:()=>({complete:false})};
  if(name==="./csa-account-review")return csaAccountReview;
  if(name==="./csa-pending-storage")return pendingStorage;
  if(name==="./csa-selection-model")return options.selectionModel??{csaSelectionSummary:(_packages,selected)=>selected,createCsaSelection:()=>selection,changeCsaPackage:(_packages,current,packageId)=>({...current,packageId})};
  if(name==="@/account/csa-service")return {createCsaPaymentQuote:input=>{quoteInputs.push(input);return (quoteInputs.length===1?quoteRequest:nextQuoteRequest).promise;},confirmCsaTransfer:(...input)=>{confirmInputs.push(input);return confirmRequest.promise},getCsaPurchaseStatus:input=>{lookups.push(input);return Promise.resolve({...input,status:options.pendingStatus??"payment_confirmed"});}};
  return {};
 },{window,queueMicrotask,URL,URLSearchParams,crypto});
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
  return tree=key===null?element:element.type(element.props);
 };
 const runEffects=(queue,callbacks)=>{for(const {i,fn} of queue.splice(0)){callbacks[i]?.();callbacks[i]=fn()}};
 const flush=()=>{runEffects(layoutEffects,layoutCleanups);runEffects(effects,cleanups)};
 return {auth,context,window,sessionValues,navigations,quoteInputs,confirmInputs,quoteRequest,nextQuoteRequest,confirmRequest,lookups,termsEnabled,localValues,get tree(){return tree},get packageRefreshes(){return packageRefreshes},pageShow(persisted=true){for(const listener of [...(listeners.get('pageshow')??[])])listener({persisted})},selectionElement,render,flush,dispose,async toTerms(){render();flush();nodes(tree).find(n=>n.props?.onContinue)?.props.onContinue();render();tree.props.onContinue();render()}};
}

test("public CSA keeps the selected package visible while the same session is rechecked",()=>{
 const r=csaRuntime({...defaultCsaVoucher,code:"MEMBER-CODE",applied:{coupon:{code:"MEMBER-CODE"}}});
 const packageView=()=>nodes(r.render()).find(node=>node.props?.packages);
 assert.equal(packageView().props.selected.packageId,"p");
 packageView().props.onSelectPackage("second");
 const initialKey=r.selectionElement().key;
 r.flush();

 Object.assign(r.auth,{status:"checking",session:null});
 const checking=packageView();
 assert.equal(checking?.props.selected.packageId,"second");
 assert.equal(r.selectionElement().key,initialKey);
 assert.equal(checking.props.onContinue,undefined);
 assert.equal(checking.props.canContinue,false);
 assert.equal(checking.props.voucher,undefined);
 assert.equal(checking.props.discounts.props.value,"");
 assert.equal(checking.props.discounts.props.disabled,true);

 Object.assign(r.auth,{status:"authenticated",session:{subject:"A"}});
 assert.equal(packageView().props.selected.packageId,"second");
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

 Object.assign(r.auth,{status:"authenticated",session:{subject:"B"},lastConfirmedSubject:"B"});
 const next=r.selectionElement();
 assert.notEqual(next.key,first.key);assert.equal(next.props.subject,"B");
 const waitingForB=r.render();r.flush();
 assert.equal(waitingForB.type,"DataState");assert.equal(waitingForB.props.kind,"loading");
 assert.equal(waitingForB.props.profile,undefined);assert.equal(waitingForB.props.onContinue,undefined);
 assert.deepEqual(r.lookups,[]);

 r.context.accountSessionKey="B";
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

 Object.assign(r.auth,{status:"authenticated",session:{subject:"A"}});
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

test("late CSA confirmation cannot write pending storage after owner unmount",async()=>{
 const r=csaRuntime();await r.toTerms();r.tree.props.onCreatePayment();r.quoteRequest.resolve(memberQuote);await tick();r.render();
 const confirming=r.tree.props.onConfirm();r.dispose();r.confirmRequest.resolve({...csaConfirmation,recipientPhone:confirmedRecipientPhone});await confirming;
 assert.equal(r.localValues.size,0);
 const tree=r.render();assert.equal(tree.props.confirmation,undefined);
});

const csaConfirmation={id:"request-1",requestCode:"CSA-A",status:"payment_confirmed",packageName:"Gói Rau",durationMonths:6,amount:"3000000",initialPaymentAmount:"500000",expiresAt:"2099-01-01"};
const confirmedRecipientPhone="+84922222222";

test("member purchase reload uses the confirmed order phone instead of the displayed address phone",async()=>{
 const r=csaRuntime();
 r.context.data.profile={...r.context.data.profile,email:null};
 await r.toTerms();
 r.tree.props.onCreatePayment();
 assert.equal(r.quoteInputs[0].guestIdentity,null);
 r.quoteRequest.resolve(memberQuote);await tick();
 const confirming=r.render().props.onConfirm();
 r.confirmRequest.resolve({...csaConfirmation,recipientPhone:confirmedRecipientPhone});await confirming;
 r.dispose();
 const reloaded=csaRuntime(undefined,r.localValues);
 reloaded.context.data.profile={...reloaded.context.data.profile,email:"added@example.test"};
 reloaded.context.data.shippingAddress={...shippingAddress,phone:"+84933333333"};
 reloaded.render();reloaded.flush();await tick();
 assert.deepEqual(JSON.parse(JSON.stringify(reloaded.lookups)),[{requestCode:"CSA-A",phone:confirmedRecipientPhone}]);
 assert.equal(reloaded.render().props.confirmation.requestCode,"CSA-A");
 reloaded.dispose();
 const other=csaRuntime(undefined,r.localValues);
 other.auth.session={subject:"B"};
 other.context.accountSessionKey="B";
 other.context.data.shippingAddress={...shippingAddress,phone:confirmedRecipientPhone};
 other.render();other.flush();
 assert.deepEqual(other.lookups,[]);
 other.dispose();
});

test("member confirmation without a recipient phone succeeds without saving a pending reference",async()=>{
 const r=csaRuntime();
 await r.toTerms();
 r.tree.props.onCreatePayment();
 r.quoteRequest.resolve(memberQuote);await tick();
 const confirming=r.render().props.onConfirm();
 r.confirmRequest.resolve(csaConfirmation);await confirming;
 assert.equal(r.render().props.confirmation.requestCode,"CSA-A");
 assert.equal(r.localValues.size,0);
 r.dispose();
});

test("CSA hides the transfer until the verified owner's address matches the quote",async()=>{
 const r=csaRuntime();
 await r.toTerms();r.tree.props.onCreatePayment();r.quoteRequest.resolve(memberQuote);await tick();
 assert.equal(r.render().props.quote.quoteToken,"A");
 Object.assign(r.auth,{status:"checking",session:null});
 assert.equal(r.render().props.quote,undefined);
 r.auth.status="error";assert.equal(r.render().props.kind,"error");

 Object.assign(r.auth,{status:"authenticated",session:{subject:"A"}});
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
 const open=(subject)=>{
  const r=csaRuntime(undefined,localValues);
  Object.assign(r.auth,{session:{subject},lastConfirmedSubject:subject});
  r.context.accountSessionKey=subject;
  return r;
 };
 for(const [subject,recipientPhone] of [["A",confirmedRecipientPhone],["B","+84933333333"]]){
  const buyer=open(subject);
  await buyer.toTerms();buyer.tree.props.onCreatePayment();buyer.quoteRequest.resolve(memberQuote);await tick();
  const confirming=buyer.render().props.onConfirm();
  buyer.confirmRequest.resolve({...csaConfirmation,requestCode:`CSA-${subject}`,recipientPhone});
  await confirming;buyer.dispose();
 }
 for(const [subject,phone] of [["A",confirmedRecipientPhone],["B","+84933333333"]]){
  const buyer=open(subject);
  buyer.render();buyer.flush();await tick();
  assert.deepEqual(JSON.parse(JSON.stringify(buyer.lookups)),[{requestCode:`CSA-${subject}`,phone}]);
  assert.equal(buyer.render().props.confirmation.requestCode,`CSA-${subject}`);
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

test("guest recipient fields enforce the required phone and name limit and validate raw pastes",()=>{
 const model=module("src/account/shipping-address-model.ts");
 let phoneTouched=false;
 const fields=module("src/components/account/ShippingAddressFields.tsx",name=>{
  if(name==="react")return {useState:()=>[phoneTouched,value=>{phoneTouched=value}]};
  if(name==="react/jsx-runtime")return jsx;
  if(name==="@/account/shipping-address-model")return model;
  if(name==="@/data/account-copy")return {copyText:(_locale,key)=>key};
  return {FormField:"FormField",FormInput:"FormInput",FormSelect:"FormSelect"};
 });
 const shared=module("src/components/account/GuestBuyerFields.tsx",name=>name==="react/jsx-runtime"?jsx:name==="@/account/shipping-address-model"?model:name==="@/components/account/ShippingAddressFields"?fields:{copyText:(_locale,key)=>key});
 const props={locale:"vi",value:{name:"a".repeat(180),phone:"0901234567",provinceCode:"66",wardCode:"1",address:"Số 12"},areas:[{code:"66",name:"Tỉnh",wards:[{code:"1",name:"Phường",shippingFeeVnd:"0"}]}],loading:false,error:false,onChange(){},onRetry(){}};
 const guest=shared.GuestBuyerFields({...props,submitted:true});
 const nested=nodes(guest).find(n=>n.type===fields.ShippingAddressFields);
 const inputs=nodes(fields.ShippingAddressFields(nested.props));
 const name=inputs.find(n=>n.type==="FormInput"&&n.props.name==="name");
 assert.equal(name.props.maxLength,150);
 assert.equal(name.props["aria-invalid"],true);
 assert.equal(inputs.find(n=>n.type==="FormInput"&&n.props.name==="phone").props.required,true);

 let draft={...props.value,name:"An"};
 const phone=()=>{
  const form=shared.GuestBuyerFields({...props,value:draft,submitted:false,onChange:value=>{draft=value}});
  const shipping=nodes(form).find(n=>n.type===fields.ShippingAddressFields);
  return nodes(fields.ShippingAddressFields(shipping.props)).find(n=>n.type==="FormInput"&&n.props.name==="phone").props;
 };
 const paste=value=>{
  const input=phone();
  let prevented=false;
  input.onPaste({clipboardData:{getData:()=>value},currentTarget:{value:draft.phone,selectionStart:0,selectionEnd:draft.phone.length},preventDefault(){prevented=true}});
  if(!prevented)input.onChange({target:{value:value.replace(/[\r\n]/g,"")}});
 };
 assert.equal(phone().maxLength,undefined);
 for(const value of ["84901234567","+84901234567","090 1234567","090-1234567","090\n1234567","０901234567","090123456789"]){
  paste("02412345678");
  assert.equal(model.reviewGuestBuyer(draft,props.areas).value.phone,"+842412345678");
  paste(value);
  assert.equal(draft.phone,value.replace("\n"," "));
  assert.equal(model.reviewGuestBuyer(draft,props.areas).complete,false);
  phone().onBlur();
  assert.equal(phone()["aria-invalid"],true);
 }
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
function continuedCsa({voucher='',selection={packageId:cPackage,priceOptionId:cOption,paymentPlanId:cPlan},subject=cOwner,localValues=new Map(),locale='vi',pendingStatus}={}){
 const sessionValues=new Map(),saved=continuationModel.saveCheckoutContinuation(cStorage(sessionValues),{owner:cOwner,returnTo:`/csa/purchase/${locale}?package=${cPackage}&page=3`,draft:{kind:'csa',selection,voucher,stage:'account'}},cIntent);
 const voucherState={...defaultCsaVoucher,change(code){voucherState.code=code;voucherState.ready=!code.trim()},clear(){voucherState.code='';voucherState.ready=true},async apply(){voucherState.ready=true}};
 const r=csaRuntime(voucherState,localValues,{subject,locale,pendingStatus,sessionValues,search:new URL(continuationModel.checkoutResumeHref(saved),'https://site.test').search,props:{initialPackageId:cPackage,initialPackagePage:3},packages:cPackages,selectionModel:continuationSelectionModel});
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
 const r=continuedCsa({localValues});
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
  Object.assign(r.auth,{status:'authenticated',session:{subject:'A'}});
  assert.equal(r.render().props.confirmation.requestCode,'CSA-A');
  assert.ok(r.localValues.has(pendingStorage.csaPendingStorageKey('A')));assert.equal(r.quoteInputs.length,1);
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
 assert.ok(fresh.render().props.buyer);assert.equal(fresh.quoteInputs.length,0);fresh.dispose();
});

test('CSA Core profile action retains exact selection/page and storage failure does not navigate',async()=>{
 const r=continuedCsa();r.context.data.shippingAddress={...shippingAddress,phone:''};
 try{
  await settleCsa(r);r.tree.props.onEditProfile();
  const authUrl=new URL(r.navigations.at(-1),'https://site.test');assert.equal(authUrl.pathname,'/api/auth/account');
  const target=new URL(authUrl.searchParams.get('returnTo'),'https://site.test');assert.equal(target.searchParams.get('package'),cPackage);assert.equal(target.searchParams.get('page'),'3');assert.ok(target.searchParams.get('resume'));
  const before=r.navigations.length;r.window.sessionStorage.setItem=()=>{throw Error('blocked storage')};
  r.tree.props.onEditAddress();r.render();assert.equal(r.navigations.length,before);assert.match(r.tree.props.error,/Không thể giữ các lựa chọn/);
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
  await settleCsa(r);r.tree.props.onEditAddress();
  const first=continuationModel.readCheckoutContinuation(cStorage(r.sessionValues),cOwner);
  assert.notEqual(first.id,cIntent);assert.equal(new URL(r.navigations.at(-1),'https://site.test').searchParams.get('checkout'),first.id);
  r.render();r.flush();r.pageShow();await settleCsa(r);
  assert.equal(typeof r.tree.props.onRetryAddress,'function');assert.equal(r.packageRefreshes,1);
  r.tree.props.onBack();r.render();nodes(r.tree).find(node=>node.props?.packages).props.onSelectPackage(cSecond);
  await settleCsa(r);nodes(r.tree).find(node=>node.props?.packages).props.onContinue();r.render();r.tree.props.onEditAddress();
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
  const r=continuedCsa({pendingStatus:status}),key=continuationModel.CHECKOUT_CONTINUATION_KEY;
  try{
   await settleCsa(r);assert.equal(typeof r.tree.props.onRetryAddress,'function');
   const newer=continuationModel.saveCheckoutContinuation(cStorage(r.sessionValues),{owner:cOwner,returnTo:`/csa/purchase/vi?package=${cSecond}&page=3`,draft:{kind:'csa',selection:{packageId:cSecond,priceOptionId:cSecondOption,paymentPlanId:cSecondPlan},voucher:'NEW',stage:'account'}},cOther);
   const raw=r.sessionValues.get(key);
   pendingStorage.saveCsaPending(cStorage(r.localValues),cOwner,{...csaConfirmation,status,recipientPhone:confirmedRecipientPhone});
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
 const r=continuedCsa(),key=continuationModel.CHECKOUT_CONTINUATION_KEY;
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
