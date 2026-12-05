import {loadStoreModule,loadStoreDependency,unitCartLine as legacyUnitCartLine,unitProductV2} from "./helpers/load-store-module.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";

const require=createRequire(import.meta.url),ts=require("typescript");
const compile=path=>ts.transpileModule(readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const jsx={jsx:(type,props,key)=>({type,props,key}),jsxs:(type,props,key)=>({type,props,key})};
const nodes=t=>!t||typeof t!=="object"?[]:typeof t.type==="function"?nodes(t.type(t.props)):[t,...[t.props?.children].flat(Infinity).flatMap(nodes)];
// These Foundation primitives are string stubs in this harness; include the
// visible props that their real renderers display alongside children.
const text=t=>nodes(t).flatMap(n=>[
 ...(n.type==="DataState"?[n.props.title,n.props.description]:n.type==="StoreSection"||n.type==="StorePageHeading"?[n.props.title]:n.type==="StoreProductRow"?[n.props.name]:[]),
 ...[n.props?.children].flat(Infinity),
]).filter(v=>typeof v==="string").join(" ");
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
const uiNames=["Button","DataState","FormInput","FormSelect","Icon","MoneyLine","Photo","Quantity","Tabs","Status"];
const primitives=Object.fromEntries(["StoreSection","StorePageHeading","StoreProductRow"].map(k=>[k,k]));
class ApiError extends Error{constructor(statusOrCode,statusOrContext,context){
 const code=typeof statusOrCode==="string"?statusOrCode:statusOrCode===409?"store_requote_required":"request_failed";
 super(code);this.code=code;
 this.status=typeof statusOrCode==="string"?statusOrContext:statusOrCode;
 this.context=typeof statusOrCode==="string"?context:statusOrContext;
}}
const ADDRESS_VERSION="a".repeat(64);
const DELIVERY_DATE="2026-11-01";
const guest={name:"Khách thử",phone:"0901234567",provinceCode:"66",wardCode:"1",address:"12 Đường thử"};
const PRODUCT_ID="11111111-1111-4111-8111-111111111111";
const OTHER_PRODUCT_ID="22222222-2222-4222-8222-222222222222";
const QUOTA_GROUP_ID="33333333-3333-4333-8333-333333333333";
const SALE_FINGERPRINT="a".repeat(64);
const NEXT_SALE_FINGERPRINT="b".repeat(64);
const unitCartLine=quantity=>({...legacyUnitCartLine(quantity),saleConfigurationFingerprint:SALE_FINGERPRINT});
const product={sale_configuration_fingerprint:SALE_FINGERPRINT,id:PRODUCT_ID,slug:"rau",name:"Rau",unit_size:"1.000",unit_label:"kg",retail_price_vnd:40000,available_quantity:10,csa_quota_group:null};
const detailResponse=(value=product)=>({ok:true,status:200,json:async()=>({data:{
 sku:"RAU",alternate_name:null,short_description:"",description:"",
 category:{id:OTHER_PRODUCT_ID,slug:"rau",name:"Rau"},primary_image:null,suppliers:[],
 requested_locale:"vi",content_locale:"vi",available_locales:["vi"],is_fallback:false,...unitProductV2(value),
}})});
const order=(id="A",overrides={})=>({createdByAdmin:false,paymentMethod:"bank_transfer",placedAt:overrides.createdAt??"2026-11-01T00:00:00Z",id,referenceCode:id,workflowVersion:1,refundStatus:null,status:"pending_review",paymentStatus:"not_required",locale:"vi",lines:[],shippingAddress:{provinceCode:"66",wardCode:"1",recipientName:"Khách thử",phoneNumber:"0901234567",address:"12 Đường thử"},subtotalVnd:0,shippingFeeVnd:0,totalVnd:0,payment:null,expiresAt:null,serverTime:"2026-11-01T00:00:00Z",createdAt:"2026-11-01T00:00:00Z",...overrides});

function runtime(path,{services={},context={},auth={status:"guest",session:null},mobileAccount=false,storage=new Map(),onNavigate=()=>{},onReplace=onNavigate,search="",searchState={value:search},fetcher=async()=>{throw Error("offline")},clock=performance,resizeObserver}={}){
 let cursor=0,states=[],deps=[],effects=[],cleanups=[],tree;const timers=new Map(),listeners=new Map(),document={visibilityState:"visible",cookie:""};let timerId=0;
 const HTMLElement=class HTMLElement{};
 const react={
  useState(initial){const i=cursor++;if(!(i in states))states[i]=typeof initial==="function"?initial():initial;return [states[i],v=>states[i]=typeof v==="function"?v(states[i]):v]},
  useSyncExternalStore(_subscribe,getSnapshot){return getSnapshot()},
  useRef(initial){const i=cursor++;return states[i]??={current:initial}},
  useMemo(fn,next){const i=cursor++,saved=states[i];if(!saved||next.some((v,j)=>v!==saved.deps[j]))states[i]={value:fn(),deps:next};return states[i].value},useCallback(fn,next){const i=cursor++;const saved=states[i];if(!saved||next.some((v,j)=>v!==saved.deps[j]))states[i]={fn,deps:next};return states[i].fn},
  useEffect(fn,next){const i=cursor++;if(!deps[i]||next.some((v,j)=>v!==deps[i][j])){deps[i]=next;effects.push({i,fn})}},
 };
 react.useLayoutEffect=react.useEffect;
 context.ui??={locale:"vi"};
 if(context.data&&!context.data.profile)context.data.profile={name:"Core member",phone:guest.phone,email:null};
 const location={pathname:path.endsWith("Checkout.tsx")?`/store/checkout/${context.ui.locale}`:`/account/${context.ui.locale}`,get search(){return searchState.value},assign:onNavigate};
 let pageSessionModule;
 const load=(file,extra={})=>{if(file==="src/auth/public-session-context.ts"&&pageSessionModule)return pageSessionModule;const exports={};vm.runInNewContext(compile(file),{exports,ResizeObserver:resizeObserver,AbortController,Date,Intl,performance:clock,crypto,URL,URLSearchParams,console,queueMicrotask,document,HTMLElement,fetch:fetcher,window:{setTimeout:(fn,delay)=>{const id=++timerId;timers.set(id,{fn,delay,once:true,createdAt:clock.now()});return id},clearTimeout:id=>timers.delete(id),location,history:{state:null,replaceState(_state,_unused,href){const next=new URL(href,"https://site.test");location.pathname=next.pathname;searchState.value=next.search;}},matchMedia:()=>({matches:mobileAccount}),addEventListener:(name,fn)=>{if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name).add(fn)},removeEventListener:(name,fn)=>listeners.get(name)?.delete(fn),setInterval:(fn,delay)=>{const id=++timerId;timers.set(id,{fn,delay});return id},clearInterval:id=>timers.delete(id),sessionStorage:{get length(){return storage.size},key:index=>[...storage.keys()][index]??null,getItem:key=>storage.get(key)??(key==="nfv_store_checkout_guest_v1"?JSON.stringify(guest):null),setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)}},require:name=>{
  if(name in extra)return extra[name];
  if(name==="@/auth/public-session-context"||name==="../auth/public-session-context.ts")return load("src/auth/public-session-context.ts");
  if(name==="@/lib/phone-number"||name.endsWith("/phone-number.ts"))return load("src/lib/phone-number.ts");
  if(name==="@/components/PhoneInput")return {PhoneInput:"PhoneInput"};
  if(name==="@/components/account/ShippingAddressRequiredDialog")return {ShippingAddressRequiredDialog:"ShippingAddressRequiredDialog"};
  if(name==="@/store/use-checkout-delivery")return load("src/store/use-checkout-delivery.ts");
  if(name==="@/components/store/StoreDeliveryDates")return load("src/components/store/StoreDeliveryDates.tsx");
  if(name==="@/store/store-delivery"||name==="./store-delivery.ts"||name==="../store/store-delivery.ts")return load("src/store/store-delivery.ts");
  if(name==="@/account/checkout-continuation")return load("src/account/checkout-continuation.ts");
  if(name==="../lib/csa-navigation.ts")return load("src/lib/csa-navigation.ts");
  if(name==="@/data/checkout-continuation-copy")return load("src/data/checkout-continuation-copy.ts");
  if(name==="@/account/orders-view-state")return load("src/account/orders-view-state.ts");
  if(name==="@/components/DiscountCodeField")return load("src/components/DiscountCodeField.tsx");
  if(name==="@/lib/date-format")return load("src/lib/date-format.ts");
  if(name==="@/data/account-copy")return load("src/data/account-copy.ts");
  if(name==="@/lib/voucher-copy")return load("src/lib/voucher-copy.ts");
  if(name==="./store-limits"||name==="@/store/store-limits"||name==="../store/store-limits.ts")return load("src/store/store-limits.ts");
  if(name==="@/store/use-buy-again")return load("src/store/use-buy-again.ts");
  if(name==="@/data/store-copy")return load("src/data/store-copy.ts");
  if(name==="@/store/buy-again-session"||name==="./buy-again-session")return load("src/store/buy-again-session.ts");
  if(name==="./checkout-intent")return load("src/store/checkout-intent.ts");
  if(name==="./store-order-model")return load("src/store/store-order-model.ts");
  if(name==="./store-order-service")return services;
  if(name==="./use-store-session")return load("src/store/use-store-session.ts");
  if(name==="@/store/cart-checkout")return load("src/store/cart-checkout.ts");
  if(name==="react")return react;if(name==="react/jsx-runtime")return jsx;
  if(name==="@/auth/AuthProvider")return {useAuth:()=>auth};
  if(name==="@/state/NFVContext")return {useNFV:()=>context};
  if(name==="next/navigation")return {useRouter:()=>({push:onNavigate,replace:onReplace}),useSearchParams:()=>new URLSearchParams(searchState.value)};
  if(name==="@/components/UI")return Object.fromEntries(uiNames.map(k=>[k,k]));
  if(name==="@/components/account/ListPaginationFooter")return load("src/components/account/ListPaginationFooter.tsx");
  if(name==="@/components/store/StorePrimitives")return {...load("src/components/store/StorePrimitives.tsx"),...primitives};
  if(name==="@/components/overlays/OverlayPrimitives")return {ResponsiveDialog:"ResponsiveDialog",SideDrawer:"SideDrawer"};
  if(name==="@/components/store/StoreWeightInput")return {StoreWeightInput:"StoreWeightInput"};
  if(name==="@/components/BankTransferPanel")return {BankTransferPanel:"BankTransferPanel"};
  if(name==="@/store/use-store-session")return load("src/store/use-store-session.ts");
  if(name==="@/auth/site-auth")return load("src/auth/site-auth.ts");
  if(name==="@/auth/auth-service")return {isUnauthorized:error=>error?.status===401};
  if(name==="@/store/store-order-service")return services;
  if(name==="@/store/checkout-intent")return load("src/store/checkout-intent.ts");
  if(name.endsWith("/csa-units.ts"))return load("src/lib/csa-units.ts");
  if(name==="@/store/store-quote")return load("src/store/store-quote.ts");
  if(name==="@/store/store-order-presentation"||name==="./store-order-presentation")return load("src/store/store-order-presentation.ts");
  if(name==="@/store/use-order-detail")return load("src/store/use-order-detail.ts");
  if(name==="./order-detail-controller")return load("src/store/order-detail-controller.ts");
  if(name==="@/store/store-order-access"||name==="./store-order-access")return load("src/store/store-order-access.ts");
  if(name==="./store-order-deadline")return load("src/store/store-order-deadline.ts");
  if(name==="../account/csa-rounds-model")return loadStoreModule(new URL("../src/account/csa-rounds-model.ts",import.meta.url));
  if(name==="./store-delivery")return load("src/store/store-delivery.ts");
  if(name==="@/components/store/StoreOrderCountdown")return {
    StoreOrderCountdown:({at,expiredLabel})=>({type:"span",props:{children:at<=clock.now()?expiredLabel:load("src/store/store-order-deadline.ts").formatOrderCountdown(at-clock.now())}}),
  };
  if(name==="@/store/store-format")return loadStoreDependency(name);
  if(name==="@/store/cart-product-refresh")return load("src/store/cart-product-refresh.ts");
  if(name==="@/store/store-model"||name==="./store-model")return load("src/store/store-model.ts");
  if(name==="@/account/shipping-service")return {getSupportedShippingAreas:services.getSupportedShippingAreas??(async()=>[{code:"66",wards:[{code:"1"}]}])};
  if(name==="@/account/administrative-units-service")return {resolveAdministrativeAddressNames:services.resolveAdministrativeAddressNames??(async()=>({provinceName:"Tỉnh thử",wardName:"Phường thử"}))};
  if(name==="@/account/shipping-address-model")return load("src/account/shipping-address-model.ts");
  if(name==="@/components/account/GuestBuyerFields")return {GuestBuyerFields:"GuestBuyerFields"};
  if(name==="@/account/account-api")return {AccountApiError:ApiError,isPublicAccessDenied:error=>error instanceof ApiError&&error.status===403&&error.code!=="invalid_origin"};
  if(name==="@/hooks/useSiteSettings")return {useSiteSettings:()=>null};
  if(name==="@/lib/contact-settings")return {contactPresentation:()=>({})};
  if(name==="@/lib/format")return {money:String};
  return loadStoreDependency(name)??{};
 }});if(file==="src/auth/public-session-context.ts")pageSessionModule=exports;return exports};
 const exports=load(path,path.endsWith("AccountOrders.tsx")?{"@/screens/store/StoreOrderDetail":{StoreOrderDetail:"Detail",STORE_STATUS:Object.fromEntries(["payment_pending","pending_review","pending_delivery","delivered","cancelled"].map(s=>[s,{vi:s}])),PAYMENT_STATUS:{not_required:{vi:"Không cần thanh toán"}}}}:{});
 let component,props;
 const render=(name=component,next=props)=>{component=name;props=next;cursor=0;return tree=exports[name](next)};
 const flush=()=>{const pending=effects;effects=[];for(const {i,fn}of pending){cleanups[i]?.();cleanups[i]=fn()}};
 const dispatch=(name,event)=>{for(const fn of [...(listeners.get(name)??[])])fn(event)};
 return {auth,context,render,flush,document,HTMLElement,dispatch,get sessionContext(){return load("src/auth/public-session-context.ts")},get productVerification(){return load("src/store/cart-product-refresh.ts")},pageShow:(persisted=true)=>dispatch("pageshow",{persisted}),setHref:href=>{const next=new URL(href,"https://site.test");location.pathname=next.pathname;searchState.value=next.search;},get href(){return location.pathname+location.search},fireDueTimers:()=>{for(const [id,timer] of [...timers])if(timer.once&&timer.createdAt+timer.delay<=clock.now()){timers.delete(id);timer.fn()}},fireInterval:delay=>{for(const timer of [...timers.values()])if(timer.delay===delay){if(timer.once)timers.delete([...timers].find(([,v])=>v===timer)?.[0]);timer.fn()}},focus:()=>{for(const fn of [...(listeners.get("focus")??[])])fn()},async settle(){for(let i=0;i<8;i++){flush();await tick();render()}},get tree(){return tree},dispose(){cleanups.forEach(fn=>fn?.())}};
}

test("changing authenticated owner hides old orders immediately and loads the new owner's list",async()=>{
 const auth={status:"authenticated",session:{subject:"A"}},pending=deferred();let count=0;
 const r=runtime("src/screens/AccountOrders.tsx",{auth,context:{ui:{locale:"vi"},navigate(){}},services:{getStoreOrders:async()=>++count===1?{items:[order()],meta:{total:1}}:pending.promise}});
 r.render("OrdersView");await r.settle();assert.ok(text(r.tree).includes("A"));
 auth.session={subject:"B"};r.render();assert.ok(!nodes(r.tree).some(n=>n.type==="article"));
 r.flush();pending.resolve({items:[order("B")],meta:{total:1}});await r.settle();
 assert.ok(text(r.tree).includes("B"));assert.ok(!nodes(r.tree).some(n=>n.props?.children==="A"));r.dispose();
});

test("guest lookup blocks unsafe retained digits and ignores a slow restore after a newer lookup succeeds",async()=>{
 const calls=[],old=deferred(),r=runtime("src/screens/AccountOrders.tsx",{context:{ui:{locale:"vi"}},services:{currentLookupStoreOrder:()=>old.promise,lookupStoreOrder:async(...args)=>{calls.push(args);return order("NEW")}}});
 const phone=()=>nodes(r.tree).find(n=>n.props?.id==="guestOrderPhone").props;
 r.render("GuestOrderLookup");r.flush();
 nodes(r.tree).find(n=>n.props?.id==="guestOrderReference").props.onChange({target:{value:"NEW"}});
 assert.equal(phone().mode,"historical-lookup");
 for(const entry of ["rejected","composing"]){
  phone().onChange({value:guest.phone,entry});r.render();
  assert.equal(nodes(r.tree).find(n=>n.type==="Button"&&n.props.type==="submit").props.disabled,true);
  await nodes(r.tree).find(n=>n.type==="form").props.onSubmit({preventDefault(){}});r.render();
 }
 assert.deepEqual(calls,[]);
 phone().onChange({value:"02412345678",entry:"ready"});r.render();
 await nodes(r.tree).find(n=>n.type==="form").props.onSubmit({preventDefault(){}});r.render();
 assert.deepEqual(calls,[["NEW","+842412345678"]]);
 old.resolve(order("OLD"));await tick();r.render();assert.equal(nodes(r.tree).find(n=>n.type==="Detail").props.access.orderId,"NEW");r.dispose();
});

test("guest lookup locks both inputs until failure and retries with the new reference and phone",async()=>{
 const pending=deferred(),calls=[];
 const r=runtime("src/screens/AccountOrders.tsx",{services:{
  currentLookupStoreOrder:async()=>null,
  lookupStoreOrder:(...args)=>{calls.push(args);return calls.length===1?pending.promise:Promise.resolve(order(args[0]));},
 }});
 const input=id=>nodes(r.tree).find(node=>node.props?.id===id).props;
 const edit=(id,value)=>input(id).onChange(id==="guestOrderPhone"?{value,entry:"ready"}:{target:{value}});
 const submit=()=>nodes(r.tree).find(node=>node.type==="form").props.onSubmit({preventDefault(){}});
 r.render("GuestOrderLookup");await r.settle();
 edit("guestOrderReference","first");edit("guestOrderPhone",guest.phone);r.render();
 const first=submit();r.render();
 assert.equal(input("guestOrderReference").disabled,true);
 assert.equal(input("guestOrderPhone").disabled,true);
 await submit();
 assert.deepEqual(calls,[["FIRST","+84901234567"]]);

 pending.reject(new ApiError(404));await first;r.render();
 assert.equal(input("guestOrderReference").disabled,false);
 assert.equal(input("guestOrderPhone").disabled,false);
 assert.equal(input("guestOrderReference").value,"FIRST");
 assert.equal(input("guestOrderPhone").state.value,guest.phone);
 assert.equal(nodes(r.tree).find(node=>node.props?.role==="alert")?.props.children,"Không tìm thấy đơn hàng với thông tin này.");
 assert.ok(!nodes(r.tree).some(node=>node.type==="Detail"));

 edit("guestOrderReference","retry");edit("guestOrderPhone","02412345678");r.render();
 await submit();r.render();
 assert.deepEqual(calls,[["FIRST","+84901234567"],["RETRY","+842412345678"]]);
 const detail=nodes(r.tree).find(node=>node.type==="Detail");
 assert.equal(detail.props.access.orderId,"RETRY");
 assert.equal(detail.props.returnTo.label,"Tra cứu đơn hàng khác");
 detail.props.returnTo.onClick();r.render();
 assert.equal(input("guestOrderReference").disabled,false);
 assert.equal(input("guestOrderPhone").disabled,false);
 r.dispose();
});

test("return to lookup drops the Detail entry and aborts its pending read without restoring again",async()=>{
 const pending=deferred();let restores=0,reads=0,posts=0,readSignal;
 const chrome={type:"h1",props:{children:"Guest account"}};
 const shell=runtime("src/screens/AccountOrders.tsx",{services:{
  currentLookupStoreOrder:async()=>{restores++;return order()},
  lookupStoreOrder:async()=>{posts++;return order()},
 }});
 const detail=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{
  currentLookupStoreOrder:signal=>{reads++;readSignal=signal;return pending.promise},
 }});
 try{
  shell.render("GuestOrderLookup",{children:chrome});await shell.settle();
  const initial=nodes(shell.tree).find(node=>node.type==="Detail");
  assert.equal(shell.tree,initial);
  detail.render("StoreOrderDetail",initial.props);await detail.settle();
  assert.equal(reads,0);
  detail.focus();await detail.settle();
  assert.equal(reads,1);
  const entry=nodes(detail.tree).find(node=>node.type==="StorePageHeading");
  entry.props.parent.onClick();shell.render();
  assert.ok(nodes(shell.tree).some(node=>node.type==="form"));
  detail.dispose();
  assert.equal(readSignal.aborted,true);
  pending.resolve(order());await shell.settle();
  assert.ok(nodes(shell.tree).includes(chrome));
  assert.ok(!nodes(shell.tree).some(node=>node.type==="Detail"));
  assert.equal(restores,1);
  assert.equal(reads,1);
  assert.equal(posts,0);
 }finally{detail.dispose();shell.dispose()}
});

test("copy order reference remains guarded by the current shared Detail view",async()=>{
 const copies=[],snapshot=order("A",{referenceCode:"SO-001"});
 const detail=runtime("src/screens/store/StoreOrderDetail.tsx",{context:{
  copyToClipboard:async(value,isCurrent)=>{copies.push({value,isCurrent});return true;},
 }});
 try{
  detail.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"en",initialOrder:snapshot});
  await detail.settle();
  const copyButton=nodes(detail.tree).find(node=>node.type==="StorePageHeading").props.titleAction;
  assert.equal(copyButton.type,"button");
  assert.equal(copyButton.props["aria-label"],"Copy order code");
  copyButton.props.onClick();
  assert.equal(copies[0].value,"SO-001");
  assert.equal(copies[0].isCurrent(),true);
  detail.dispose();
  assert.equal(copies[0].isCurrent(),false);
 }finally{detail.dispose()}
});

function checkout(options={}){
 const context={data:{authenticated:false,storeProducts:{[PRODUCT_ID]:{...product}}},ui:{locale:"vi",cart:{[PRODUCT_ID]:unitCartLine(1)},applyCSA:{},cartProductState:{[PRODUCT_ID]:"ready"},cartProductNotice:{},accountFetchState:{}},storeAvailability:{},cartHydrated:true,accountSessionKey:"guest",refreshResource:async()=>{},retryCartProduct(){},acknowledgeCartProduct(){},updateCart(){},...options.context};
 context.markCartProductsUnavailable=ids=>{for(const id of ids)if(context.ui.cart[id])context.ui.cartProductState[id]="unavailable"};
 context.patch=update=>Object.assign(context.ui,update);context.setUI=update=>Object.assign(context.ui,typeof update==="function"?update(context.ui):update);
 let buyAgainProducts=[],serverFee=30000;
 const defaultQuote=async input=>{
  if(input.coupon_code&&options.services?.previewStoreVoucher)return {...await options.services.previewStoreVoucher(input),deliveryDate:input.delivery_date,shippingDiscountReason:null};
  const lines=input.lines.map(line=>{
   const p=buyAgainProducts.find(p=>p?.id===line.product_id)??context.data.storeProducts[line.product_id]??product;
   const quotaQuantity=line.use_quota&&p.csa_quota_group?Math.min(line.quantity,2):0;
   const sale_mode=line.sale_mode??"unit",price_basis_quantity=sale_mode==="weight"?1000:1;
   const cash_subtotal_vnd=Math.round((line.quantity-quotaQuantity)*p.retail_price_vnd/price_basis_quantity);
   return {product_id:line.product_id,quantity:line.quantity,use_quota:line.use_quota,expected_unit_price_vnd:p.retail_price_vnd,
    expected_available_quantity:p.available_quantity,expected_quota_quantity:quotaQuantity,sale_mode,price_basis_quantity,cash_subtotal_vnd};
  });
  const subtotal=lines.reduce((sum,line)=>sum+line.cash_subtotal_vnd,0);
  const fee=serverFee;
  return {deliveryDate:input.delivery_date,shippingDiscountReason:null,subtotalVnd:subtotal,eligibleSubtotalVnd:subtotal,discountAmountVnd:0,shippingFeeVnd:fee,totalVnd:subtotal+fee,coupon:null,voucherQuote:null,shippingAddressUpdatedAt:input.guest?null:context.data.shippingAddress?.updatedAt,shippingAddressVersion:input.guest?undefined:context.data.shippingAddress?.shippingAddressVersion,lines};
 };
 const storage=options.storage??new Map();
 const r=runtime("src/screens/Checkout.tsx",{...options,storage,context,services:{getStoreDeliveryDates:async()=>({serverTime:"2026-11-01T00:00:00Z",dates:Array.from({length:8},(_,i)=>({date:`2026-11-0${i+1}`,freeShipping:false}))}),getStoreQuote:defaultQuote,getShippingQuote:async()=>({supported:true,shippingFeeVnd:30000}),getStoreQuota:async()=>({active:false,products:[]}),...options.services,getStoreQuote:async(input,version,saleConfigurationVersion)=>{
  const quote=await (options.services?.getStoreQuote??defaultQuote)(input,version,saleConfigurationVersion);
  return {...quote,lines:quote.lines.map(line=>({
   sale_mode:"unit",price_basis_quantity:1,
   expected_sale_configuration_fingerprint:input.lines.find(requested=>requested.product_id===line.product_id)?.expected_sale_configuration_fingerprint,...line,
   cash_subtotal_vnd:Math.round((line.quantity-line.expected_quota_quantity)*line.expected_unit_price_vnd/(line.price_basis_quantity??1)),
  }))};
 },getShippingQuote:async(...args)=>{const result=await (options.services?.getShippingQuote??(async()=>({supported:true,shippingFeeVnd:30000})))(...args);serverFee=result.shippingFeeVnd;return result},...(options.services?.prepareBuyAgain?{prepareBuyAgain:async(...args)=>{const rows=await options.services.prepareBuyAgain(...args);buyAgainProducts=rows.map(row=>row.product);return rows}}:{})}});
 const {verifyCartProduct}=r.productVerification;
 const cartReview=loadStoreDependency("@/store/cart-checkout"),persistence=loadStoreModule(new URL("../src/state/cart-persistence.ts",import.meta.url));
 const persist=()=>persistence.saveCart({setItem:(k,v)=>storage.set(k,v)},context.ui.cart,context.ui.cartWeightDrafts??{});
 context.recordCartSaleConflict=(conflict,snapshot)=>{
  context.ui.cart=cartReview.recordCartSaleConflict(context.ui.cart,conflict,snapshot);
  for(const [id,line] of Object.entries(context.ui.cart))if(line.saleConfigurationReview){context.ui.cartProductNotice[id]=line.saleConfigurationReview.kind;if(line.saleConfigurationReview.kind==="sale_mode_changed")context.ui.cartProductState[id]="sale_mode_changed";}
  persist();
 };
 context.acknowledgeCartProduct=id=>{
  const entry=context.ui.cart[id],accepted=cartReview.acknowledgeCartSaleConfiguration(entry,context.data.storeProducts[id]?.sale_configuration_fingerprint);
  if(accepted===entry)return;
  context.ui.cart[id]=accepted;delete context.ui.cartProductNotice[id];persist();
 };
 context.refreshCheckoutProducts=async(ids,isCurrent)=>{
  await Promise.all(ids.map(async id=>{
   const cached=context.data.storeProducts[id];
   if(!cached||!isCurrent())return;
   const result=await verifyCartProduct({id,cached,locale:context.ui.locale},{isCurrent,version:2});
   if(!result||!isCurrent())return;
   if(result==="error")throw Error("refresh_failed");
   if(result==="unavailable"){context.markCartProductsUnavailable([id]);return;}
   context.data.storeProducts[id]=result;
   context.storeAvailability[id]=result.available_quantity;
   if(context.ui.cart[id]){
    context.ui.cartProductState[id]="ready";
    const reviewed=cartReview.reviewCartSaleConfiguration(context.ui.cart[id],result.sale_mode??"unit",result.sale_configuration_fingerprint);
    context.ui.cart[id]=reviewed;
    if(reviewed.saleConfigurationReview){context.ui.cartProductNotice[id]=reviewed.saleConfigurationReview.kind;if(reviewed.saleConfigurationReview.kind==="sale_mode_changed")context.ui.cartProductState[id]="sale_mode_changed";}
    persist();
   }
  }));
 };
 const settle=r.settle;
 r.settle=async()=>{await settle();if(options.autoSelect!==false){const radio=nodes(r.tree).find(n=>n.type==="input"&&n.props.name==="store-delivery-date");if(radio&&!nodes(r.tree).some(n=>n.type==="input"&&n.props.name==="store-delivery-date"&&n.props.checked)){radio.props.onChange();r.render();await settle();}}};
 return r;
}
const confirm=r=>nodes(r.tree).find(n=>n.type==="Button"&&/Tiếp tục|Kiểm tra lại đơn/.test(text(n)));

test("sale configuration requote requires acknowledgement and preserves exact guarded replay",async()=>{
 const sent=[],storage=new Map(),changed={...product,unit_size:"0.500",sale_configuration_fingerprint:NEXT_SALE_FINGERPRINT};
 const r=checkout({storage,fetcher:async()=>detailResponse(changed),services:{
  createStoreCheckout:async(payload,version,guard)=>{
   sent.push({payload,version,guard});
   if(sent.length===1)throw new ApiError(409,{reason:"sale_configuration_changed",product_id:PRODUCT_ID});
   throw Error("offline");
  },
 }});
 r.render("Checkout");await r.settle();
 await confirm(r).props.onClick();await r.settle();
 assert.equal(sent.length,1);
 assert.equal(sent[0].guard,1);
 assert.equal(sent[0].payload.lines[0].expected_sale_configuration_fingerprint,SALE_FINGERPRINT);
 assert.equal(confirm(r).props.disabled,true);
 assert.match(text(r.tree),/Cấu hình bán đã thay đổi/);
 assert.equal(storage.has("nfv_store_checkout_intent_v1:guest"),false);
 nodes(r.tree).find(n=>n.type==="Button"&&text(n).trim()==="Dùng thông tin mới").props.onClick();
 r.render();await r.settle();
 nodes(r.tree).find(n=>n.type==="Button"&&text(n).trim()==="Xác nhận thông tin mới").props.onClick();
 r.render();await r.settle();
 await confirm(r).props.onClick();await r.settle();
 assert.equal(sent.length,2);
 assert.notEqual(sent[0].payload.idempotency_key,sent[1].payload.idempotency_key);
 assert.equal(sent[1].payload.lines[0].expected_sale_configuration_fingerprint,NEXT_SALE_FINGERPRINT);
 r.dispose();

 const restored=checkout({storage,services:{
  getStoreQuote:async()=>{throw Error("must_replay_without_quote")},
  createStoreCheckout:async(payload,version,guard)=>{sent.push({payload,version,guard});return order()},
 }});
 restored.render("Checkout");await restored.settle();
 await confirm(restored).props.onClick();await restored.settle();
 assert.equal(sent.length,3);
 assert.equal(JSON.stringify(sent[2]),JSON.stringify(sent[1]));
 restored.dispose();
});

test("a late quote cannot authorize checkout after the buyer's sale configuration changes",async()=>{
 const pending=deferred(),quotes=[],orders=[];
 const r=checkout({services:{
  getStoreQuote:(input,version,guard)=>{quotes.push({input,version,guard});return pending.promise;},
  createStoreCheckout:async body=>{orders.push(body);return order()},
 }});
 r.render("Checkout");await r.settle();
 const submit=confirm(r).props.onClick();await tick();
 assert.equal(quotes[0].guard,1);
 r.context.data.storeProducts[PRODUCT_ID]={...product,unit_size:"0.500",sale_configuration_fingerprint:NEXT_SALE_FINGERPRINT};
 r.context.ui.cartProductNotice[PRODUCT_ID]="sale_configuration_changed";
 r.render();r.flush();
 pending.resolve(authoritativeQuote(quotes[0].input));await submit;await r.settle();
 assert.equal(orders.length,0);
 assert.equal(confirm(r).props.disabled,true);
 r.dispose();
});

test("checkout waits for cart hydration before deciding that the cart is empty",()=>{
 const r=checkout({context:{cartHydrated:false,ui:{locale:"vi",cart:{},applyCSA:{},cartProductState:{},cartProductNotice:{},accountFetchState:{}}}});
 r.render("Checkout");const state=nodes(r.tree).find(n=>n.type==="DataState");assert.equal(state.props.kind,"loading");r.dispose();
});

test("checkout hides the transfer total while shipping is unresolved",()=>{
 const r=checkout();r.render("Checkout");assert.ok(nodes(r.tree).some(n=>n.type==="DataState"&&n.props.kind==="loading"));r.flush();r.render();assert.ok(!nodes(r.tree).some(n=>n.type==="MoneyLine"&&n.props.label==="Tổng đơn hàng"));r.dispose();
});

test("checkout exposes product refresh failure with a working retry",async()=>{
 let retried=false;const r=checkout();r.context.ui.cartProductState[PRODUCT_ID]="error";r.context.retryCartProduct=()=>{retried=true};
 r.render("Checkout");await r.settle();assert.equal(confirm(r).props.disabled,true);
 const retry=nodes(r.tree).find(n=>n.type==="DataState"&&n.props.kind==="error");assert.ok(retry);retry.props.action.onClick();assert.ok(retried);r.dispose();
});

test("retry after a failed requote reloads product data before allowing confirmation",async()=>{
 let requests=0;const r=checkout({fetcher:async()=>{if(++requests===1)throw Error("offline");return detailResponse({...product,retail_price_vnd:50000})},services:{createStoreCheckout:async()=>{throw new ApiError(409,{reason:"price_changed"})}}});
 r.render("Checkout");await r.settle();confirm(r).props.onClick();await tick();r.render();
 const retry=nodes(r.tree).find(n=>n.type==="DataState"&&n.props.kind==="error");assert.ok(retry);retry.props.action.onClick();await r.settle();
 assert.equal(r.context.data.storeProducts[PRODUCT_ID].retail_price_vnd,50000);
 const accept=nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới"));assert.equal(accept.props.disabled,false);accept.props.onClick();r.render();assert.equal(confirm(r).props.disabled,false);r.dispose();
});

test("checkout requotes changed stock and requires explicit confirmation before creating another attempt",async()=>{
 const payloads=[];
 const r=checkout({
  fetcher:async()=>detailResponse({...product,available_quantity:4}),
  services:{createStoreCheckout:async payload=>{
   payloads.push(payload);
   if(payloads.length===1)throw new ApiError(409,{reason:"stock_changed",product_id:PRODUCT_ID,available_quantity:4});
   return order();
  },storeOrderHref:()=>"/done"},
 });
 try{
  r.context.ui.cart[PRODUCT_ID]=unitCartLine(2);
  r.render("Checkout");await r.settle();
  await confirm(r).props.onClick();await r.settle();
  assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,2);
  assert.equal(r.context.data.storeProducts[PRODUCT_ID].available_quantity,4);
  assert.match(text(r.tree),/Tồn kho vừa thay đổi/);
  assert.equal(confirm(r).props.disabled,true);
  await confirm(r).props.onClick();
  assert.equal(payloads.length,1);
  const accept=nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới"));
  assert.equal(accept.props.disabled,false);
  accept.props.onClick();await r.settle();
  await confirm(r).props.onClick();
  assert.equal(payloads.length,2);
  assert.equal(payloads[0].lines[0].expected_available_quantity,10);
  assert.equal(payloads[1].lines[0].expected_available_quantity,4);
  assert.equal(payloads[1].lines[0].quantity,2);
  assert.notEqual(payloads[1].idempotency_key,payloads[0].idempotency_key);
 }finally{r.dispose()}
});

test("a stock rejection from the quote blocks creation and keeps the requested quantity",async()=>{
 let quotes=0,submits=0;
 const failure=new ApiError(409,{product_id:PRODUCT_ID,available_quantity:1});
 failure.code="store_stock_changed";
 const r=checkout({
  fetcher:async()=>detailResponse({...product,available_quantity:1}),
  services:{getStoreQuote:async()=>{quotes++;throw failure},createStoreCheckout:async()=>{submits++;return order()}},
 });
 try{
  r.context.ui.cart[PRODUCT_ID]=unitCartLine(2);
  r.render("Checkout");await r.settle();
  await confirm(r).props.onClick();await r.settle();
  assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,2);
  assert.equal(r.context.data.storeProducts[PRODUCT_ID].available_quantity,1);
  assert.equal(confirm(r).props.disabled,true);
  const accept=nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới"));
  assert.equal(accept.props.disabled,true);
  await confirm(r).props.onClick();
  assert.equal(quotes,1);
  assert.equal(submits,0);
 }finally{r.dispose()}
});

test("a discontinued basket item discovered during quote can be removed before any checkout POST",async()=>{
 let quotes=0,submits=0;
 const failure=new ApiError(400);
 failure.code="store_product_changed";
 const r=checkout({
  fetcher:async()=>({ok:false,status:404}),
  services:{getStoreQuote:async()=>{quotes++;throw failure},createStoreCheckout:async()=>{submits++;return order()}},
 });
 try{
  r.context.updateCart=(id,delta)=>{if(r.context.ui.cart[id].quantity+delta===0)delete r.context.ui.cart[id]};
  r.render("Checkout");await r.settle();
  await confirm(r).props.onClick();await r.settle();
  assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,1);
  assert.equal(r.context.ui.cartProductState[PRODUCT_ID],"unavailable");
  const unavailable=nodes(r.tree).find(n=>n.type==="DataState"&&n.props.title==="Sản phẩm không còn bán");
  assert.equal(confirm(r).props.disabled,true);
  await confirm(r).props.onClick();
  assert.equal(quotes,1);
  assert.equal(submits,0);
  unavailable.props.action.onClick();await r.settle();
  assert.equal(r.context.ui.cart[PRODUCT_ID],undefined);
  assert.equal(confirm(r),undefined);
 }finally{r.dispose()}
});

test("checkout verifies a renamed product through its catalog slug",async()=>{
 const reads=[],failure=new ApiError(400);
 failure.code="store_product_changed";
 const r=checkout({
  fetcher:async url=>{
   reads.push(url);
   return url.includes("/rau-moi?")?detailResponse({...product,slug:"rau-moi",retail_price_vnd:50000}):{ok:false,status:404};
  },
  services:{getStoreQuote:async()=>{throw failure}},
 });
 r.context.data.storeProducts[PRODUCT_ID]={...product,catalogSlug:"rau-moi"};
 try{
  r.render("Checkout");await r.settle();
  await confirm(r).props.onClick();await r.settle();
  assert.deepEqual(reads,["/api/store/products/rau-moi?locale=vi&retry=1"]);
  assert.equal(r.context.data.storeProducts[PRODUCT_ID].slug,"rau-moi");
  assert.equal(r.context.data.storeProducts[PRODUCT_ID].retail_price_vnd,50000);
  assert.equal(r.context.ui.cartProductState[PRODUCT_ID],"ready");
  assert.equal(confirm(r).props.disabled,true);
  assert.equal(nodes(r.tree).find(n=>n.type==="Button"&&text(n)==="Xác nhận thông tin mới").props.disabled,false);
 }finally{r.dispose()}
});

test("checkout verifies the saved slug when the catalog slug returns 404",async()=>{
 const reads=[],failure=new ApiError(400);
 failure.code="store_product_changed";
 const r=checkout({
  fetcher:async url=>{
   reads.push(url.split("?")[0]);
   return url.includes("/rau-cu?")?{ok:false,status:404}:detailResponse({...product,retail_price_vnd:50000});
  },
  services:{getStoreQuote:async()=>{throw failure}},
 });
 const markedUnavailable=[];
 const markUnavailable=r.context.markCartProductsUnavailable;
 r.context.markCartProductsUnavailable=ids=>{markedUnavailable.push(...ids);markUnavailable(ids)};
 r.context.data.storeProducts[PRODUCT_ID]={...product,catalogSlug:"rau-cu"};
 try{
  r.render("Checkout");await r.settle();
  await confirm(r).props.onClick();await r.settle();
  assert.deepEqual(reads,["/api/store/products/rau-cu","/api/store/products/rau"]);
  assert.deepEqual(markedUnavailable,[]);
  assert.equal(r.context.data.storeProducts[PRODUCT_ID].retail_price_vnd,50000);
  assert.equal(r.context.ui.cartProductState[PRODUCT_ID],"ready");
 }finally{r.dispose()}
});

test("checkout does not cache a different product when the saved slug has been reused",async()=>{
 const reads=[],failure=new ApiError(400),catalog=deferred();
 failure.code="store_product_changed";
 const r=checkout({
  fetcher:async url=>{
   reads.push(url);
   return url.includes("/rau-moi?")?catalog.promise:detailResponse({...product,id:OTHER_PRODUCT_ID});
  },
  services:{getStoreQuote:async()=>{throw failure}},
 });
 r.context.data.storeProducts[PRODUCT_ID]={...product,catalogSlug:"rau-moi"};
 try{
  r.render("Checkout");await r.settle();
  await confirm(r).props.onClick();await r.settle();
  assert.equal(r.context.ui.cartProductState[PRODUCT_ID],"ready");
  assert.equal(confirm(r).props.disabled,true);
  catalog.resolve({ok:false,status:404});await r.settle();
  assert.equal(r.context.data.storeProducts[OTHER_PRODUCT_ID],undefined);
  assert.deepEqual(reads,["/api/store/products/rau-moi?locale=vi&retry=1","/api/store/products/rau?locale=vi&retry=1"]);
  assert.equal(r.context.ui.cartProductState[PRODUCT_ID],"unavailable");
  assert.equal(confirm(r).props.disabled,true);
 }finally{catalog.resolve({ok:false,status:404});r.dispose()}
});

test("checkout keeps an invalid detail response retryable when the alternate slug is missing",async()=>{
 const failure=new ApiError(400);
 failure.code="store_product_changed";
 const r=checkout({
  fetcher:async url=>url.includes("/rau-moi?")?{ok:false,status:404}:{ok:true,status:200,json:async()=>({data:{id:PRODUCT_ID}})},
  services:{getStoreQuote:async()=>{throw failure}},
 });
 r.context.data.storeProducts[PRODUCT_ID]={...product,catalogSlug:"rau-moi"};
 try{
  r.render("Checkout");await r.settle();
  await confirm(r).props.onClick();await r.settle();
  const error=nodes(r.tree).find(n=>n.type==="DataState"&&n.props.title==="Chưa thể tải dữ liệu checkout.");
  assert.equal(error?.props.action?.label,"Thử lại");
  assert.equal(r.context.ui.cartProductState[PRODUCT_ID],"ready");
  assert.equal(r.context.data.storeProducts[PRODUCT_ID].retail_price_vnd,40000);
  assert.equal(confirm(r).props.disabled,true);
 }finally{r.dispose()}
});

test("checkout keeps a known discontinued item removable when another product refresh fails",async()=>{
 const other={...product,id:"22222222-2222-4222-8222-222222222222",slug:"other",name:"Khác"};
 const discontinued=deferred(),reads=[],created=[];
 const failure=new ApiError(400);failure.code="store_product_changed";
 let offline=true,quotes=0;
 const r=checkout({
  fetcher:async url=>{
   reads.push(url);
   if(url.includes("/rau?"))return discontinued.promise;
   if(offline)throw Error("offline");
   return detailResponse(other);
  },
  services:{
   getStoreQuote:async input=>{if(++quotes===1)throw failure;return authoritativeQuote(input,{fee:30000})},
   createStoreCheckout:async payload=>{created.push(payload);return order()},
   storeOrderHref:()=>"/done",
  },
 });
 r.context.data.storeProducts[other.id]=other;
 r.context.ui.cart[other.id]=unitCartLine(1);
 r.context.ui.cartProductState[other.id]="ready";
 r.context.updateCart=(id,delta)=>{if(r.context.ui.cart[id].quantity+delta===0)delete r.context.ui.cart[id]};
 const loadFailure=()=>nodes(r.tree).find(n=>n.type==="DataState"&&n.props.title==="Chưa thể tải dữ liệu checkout.");
 try{
  r.render("Checkout");await r.settle();
  await confirm(r).props.onClick();await r.settle();
  assert.ok(loadFailure());
  assert.equal(r.context.ui.cartProductState[other.id],"ready");
  discontinued.resolve({ok:false,status:404});await r.settle();

  const unavailable=nodes(r.tree).find(n=>n.type==="DataState"&&n.props.title==="Sản phẩm không còn bán");
  assert.equal(unavailable?.props.action?.label,"Xóa");
  unavailable.props.action.onClick();await r.settle();
  assert.equal(confirm(r).props.disabled,true);
  assert.equal(created.length,0);

  offline=false;
  loadFailure().props.action.onClick();await r.settle();
  assert.equal(reads.filter(url=>url.includes("/rau?")).length,1);
  assert.equal(confirm(r).props.disabled,true);
  const accept=nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới"));
  assert.equal(accept.props.disabled,false);
  accept.props.onClick();await r.settle();
  await confirm(r).props.onClick();
  assert.deepEqual(created.flatMap(payload=>payload.lines.map(line=>line.product_id)),[other.id]);
 }finally{r.dispose()}
});

test("a late 404 from a failed requote cannot override a newer retry or start a slug fallback",async()=>{
 const late=deferred(),reads=[],other={...product,id:OTHER_PRODUCT_ID,slug:"other"};
 const failure=new ApiError(400);failure.code="store_product_changed";
 let offline=true;
 const r=checkout({
  fetcher:async url=>{
   reads.push(url.split("?")[0]);
   if(url.includes("/other?")){
    if(offline)throw Error("offline");
    return detailResponse(other);
   }
   if(offline)return late.promise;
   return detailResponse({...product,slug:"rau-moi",retail_price_vnd:50000});
  },
  services:{getStoreQuote:async()=>{throw failure}},
 });
 r.context.data.storeProducts[PRODUCT_ID]={...product,catalogSlug:"rau-moi"};
 r.context.data.storeProducts[other.id]=other;
 r.context.ui.cart[other.id]=unitCartLine(1);
 r.context.ui.cartProductState[other.id]="ready";
 try{
  r.render("Checkout");await r.settle();
  await confirm(r).props.onClick();await r.settle();
  const retry=nodes(r.tree).find(n=>n.type==="DataState"&&n.props.title==="Chưa thể tải dữ liệu checkout.");
  offline=false;
  retry.props.action.onClick();await r.settle();
  assert.equal(r.context.data.storeProducts[PRODUCT_ID].retail_price_vnd,50000);

  late.resolve({ok:false,status:404});await r.settle();
  assert.equal(reads.includes("/api/store/products/rau"),false);
  assert.equal(r.context.ui.cartProductState[PRODUCT_ID],"ready");
  assert.equal(r.context.data.storeProducts[PRODUCT_ID].retail_price_vnd,50000);
 }finally{late.resolve({ok:false,status:404});r.dispose()}
});

test("a verified detail body arriving after a session change cannot update the cart cache",async()=>{
 const body=deferred(),failure=new ApiError(400);
 failure.code="store_product_changed";
 let readingBody=false;
 const r=addressCheckout({
  fetcher:async()=>({ok:true,status:200,json:()=>{readingBody=true;return body.promise}}),
  services:{getStoreQuote:async()=>{throw failure}},
 });
 try{
  r.render("Checkout");await r.settle();
  await confirm(r).props.onClick();await r.settle();
  assert.equal(readingBody,true);
  r.auth.session={subject:"B"};
  r.context.accountSessionKey="B";
  r.render();await r.settle();
  body.resolve(await detailResponse({...product,retail_price_vnd:99000}).json());await r.settle();
  assert.equal(r.context.data.storeProducts[PRODUCT_ID].retail_price_vnd,40000);
  assert.equal(nodes(r.tree).some(n=>n.type==="Button"&&text(n)==="Xác nhận thông tin mới"),false);
 }finally{body.resolve({});r.dispose()}
});

test("an unsupported shipping result is explained and cannot be submitted",async()=>{
 const r=checkout({services:{getShippingQuote:async()=>({supported:false,shippingFeeVnd:null})}});
 r.render("Checkout");await r.settle();assert.equal(confirm(r).props.disabled,true);assert.match(text(r.tree),/chưa được hỗ trợ giao hàng/);r.dispose();
});

test("a delayed order-list response from the previous owner cannot replace the new list",async()=>{
 const old=deferred(),fresh=deferred(),auth={status:"authenticated",session:{subject:"A"}};let calls=0;
 const r=runtime("src/screens/AccountOrders.tsx",{auth,context:{ui:{locale:"vi"},navigate(){}},services:{getStoreOrders:()=>++calls===1?old.promise:fresh.promise}});
 r.render("OrdersView");r.flush();auth.session={subject:"B"};r.render();r.flush();fresh.resolve({items:[order("NEW")],meta:{total:1}});await r.settle();
 old.resolve({items:[order("OLD")],meta:{total:1}});await r.settle();assert.ok(nodes(r.tree).some(n=>n.props?.children==="NEW"));assert.ok(!nodes(r.tree).some(n=>n.props?.children==="OLD"));r.dispose();
});

test("checkout rejects duplicate clicks synchronously and retains its key for a network retry",async()=>{
 const pending=deferred(),payloads=[];const r=checkout({services:{createStoreCheckout:payload=>{payloads.push(payload);return pending.promise}}});
 r.render("Checkout");await r.settle();const button=confirm(r);button.props.onClick();button.props.onClick();await tick();assert.equal(payloads.length,1);
 pending.reject(Error("offline"));await tick();r.render();confirm(r).props.onClick();await tick();assert.equal(payloads.length,2);assert.equal(payloads[1].idempotency_key,payloads[0].idempotency_key);r.dispose();
});

test("checkout does not publish a previous session's completed order or clear its cart",async()=>{
 const pending=deferred(),auth={status:"guest",session:null};let sent=0;
 const r=checkout({auth,services:{createStoreCheckout:()=>{sent++;return pending.promise}}});
 r.render("Checkout");await r.settle();confirm(r).props.onClick();await tick();assert.equal(sent,1);auth.status="authenticated";auth.session={subject:"B"};r.render();r.flush();
 pending.resolve(order());await tick();r.render();assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,1);r.dispose();
});

test("changing checkout owner hides the old address and waits for the new owner's quota",async()=>{
 const pending=deferred(),auth={status:"authenticated",session:{subject:"A"}};let requests=0;
 const address={name:"Owner A",phone:guest.phone,provinceCode:"66",wardCode:"1",detail:guest.address,updatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION,isSupported:true};
 const r=checkout({auth,context:{accountSessionKey:"A",data:{authenticated:true,shippingAddress:address,storeProducts:{[PRODUCT_ID]:{...product,csa_quota_group:{id:"g",cost:1}}}}},services:{getStoreQuota:()=>++requests===1?Promise.resolve({active:true,products:[{productId:"g",availableUnits:1}]}):pending.promise}});
 r.context.ui.accountFetchState.address="ready";r.context.ui.applyCSA={[PRODUCT_ID]:true};r.render("Checkout");await r.settle();
 assert.equal(nodes(r.tree).find(n=>n.type==="MoneyLine"&&n.props.label==="Tổng đơn hàng").props.value,"30000");
 auth.session={subject:"B"};r.render();assert.ok(!text(r.tree).includes("Owner A"));r.flush();assert.equal(r.context.ui.applyCSA[PRODUCT_ID],undefined);
 r.context.accountSessionKey="B";r.context.data.shippingAddress={...address,name:"Owner B"};r.render();
 assert.ok(!nodes(r.tree).some(n=>n.type==="MoneyLine"&&n.props.label==="Tổng đơn hàng"));
 assert.ok(nodes(r.tree).some(n=>n.type==="DataState"&&n.props.kind==="loading"));
 pending.resolve({active:false,products:[]});await r.settle();assert.equal(nodes(r.tree).find(n=>n.type==="MoneyLine"&&n.props.label==="Tổng đơn hàng").props.value,"70000");r.dispose();
});

test("returning to Store Checkout with the same account keeps the selected CSA quota",async()=>{
 const auth={status:"authenticated",session:{subject:"A"},lastConfirmedSubject:"A"};
 const address={name:"Owner A",phone:guest.phone,provinceCode:"66",wardCode:"1",detail:guest.address,updatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION,isSupported:true};
 const sent=[];
 const r=checkout({auth,context:{accountSessionKey:"A",data:{authenticated:true,shippingAddress:address,storeProducts:{[PRODUCT_ID]:{...product,csa_quota_group:{id:"g",cost:1}}}}},services:{getStoreQuota:async()=>({active:true,products:[{productId:"g",availableUnits:1}]}),createStoreCheckout:async payload=>{sent.push(payload);return order()}}});
 const quotaCheckbox=()=>nodes(nodes(r.tree).find(node=>node.type==="StoreProductRow")?.props.actions).find(node=>node.type==="input"&&node.props.type==="checkbox");
 r.context.ui.accountFetchState.address="ready";
 r.render("Checkout");await r.settle();
 quotaCheckbox().props.onChange({target:{checked:true}});r.render();await r.settle();
 assert.equal(quotaCheckbox().props.checked,true);

 Object.assign(auth,{status:"checking",session:null});
 r.render();await r.settle();
 assert.ok(!text(r.tree).includes("Owner A"));
 assert.equal(confirm(r),undefined);
 Object.assign(auth,{status:"authenticated",session:{subject:"A"}});
 r.render();await r.settle();
 assert.equal(quotaCheckbox().props.checked,true);

 // The context drops account data after a failed check. A retry for A still restores the draft.
 Object.assign(auth,{status:"checking",session:null});r.render();await r.settle();
 auth.status="error";r.render();r.flush();
 r.context.accountSessionKey="error";r.context.ui.applyCSA={};r.context.data.shippingAddress=null;
 r.render();await r.settle();
 assert.ok(nodes(r.tree).some(node=>node.type==="DataState"&&node.props.kind==="error"));
 assert.equal(confirm(r),undefined);
 auth.status="checking";r.render();r.flush();
 Object.assign(auth,{status:"authenticated",session:{subject:"A"}});
 r.context.accountSessionKey="A";r.context.data.shippingAddress=address;
 r.render();await r.settle();
 assert.equal(quotaCheckbox().props.checked,true);
 assert.equal(sent.length,0);
 await confirm(r).props.onClick();
 assert.equal(sent.length,1);
 assert.equal(sent[0].lines[0].use_quota,true);
 r.dispose();
});

function addressCheckout(options={}){
 const auth={status:"authenticated",session:{subject:"A"}};
 const r=checkout({...options,auth,context:{accountSessionKey:"A",data:{authenticated:true,storeProducts:{[PRODUCT_ID]:{...product}},shippingAddress:{name:"Khách thử",phone:guest.phone,provinceCode:"66",wardCode:"1",detail:guest.address,updatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION,isSupported:true}}}});
 r.context.ui.accountFetchState.address="ready";return r;
}

for(const field of ["phone","name"]){
 test(`a saved address without a ${field} opens account settings before checkout`,async()=>{
  const navigations=[],storage=new Map();
  const r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,onNavigate:href=>navigations.push(href)});
  r.context.data.shippingAddress[field]="";
  try{
   r.render("Checkout");await r.settle();
   assert.equal(confirm(r).props.disabled,true);
   const edit=nodes(r.tree).find(node=>node.type==="Button"&&text(node).trim()===(field==="phone"?"Thêm số điện thoại":"Bổ sung họ tên"));
   assert.ok(edit);edit.props.onClick();assert.equal(navigations.length,1);
   const target=new URL(navigations[0],"https://site.test"),saved=JSON.parse(storage.get(CONTINUATION_KEY));
   assert.equal(target.pathname,"/api/auth/account");assert.equal(target.searchParams.get("returnTo"),"/store/checkout/vi?resume="+saved.id);
   assert.equal(saved.owner,CONTINUATION_OWNER);assert.equal([...storage.keys()].some(key=>key.startsWith("nfv_store_checkout_intent_v1:")),false);
  }finally{r.dispose()}
 });
}

test("checkout refreshes and reconfirms changed contact with the same saved address timestamp",async()=>{
 const sent=[],refresh=deferred(),newVersion="b".repeat(64);let refreshes=0;
 const r=addressCheckout({services:{
  getStoreQuote:async input=>({...authoritativeQuote(input,{fee:30000}),shippingAddressVersion:newVersion}),
  createStoreCheckout:async payload=>{sent.push(payload);return order()},
 }});
 r.context.refreshResource=async resource=>{
  assert.equal(resource,"address");refreshes++;
  await refresh.promise;
  r.context.data.shippingAddress={...r.context.data.shippingAddress,name:"Tên đã đổi",shippingAddressVersion:newVersion};
 };
 try{
  r.render("Checkout");await r.settle();
  const confirmOrder=confirm(r).props.onClick();
  await r.settle();
  assert.equal(sent.length,0);
  assert.equal(refreshes,1);
  assert.equal(confirm(r).props.disabled,true);
  const accept=()=>nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới"));
  assert.equal(accept().props.disabled,true);
  refresh.resolve();
  await confirmOrder;await r.settle();
  assert.match(text(r.tree),/Tên đã đổi/);
  assert.equal(accept().props.disabled,false);
  accept().props.onClick();r.render();
  await confirm(r).props.onClick();
  assert.equal(sent.length,1);
  assert.equal(sent[0].shipping_address_version,newVersion);
 }finally{r.dispose()}
});

test("a slow requote cannot overwrite shipping resolved for the updated saved address",async()=>{
 const products=deferred();const r=addressCheckout({fetcher:()=>products.promise,services:{createStoreCheckout:async()=>{throw new ApiError(409,{reason:"shipping_address_changed"})},getShippingQuote:async province=>({supported:true,shippingFeeVnd:province==="77"?50000:30000})}});
 r.context.refreshResource=async()=>{r.context.data.shippingAddress={...r.context.data.shippingAddress,provinceCode:"77",wardCode:"2",updatedAt:"2026-11-02T00:00:00Z"}};
 r.render("Checkout");await r.settle();confirm(r).props.onClick();await tick();await r.settle();
 products.resolve(detailResponse(product));await r.settle();
 assert.equal(nodes(r.tree).find(n=>n.type==="MoneyLine"&&n.props.label==="Tổng đơn hàng").props.value,"90000");
 assert.equal(nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới")).props.disabled,false);r.dispose();
});

test("a failed saved-address refresh cannot publish or accept a final requote",async()=>{
 const r=addressCheckout({fetcher:async()=>detailResponse(product),services:{createStoreCheckout:async()=>{throw new ApiError(409,{reason:"shipping_address_changed"})}}});
 r.context.refreshResource=async()=>{r.context.ui.accountFetchState.address="error"};
 r.render("Checkout");await r.settle();confirm(r).props.onClick();await tick();await r.settle();
 assert.equal(nodes(r.tree).find(n=>n.type==="MoneyLine"&&n.props.label==="Tổng đơn hàng").props.value,"—");
 assert.equal(nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới")).props.disabled,true);r.dispose();
});

test("order core preserves a verified snapshot on generic 404 and retires it on semantic denial",async()=>{
 let reason=new ApiError("backend_route_not_allowed",404);
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>{throw reason}}});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:order()});await r.settle();
  r.focus();await r.settle();
  assert.ok(nodes(r.tree).some(n=>n.type==="StorePageHeading"));
  reason=new ApiError("store_order_not_found",404);
  r.focus();await r.settle();
  assert.ok(!nodes(r.tree).some(n=>n.type==="StorePageHeading"));
 }finally{r.dispose()}
});

test("order core aborts a stale read and never expires the same session for an old order",async()=>{
 const pending=deferred();let expireCalls=0,signal;
 const auth={status:"authenticated",session:{subject:"OWNER"},expire(){expireCalls++}};
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{auth,services:{
  getStoreOrder:(id,requestSignal)=>{if(id==="A"){signal=requestSignal;return pending.promise}return Promise.resolve(order("B"))},
 }});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:order()});await r.settle();
  r.focus();
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"B"},locale:"vi"});await r.settle();
  assert.equal(signal?.aborted,true);
  pending.reject(new ApiError(401));await r.settle();
  assert.equal(expireCalls,0);
  assert.match(text(r.tree),/Đơn hàng B/);
 }finally{r.dispose()}
});

test("order core rejects a response with a different order id before presenting it",async()=>{
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>order("OTHER")}});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi"});await r.settle();
  assert.doesNotMatch(text(r.tree),/OTHER/);
  assert.ok(nodes(r.tree).some(n=>n.type==="DataState"&&n.props.kind==="error"));
 }finally{r.dispose()}
});

test("lookup consumes its seed once, ignores account verification and retires on a changed lookup session",async()=>{
 let reads=0,consumed=0,retired=0,expired=0;
 const auth={status:"authenticated",session:{subject:"OWNER"},expire(){expired++}};
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{auth,services:{
  currentLookupStoreOrder:async()=>{reads++;return order("OTHER")},
  getStoreOrder:async()=>{throw Error("lookup must not read through owner access")},
 }});
 try{
  const access={mode:"lookup",orderId:"A",entryId:1};
  const props={access,locale:"vi",initialOrder:order(),onInitialOrderConsumed:()=>{consumed++},onRetired:()=>{retired++}};
  r.render("StoreOrderDetail",props);await r.settle();
  assert.equal(consumed,1);
  assert.equal(reads,0);
  auth.status="checking";auth.session=null;
  r.render("StoreOrderDetail",{...props,initialOrder:undefined});await r.settle();
  assert.match(text(r.tree),/Đơn hàng A/);
  r.focus();await r.settle();
  assert.equal(reads,1);
  assert.equal(retired,1);
  assert.equal(expired,0);
  assert.doesNotMatch(text(r.tree),/Đơn hàng A|OTHER/);
  r.focus();r.fireInterval(30000);await r.settle();
  assert.equal(reads,1);
 }finally{r.dispose()}
});

test("a retired lookup reports whether its Detail owned focus before the DOM was removed",async(t)=>{
 for(const [name,inside,inert] of [["Detail control",true,false],["Header control",false,false],["overlay control",false,true],["inert Detail",true,true]])await t.test(name,async()=>{
  const pending=deferred(),retirements=[];let reads=0;
  const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{
   currentLookupStoreOrder:()=>{reads++;return pending.promise},
  }});
  try{
   r.render("StoreOrderDetail",{access:{mode:"lookup",orderId:"A",entryId:1},locale:"vi",initialOrder:order(),onRetired:ownedFocus=>retirements.push(ownedFocus)});
   await r.settle();
   assert.equal(reads,0);
   assert.match(text(r.tree),/Đơn hàng A/);
   const ready=r.tree,control={},body={},document={body,activeElement:body};
   const detach=ready.props.ref?.({
    ownerDocument:document,contains:element=>element===control,
    closest:selector=>selector==="[inert]"&&inert?{}:null,
   });
   r.focus();
   assert.equal(reads,1);
   document.activeElement=inside?control:{};
   pending.reject(new ApiError("lookup_session_changed",404));await tick();
   const retired=r.render();
   assert.deepEqual(retirements,[]);
   assert.doesNotMatch(text(retired),/Đơn hàng A/);
   assert.notEqual(retired.key,ready.key,"the old DOM root must detach before its children are removed");
   detach();
   document.activeElement=body;
   r.flush();
   assert.deepEqual(retirements,[inside&&!inert]);
   r.focus();r.fireInterval(30000);await r.settle();
   assert.equal(reads,1);
   assert.deepEqual(retirements,[inside&&!inert]);
  }finally{r.dispose()}
 });
});

test("order refresh stays single-flight with stable address inputs and backs off automatic 429 retries",async()=>{
 let elapsed=0,reads=0,addresses=0;
 const pending=deferred();
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{clock:{now:()=>elapsed},services:{
  getStoreOrder:()=>++reads===1?pending.promise:Promise.resolve(order()),
  resolveAdministrativeAddressNames:async()=>{addresses++;return {provinceName:"Tỉnh thử",wardName:"Phường thử"}},
 }});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:order()});await r.settle();
  r.focus();r.fireInterval(30000);r.focus();await r.settle();
  assert.equal(reads,1);
  pending.reject(new ApiError("throttled",429));await r.settle();
  assert.match(text(r.tree),/Đơn hàng A/);
  r.focus();r.fireInterval(30000);await r.settle();
  assert.equal(reads,1);
  elapsed=30000;r.fireInterval(30000);await r.settle();
  assert.equal(reads,2);
  assert.equal(addresses,1);
 }finally{r.dispose()}
});

test("a deadline crossed during an older read reconciles once without reopening the payment window",async()=>{
 let elapsed=0,reads=0;
 const pending=deferred();
 const item=order("A",{workflowVersion:2,status:"payment_pending",paymentStatus:"unconfirmed",totalVnd:40000,
  approvedAt:"2026-11-01T00:00:00Z",expiresAt:"2026-11-01T00:00:01Z"});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{clock:{now:()=>elapsed},services:{
  getStoreOrder:()=>++reads===1?pending.promise:Promise.resolve(item),
 }});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();
  r.focus();await r.settle();
  elapsed=1000;r.fireDueTimers();await r.settle();
  assert.equal(reads,1);
  assert.ok(nodes(r.tree).some(n=>n.type==="DataState"&&n.props.title==="Đã hết thời hạn"));
  pending.resolve(item);await r.settle();
  assert.equal(reads,2);
  elapsed=2000;r.fireDueTimers();await r.settle();
  assert.equal(reads,2);
  assert.ok(nodes(r.tree).some(n=>n.type==="DataState"&&n.props.title==="Đã hết thời hạn"));
 }finally{r.dispose()}
});

test("retry after deadline preserves its key and reconciles when it aborts an expired background read",async()=>{
 let elapsed=0,reads=0,signal;
 const pending=deferred(),keys=[];
 const item=order("A",{workflowVersion:2,expiresAt:"2026-11-01T00:00:01Z"});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{clock:{now:()=>elapsed},services:{
  getStoreOrder:(_id,requestSignal)=>{reads++;if(reads===1){signal=requestSignal;return pending.promise}return Promise.resolve(item)},
  cancelStoreOrder:async(_id,key)=>{keys.push(key);throw new ApiError("request_timeout",408)},
 }});
 const button=label=>nodes(r.tree).find(n=>n.type==="Button"&&text(n)===label);
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();
  button("Hủy đơn").props.onClick();await r.settle();
  assert.equal(keys.length,1);
  const retry=button("Thử lại");
  assert.ok(retry);
  elapsed=1000;r.focus();await r.settle();
  assert.equal(reads,1);
  retry.props.onClick();await r.settle();
  assert.deepEqual(keys,[keys[0],keys[0]]);
  assert.equal(signal.aborted,true);
  assert.equal(reads,2);
 }finally{pending.resolve(item);r.dispose()}
});

test("an old mutation cannot unlock or overwrite a pending mutation on the next order",async()=>{
 const pendingA=deferred(),pendingB=deferred(),sent=[];
 const a=order("A",{workflowVersion:2}),b=order("B",{workflowVersion:2});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{
  getStoreOrder:async()=>b,
  cancelStoreOrder:(id)=>{sent.push(id);return id==="A"?pendingA.promise:pendingB.promise},
 }});
 const cancel=()=>nodes(r.tree).find(n=>n.type==="Button"&&text(n)==="Hủy đơn");
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:a});await r.settle();
  cancel().props.onClick();await r.settle();
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"B"},locale:"vi"});await r.settle();
  const click=cancel().props.onClick;
  click();await r.settle();
  pendingA.resolve({...a,status:"cancelled"});await r.settle();
  click();await r.settle();
  assert.deepEqual(sent,["A","B"]);
  assert.match(text(r.tree),/Đơn hàng B/);
  assert.equal(cancel().props.disabled,true);
  pendingB.resolve({...b,status:"cancelled"});await r.settle();
  assert.equal(nodes(r.tree).find(n=>n.type==="Status").props.label,"Đã hủy");
 }finally{pendingA.resolve(a);pendingB.resolve(b);r.dispose()}
});

test("order contract upgrade clears the current presentation and stops background refresh",async()=>{
 let reads=0;
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{
  getStoreOrder:async()=>{reads++;throw new ApiError("commerce_contract_upgrade_required",409)},
 }});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:order()});await r.settle();
  r.focus();await r.settle();
  assert.doesNotMatch(text(r.tree),/Đơn hàng A/);
  assert.ok(nodes(r.tree).some(n=>n.type==="DataState"&&n.props.action));
  r.focus();r.fireInterval(30000);await r.settle();
  assert.equal(reads,1);
 }finally{r.dispose()}
});

test("retirement invalidates a buffered read and removes mutation recovery and the dialog",async()=>{
 const pending=deferred();let signal,posts=0;
 const item=recoveryOrder();
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{
  getStoreOrder:(_id,requestSignal)=>{signal=requestSignal;return pending.promise},
  cancelStoreOrder:async()=>{posts++;throw new ApiError("store_order_not_found",404)},
 }});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();
  r.focus();await r.settle();
  recoveryCancel(r.tree).props.onClick();r.render();
  recoveryCancel(recoveryDialog(r)).props.onClick();await r.settle();
  assert.equal(posts,1);
  assert.equal(signal.aborted,true);
  assert.equal(recoveryDialog(r),undefined);
  pending.resolve(item);await r.settle();
  assert.ok(!nodes(r.tree).some(n=>n.type==="StorePageHeading"||n.type==="ResponsiveDialog"));
 }finally{r.dispose()}
});

test("order address resolution ignores late locale and former-order responses",async()=>{
 const requests=[];
 const next=order("B",{shippingAddress:{...order().shippingAddress,provinceCode:"01",wardCode:"7"}});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{
  getStoreOrder:async()=>next,
  resolveAdministrativeAddressNames:(...keys)=>{const result=deferred();requests.push({keys,result});return result.promise},
 }});
 try{
  const access={mode:"owner",orderId:"A"};
  r.render("StoreOrderDetail",{access,locale:"vi",initialOrder:order()});await r.settle();
  r.render("StoreOrderDetail",{access,locale:"en"});await r.settle();
  assert.deepEqual(requests.map(item=>item.keys),[["66","1","vi"],["66","1","en"]]);
  requests[0].result.resolve({provinceName:"OLD-LOCALE",wardName:"OLD-LOCALE"});await r.settle();
  assert.doesNotMatch(text(r.tree),/OLD-LOCALE/);
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"B"},locale:"en"});await r.settle();
  requests[1].result.resolve({provinceName:"OLD-ORDER",wardName:"OLD-ORDER"});await r.settle();
  assert.doesNotMatch(text(r.tree),/OLD-ORDER|Order A/);
  assert.deepEqual(requests[2].keys,["01","7","en"]);
  requests[2].result.resolve({provinceName:"NEW-PROVINCE",wardName:"NEW-WARD"});await r.settle();
  assert.match(text(r.tree),/NEW-WARD, NEW-PROVINCE/);
 }finally{r.dispose()}
});

test("terminal orders with a pending refund poll until reconciliation closes",async()=>{
 let reads=0;
 const item=order("A",{status:"cancelled",refundStatus:"pending"});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{
  getStoreOrder:async()=>{reads++;return {...item,refundStatus:"refunded"}},
 }});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();
  r.document.visibilityState="hidden";r.focus();r.fireInterval(30000);await r.settle();
  assert.equal(reads,0);
  r.document.visibilityState="visible";r.fireInterval(30000);await r.settle();
  assert.equal(reads,1);
  r.fireInterval(30000);await r.settle();
  assert.equal(reads,1);
 }finally{r.dispose()}
});

test("order detail hides a private snapshot immediately when the session changes",async()=>{
 const auth={status:"authenticated",session:{subject:"A"}},pending=deferred();
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{auth,services:{getStoreOrder:()=>pending.promise}});
 r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:order()});await r.settle();
 auth.status="guest";auth.session=null;r.render();assert.ok(nodes(r.tree).some(n=>n.type==="DataState"&&n.props.kind==="loading"));
 r.flush();pending.reject(Error("not found"));await r.settle();assert.ok(nodes(r.tree).some(n=>n.type==="DataState"&&n.props.kind==="error"));r.dispose();
});

test("a failed expiry refresh preserves the loaded order and exposes retry",async()=>{
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>{throw Error("offline")}}});
 r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:order("A",{expiresAt:"2026-11-01T00:00:00Z"})});await r.settle();
 assert.ok(nodes(r.tree).some(n=>n.type==="StorePageHeading"));assert.ok(nodes(r.tree).some(n=>n.type==="DataState"&&n.props.action));r.dispose();
});


test("guest Store continue uses the shared validation and reveals missing fields without creating an order",async()=>{
 let submitted=0;
 const r=checkout({services:{createStoreCheckout:async()=>{submitted++;return order()}}});
 r.render("Checkout");await r.settle();
 let fields=nodes(r.tree).find(n=>n.type==="GuestBuyerFields");
 assert.equal(fields.props.submitted,false);
 fields.props.onChange({...guest,phone:"123",wardCode:"999"});r.render();await r.settle();
 assert.equal(confirm(r).props.disabled,true);
 await confirm(r).props.onClick();r.render();
 fields=nodes(r.tree).find(n=>n.type==="GuestBuyerFields");
 assert.equal(fields.props.submitted,true);
 assert.equal(submitted,0);
 r.dispose();
});

test("valid guest Store submit sends the same normalized address review used by CSA",async()=>{
 let sent;
 const r=checkout({services:{createStoreCheckout:async payload=>{sent=payload;return order()}}});
 r.render("Checkout");await r.settle();
 nodes(r.tree).find(n=>n.type==="GuestBuyerFields").props.onChange({...guest,name:"  Khách thử  ",phone:"0901234567",address:"  12 Đường thử  "});
 r.render();await r.settle();await confirm(r).props.onClick();
 assert.equal(sent.guest.recipient_name,"Khách thử");
 assert.equal(sent.guest.phone_number,"+84901234567");
 assert.equal(sent.guest.address,"12 Đường thử");
 assert.equal(sent.guest.province_code,"66");
 assert.equal(sent.guest.ward_code,"1");
 r.dispose();
});

test("guest Store restores a legacy canonical draft and keeps newer invalid input invalid after reload",async()=>{
 const key="nfv_store_checkout_guest_v1",phone="+84901234567";
 const storage=new Map([[key,JSON.stringify({...guest,phone})]]);
 let submitted=0;
 const options={storage,services:{createStoreCheckout:async()=>{submitted++;return order()}}};
 const fields=r=>nodes(r.tree).find(n=>n.type==="GuestBuyerFields").props;
 const initial=checkout(options);
 initial.render("Checkout");await initial.settle();
 assert.equal(fields(initial).value.phone,"0901234567");
 fields(initial).onChange({...fields(initial).value,phone});
 initial.render();await initial.settle();initial.dispose();

 const restored=checkout(options);
 restored.render("Checkout");await restored.settle();
 assert.equal(fields(restored).value.phone,phone);
 assert.equal(confirm(restored).props.disabled,true);
 await confirm(restored).props.onClick();
 assert.equal(submitted,0);
 restored.dispose();
});

test("guest Store still restores a legacy draft with whitespace inside the phone",async()=>{
 const storage=new Map([["nfv_store_checkout_guest_v1",JSON.stringify({...guest,phone:"+84\t901-234-567"})]]);
 const r=checkout({storage});
 r.render("Checkout");await r.settle();
 const fields=nodes(r.tree).find(n=>n.type==="GuestBuyerFields").props;
 assert.equal(fields.value.phone,guest.phone);
 r.dispose();
});

test("an unknown checkout result replays its original payload after the product becomes unavailable",async()=>{
 const storage=new Map(),payloads=[],navigated=[];
 const first=checkout({storage,services:{createStoreCheckout:async payload=>{payloads.push(payload);throw new ApiError(0)}}});
 first.render("Checkout");await first.settle();await confirm(first).props.onClick();await tick();first.render();
 assert.match(text(first.tree),/Chưa xác định/);
 first.dispose();
 let quotes=0;
 const next=checkout({storage,onNavigate:href=>navigated.push(href),services:{getStoreQuote:async()=>{quotes++;throw Error("unavailable")},createStoreCheckout:async payload=>{payloads.push(payload);return order("original",{locale:"vi"})},storeOrderHref:value=>`/store/orders/${value.id}/${value.locale}`}});
 next.context.data.storeProducts[PRODUCT_ID]={...product,retail_price_vnd:90000};next.context.ui.cart[PRODUCT_ID]=unitCartLine(2);
 next.context.ui.cartProductState[PRODUCT_ID]="unavailable";
 next.render("Checkout");await next.settle();
 assert.match(text(next.tree),/Chưa xác định/);
 assert.equal(nodes(next.tree).find(n=>n.type==="MoneyLine").props.value,"70000");
 await confirm(next).props.onClick();await tick();
 assert.deepEqual(JSON.parse(JSON.stringify(payloads[1])),JSON.parse(JSON.stringify(payloads[0])));
 assert.ok(payloads[0].idempotency_key);
 assert.equal(payloads[1].idempotency_key,payloads[0].idempotency_key);
 assert.equal(quotes,0);
 assert.deepEqual(navigated,["/store/orders/original/vi"]);
 assert.ok(![...storage.keys()].some(key=>key.startsWith("nfv_store_checkout_intent")));
 next.dispose();
});

test("a saved checkout intent from another owner is never replayed",async()=>{
 const storage=new Map();
 const first=checkout({storage,services:{createStoreCheckout:async()=>{throw new ApiError(0)}}});
 first.render("Checkout");await first.settle();await confirm(first).props.onClick();await tick();first.dispose();
 const auth={status:"authenticated",session:{subject:"B"}},second=checkout({storage,auth,context:{accountSessionKey:"B",data:{authenticated:true,storeProducts:{[PRODUCT_ID]:product}}}});
 second.render("Checkout");await second.settle();assert.doesNotMatch(text(second.tree),/Chưa xác định/);second.dispose();
});

test("unknown transfer result keeps snapshot and retries without automatic refresh",async()=>{
 let reports=0,gets=0;
 const paid=order("A",{status:"payment_pending",paymentStatus:"unconfirmed",totalVnd:40000,payment:{bankBin:"970436",bankName:"Bank",accountNumber:"123",accountName:"NFV",transferContent:"A",qrPayload:{acqId:"970436",accountNo:"123",accountName:"NFV",amount:40000,addInfo:"A"}},expiresAt:"2099-11-01T00:00:00Z"});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>{gets++;return paid},reportStoreTransfer:async()=>{reports++;throw new ApiError(0)}}});
 r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:paid});await r.settle();
 const report=()=>nodes(r.tree).find(n=>n.type==="Button"&&text(n)==="Tôi đã chuyển khoản");
 await report().props.onClick();await r.settle();assert.equal(report().props.disabled,true);assert.equal(gets,0);
 const retry=nodes(r.tree).find(n=>n.type==="Button"&&text(n)==="Thử lại");await retry.props.onClick();await r.settle();assert.equal(reports,2);assert.equal(gets,0);r.dispose();
});

test("checkout does not send an order when durable attempt storage is unavailable",async()=>{
 let calls=0;
 const storage=new Map();storage.set=()=>{throw Error("blocked")};
 const r=checkout({storage,services:{createStoreCheckout:async()=>{calls++;return order()},storeOrderHref:()=>"/store/orders/A/vi"}});
 r.render("Checkout");await r.settle();await confirm(r).props.onClick();await tick();r.render();
 assert.equal(calls,0);assert.equal(confirm(r).props.disabled,true);
 assert.ok(nodes(r.tree).some(n=>n.type==="DataState"&&n.props.action));r.dispose();
});

test("guest auth errors block checkout without changing the outstanding guest attempt",async()=>{
 const storage=new Map(),payloads=[],auth={status:"guest",session:null};
 const r=checkout({storage,auth,services:{createStoreCheckout:async payload=>{payloads.push(payload);throw new ApiError(0)}}});
 r.render("Checkout");await r.settle();await confirm(r).props.onClick();await tick();r.render();
 auth.status="error";r.context.accountSessionKey="error";r.render();r.flush();
 assert.ok(nodes(r.tree).some(n=>n.type==="DataState"&&n.props.kind==="error"));
 assert.equal(confirm(r),undefined);assert.equal(payloads.length,1);
 auth.status="guest";r.context.accountSessionKey="guest";r.render();await r.settle();
 assert.match(text(r.tree),/Chưa xác định/);await confirm(r).props.onClick();await tick();
 assert.equal(payloads.length,2);assert.deepEqual(JSON.parse(JSON.stringify(payloads[1])),JSON.parse(JSON.stringify(payloads[0])));r.dispose();
});

test("legacy error-state guest attempts are found under stable guest ownership",async()=>{
 const storage=new Map(),payloads=[];
 const first=checkout({storage,services:{createStoreCheckout:async payload=>{payloads.push(payload);throw new ApiError(0)}}});
 first.render("Checkout");await first.settle();await confirm(first).props.onClick();await tick();first.dispose();
 const key="nfv_store_checkout_intent_v1:guest",legacy=JSON.parse(storage.get(key));legacy.owner="error";
 storage.set("nfv_store_checkout_intent_v1:error",JSON.stringify(legacy));storage.delete(key);
 const next=checkout({storage,services:{createStoreCheckout:async payload=>{payloads.push(payload);throw new ApiError(0)}}});
 next.render("Checkout");await next.settle();assert.match(text(next.tree),/Chưa xác định/);
 await confirm(next).props.onClick();await tick();assert.deepEqual(JSON.parse(JSON.stringify(payloads[1])),JSON.parse(JSON.stringify(payloads[0])));next.dispose();
});

test("corrupt intents are not sent or discarded and offer safe order lookup",async()=>{
 const storage=new Map();
 const first=checkout({storage,services:{createStoreCheckout:async()=>{throw new ApiError(0)}}});
 first.render("Checkout");await first.settle();await confirm(first).props.onClick();await tick();first.dispose();
 const key="nfv_store_checkout_intent_v1:guest",missing=JSON.parse(storage.get(key));delete missing.payload.expected_total_vnd;
 for(const raw of [JSON.stringify(missing),"{broken"]){
  storage.set(key,raw);let calls=0;
  const r=checkout({storage,services:{createStoreCheckout:async()=>{calls++;throw new ApiError(400)}}});
  r.render("Checkout");await r.settle();assert.equal(confirm(r).props.disabled,true);
  await confirm(r).props.onClick();assert.equal(calls,0);assert.equal(storage.get(key),raw);
  assert.ok(nodes(r.tree).some(n=>n.type==="a"&&n.props.href==="/account/vi?tab=orders"));
  nodes(r.tree).find(n=>n.type==="DataState"&&n.props.action).props.action.onClick();await r.settle();
  assert.equal(confirm(r).props.disabled,true);assert.equal(storage.get(key),raw);r.dispose();
 }
});

test("generic serializer HTTP 400 during replay cannot release an unknown attempt",async()=>{
 const storage=new Map(),payloads=[];
 const first=checkout({storage,services:{createStoreCheckout:async payload=>{payloads.push(payload);throw new ApiError(0)}}});
 first.render("Checkout");await first.settle();await confirm(first).props.onClick();await tick();first.dispose();
 const next=checkout({storage,services:{createStoreCheckout:async payload=>{payloads.push(payload);throw new ApiError(400)}}});
 next.render("Checkout");await next.settle();await confirm(next).props.onClick();await tick();next.render();
 assert.match(text(next.tree),/Chưa xác định/);
 assert.deepEqual(JSON.parse(JSON.stringify(payloads[1])),JSON.parse(JSON.stringify(payloads[0])));assert.ok(storage.has("nfv_store_checkout_intent_v1:guest"));next.dispose();
});


test("order status revalidates in the background and on focus without hiding the snapshot",async()=>{
 let calls=0;const pending=deferred();let current=order();
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>{calls++;return calls===2?pending.promise:current}}});
 r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi"});await r.settle();
 r.fireInterval(30000);r.render();assert.equal(calls,2);
 assert.ok(nodes(r.tree).some(n=>n.type==="StorePageHeading"));
 current=order("A",{status:"pending_delivery"});pending.resolve(current);await r.settle();
 assert.equal(nodes(r.tree).find(n=>n.type==="Status").props.label,"Chờ giao");
 current=order("A",{status:"delivered"});r.focus();await r.settle();
 assert.equal(nodes(r.tree).find(n=>n.type==="Status").props.label,"Đã giao");
 const before=calls;r.fireInterval(30000);await r.settle();assert.equal(calls,before);
 r.dispose();r.focus();assert.equal(calls,before);
});


test("a background order read cannot overwrite a transfer mutation and hidden tabs do not poll",async()=>{
 const old=deferred();let gets=0;
 const paid=order("A",{status:"payment_pending",paymentStatus:"unconfirmed",totalVnd:40000,payment:{bankBin:"970436",bankName:"Bank",accountNumber:"123",accountName:"NFV",transferContent:"A",qrPayload:{acqId:"970436",accountNo:"123",accountName:"NFV",amount:40000,addInfo:"A"}},expiresAt:"2099-11-01T00:00:00Z"});
 const accepted={...paid,status:"pending_review",transferReportedAt:"2026-11-01T00:01:00Z"};
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>{gets++;return old.promise},reportStoreTransfer:async()=>accepted}});
 r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:paid});await r.settle();
 r.document.visibilityState="hidden";r.fireInterval(30000);assert.equal(gets,0);
 r.document.visibilityState="visible";r.fireInterval(30000);r.focus();assert.equal(gets,1);
 const report=nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Tôi đã chuyển khoản"));
 report.props.onClick();await r.settle();old.resolve(paid);await r.settle();
 assert.equal(nodes(r.tree).find(n=>n.type==="Status").props.label,"Chờ duyệt");
 assert.ok(!nodes(r.tree).some(n=>n.type==="Button"&&text(n).includes("Tôi đã chuyển khoản")));
 r.dispose();
});


test("checkout success removes only purchased quantities and preserves later cart additions",async()=>{
 const pending=deferred(),other="22222222-2222-4222-8222-222222222222",payloads=[];
 const r=checkout({services:{createStoreCheckout:payload=>{payloads.push(payload);return pending.promise},storeOrderHref:()=>"/store/orders/A/vi"}});
 r.render("Checkout");await r.settle();confirm(r).props.onClick();await tick();assert.equal(payloads[0].lines[0].quantity,1);
 r.context.ui.cart={[PRODUCT_ID]:unitCartLine(3),[other]:unitCartLine(2)};r.context.ui.applyCSA={[PRODUCT_ID]:true,[other]:true};r.context.ui.cartProductNotice={[other]:"price_changed"};r.render();
 pending.resolve(order());await tick();r.render();
 assert.deepEqual(JSON.parse(JSON.stringify(r.context.ui.cart)),{[PRODUCT_ID]:unitCartLine(2),[other]:unitCartLine(2)});assert.equal(r.context.ui.applyCSA[other],true);assert.equal(r.context.ui.cartProductNotice[other],"price_changed");r.dispose();
});

test("resuming an unknown checkout keeps items added after the saved request",async()=>{
 const storage=new Map(),other="22222222-2222-4222-8222-222222222222";
 const first=checkout({storage,services:{createStoreCheckout:async()=>{throw new ApiError(0)}}});first.render("Checkout");await first.settle();await confirm(first).props.onClick();first.dispose();
 const next=checkout({storage,services:{createStoreCheckout:async()=>order(),storeOrderHref:()=>"/store/orders/A/vi"}});next.context.ui.cart={[PRODUCT_ID]:unitCartLine(1),[other]:unitCartLine(2)};next.render("Checkout");await next.settle();await confirm(next).props.onClick();await tick();next.render();
 assert.deepEqual(JSON.parse(JSON.stringify(next.context.ui.cart)),{[other]:unitCartLine(2)});assert.ok(!storage.has("nfv_store_checkout_intent_v1:guest"));next.dispose();
});

test("CSA unavailable rejection requotes and allows a new cash request",async()=>{
 const payloads=[],failure=new ApiError(400);failure.code="store_quota_unavailable";let quotaCalls=0;
 const auth={status:"authenticated",session:{subject:"A"}};
 const r=checkout({auth,fetcher:async()=>detailResponse({...product,csa_quota_group:{id:QUOTA_GROUP_ID,name:"Rau",cost:1}}),context:{accountSessionKey:"A",data:{authenticated:true,storeProducts:{[PRODUCT_ID]:{...product,csa_quota_group:{id:QUOTA_GROUP_ID,name:"Rau",cost:1}}},shippingAddress:{name:"A",phone:guest.phone,provinceCode:"66",wardCode:"1",detail:guest.address,updatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION,isSupported:true}}},services:{getStoreQuota:async()=>++quotaCalls===1?{active:true,products:[{productId:QUOTA_GROUP_ID,availableUnits:1}]}:{active:false,products:[]},createStoreCheckout:async payload=>{payloads.push(payload);if(payloads.length===1)throw failure;return order()},storeOrderHref:()=>"/store/orders/A/vi"}});
 r.context.ui.accountFetchState.address="ready";r.context.ui.applyCSA={[PRODUCT_ID]:true};r.render("Checkout");await r.settle();confirm(r).props.onClick();await r.settle();
 assert.equal(payloads[0].lines[0].use_quota,true);assert.ok(!text(r.tree).includes("Chưa xác định được kết quả"));
 const accept=nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới"));assert.ok(accept);assert.equal(accept.props.disabled,false);accept.props.onClick();r.render();await confirm(r).props.onClick();
 assert.equal(payloads.length,2);assert.equal(payloads[1].lines[0].use_quota,false);assert.equal(payloads[1].expected_total_vnd,70000);assert.notEqual(payloads[1].idempotency_key,payloads[0].idempotency_key);r.dispose();
});

test("legacy carts over 50 products show a cart limit and can recover by removing extras",async()=>{
 let calls=0;const r=checkout({services:{createStoreCheckout:async()=>{calls++;return order()},storeOrderHref:()=>"/store/orders/A/vi"}});
 const products=Array.from({length:51},(_,i)=>({...product,id:`${String(i+1).padStart(8,"0")}-1111-4111-8111-111111111111`,slug:`p-${i}`}));
 r.context.data.storeProducts=Object.fromEntries(products.map(p=>[p.id,p]));r.context.ui.cart=Object.fromEntries(products.map(p=>[p.id,unitCartLine(1)]));r.context.ui.cartProductState=Object.fromEntries(products.map(p=>[p.id,"ready"]));
 r.render("Checkout");await r.settle();assert.equal(confirm(r).props.disabled,true);assert.match(text(r.tree),/50/);assert.ok(!nodes(r.tree).some(n=>n.type==="DataState"&&/khôi phục/.test(n.props.title)));assert.equal(calls,0);
 delete r.context.ui.cart[products[50].id];r.render();await r.settle();assert.equal(confirm(r).props.disabled,false);await confirm(r).props.onClick();assert.equal(calls,1);r.dispose();
});

test("orders revalidate on tab re-entry and focus without hiding the snapshot",async()=>{
 let calls=0,current=order("A",{status:"pending_review"});const pending=deferred();
 const r=runtime("src/screens/AccountOrders.tsx",{auth:{status:"authenticated",session:{subject:"A"}},context:{ui:{locale:"vi"},navigate(){}},services:{getStoreOrders:async()=>{calls++;return calls===2?pending.promise:{items:[current],meta:{total:1}}}}});
 r.render("OrdersView",{active:true});await r.settle();assert.equal(calls,1);
 r.render(undefined,{active:false});await r.settle();r.focus();assert.equal(calls,1);
 r.render(undefined,{active:true});r.flush();assert.equal(calls,2);r.render();assert.ok(nodes(r.tree).some(n=>n.type==="article"));
 current=order("A",{status:"pending_delivery"});pending.resolve({items:[current],meta:{total:1}});await r.settle();assert.equal(nodes(r.tree).find(n=>n.type==="Status").props.label,"Chờ giao");
 current=order("A",{status:"delivered"});r.focus();await r.settle();assert.equal(calls,3);assert.equal(nodes(r.tree).find(n=>n.type==="Status").props.label,"Đã giao");r.dispose();
});

test("failed order-list refresh preserves its snapshot and exposes a working retry",async()=>{
 let fail=false,calls=0;
 const r=runtime("src/screens/AccountOrders.tsx",{auth:{status:"authenticated",session:{subject:"A"}},context:{ui:{locale:"vi"},navigate(){}},services:{getStoreOrders:async()=>{calls++;if(fail)throw Error("offline");return {items:[order("A",{status:calls===1?"pending_review":"pending_delivery"})],meta:{total:1}}}}});
 r.render("OrdersView");await r.settle();fail=true;r.focus();await r.settle();
 assert.ok(nodes(r.tree).some(n=>n.type==="article"));assert.equal(nodes(r.tree).find(n=>n.type==="Status").props.label,"Chờ duyệt");
 const warning=nodes(r.tree).find(n=>n.type==="DataState"&&n.props.kind==="error");assert.ok(warning);assert.ok(warning.props.action);
 fail=false;warning.props.action.onClick();await r.settle();assert.equal(nodes(r.tree).find(n=>n.type==="Status").props.label,"Chờ giao");assert.ok(!nodes(r.tree).some(n=>n.type==="DataState"&&n.props.kind==="error"));r.dispose();
});

test("order-list refresh reloads all loaded pages and publishes them together",async()=>{
 const calls=[],second=deferred();let refresh=false;
 const result=page=>({items:Array.from({length:20},(_,i)=>order(`order-${(page-1)*20+i}`,{status:refresh?"pending_delivery":"pending_review"})),meta:{total:40}});
 const r=runtime("src/screens/AccountOrders.tsx",{auth:{status:"authenticated",session:{subject:"A"}},context:{ui:{locale:"vi"},navigate(){}},services:{getStoreOrders:async input=>{calls.push(input.page);return refresh&&input.page===2?second.promise:result(input.page)}}});
 r.render("OrdersView");await r.settle();nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xem thêm")).props.onClick();await r.settle();assert.equal(nodes(r.tree).filter(n=>n.type==="article").length,40);
 refresh=true;r.focus();await tick();r.render();assert.equal(nodes(r.tree).filter(n=>n.type==="article").length,40);assert.equal(nodes(r.tree).find(n=>n.type==="Status").props.label,"Chờ duyệt");
 second.resolve(result(2));await r.settle();assert.equal(nodes(r.tree).filter(n=>n.type==="article").length,40);assert.ok(nodes(r.tree).filter(n=>n.type==="Status").every(n=>n.props.label==="Chờ giao"));assert.deepEqual(calls,[1,2,1,2]);r.dispose();
});

test("an old background list refresh cannot overwrite a newer filter result",async()=>{
 const old=deferred();let calls=0;
 const r=runtime("src/screens/AccountOrders.tsx",{auth:{status:"authenticated",session:{subject:"A"}},context:{ui:{locale:"vi"},navigate(){}},services:{getStoreOrders:async input=>{calls++;if(calls===2)return old.promise;return {items:[order(input.status?"fresh":"initial",{status:input.status??"pending_review"})],meta:{total:40}}}}});
 r.render("OrdersView");await r.settle();r.focus();assert.equal(calls,2);
 nodes(r.tree).find(n=>n.type==="Tabs").props.onChange("pending_delivery");await r.settle();assert.equal(calls,3);
 old.resolve({items:[order("stale")],meta:{total:1}});await r.settle();assert.ok(text(r.tree).includes("fresh"));assert.ok(!text(r.tree).includes("stale"));r.dispose();
});

test("focus refresh also updates a filter derived from complete All data",async()=>{
 const calls=[];let refreshed=false;
 const r=runtime("src/screens/AccountOrders.tsx",{auth:{status:"authenticated",session:{subject:"A"}},context:{ui:{locale:"vi"},navigate(){}},services:{getStoreOrders:async input=>{calls.push({...input});return refreshed?{items:[],meta:{total:0}}:{items:[order("pending",{status:"pending_review"}),order("done",{status:"delivered"})],meta:{total:2}}}}});
 r.render("OrdersView");await r.settle();nodes(r.tree).find(n=>n.type==="Tabs").props.onChange("pending_review");await r.settle();assert.equal(calls.length,1);assert.equal(nodes(r.tree).filter(n=>n.type==="article").length,1);
 refreshed=true;r.focus();await r.settle();assert.equal(calls.length,2);assert.equal(calls[1].status,"pending_review");assert.equal(nodes(r.tree).filter(n=>n.type==="article").length,0);r.dispose();
});


test("mobile Account hub re-entry refreshes orders while the hidden hub does not fetch on focus",async()=>{
 let calls=0;
 const context={ui:{locale:"vi",accountHubOpen:false},navigate(){}};
 const r=runtime("src/screens/AccountOrders.tsx",{mobileAccount:true,auth:{status:"authenticated",session:{subject:"A"}},context,services:{getStoreOrders:async()=>{calls++;return {items:[order("A",{status:calls===1?"pending_review":"pending_delivery"})],meta:{total:1}}}}});
 r.render("OrdersView",{active:true});await r.settle();assert.equal(calls,1);
 context.ui.accountHubOpen=true;r.render();r.flush();r.focus();await r.settle();assert.equal(calls,1);
 context.ui.accountHubOpen=false;r.render();await r.settle();assert.equal(calls,2);assert.equal(nodes(r.tree).find(n=>n.type==="Status").props.label,"Chờ giao");r.dispose();
});


test("member checkout submits only verified lines after removal and requote confirmation",async()=>{
 const other="22222222-2222-4222-8222-222222222222",payloads=[],fetched=[];const failure=new ApiError(400);failure.code="store_product_changed";
 const r=addressCheckout({fetcher:async url=>{fetched.push(url);return url.includes("/rau?")?{ok:false,status:404}:detailResponse({...product,id:other,slug:"other",retail_price_vnd:50000})},services:{createStoreCheckout:async payload=>{payloads.push(payload);if(payloads.length===1)throw failure;return order()},storeOrderHref:()=>"/store/orders/A/vi"}});
 r.context.data.storeProducts[other]={...product,id:other,slug:"other"};r.context.ui.cart[other]=unitCartLine(1);r.context.ui.cartProductState[other]="ready";
 r.context.updateCart=(id,delta)=>{r.context.ui.cart[id].quantity+=delta;if(r.context.ui.cart[id].quantity<=0)delete r.context.ui.cart[id]};
 r.render("Checkout");await r.settle();confirm(r).props.onClick();await r.settle();
 assert.equal(fetched.length,2);assert.equal(r.context.ui.cartProductState[PRODUCT_ID],"unavailable");assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,1);assert.equal(r.context.data.storeProducts[other].retail_price_vnd,50000);assert.equal(confirm(r).props.disabled,true);
 nodes(r.tree).find(n=>n.type==="DataState"&&n.props.title==="Sản phẩm không còn bán").props.action.onClick();r.render();await r.settle();
 await confirm(r).props.onClick();
 assert.equal(payloads.length,1);
 const accept=nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới"));assert.equal(accept.props.disabled,false);accept.props.onClick();r.render();confirm(r).props.onClick();await tick();
 assert.equal(payloads.length,2);assert.equal(payloads[1].lines.length,1);assert.equal(payloads[1].lines[0].product_id,other);assert.equal(payloads[1].expected_total_vnd,80000);assert.notEqual(payloads[0].idempotency_key,payloads[1].idempotency_key);r.dispose();
});

test("unsupported area rejection refreshes guest choices and permits a supported replacement address",async()=>{
 let areasCalls=0;const payloads=[],shippingCalls=[],failure=new ApiError(400);failure.code="store_shipping_area_unsupported";
 const r=checkout({fetcher:async()=>detailResponse(product),services:{getSupportedShippingAreas:async()=>[{code:"66",name:"Province",wards:[{code:++areasCalls===1?"1":"2",name:"Ward",shippingFeeVnd:"40000"}]}],getShippingQuote:async(_province,ward)=>{shippingCalls.push(ward);return ward==="2"?{supported:true,shippingFeeVnd:40000}:shippingCalls.length===1?{supported:true,shippingFeeVnd:30000}:{supported:false,shippingFeeVnd:null}},createStoreCheckout:async payload=>{payloads.push(payload);if(payloads.length===1)throw failure;return order()},storeOrderHref:()=>"/store/orders/A/vi"}});
 r.render("Checkout");await r.settle();confirm(r).props.onClick();await r.settle();assert.equal(areasCalls,2);assert.equal(shippingCalls.length,2);assert.equal(confirm(r).props.disabled,true);assert.match(text(r.tree),/Khu vực này chưa được hỗ trợ/);
 const fields=nodes(r.tree).find(n=>n.type==="GuestBuyerFields");assert.equal(fields.props.areas[0].wards[0].code,"2");fields.props.onChange({...guest,wardCode:"2"});await r.settle();
 const accept=nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới"));assert.equal(accept.props.disabled,false);accept.props.onClick();r.render();confirm(r).props.onClick();await tick();
 assert.equal(payloads.length,2);assert.equal(payloads[1].guest.ward_code,"2");assert.equal(payloads[1].expected_shipping_fee_vnd,40000);assert.notEqual(payloads[1].idempotency_key,payloads[0].idempotency_key);r.dispose();
});

test("address rejection reloads the member address and does not replay its obsolete timestamp",async()=>{
 for(const code of ["store_shipping_address_invalid","store_shipping_address_required"]){
  const failure=new ApiError(400);failure.code=code;let refreshes=0,mutations=0;
  const r=addressCheckout({fetcher:async()=>detailResponse(product),services:{createStoreCheckout:async()=>{mutations++;throw failure}}});
  r.context.refreshResource=async resource=>{assert.equal(resource,"address");refreshes++;r.context.data.shippingAddress=null};
  r.render("Checkout");await r.settle();confirm(r).props.onClick();await r.settle();assert.equal(refreshes,1);assert.ok(!text(r.tree).includes("Chưa xác định được kết quả"));
  assert.ok(nodes(r.tree).some(n=>n.type==="DataState"&&n.props.title.includes("bổ sung địa chỉ")));
  const correction=confirm(r);
  assert.equal(correction.props.disabled,false);
  correction.props.onClick();r.render();
  assert.ok(nodes(r.tree).some(n=>n.type==="ShippingAddressRequiredDialog"));
  assert.equal(mutations,1);r.dispose();
 }
});

test("expired payment hides QR and transfer copying even when status refresh fails, and retry resolves status",async()=>{
 let fail=true;const snapshot=order("A",{status:"payment_pending",paymentStatus:"unconfirmed",totalVnd:40000,payment:{bankBin:"970436",bankName:"Bank",accountNumber:"123",accountName:"NFV",transferContent:"A",qrPayload:{acqId:"970436",accountNo:"123",accountName:"NFV",amount:40000,addInfo:"A"}},serverTime:"2026-11-01T00:06:00Z",expiresAt:"2026-11-01T00:05:00Z"});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>{if(fail)throw Error("offline");return {...snapshot,status:"cancelled",expiresAt:null}}}});
 r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:snapshot});await r.settle();assert.ok(!nodes(r.tree).some(n=>n.type==="BankTransferPanel"));assert.ok(!nodes(r.tree).some(n=>n.type==="Button"&&text(n).includes("Tôi đã chuyển khoản")));
 const expired=nodes(r.tree).find(n=>n.type==="DataState"&&n.props.title==="Đã hết thời hạn");assert.ok(expired);assert.ok(expired.props.action);assert.equal(nodes(r.tree).filter(n=>n.type==="DataState"&&n.props.kind==="error").length,1);
 fail=false;expired.props.action.onClick();await r.settle();assert.equal(nodes(r.tree).find(n=>n.type==="Status").props.label,"Đã hủy");assert.ok(!nodes(r.tree).some(n=>n.type==="BankTransferPanel"));r.dispose();
});

test("a failed resource refresh after product rejection stays blocked until retry succeeds",async()=>{
 let fail=true,gets=0;const failure=new ApiError(400);failure.code="store_product_changed";
 const r=checkout({fetcher:async()=>{gets++;if(fail)throw Error("offline");return detailResponse({...product,retail_price_vnd:50000})},services:{createStoreCheckout:async()=>{throw failure}}});
 r.render("Checkout");await r.settle();confirm(r).props.onClick();await r.settle();assert.equal(confirm(r).props.disabled,true);
 const retry=nodes(r.tree).find(n=>n.type==="DataState"&&n.props.kind==="error"&&n.props.title.includes("checkout"));assert.ok(retry);fail=false;retry.props.action.onClick();await r.settle();
 assert.equal(gets,2);assert.equal(r.context.data.storeProducts[PRODUCT_ID].retail_price_vnd,50000);const accept=nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới"));assert.equal(accept.props.disabled,false);r.dispose();
});

test("expired QR is hidden while the expiry verification request is still pending",async()=>{
 const pending=deferred();const snapshot=order("A",{status:"payment_pending",paymentStatus:"unconfirmed",totalVnd:40000,payment:{bankBin:"970436",bankName:"Bank",accountNumber:"123",accountName:"NFV",transferContent:"A",qrPayload:{acqId:"970436",accountNo:"123",accountName:"NFV",amount:40000,addInfo:"A"}},serverTime:"2026-11-01T00:06:00Z",expiresAt:"2026-11-01T00:05:00Z"});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:()=>pending.promise}});r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:snapshot});await r.settle();
 assert.ok(!nodes(r.tree).some(n=>n.type==="BankTransferPanel"));const state=nodes(r.tree).find(n=>n.type==="DataState"&&n.props.title==="Đã hết thời hạn");assert.equal(state.props.kind,"loading");assert.equal(state.props.action,undefined);
 pending.resolve({...snapshot,status:"cancelled",expiresAt:null});await r.settle();assert.equal(nodes(r.tree).find(n=>n.type==="Status").props.label,"Đã hủy");r.dispose();
});


test("Store checkout expires the current session on 401 and preserves its owner-scoped intent for sign-in",async()=>{
 const storage=new Map();let expired=0;
 const auth={status:"authenticated",session:{subject:"A"},expire(){expired++;auth.status="expired";auth.session=null;r.render();r.flush()}};
 const r=checkout({storage,auth,context:{accountSessionKey:"A",data:{authenticated:true,storeProducts:{[PRODUCT_ID]:product},shippingAddress:{name:"A",phone:guest.phone,provinceCode:"66",wardCode:"1",detail:guest.address,updatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION,isSupported:true}}},services:{createStoreCheckout:async()=>{throw new ApiError(401)}}});
 r.context.ui.accountFetchState.address="ready";
 r.render("Checkout");await r.settle();await confirm(r).props.onClick();await r.settle();
 assert.equal(expired,1);assert.ok(storage.has("nfv_store_checkout_intent_v1:A"));
 const login=nodes(r.tree).find(n=>n.type==="a"&&n.props.href?.startsWith("/api/auth/login"));assert.ok(login);
 assert.equal(new URL(login.props.href,"https://site.test").searchParams.get("returnTo"),"/store/checkout/vi");
 auth.status="authenticated";auth.session={subject:"A"};r.context.accountSessionKey="A";r.render();await r.settle();
 assert.match(text(r.tree),/Chưa xác định/);r.dispose();
});

test("a Store quota 401 expires the current session",async()=>{
 let expired=0;const auth={status:"authenticated",session:{subject:"A"},expire(){expired++}};
 const r=checkout({auth,context:{accountSessionKey:"A"},services:{getStoreQuota:async()=>{throw new ApiError(401)}}});
 r.render("Checkout");await r.settle();assert.equal(expired,1);r.dispose();
});

test("a Store order-list 401 from an older owner cannot expire the replacement session",async()=>{
 const pending=deferred();let expired=0,calls=0;
 const auth={status:"authenticated",session:{subject:"A"},expire(){expired++}};
 const r=runtime("src/screens/AccountOrders.tsx",{auth,context:{ui:{locale:"vi"},navigate(){}},services:{getStoreOrders:()=>++calls===1?pending.promise:Promise.resolve({items:[],meta:{total:0}})}});
 r.render("OrdersView");r.flush();auth.session={subject:"B"};r.render();await r.settle();
 pending.reject(new ApiError(401));await r.settle();assert.equal(expired,0);r.dispose();
});

test("a current Store order-list 401 expires its owner",async()=>{
 let expired=0;const auth={status:"authenticated",session:{subject:"A"},expire(){expired++}};
 const r=runtime("src/screens/AccountOrders.tsx",{auth,context:{ui:{locale:"vi"},navigate(){}},services:{getStoreOrders:async()=>{throw new ApiError(401)}}});
 r.render("OrdersView");await r.settle();assert.equal(expired,1);r.dispose();
});


test("an expired checkout stays blocked after guest reload and resumes only for its original account",async()=>{
 const storage=new Map();const auth={status:"authenticated",session:{subject:"A"},expire(){auth.status="expired";auth.session=null}};
 const r=checkout({storage,auth,context:{accountSessionKey:"A",data:{authenticated:true,storeProducts:{[PRODUCT_ID]:product},shippingAddress:{name:"A",phone:guest.phone,provinceCode:"66",wardCode:"1",detail:guest.address,updatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION,isSupported:true}}},services:{createStoreCheckout:async()=>{throw new ApiError(401)}}});
 r.context.ui.accountFetchState.address="ready";r.render("Checkout");await r.settle();await confirm(r).props.onClick();await r.settle();r.dispose();
 let calls=0;const restored=checkout({storage,services:{createStoreCheckout:async()=>{calls++;return order()}}});
 restored.render("Checkout");await restored.settle();assert.ok(!confirm(restored));assert.ok(nodes(restored.tree).some(n=>n.type==="a"&&n.props.href?.startsWith("/api/auth/login")));
 restored.auth.status="authenticated";restored.auth.session={subject:"B"};restored.context.accountSessionKey="B";restored.render();await restored.settle();assert.ok(!confirm(restored));assert.equal(calls,0);
 restored.auth.session={subject:"A"};restored.context.accountSessionKey="A";restored.render();await restored.settle();assert.ok(confirm(restored));assert.equal(calls,0);await confirm(restored).props.onClick();await restored.settle();assert.equal(calls,1);assert.equal(storage.has("nfv_store_checkout_intent_v1:A"),false);assert.equal(storage.has("nfv_store_checkout_reauth_v1"),false);restored.dispose();
});

test("a failed session check offers retry while a member checkout is unresolved",async()=>{
 const storage=new Map();let posts=0,retries=0;
 const auth={status:"authenticated",session:{subject:"A"},refresh(){retries++}};
 const r=checkout({storage,auth,context:{accountSessionKey:"A",data:{authenticated:true,storeProducts:{[PRODUCT_ID]:product},shippingAddress:{name:"A",phone:guest.phone,provinceCode:"66",wardCode:"1",detail:guest.address,updatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION,isSupported:true}}},services:{createStoreCheckout:async()=>{posts++;throw new ApiError(0)}}});
 r.context.ui.accountFetchState.address="ready";
 r.render("Checkout");await r.settle();await confirm(r).props.onClick();await r.settle();
 auth.status="error";auth.session=null;r.context.accountSessionKey="error";r.render();await r.settle();
 const retry=nodes(r.tree).find(node=>node.type==="DataState"&&node.props.kind==="error")?.props.action;
 assert.ok(retry);retry.onClick();
 assert.equal(retries,1);assert.equal(posts,1);assert.ok(storage.has("nfv_store_checkout_intent_v1:A"));
 r.dispose();
});

test("direct Store order detail hides the order and retries auth after a failed restore",async()=>{
 let reads=0,retries=0;
 const auth={status:"authenticated",session:{subject:"A"},refresh(){retries++}};
 const privateOrder=order("A",{shippingAddress:{...order().shippingAddress,recipientName:"PRIVATE-A"}});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{auth,services:{getStoreOrder:async()=>{reads++;return privateOrder}}});
 r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi"});await r.settle();
 assert.match(text(r.tree),/PRIVATE-A/);
 auth.status="checking";auth.session=null;r.render();await r.settle();
 assert.doesNotMatch(text(r.tree),/PRIVATE-A/);
 auth.status="error";r.render();await r.settle();
 assert.doesNotMatch(text(r.tree),/PRIVATE-A/);
 const retry=nodes(r.tree).find(node=>node.type==="DataState"&&node.props.kind==="error")?.props.action;
 assert.ok(retry);retry.onClick();
 assert.equal(retries,1);assert.equal(reads,1);
 r.dispose();
});

test("a reauthenticated session for the same owner ignores a 401 from the older session",async()=>{
 const pending=deferred();let expired=0,calls=0;const auth={status:"authenticated",session:{subject:"A"},expire(){expired++}};
 const r=runtime("src/screens/AccountOrders.tsx",{auth,context:{ui:{locale:"vi"},navigate(){}},services:{getStoreOrders:()=>++calls===1?pending.promise:Promise.resolve({items:[],meta:{total:0}})}});
 r.render("OrdersView");r.flush();auth.session={subject:"A"};r.render();pending.reject(new ApiError(401));await r.settle();assert.equal(expired,0);r.dispose();
});


test("Store detail expires only OAuth owners on 401, never a guest authority",async()=>{
 for(const authenticated of [false,true]){
  let expired=0;const auth={status:authenticated?"authenticated":"guest",session:authenticated?{subject:"A"}:null,expire(){expired++}};
  const r=runtime("src/screens/store/StoreOrderDetail.tsx",{auth,context:{copyToClipboard:async()=>true},services:{getStoreOrder:async()=>{throw new ApiError(401)}}});
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi"});await r.settle();assert.equal(expired,authenticated?1:0);r.dispose();
 }
});


test("an unmounted Store screen cannot expire a later session with a late 401",async()=>{
 const pending=deferred();let expired=0;const auth={status:"authenticated",session:{subject:"A"},expire(){expired++}};
 const r=runtime("src/screens/AccountOrders.tsx",{auth,context:{ui:{locale:"vi"},navigate(){}},services:{getStoreOrders:()=>pending.promise}});
 r.render("OrdersView");r.flush();r.dispose();pending.reject(new ApiError(401));await tick();assert.equal(expired,0);
});


test("payment-disabled rejection returns to editable checkout and creates a fresh request",async()=>{
 const payloads=[];
 const r=checkout({services:{createStoreCheckout:async payload=>{
  payloads.push(payload);
  if(payloads.length===1){const error=new ApiError(503);error.code="store_payment_unavailable";throw error;}
  return order();
 }}});
 r.render("Checkout");await r.settle();confirm(r).props.onClick();await tick();await r.settle();
 assert.ok(!text(r.tree).includes("Chưa xác định được kết quả"));
 assert.ok(nodes(r.tree).some(n=>n.type==="GuestBuyerFields"));
 r.context.ui.cart[PRODUCT_ID]=unitCartLine(2);r.render();await r.settle();confirm(r).props.onClick();await tick();await r.settle();
 assert.equal(payloads[1].lines[0].quantity,2);
 assert.notEqual(payloads[1].idempotency_key,payloads[0].idempotency_key);
 r.dispose();
});


test("unresolved guest checkout blocks a fresh member checkout across login and reload",async()=>{
 const storage=new Map(),payloads=[],auth={status:"guest",session:null};
 const services={createStoreCheckout:async payload=>{payloads.push(payload);if(payloads.length===1)throw new ApiError(0);return order()},storeOrderHref:()=>"/store/orders/A/vi"};
 const first=checkout({storage,auth,services});first.render("Checkout");await first.settle();await confirm(first).props.onClick();await first.settle();
 auth.status="authenticated";auth.session={subject:"A"};first.context.accountSessionKey="A";first.render();await first.settle();
 assert.equal(confirm(first),undefined);assert.ok(nodes(first.tree).some(n=>n.type==="form"&&n.props.action==="/api/auth/logout?locale=vi"));first.dispose();
 const restored=checkout({storage,auth,services,context:{accountSessionKey:"A"}});restored.render("Checkout");await restored.settle();assert.equal(confirm(restored),undefined);assert.equal(payloads.length,1);
 auth.status="guest";auth.session=null;restored.context.accountSessionKey="guest";restored.render();await restored.settle();await confirm(restored).props.onClick();await restored.settle();
 assert.equal(payloads.length,2);assert.equal(payloads[1].idempotency_key,payloads[0].idempotency_key);assert.equal(storage.has("nfv_store_checkout_intent_v1:guest"),false);restored.dispose();
});

test("unresolved member checkout survives logout and account switching without a 401",async()=>{
 const storage=new Map(),payloads=[],auth={status:"authenticated",session:{subject:"A"}};
 const address={name:"Owner A",phone:guest.phone,provinceCode:"66",wardCode:"1",detail:guest.address,updatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION,isSupported:true};
 const r=checkout({storage,auth,context:{accountSessionKey:"A",data:{authenticated:true,storeProducts:{[PRODUCT_ID]:product},shippingAddress:address}},services:{createStoreCheckout:async payload=>{payloads.push(payload);if(payloads.length===1)throw new ApiError(0);return order()},storeOrderHref:()=>"/store/orders/A/vi"}});
 r.context.ui.accountFetchState.address="ready";r.render("Checkout");await r.settle();await confirm(r).props.onClick();await r.settle();
 for(const next of [null,"B"]){auth.status=next?"authenticated":"guest";auth.session=next?{subject:next}:null;r.context.accountSessionKey=next??"guest";r.render();await r.settle();assert.equal(confirm(r),undefined);assert.ok(!text(r.tree).includes("Owner A"));}
 auth.status="authenticated";auth.session={subject:"A"};r.context.accountSessionKey="A";r.render();await r.settle();await confirm(r).props.onClick();await r.settle();
 assert.equal(payloads.length,2);assert.equal(payloads[1].idempotency_key,payloads[0].idempotency_key);r.dispose();
});

test("legacy unresolved member attempt is discovered after reload under another account",async()=>{
 const storage=new Map(),payloads=[];
 const original=addressCheckout({storage,services:{createStoreCheckout:async payload=>{payloads.push(payload);throw new ApiError(0)}}});
 original.render("Checkout");await original.settle();await confirm(original).props.onClick();await original.settle();original.dispose();
 storage.delete("nfv_store_checkout_pending_owner_v1");
 const next=checkout({storage,auth:{status:"authenticated",session:{subject:"B"}},context:{accountSessionKey:"B"}});next.render("Checkout");await next.settle();
 assert.equal(confirm(next),undefined);assert.equal(payloads.length,1);next.dispose();
});


const SOURCE_ORDER="22222222-2222-4222-8222-222222222222",SOURCE_SESSION="33333333-3333-4333-8333-333333333333";
function buyAgainCheckout(options={}){
 const storage=options.storage??new Map([["nfv_store_buy_again_v1",JSON.stringify({owner:"A",orderId:SOURCE_ORDER,sessionId:SOURCE_SESSION,products:{[PRODUCT_ID]:unitCartLine(2)}})]]);
 return checkout({...options,storage,search:options.search??"?source=buy-again",auth:options.auth??{status:"authenticated",session:{subject:"A"}},context:{accountSessionKey:"A",data:{shippingAddress:{...guest,detail:guest.address,updatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION},storeProducts:{[PRODUCT_ID]:product}},ui:{locale:"vi",cart:{[PRODUCT_ID]:unitCartLine(7)},applyCSA:{[PRODUCT_ID]:true},cartProductState:{[PRODUCT_ID]:"ready"},cartProductNotice:{},accountFetchState:{address:"ready"}},...options.context},services:{prepareBuyAgain:async()=>[{productId:PRODUCT_ID,quantity:2,name:"Old name",reason:null,product:{...product,name:"Fresh name",retail_price_vnd:50000}}],...options.services}});
}

test("buy again reload prepares current data; completion leaves cart and CSA choices untouched",async()=>{
 let sent;const storage=new Map([["nfv_store_buy_again_v1",JSON.stringify({owner:"A",orderId:SOURCE_ORDER,sessionId:SOURCE_SESSION,products:{[PRODUCT_ID]:unitCartLine(2)}})]]);
 const r=buyAgainCheckout({storage,services:{createStoreCheckout:async payload=>{sent=payload;return order("new")},storeOrderHref:()=>"/new"}});
 r.render("Checkout");await r.settle();assert.equal(confirm(r).props.disabled,false);
 assert.ok(nodes(r.tree).some(n=>n.type==="StoreProductRow"&&n.props.name==="Fresh name"));
 await confirm(r).props.onClick();await tick();
 assert.equal(sent.lines[0].quantity,2);assert.equal(sent.lines[0].expected_unit_price_vnd,50000);assert.equal(sent.lines[0].use_quota,false);
 assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,7);assert.equal(r.context.ui.applyCSA[PRODUCT_ID],true);
 assert.equal(storage.has("nfv_store_buy_again_v1"),false);r.dispose();
});

test("buy again unknown result survives reload and replays same key without clearing cart",async()=>{
 const storage=new Map([["nfv_store_buy_again_v1",JSON.stringify({owner:"A",orderId:SOURCE_ORDER,sessionId:SOURCE_SESSION,products:{[PRODUCT_ID]:unitCartLine(2)}})]]),payloads=[];
 const first=buyAgainCheckout({storage,services:{createStoreCheckout:async payload=>{payloads.push(payload);throw Error("offline")}}});
 first.render("Checkout");await first.settle();await confirm(first).props.onClick();first.dispose();
 const next=buyAgainCheckout({storage,services:{createStoreCheckout:async payload=>{payloads.push(payload);return order("new")},storeOrderHref:()=>"/new"}});
 next.render("Checkout");await next.settle();assert.match(text(next.tree),/Chưa xác định/);
 await confirm(next).props.onClick();await tick();assert.equal(JSON.stringify(payloads[0]),JSON.stringify(payloads[1]));assert.equal(next.context.ui.cart[PRODUCT_ID]?.quantity,7);next.dispose();
});

test("buy again discontinued, insufficient stock, and technical errors block checkout without reducing quantities",async()=>{
 for(const [reason,message] of [["unavailable",/Rau không còn được bán/],["insufficient_stock",/chỉ còn 6, đơn cũ cần 10/],["offline",/Chưa thể kiểm tra sản phẩm/]]){
  let submits=0;
  const r=buyAgainCheckout({services:{prepareBuyAgain:async()=>{if(reason==="offline")throw Error("offline");return [{productId:PRODUCT_ID,quantity:10,name:"Rau",reason,product:reason==="unavailable"?null:{...product,available_quantity:6}}]},createStoreCheckout:async()=>{submits++;return order()}}});
  r.render("Checkout");await r.settle();assert.equal(confirm(r).props.disabled,true);
  assert.ok(nodes(r.tree).some(n=>n.type==="DataState"&&message.test(n.props.title)));
  await confirm(r).props.onClick();
  assert.equal(submits,0);
  assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,7);r.dispose();
 }
});

test("buy again owner switch hides the previous source immediately and ignores late prepare",async()=>{
 const late=deferred(),auth={status:"authenticated",session:{subject:"A"}},r=buyAgainCheckout({auth,services:{prepareBuyAgain:()=>late.promise}});
 r.render("Checkout");r.flush();auth.session={subject:"B"};r.context.accountSessionKey="B";r.render();r.flush();
 late.resolve([{productId:PRODUCT_ID,quantity:2,name:"Private old",reason:null,product:{...product,name:"Private old"}}]);await r.settle();
 assert.doesNotMatch(text(r.tree),/Private old/);assert.equal(confirm(r),undefined);r.dispose();
});

test("shared buy again prepare keeps a valid source on all-line failures and distinguishes network errors",async()=>{
 for(const technical of [false,true]){
  const raw=JSON.stringify({owner:"A",orderId:SOURCE_ORDER,sessionId:SOURCE_SESSION,products:{[PRODUCT_ID]:unitCartLine(2)}}),storage=new Map([["nfv_store_buy_again_v1",raw]]),nav=[];
  const r=runtime("src/store/use-buy-again.ts",{storage,auth:{status:"authenticated",session:{subject:"A"}},context:{ui:{locale:"vi",page:"account"}},onNavigate:href=>nav.push(href),services:{prepareBuyAgain:async()=>{if(technical)throw Error("offline");return [{productId:PRODUCT_ID,quantity:10,name:"Rau",reason:"insufficient_stock",product:{...product,available_quantity:6}},{productId:"other",quantity:1,name:"Chuối",reason:"unavailable",product:null}]}}});
  r.render("useBuyAgain","vi");r.flush();await r.tree.start(SOURCE_ORDER);r.render();
  assert.match(r.tree.error,technical?/Chưa thể kiểm tra/:/chỉ còn 6, đơn cũ cần 10.*Chuối không còn được bán/);
  assert.equal(storage.get("nfv_store_buy_again_v1"),raw);assert.equal(nav.length,0);r.dispose();
 }
});

test("shared buy again rejects duplicate clicks and late results after unmount",async()=>{
 const wait=deferred(),storage=new Map(),nav=[];let calls=0;
 const r=runtime("src/store/use-buy-again.ts",{storage,auth:{status:"authenticated",session:{subject:"A"}},context:{ui:{locale:"vi"}},onNavigate:href=>nav.push(href),services:{prepareBuyAgain:()=>{calls++;return wait.promise}}});
 r.render("useBuyAgain","vi");r.flush();const first=r.tree.start(SOURCE_ORDER);void r.tree.start(SOURCE_ORDER);assert.equal(calls,1);r.dispose();
 wait.resolve([{productId:PRODUCT_ID,quantity:2,name:"Rau",reason:null,product}]);await first;
 assert.equal(storage.size,0);assert.equal(nav.length,0);
});

test("shared buy again refuses a new prepare when a checkout result is unresolved",async()=>{
 const storage=new Map();const first=checkout({storage,services:{createStoreCheckout:async()=>{throw Error("offline")}}});
 first.render("Checkout");await first.settle();await confirm(first).props.onClick();first.dispose();let calls=0;
 const r=runtime("src/store/use-buy-again.ts",{storage,auth:{status:"authenticated",session:{subject:"A"}},context:{ui:{locale:"vi"}},services:{prepareBuyAgain:async()=>{calls++;return []}}});
 r.render("useBuyAgain","vi");r.flush();await r.tree.start(SOURCE_ORDER);r.render();assert.equal(calls,0);assert.match(r.tree.error,/chưa rõ kết quả/);assert.equal(storage.has("nfv_store_buy_again_v1"),false);r.dispose();
});


test("clicking an order card opens detail without preparing buy again and preserves modified link clicks",async()=>{
 const nav=[],context={ui:{locale:"vi",accountTab:"orders",accountHubOpen:false},navigate:(...args)=>nav.push(args)};
 const r=runtime("src/screens/AccountOrders.tsx",{context,auth:{status:"authenticated",session:{subject:"A"}},services:{getStoreOrders:async()=>({items:[order(SOURCE_ORDER,{status:"delivered"})],meta:{total:1}}),prepareBuyAgain:async()=>{throw Error("must_not_prepare")}}});
 r.render("OrdersView");await r.settle();const link=nodes(r.tree).find(n=>n.type==="a"&&n.props.className==="store-order-card-link");
 assert.equal(link.props.href,`/store/orders/${SOURCE_ORDER}/vi`);assert.ok(!nodes(r.tree).some(n=>n.type==="Button"&&/Mua lại|Xem chi tiết/.test(text(n))));
 let prevented=false;link.props.onClick({button:0,ctrlKey:true,preventDefault(){prevented=true}});assert.equal(nav.length,0);assert.equal(prevented,false);
 link.props.onClick({button:0,preventDefault(){prevented=true}});assert.equal(prevented,true);assert.equal(nav[0][0],"order-detail");assert.equal(nav[0][1].productId,SOURCE_ORDER);r.dispose();
});

test("order history and detail keep the purchased snapshot when the product is no longer sold",async()=>{
 const line={id:"line",productId:PRODUCT_ID,name:"Rau mồng tơi cũ",quantity:2,unitSize:"0.500",unitLabel:"kg",unitPriceVnd:25000,quotaQuantity:0,cashQuantity:2,cashSubtotalVnd:50000};
 const snapshot=order(SOURCE_ORDER,{referenceCode:"SO-OLD",status:"delivered",paymentStatus:"received",canBuyAgain:true,createdAt:"2025-01-14T08:00:00Z",lines:[line],subtotalVnd:50000,totalVnd:50000});
 const auth={status:"authenticated",session:{subject:"A"}};
 const context={data:{storeProducts:{}},ui:{locale:"vi"},navigate(){}};
 const redirects=[];
 const history=runtime("src/screens/AccountOrders.tsx",{auth,context,services:{getStoreOrders:async()=>({items:[snapshot],meta:{total:1}})}});
 const detail=runtime("src/screens/store/StoreOrderDetail.tsx",{auth,context,onNavigate:href=>redirects.push(href),services:{
  getStoreOrder:async id=>{assert.equal(id,SOURCE_ORDER);return snapshot},
  prepareBuyAgain:async()=>[{productId:PRODUCT_ID,quantity:line.quantity,name:line.name,reason:"unavailable",product:null}],
 }});
 try{
  history.render("OrdersView");await history.settle();
  const card=nodes(history.tree).find(node=>node.type==="article");
  assert.match(text(card),/SO-OLD.*Rau mồng tơi cũ.*50000/);
  assert.equal(nodes(card).find(node=>node.type==="a").props.href,`/store/orders/${SOURCE_ORDER}/vi`);

  detail.render("StoreOrderDetail",{access:{mode:"owner",orderId:SOURCE_ORDER},locale:"vi"});await detail.settle();
  const purchasedRow=()=>nodes(detail.tree).find(node=>node.type==="StoreProductRow"&&node.props.name===line.name);
  assert.equal(purchasedRow().props.amount,"50000");
  const buyAgain=nodes(detail.tree).find(node=>node.type==="Button"&&text(node).includes("Mua lại"));
  await buyAgain.props.onClick();await detail.settle();
  assert.match(text(detail.tree),/Rau mồng tơi cũ không còn được bán/);
  assert.equal(purchasedRow().props.amount,"50000");
  assert.deepEqual(redirects,[]);
 }finally{history.dispose();detail.dispose()}
});

for(const result of ["success","unauthorized"]){
 test(`retired Order Detail rejects a pending Buy Again ${result} before layout cleanup`,async()=>{
  const prepare=deferred(),navigation=[],storage=new Map();
  let expired=0;
  const snapshot=order(SOURCE_ORDER,{status:"delivered",canBuyAgain:true});
  const auth={status:"authenticated",session:{subject:"A"},expire(){expired++}};
  const detail=runtime("src/screens/store/StoreOrderDetail.tsx",{auth,storage,onNavigate:href=>navigation.push(href),services:{
   prepareBuyAgain:()=>prepare.promise,
   getStoreOrder:async()=>{throw new ApiError("store_order_not_found",404)},
  }});
  try{
   detail.render("StoreOrderDetail",{access:{mode:"owner",orderId:SOURCE_ORDER},locale:"vi",initialOrder:snapshot});
   await detail.settle();
   nodes(detail.tree).find(node=>node.type==="Button"&&text(node)==="Mua lại").props.onClick();
   detail.focus();
   // Let the controller retire. The hook harness has not rendered or flushed cleanup.
   await tick();
   if(result==="success")prepare.resolve([{productId:PRODUCT_ID,quantity:2,saleMode:"unit",name:"Rau",reason:null,product}]);
   else prepare.reject(new ApiError(401));
   await tick();
   assert.deepEqual(navigation,[]);
   assert.equal(storage.size,0);
   assert.equal(expired,0);
   await detail.settle();
   assert.ok(!nodes(detail.tree).some(node=>node.type==="StorePageHeading"));
  }finally{prepare.resolve([]);detail.dispose()}
 });
}

test("changing checkout source marker returns to the untouched regular cart",async()=>{
 const searchState={value:"?source=buy-again"},r=buyAgainCheckout({searchState});
 r.render("Checkout");await r.settle();assert.equal(nodes(r.tree).find(n=>n.type==="StoreProductRow").props.name,"Fresh name");
 searchState.value="";r.render();await r.settle();
 assert.equal(nodes(r.tree).find(n=>n.type==="StoreProductRow").props.name,"Rau");
 assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,7);assert.equal(r.context.ui.applyCSA[PRODUCT_ID],true);r.dispose();
});


test("an unresolved cart intent owns recovery source even with a buy again query marker",async()=>{
 const storage=new Map();
 const first=buyAgainCheckout({storage,searchState:{value:""},services:{createStoreCheckout:async()=>{throw Error("offline")}}});
 first.render("Checkout");await first.settle();await confirm(first).props.onClick();first.dispose();
 let prepares=0;
 const r=buyAgainCheckout({storage,fetcher:async()=>detailResponse({...product,retail_price_vnd:50000}),services:{prepareBuyAgain:async()=>{prepares++;throw Error("wrong_source")},createStoreCheckout:async()=>{throw new ApiError(409,{reason:"price_changed"})}}});
 r.render("Checkout");await r.settle();assert.match(text(r.tree),/Chưa xác định/);
 await confirm(r).props.onClick();await r.settle();assert.equal(prepares,0);
 assert.equal(nodes(r.tree).find(n=>n.type==="StoreProductRow").props.name,"Rau");
 assert.equal(nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới")).props.disabled,false);
 assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,7);r.dispose();
});

test("detail buy again button requires backend ownership eligibility and an authenticated viewer",async()=>{
 for(const [authenticated,eligible,status,expected] of [[true,true,"delivered",true],[true,true,"cancelled",true],[true,true,"pending_delivery",true],[true,true,"payment_pending",true],[true,false,"delivered",false],[false,true,"delivered",false]]){
  const snapshot=order(SOURCE_ORDER,{status,canBuyAgain:eligible});
  const r=runtime("src/screens/store/StoreOrderDetail.tsx",{auth:authenticated?{status:"authenticated",session:{subject:"A"}}:{status:"guest",session:null},services:{getStoreOrder:async()=>snapshot}});
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:SOURCE_ORDER},locale:"vi",initialOrder:snapshot});await r.settle();
  assert.equal(nodes(r.tree).some(n=>n.type==="Button"&&text(n)==="Mua lại"),expected);r.dispose();
 }
});


test("successful buy again replaces checkout history entry so Back returns to the source page",async()=>{
 const pushed=[],replaced=[],r=buyAgainCheckout({onNavigate:href=>pushed.push(href),onReplace:href=>replaced.push(href),services:{createStoreCheckout:async()=>order("new"),storeOrderHref:()=>"/store/orders/new/vi"}});
 r.render("Checkout");await r.settle();await confirm(r).props.onClick();await tick();
 assert.deepEqual(replaced,["/store/orders/new/vi"]);assert.deepEqual(pushed,[]);
 assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,7);r.dispose();
});

test("returning to an already completed buy again URL shows an ended session without retries or cart checkout",async()=>{
 const storage=new Map();let prepares=0,creates=0;
 const r=buyAgainCheckout({storage,services:{prepareBuyAgain:async()=>{prepares++;throw Error("must_not_prepare")},createStoreCheckout:async()=>{creates++;return order("duplicate")}}});
 r.render("Checkout");await r.settle();
 const state=nodes(r.tree).find(n=>n.type==="DataState"&&/Phiên mua lại/.test(n.props.title));
 assert.ok(state);assert.equal(state.props.kind,"empty");
 assert.equal(state.props.action.label,"Đơn hàng của tôi");assert.equal(confirm(r),undefined);
 assert.ok(!nodes(r.tree).some(n=>n.type==="DataState"&&/Chưa thể kiểm tra sản phẩm/.test(n.props.title)));
 assert.equal(prepares,0);assert.equal(creates,0);assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,7);r.dispose();
});

test("buy again unknown intent still recovers when its prepared session was removed",async()=>{
 const storage=new Map([["nfv_store_buy_again_v1",JSON.stringify({owner:"A",orderId:SOURCE_ORDER,sessionId:SOURCE_SESSION,products:{[PRODUCT_ID]:unitCartLine(2)}})]]),payloads=[];
 const first=buyAgainCheckout({storage,services:{createStoreCheckout:async payload=>{payloads.push(payload);throw Error("offline")}}});
 first.render("Checkout");await first.settle();await confirm(first).props.onClick();first.dispose();storage.delete("nfv_store_buy_again_v1");
 const next=buyAgainCheckout({storage,services:{createStoreCheckout:async payload=>{payloads.push(payload);return order("new")},storeOrderHref:()=>"/new"}});
 next.render("Checkout");await next.settle();assert.match(text(next.tree),/Chưa xác định/);
 await confirm(next).props.onClick();await tick();assert.equal(JSON.stringify(payloads[0]),JSON.stringify(payloads[1]));assert.equal(next.context.ui.cart[PRODUCT_ID]?.quantity,7);next.dispose();
});


test("same-owner profile refresh does not strand buy again preparation",async()=>{
 const wait=deferred(),nav=[],auth={status:"authenticated",session:{subject:"A",profile:{name:"Old"}}};
 const r=runtime("src/store/use-buy-again.ts",{auth,context:{ui:{locale:"vi"}},onNavigate:href=>nav.push(href),services:{prepareBuyAgain:()=>wait.promise}});
 r.render("useBuyAgain","vi");r.flush();const pending=r.tree.start(SOURCE_ORDER);r.render();
 assert.equal(r.tree.busy,SOURCE_ORDER);
 auth.session={subject:"A",profile:{name:"Updated"}};r.render();r.flush();
 wait.resolve([{productId:PRODUCT_ID,quantity:2,name:"Rau",reason:null,product}]);await pending;r.render();
 assert.equal(r.tree.busy,null);assert.deepEqual(nav,["/store/checkout/vi?source=buy-again"]);r.dispose();
});

test("buy again sign-in preserves checkout source before any order was submitted",async()=>{
 const storage=new Map([["nfv_store_buy_again_v1",JSON.stringify({owner:"A",orderId:SOURCE_ORDER,sessionId:SOURCE_SESSION,products:{[PRODUCT_ID]:unitCartLine(2)}})]]);
 const expired=buyAgainCheckout({storage,auth:{status:"expired",session:null},context:{accountSessionKey:"guest"}});
 expired.render("Checkout");await expired.settle();
 const login=nodes(expired.tree).find(n=>n.type==="a"&&n.props.href?.startsWith("/api/auth/login"));
 assert.ok(login);
 const returnTo=new URL(login.props.href,"https://example.test").searchParams.get("returnTo");
 assert.equal(returnTo,"/store/checkout/vi?source=buy-again");expired.dispose();
 const resumed=buyAgainCheckout({storage,searchState:{value:new URL(returnTo,"https://example.test").search},services:{createStoreCheckout:async()=>order("new")}});
 resumed.render("Checkout");await resumed.settle();
 assert.ok(nodes(resumed.tree).some(n=>n.type==="StoreProductRow"&&n.props.name==="Fresh name"));
 assert.equal(resumed.context.ui.cart[PRODUCT_ID]?.quantity,7);resumed.dispose();
});


test("successful buy again stays locked while order navigation is pending",async()=>{
 const payloads=[],navigated=[];
 const r=buyAgainCheckout({onReplace:href=>navigated.push(href),services:{createStoreCheckout:async payload=>{payloads.push(payload);return order("new")},storeOrderHref:()=>"/new"}});
 r.render("Checkout");await r.settle();
 const originalSubmit=confirm(r).props.onClick;
 await originalSubmit();await r.settle();
 // Next navigation may not unmount checkout immediately after the API succeeds.
 assert.equal(confirm(r).props.disabled,true);
 await originalSubmit();await r.settle();
 assert.equal(payloads.length,1);assert.deepEqual(navigated,["/new"]);
 assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,7);
 r.context.ui.locale="en";r.render();await r.settle();
 if(confirm(r))assert.equal(confirm(r).props.disabled,true);
 await originalSubmit();assert.equal(payloads.length,1);r.dispose();
});

test("successful buy again recovery cannot submit a new order before navigation",async()=>{
 const storage=new Map([["nfv_store_buy_again_v1",JSON.stringify({owner:"A",orderId:SOURCE_ORDER,sessionId:SOURCE_SESSION,products:{[PRODUCT_ID]:unitCartLine(2)}})]]),payloads=[];
 const first=buyAgainCheckout({storage,services:{createStoreCheckout:async payload=>{payloads.push(payload);throw Error("offline")}}});
 first.render("Checkout");await first.settle();await confirm(first).props.onClick();first.dispose();
 const next=buyAgainCheckout({storage,services:{createStoreCheckout:async payload=>{payloads.push(payload);return order("new")},storeOrderHref:()=>"/new"}});
 next.render("Checkout");await next.settle();
 const replay=confirm(next).props.onClick;await replay();await next.settle();
 assert.equal(confirm(next).props.disabled,true);await replay();
 assert.equal(payloads.length,2);assert.equal(JSON.stringify(payloads[0]),JSON.stringify(payloads[1]));next.dispose();
});

function voucherCheckout(options={}){
 const auth=options.auth??{status:"authenticated",session:{subject:"A"}};
 return checkout({...options,auth,context:{accountSessionKey:auth.session?.subject??"guest",ui:{locale:"vi",cart:{[PRODUCT_ID]:unitCartLine(1)},applyCSA:{},cartProductState:{[PRODUCT_ID]:"ready"},cartProductNotice:{},accountFetchState:{address:"ready"}},data:{authenticated:true,storeProducts:{[PRODUCT_ID]:product},shippingAddress:{name:"A",phone:guest.phone,provinceCode:"66",wardCode:"1",detail:guest.address,updatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION,isSupported:true}},...options.context}});
}
const voucherResponse=(code="SAVE",overrides={})=>({subtotalVnd:42000,eligibleSubtotalVnd:42000,discountAmountVnd:12000,shippingFeeVnd:30000,totalVnd:60000,voucherQuote:"a".repeat(40),shippingAddressUpdatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION,coupon:{id:SOURCE_ORDER,code},lines:[{product_id:PRODUCT_ID,quantity:1,use_quota:false,expected_unit_price_vnd:42000,expected_available_quantity:8,expected_quota_quantity:0}],...overrides});
const voucherInput=r=>nodes(r.tree).find(n=>n.type==="FormInput"&&n.props.id==="storeDiscountCode");
const applyVoucher=r=>nodes(r.tree).find(n=>n.type==="Button"&&/^(Áp dụng|Apply)$/.test(text(n).trim()));
async function applyCode(r,code="SAVE"){
 voucherInput(r).props.onChange({target:{value:code}});r.render();r.flush();await applyVoucher(r).props.onClick();await r.settle();
}
test("voucher apply uses backend price, stock, totals and exact payload; remove restores ordinary quote",async()=>{
 const sent=[],previews=[];const r=voucherCheckout({services:{previewStoreVoucher:async input=>{previews.push(input);return voucherResponse()},createStoreCheckout:async input=>{sent.push(input);return order()},storeOrderHref:()=>"/done"}});
 r.render("Checkout");await r.settle();await applyCode(r);
 assert.equal(previews.length,1);assert.equal(previews[0].coupon_code,"SAVE");
 assert.equal(nodes(r.tree).find(n=>n.type==="MoneyLine"&&n.props.label==="Tổng đơn hàng").props.value,"60000");
 assert.ok(nodes(r.tree).some(n=>n.type==="MoneyLine"&&n.props.label==="Voucher · SAVE"));
 await confirm(r).props.onClick();
 assert.equal(sent[0].coupon_code,"SAVE");assert.equal(sent[0].expected_voucher_quote,"a".repeat(40));assert.equal(sent[0].expected_total_vnd,60000);
 assert.equal(sent[0].lines[0].expected_unit_price_vnd,42000);assert.equal(sent[0].lines[0].expected_available_quantity,8);
 r.render();assert.equal(r.context.ui.cart[PRODUCT_ID],undefined);r.dispose();
 const remove=voucherCheckout({services:{previewStoreVoucher:async()=>voucherResponse()}});remove.render("Checkout");await remove.settle();await applyCode(remove);
 nodes(remove.tree).find(n=>n.type==="button"&&n.props["aria-label"]==="Bỏ mã").props.onClick();remove.render();await remove.settle();
 assert.equal(voucherInput(remove).props.value,"");assert.ok(!nodes(remove.tree).some(n=>n.type==="button"&&n.props["aria-label"]==="Bỏ mã"));assert.ok(!text(remove.tree).includes("Thông tin đã thay đổi"));assert.equal(nodes(remove.tree).find(n=>n.type==="MoneyLine"&&n.props.label==="Tổng đơn hàng").props.value,"70000");remove.dispose();
});
test("guest voucher controls never invoke authenticated preview",async()=>{
 let called=0;const r=checkout({services:{previewStoreVoucher:async()=>{called++;return voucherResponse()}}});r.render("Checkout");await r.settle();
 assert.equal(voucherInput(r).props.disabled,true);assert.equal(applyVoucher(r).props.disabled,true);assert.match(text(r.tree),/Đăng nhập/);assert.equal(called,0);r.dispose();
});
test("changing code invalidates totals immediately and a late response cannot apply it",async()=>{
 let called=0;const late=deferred();const r=voucherCheckout({services:{previewStoreVoucher:()=>{called++;return late.promise}}});r.render("Checkout");await r.settle();
 voucherInput(r).props.onChange({target:{value:"OLD"}});r.render();r.flush();applyVoucher(r).props.onClick();r.render();r.flush();await tick();
 assert.equal(called,1);voucherInput(r).props.onChange({target:{value:"NEW"}});r.render();late.resolve(voucherResponse("OLD"));await tick();r.render();
 assert.equal(confirm(r).props.disabled,true);assert.equal(nodes(r.tree).find(n=>n.type==="MoneyLine"&&n.props.label==="Tổng đơn hàng").props.value,"—");assert.equal(voucherInput(r).props.value,"NEW");r.dispose();
});
for(const change of ["quantity","quota","address","locale","account"]){
 test(`voucher context ${change} invalidates the old result before effects`,async()=>{
  const r=voucherCheckout({services:{previewStoreVoucher:async()=>voucherResponse()}});r.render("Checkout");await r.settle();await applyCode(r);
  assert.equal(confirm(r).props.disabled,false);
  if(change==="quantity")r.context.ui.cart[PRODUCT_ID]=unitCartLine(2);
  if(change==="quota")r.context.ui.applyCSA[PRODUCT_ID]=true;
  if(change==="address")r.context.data.shippingAddress={...r.context.data.shippingAddress,updatedAt:"2026-11-02T00:00:00Z"};
  if(change==="locale")r.context.ui.locale="en";
  if(change==="account"){r.auth.session={subject:"B"};r.context.accountSessionKey="B";}
  r.render();assert.equal(nodes(r.tree).find(n=>n.type==="MoneyLine"&&/Tổng đơn hàng|Order total/.test(n.props.label))?.props.value??"—","—");
  assert.equal(nodes(r.tree).find(n=>n.type==="Button"&&/Tiếp tục|Continue/.test(text(n)))?.props.disabled??true,true);r.dispose();
 });
}

for(const code of ["coupon_invalid","coupon_expired","coupon_usage_exhausted","coupon_scope_mismatch","coupon_minimum_amount_not_met"]){
 test(`voucher ${code} is shown without a checkout or silent fallback`,async()=>{
  let submitted=0;const failure=new ApiError(400);failure.code=code;
  const r=voucherCheckout({services:{previewStoreVoucher:async()=>{throw failure},createStoreCheckout:async()=>{submitted++;return order()}}});
  r.render("Checkout");await r.settle();await applyCode(r);
  assert.ok(nodes(r.tree).some(n=>n.props?.role==="alert"));assert.equal(confirm(r).props.disabled,true);assert.equal(submitted,0);assert.ok(!text(r.tree).includes(code));r.dispose();
 });
}
test("definite voucher rejection clears intent and requires a fresh apply, with a new key only afterwards",async()=>{
 const payloads=[],failure=new ApiError(400);failure.code="coupon_usage_exhausted";
 const r=voucherCheckout({services:{previewStoreVoucher:async()=>voucherResponse(),createStoreCheckout:async payload=>{payloads.push(payload);if(payloads.length===1)throw failure;return order()},storeOrderHref:()=>"/done"}});
 r.render("Checkout");await r.settle();await applyCode(r);await confirm(r).props.onClick();await tick();r.render();
 assert.equal(confirm(r).props.disabled,true);assert.match(text(r.tree),/hết lượt/);
 await applyCode(r);const accepted=nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới"));if(accepted){assert.equal(accepted.props.disabled,false);accepted.props.onClick();r.render();}assert.equal(confirm(r).props.disabled,false);await confirm(r).props.onClick();await tick();r.render();
 assert.equal(payloads.length,2);assert.notEqual(payloads[0].idempotency_key,payloads[1].idempotency_key);assert.equal(payloads[1].coupon_code,"SAVE");r.dispose();
});
test("voucher_changed requote invalidates applied amounts and waits for explicit reapply",async()=>{
 const failure=new ApiError(409,{reason:"voucher_changed"});const r=voucherCheckout({services:{previewStoreVoucher:async()=>voucherResponse(),createStoreCheckout:async()=>{throw failure}}});
 r.render("Checkout");await r.settle();await applyCode(r);await confirm(r).props.onClick();await tick();r.render();
 assert.equal(confirm(r).props.disabled,true);assert.match(text(r.tree),/áp dụng lại/);assert.equal(voucherInput(r).props.value,"SAVE");r.dispose();
});
test("unknown voucher checkout survives reload and locale/live changes with identical payload and key",async()=>{
 const storage=new Map(),payloads=[];
 const first=voucherCheckout({storage,services:{previewStoreVoucher:async()=>voucherResponse(),createStoreCheckout:async payload=>{payloads.push(payload);throw Error("timeout")}}});
 first.render("Checkout");await first.settle();await applyCode(first);await confirm(first).props.onClick();await tick();first.render();assert.match(text(first.tree),/Chưa xác định/);first.dispose();
 const next=voucherCheckout({storage,services:{previewStoreVoucher:async()=>{throw Error("must not preview pending")},createStoreCheckout:async payload=>{payloads.push(payload);return order()},storeOrderHref:()=>"/done"}});
 next.context.ui.locale="en";next.context.ui.cart[PRODUCT_ID]=unitCartLine(4);next.context.data.shippingAddress.updatedAt="2026-11-02T00:00:00Z";
 next.render("Checkout");await next.settle();
 const retry=nodes(next.tree).find(n=>n.type==="Button"&&text(n).includes("Check previous order"));await retry.props.onClick();
 assert.equal(JSON.stringify(payloads[0]),JSON.stringify(payloads[1]));assert.equal(payloads[1].expected_total_vnd,60000);next.dispose();
});
test("buy-again applies its own voucher and never changes the regular cart on remove or success",async()=>{
 let sent;const result=voucherResponse("SAVE",{subtotalVnd:100000,discountAmountVnd:30000,totalVnd:100000,lines:[{product_id:PRODUCT_ID,quantity:2,use_quota:false,expected_unit_price_vnd:50000,expected_available_quantity:10,expected_quota_quantity:0}]});
 const r=buyAgainCheckout({services:{previewStoreVoucher:async()=>result,createStoreCheckout:async payload=>{sent=payload;return order()},storeOrderHref:()=>"/done"}});
 r.render("Checkout");await r.settle();assert.equal(voucherInput(r).props.value,"");await applyCode(r);
 nodes(r.tree).find(n=>n.type==="button"&&n.props["aria-label"]==="Bỏ mã").props.onClick();r.render();r.flush();assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,7);await applyCode(r);
 await confirm(r).props.onClick();assert.equal(sent.coupon_code,"SAVE");assert.equal(sent.lines[0].quantity,2);assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,7);assert.equal(r.context.ui.applyCSA[PRODUCT_ID],true);r.dispose();
});
test("a replacement session for the same UUID cannot reuse an earlier applied quote",async()=>{
 const r=voucherCheckout({services:{previewStoreVoucher:async()=>voucherResponse()}});r.render("Checkout");await r.settle();await applyCode(r);assert.equal(confirm(r).props.disabled,false);
 r.auth.session={subject:"A"};r.render();assert.equal(confirm(r).props.disabled,true);r.dispose();
});

test("voucher checkout mixed quota uses BE quantities once and allows a zero total",async()=>{
 const p={...product,csa_quota_group:{id:"g",cost:.75}},preview=voucherResponse("SAVE",{subtotalVnd:84000,eligibleSubtotalVnd:84000,discountAmountVnd:84000,shippingFeeVnd:0,totalVnd:0,lines:[{product_id:PRODUCT_ID,quantity:3,use_quota:true,expected_unit_price_vnd:42000,expected_available_quantity:8,expected_quota_quantity:1}]});
 const r=voucherCheckout({services:{getStoreQuota:async()=>({active:true,products:[{productId:"g",availableUnits:2}]}),previewStoreVoucher:async()=>preview},context:{accountSessionKey:"A",data:{storeProducts:{[PRODUCT_ID]:p},shippingAddress:{name:"A",phone:guest.phone,provinceCode:"66",wardCode:"1",detail:guest.address,updatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION}},ui:{locale:"vi",cart:{[PRODUCT_ID]:unitCartLine(3)},applyCSA:{[PRODUCT_ID]:true},cartProductState:{[PRODUCT_ID]:"ready"},cartProductNotice:{},accountFetchState:{address:"ready"}}}});
 r.render("Checkout");await r.settle();await applyCode(r);
 const values=nodes(r.tree).filter(n=>n.type==="MoneyLine");
 assert.equal(values.find(n=>n.props.label==="Tiền hàng").props.value,"126000");
 assert.equal(values.find(n=>n.props.label==="CSA thanh toán").props.value,"−42000");
 assert.equal(values.find(n=>n.props.label.includes("SAVE")).props.value,"−84000");
 assert.equal(values.find(n=>n.props.label==="Tổng đơn hàng").props.value,"0");
 assert.equal(confirm(r).props.disabled,false);r.dispose();
});
test("preview double clicks are locked and a newer code wins over a delayed previous response",async()=>{
 const old=deferred();let calls=0;
 const r=voucherCheckout({services:{previewStoreVoucher:input=>{calls++;return input.coupon_code==="OLD"?old.promise:Promise.resolve(voucherResponse("NEW"))}}});
 r.render("Checkout");await r.settle();voucherInput(r).props.onChange({target:{value:"OLD"}});r.render();r.flush();const button=applyVoucher(r);button.props.onClick();button.props.onClick();r.render();r.flush();await tick();assert.equal(calls,1);r.render();assert.equal(applyVoucher(r).props.disabled,true);assert.equal(applyVoucher(r).props.loading,true);
 voucherInput(r).props.onChange({target:{value:"NEW"}});r.render();r.flush();await applyVoucher(r).props.onClick();await r.settle();assert.ok(nodes(r.tree).some(n=>n.type==="MoneyLine"&&n.props.label==="Voucher · NEW"));
 old.resolve(voucherResponse("OLD"));await tick();r.render();assert.ok(nodes(r.tree).some(n=>n.type==="MoneyLine"&&n.props.label==="Voucher · NEW"));assert.equal(calls,2);assert.equal(applyVoucher(r).props.loading,false);assert.equal(applyVoucher(r).props.disabled,false);r.dispose();
});
test("logout while previewing prevents the old member quote from appearing for a guest",async()=>{
 const late=deferred();const r=voucherCheckout({services:{previewStoreVoucher:()=>late.promise}});r.render("Checkout");await r.settle();
 voucherInput(r).props.onChange({target:{value:"SAVE"}});r.render();r.flush();applyVoucher(r).props.onClick();r.auth.status="guest";r.auth.session=null;r.context.accountSessionKey="guest";r.render();r.flush();late.resolve(voucherResponse());await r.settle();
 assert.equal(voucherInput(r).props.value,"");assert.equal(voucherInput(r).props.disabled,true);assert.ok(!nodes(r.tree).some(n=>n.type==="MoneyLine"&&n.props.label?.startsWith("Voucher ·")));r.dispose();
});

test("preview cannot silently submit to a newer server address than the recipient being displayed",async()=>{
 let sent=0,refreshed=0;const r=voucherCheckout({fetcher:async()=>detailResponse(product),services:{previewStoreVoucher:async()=>voucherResponse("SAVE",{shippingAddressUpdatedAt:"2026-11-02T00:00:00Z"}),createStoreCheckout:async()=>{sent++;return order()}}});
 r.context.refreshResource=async resource=>{if(resource==="address"){refreshed++;r.context.data.shippingAddress={...r.context.data.shippingAddress,name:"New recipient",updatedAt:"2026-11-02T00:00:00Z"}}};
 r.render("Checkout");await r.settle();await applyCode(r);await r.settle();
 assert.equal(refreshed,1);assert.equal(sent,0);assert.ok(!nodes(r.tree).some(n=>n.type==="MoneyLine"&&n.props.label?.startsWith("Voucher ·")));assert.equal(confirm(r).props.disabled,true);assert.match(text(r.tree),/địa chỉ|Địa chỉ/);r.dispose();
});

test("rechecking an applied code invalidates the old discount if the server now rejects it",async()=>{
 let calls=0;const expired=new ApiError(400);expired.code="coupon_expired";
 const r=voucherCheckout({services:{previewStoreVoucher:async()=>{if(++calls===1)return voucherResponse();throw expired}}});
 r.render("Checkout");await r.settle();await applyCode(r);assert.equal(confirm(r).props.disabled,false);
 await applyVoucher(r).props.onClick();await r.settle();
 assert.match(text(r.tree),/hết hạn/);assert.ok(!nodes(r.tree).some(n=>n.type==="MoneyLine"&&n.props.label?.startsWith("Voucher ·")));assert.equal(confirm(r).props.disabled,true);r.dispose();
});

for(const [timestamp,mismatch] of [["2026-11-01T00:00:00+00:00",false],["2026-11-01T00:00:00.000001Z",true]]){
 test(`preview address compares normalized instants while preserving microseconds: ${timestamp}`,async()=>{
  let refreshed=0;const r=voucherCheckout({fetcher:async()=>detailResponse(product),services:{previewStoreVoucher:async()=>voucherResponse("SAVE",{shippingAddressUpdatedAt:timestamp})}});
  r.context.refreshResource=async()=>{refreshed++};r.render("Checkout");await r.settle();await applyCode(r);await r.settle();
  assert.equal(refreshed,mismatch?1:0);assert.equal(confirm(r).props.disabled,mismatch);r.dispose();
 });
}

for(const code of ["store_stock_changed","store_product_changed","store_quota_unavailable"]){
 test(`voucher preview ${code} refreshes checkout data and retains the typed code`,async()=>{
  let reads=0,previews=0,submits=0;const failure=new ApiError(400);failure.code=code;
  const r=voucherCheckout({fetcher:async()=>{reads++;return detailResponse(product);},services:{previewStoreVoucher:async()=>{if(++previews===1)throw failure;return voucherResponse();},createStoreCheckout:async()=>{submits++;return order();}}});
  r.render("Checkout");await r.settle();const before=reads;await applyCode(r);await r.settle();
  assert.ok(reads>before);assert.equal(voucherInput(r).props.value,"SAVE");assert.equal(confirm(r).props.disabled,true);assert.equal(submits,0);
  const accept=nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới"));assert.ok(accept);assert.equal(accept.props.disabled,false);accept.props.onClick();r.render();r.flush();
  await applyVoucher(r).props.onClick();await r.settle();assert.equal(previews,2);assert.equal(confirm(r).props.disabled,false);assert.equal(submits,0);r.dispose();
 });
}

test("failed voucher preview recovery offers a retry without losing the code",async()=>{
 let failRefresh=true;const failure=new ApiError(400);failure.code="store_stock_changed";
 const r=voucherCheckout({fetcher:async()=>{if(failRefresh)throw Error("offline");return detailResponse(product);},services:{previewStoreVoucher:async()=>{throw failure;}}});
 r.render("Checkout");await r.settle();await applyCode(r);await r.settle();
 const retry=nodes(r.tree).find(n=>n.type==="DataState"&&n.props?.action?.label==="Thử lại");assert.ok(retry);assert.equal(voucherInput(r).props.value,"SAVE");assert.equal(confirm(r).props.disabled,true);
 failRefresh=false;retry.props.action.onClick();await r.settle();assert.equal(voucherInput(r).props.value,"SAVE");assert.ok(nodes(r.tree).some(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới")));r.dispose();
});


for(const field of ["quantity","quota"]){
 test(`Store voucher never returns automatically after restoring ${field}`,async()=>{
  let calls=0;const r=voucherCheckout({services:{previewStoreVoucher:async()=>{calls++;return voucherResponse();}}});r.render("Checkout");await r.settle();await applyCode(r);assert.equal(confirm(r).props.disabled,false);
  if(field==="quantity")r.context.ui.cart[PRODUCT_ID]=unitCartLine(2);else r.context.ui.applyCSA[PRODUCT_ID]=true;r.render();r.flush();assert.equal(confirm(r).props.disabled,true);
  if(field==="quantity")r.context.ui.cart[PRODUCT_ID]=unitCartLine(1);else delete r.context.ui.applyCSA[PRODUCT_ID];r.render();r.flush();assert.equal(confirm(r).props.disabled,true);assert.equal(calls,1);
  await applyVoucher(r).props.onClick();await r.settle();assert.equal(calls,2);assert.equal(confirm(r).props.disabled,false);r.dispose();
 });
}

test('frozen checkout is a definite rejection and leaves no pending order recovery',async()=>{
 const storage=new Map();let calls=0;
 const r=addressCheckout({storage,services:{createStoreCheckout:async()=>{calls++;const error=new ApiError(409);error.code='store_membership_frozen';throw error}}});
 try{r.render('Checkout');await r.settle();await confirm(r).props.onClick();await tick();r.render();
  assert.match(text(r.tree),/đóng băng/);assert.doesNotMatch(text(r.tree),/Chưa xác định được kết quả/);
  assert.equal(storage.has('nfv_store_checkout_intent_v1:A'),false);assert.equal(storage.has('nfv_store_checkout_pending_owner_v1'),false);assert.equal(calls,1);
 }finally{r.dispose()}
});

const dateInputs=r=>nodes(r.tree).filter(n=>n.type==='input'&&n.props.name==='store-delivery-date');
const chooseDate=async(r,index)=>{dateInputs(r)[index].props.onChange();r.render();await r.settle();};
const checkoutTotal=r=>nodes(r.tree).find(n=>n.type==='MoneyLine'&&n.props.label==='Tổng đơn hàng')?.props.value;
function authoritativeQuote(input,{fee=17000,token=null,code=null,subtotal=40000}={}){
 return {deliveryDate:input.delivery_date,shippingDiscountReason:fee===0?'csa_companion_delivery':null,subtotalVnd:subtotal,eligibleSubtotalVnd:subtotal,discountAmountVnd:code?1000:0,shippingFeeVnd:fee,totalVnd:subtotal+fee-(code?1000:0),coupon:code?{id:SOURCE_ORDER,code}:null,voucherQuote:token,shippingAddressUpdatedAt:input.guest?null:'2026-11-01T00:00:00Z',shippingAddressVersion:input.guest?undefined:ADDRESS_VERSION,lines:input.lines.map(line=>({product_id:line.product_id,quantity:line.quantity,use_quota:line.use_quota,expected_unit_price_vnd:40000,expected_available_quantity:10,expected_quota_quantity:0}))};
}
test('Buy Again explains an order line above the Store limit even when current stock is sufficient',async()=>{
 const r=buyAgainCheckout({services:{prepareBuyAgain:async()=>[{productId:PRODUCT_ID,quantity:1000,name:"Rau",reason:null,product:{...product,available_quantity:1500}}]}});
 try{
  r.render('Checkout');await r.settle();
  const messages=nodes(r.tree).filter(n=>n.type==="DataState").map(n=>n.props.title);
  assert.ok(messages.some(message=>/999.*1[.,]?000/.test(message)));
  assert.equal(confirm(r).props.disabled,true);
  assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,7);
 }finally{r.dispose()}
});
test('insufficient capacity in a quote requires stock review without creating an intent',async()=>{
 const storage=new Map(),sent=[],quotes=[];
 const r=checkout({storage,services:{
  getStoreQuote:async input=>{
   quotes.push(input);
   const quote=authoritativeQuote(input,{fee:30000});
   quote.lines[0].expected_available_quantity=0;
   return quote;
  },
  createStoreCheckout:async payload=>{sent.push(payload);return order()},
 }});
 try{
  r.render('Checkout');await r.settle();await confirm(r).props.onClick();await r.settle();
  assert.equal(quotes.length,1);
  assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,1);
  assert.match(text(r.tree),/Tồn kho vừa thay đổi/);
  assert.equal(sent.length,0);
  assert.equal(storage.has('nfv_store_checkout_intent_v1:guest'),false);
 }finally{r.dispose()}
});
test('new checkout selects days locally and only Continue quotes the chosen day',async()=>{
 const requests=[],sent=[];const r=checkout({autoSelect:false,services:{
  getStoreDeliveryDates:async()=>({serverTime:'2026-11-01T00:00:00Z',dates:Array.from({length:8},(_,i)=>({date:`2026-11-0${i+1}`,freeShipping:i===3}))}),
  getStoreQuote:async input=>{requests.push(input);return authoritativeQuote(input,{fee:input.delivery_date==='2026-11-04'?0:30000})},createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done'}});
 try{
  r.render('Checkout');await r.settle();assert.equal(dateInputs(r).length,8);assert.ok(dateInputs(r).every(n=>!n.props.checked));assert.equal(confirm(r).props.disabled,true);assert.equal(checkoutTotal(r),'—');
  await chooseDate(r,3);assert.equal(checkoutTotal(r),'40000');assert.equal(nodes(r.tree).find(n=>n.type==='MoneyLine'&&n.props.label==='Phí giao').props.value,'Miễn phí giao kèm CSA');
  await chooseDate(r,4);assert.equal(checkoutTotal(r),'70000');assert.equal(requests.length,0);assert.equal(confirm(r).props.loading,false);
  await confirm(r).props.onClick();assert.equal(requests.length,1);assert.equal(sent[0].delivery_date,'2026-11-05');assert.equal(sent[0].expected_shipping_fee_vnd,30000);assert.equal(sent[0].expected_total_vnd,70000);
 }finally{r.dispose()}
});
test('applied voucher changes delivery day locally and receives a fresh token only on Continue',async()=>{
 const calls=[],sent=[];const r=voucherCheckout({autoSelect:false,services:{getStoreQuote:async input=>{calls.push(input);return authoritativeQuote(input,{fee:30000,code:input.coupon_code??null,token:input.coupon_code?(input.delivery_date==='2026-11-01'?'a':'b').repeat(40):null})},createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done'}});
 try{
  r.render('Checkout');await r.settle();await chooseDate(r,0);await applyCode(r);assert.equal(calls.length,1);const total=checkoutTotal(r);
  await chooseDate(r,1);assert.equal(calls.length,1);assert.equal(checkoutTotal(r),total);assert.equal(confirm(r).props.disabled,false);
  await confirm(r).props.onClick();assert.equal(calls.length,2);assert.equal(calls[1].delivery_date,'2026-11-02');assert.equal(calls[1].coupon_code,'SAVE');assert.equal(sent[0].expected_voucher_quote,'b'.repeat(40));assert.equal(sent[0].delivery_date,'2026-11-02');
 }finally{r.dispose()}
});
test('date edits recompute shipping while retaining verified voucher and product amounts',async()=>{
 const pending=deferred(),calls=[],sent=[];
 const makeQuote=input=>{const q=authoritativeQuote(input,{fee:input.delivery_date==='2026-11-02'?0:30000,code:input.coupon_code,token:'a'.repeat(40),subtotal:42000});q.lines[0].expected_unit_price_vnd=42000;return q};
 const r=voucherCheckout({autoSelect:false,services:{
  getStoreDeliveryDates:async()=>({serverTime:'2026-11-01T00:00:00Z',dates:[{date:'2026-11-01',freeShipping:false},{date:'2026-11-02',freeShipping:true}]}),
  getStoreQuote:input=>{calls.push(input);return input.delivery_date==='2026-11-02'?pending.promise:Promise.resolve(makeQuote(input))},createStoreCheckout:async p=>{sent.push(p);return order()},storeOrderHref:()=>'/done'}});
 try{
  r.render('Checkout');await r.settle();await chooseDate(r,0);await applyCode(r);assert.equal(checkoutTotal(r),'71000');
  await chooseDate(r,1);assert.equal(checkoutTotal(r),'41000');assert.equal(calls.length,1);assert.equal(confirm(r).props.loading,false);
  const action=confirm(r).props.onClick();r.render();assert.equal(confirm(r).props.disabled,true);assert.equal(confirm(r).props.loading,true);assert.equal(checkoutTotal(r),'41000');
  assert.equal(nodes(r.tree).find(n=>n.type==='StoreProductRow').props.amount,'42000');assert.equal(nodes(r.tree).find(n=>n.type==='MoneyLine'&&n.props.label==='Voucher · SAVE').props.value,'−1000');
  assert.doesNotMatch(text(r.tree),/Đang tính phí giao|Calculating delivery/);assert.equal(calls.length,2);
  pending.resolve(makeQuote(calls[1]));await action;assert.equal(sent.length,1);assert.equal(sent[0].expected_total_vnd,41000);
 }finally{r.dispose()}
});
test('rapid delivery choices remain local including reselecting the current day',async()=>{
 const calls=[];const r=voucherCheckout({autoSelect:false,services:{getStoreQuote:async input=>{calls.push(input);return authoritativeQuote(input,{fee:30000})}}});
 try{
  r.render('Checkout');await r.settle();
  for(const index of [0,1,2,2])await chooseDate(r,index);
  assert.equal(dateInputs(r)[2].props.checked,true);assert.equal(calls.length,0);assert.equal(confirm(r).props.disabled,false);assert.equal(confirm(r).props.loading,false);assert.equal(checkoutTotal(r),'70000');
 }finally{r.dispose()}
});
test('quote failure on Continue keeps the local estimate and retries without an uncertain order intent',async()=>{
 const storage=new Map(),sent=[];let reads=0;
 const r=checkout({storage,services:{getStoreQuote:async input=>{if(++reads===1)throw Error('offline');return authoritativeQuote(input,{fee:30000})},createStoreCheckout:async p=>{sent.push(p);return order()},storeOrderHref:()=>'/done'}});
 try{
  r.render('Checkout');await r.settle();assert.equal(reads,0);assert.equal(checkoutTotal(r),'70000');await confirm(r).props.onClick();r.render();
  assert.equal(checkoutTotal(r),'70000');assert.equal(sent.length,0);assert.equal(storage.has('nfv_store_checkout_intent_v1:guest'),false);assert.equal(confirm(r).props.disabled,false);assert.ok(nodes(r.tree).some(n=>n.type==='DataState'&&n.props.title.includes('Chưa thể tính đơn hàng')));
  await confirm(r).props.onClick();assert.equal(sent.length,1);assert.equal(reads,2);
 }finally{r.dispose()}
});
test('midnight calendar refresh preserves invalid selection and requires explicit reselection',async()=>{
 let reads=0;const r=checkout({clock:{now:()=>0},autoSelect:false,services:{getStoreDeliveryDates:async()=>{const start=++reads===1?1:2;return {serverTime:start===1?'2026-11-01T16:59:59Z':'2026-11-01T17:00:00Z',dates:Array.from({length:8},(_,i)=>({date:`2026-11-${String(start+i).padStart(2,'0')}`,freeShipping:false}))}}}});
 r.render('Checkout');await r.settle();await chooseDate(r,0);assert.equal(confirm(r).props.disabled,false);r.fireInterval(1000);await r.settle();assert.equal(reads,2);assert.ok(dateInputs(r).every(n=>!n.props.checked));assert.equal(confirm(r).props.disabled,true);assert.match(text(r.tree),/không còn hợp lệ/);await chooseDate(r,0);assert.equal(confirm(r).props.disabled,false);r.dispose();
});
test('guarded missing-date intent is retained and cannot silently create another order',async()=>{
 const storage=new Map(),sent=[];const first=checkout({storage,services:{createStoreCheckout:async payload=>{sent.push(payload);throw Error('offline')}}});first.render('Checkout');await first.settle();await confirm(first).props.onClick();first.dispose();
 const key=[...storage.keys()].find(key=>key.startsWith('nfv_store_checkout_intent_v1:')),legacy=JSON.parse(storage.get(key));delete legacy.payload.delivery_date;storage.set(key,JSON.stringify(legacy));const before=storage.get(key);
 const resumed=checkout({storage,services:{getStoreQuote:async()=>{throw Error('must not quote legacy')},createStoreCheckout:async()=>{throw Error('must not submit legacy')}}});resumed.render('Checkout');await resumed.settle();assert.ok(nodes(resumed.tree).some(n=>n.type==='DataState'&&n.props.title.includes('Không thể khôi phục')));assert.equal(storage.get(key),before);assert.equal(sent.length,1);assert.equal(confirm(resumed).props.disabled,true);resumed.dispose();
});
test("a historical v1 checkout without a delivery date replays its original request",async()=>{
 const storage=new Map(),sent=[],key="nfv_store_checkout_intent_v1:guest";
 const payload={idempotency_key:"33333333-3333-4333-8333-333333333333",locale:"vi",
  lines:[{product_id:PRODUCT_ID,quantity:1,use_quota:false,expected_unit_price_vnd:40000,expected_available_quantity:10,expected_quota_quantity:0}],
  expected_shipping_fee_vnd:30000,expected_total_vnd:70000,
  guest:{recipient_name:guest.name,phone_number:"+84901234567",province_code:guest.provinceCode,ward_code:guest.wardCode,address:guest.address}};
 const stored=JSON.stringify({owner:"guest",payload});
 storage.set(key,stored);
 const r=checkout({storage,services:{getStoreQuote:async()=>{throw Error("must_not_requote")},
  createStoreCheckout:async(body,version,guard)=>{sent.push({body,version,guard});throw Error("offline")}}});
 r.render("Checkout");await r.settle();
 assert.match(text(r.tree),/Kiểm tra đơn đã gửi/);
 await confirm(r).props.onClick();await r.settle();
 assert.equal(JSON.stringify(sent),JSON.stringify([{body:payload,version:1}]));
 assert.equal(storage.get(key),stored);
 r.dispose();
});

test('stored dated request replays unchanged after its day is outside the current calendar',async()=>{
 const storage=new Map(),sent=[];const first=checkout({storage,services:{createStoreCheckout:async payload=>{sent.push(payload);throw Error('offline')}}});first.render('Checkout');await first.settle();await confirm(first).props.onClick();first.dispose();
 let calendarReads=0;const resumed=checkout({storage,services:{getStoreDeliveryDates:async()=>{calendarReads++;throw Error('offline')},getStoreQuote:async()=>{throw Error('must not requote replay')},createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done'}});resumed.render('Checkout');await resumed.settle();assert.equal(calendarReads,0);await confirm(resumed).props.onClick();assert.equal(JSON.stringify(sent[0]),JSON.stringify(sent[1]));assert.equal(sent[1].delivery_date,'2026-11-01');resumed.dispose();
});
test('checkout with three billion available replays the exact request after stock runs out',async()=>{
 const storage=new Map(),sent=[],stock=3_000_000_000;
 const first=checkout({storage,context:{data:{authenticated:false,storeProducts:{[PRODUCT_ID]:{...product,available_quantity:stock}}}},services:{createStoreCheckout:async payload=>{sent.push(payload);throw Error('offline')}}});
 try{
  first.render('Checkout');await first.settle();await confirm(first).props.onClick();
  assert.equal(sent.length,1);
  assert.equal(sent[0].lines[0].expected_available_quantity,stock);
 }finally{first.dispose()}
 const resumed=checkout({storage,context:{data:{authenticated:false,storeProducts:{[PRODUCT_ID]:{...product,available_quantity:0}}}},services:{getStoreQuote:async()=>{throw Error('must not requote replay')},createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done'}});
 try{
  resumed.render('Checkout');await resumed.settle();await confirm(resumed).props.onClick();
  assert.equal(sent.length,2);
  assert.equal(JSON.stringify(sent[1]),JSON.stringify(sent[0]));
  assert.equal(resumed.context.ui.cart[PRODUCT_ID],undefined);
 }finally{resumed.dispose()}
});
test('a replacement session cannot submit a quote requested by the previous session',async()=>{
 const old=deferred(),sent=[];let reads=0;
 const r=voucherCheckout({services:{getStoreQuote:input=>++reads===1?old.promise:Promise.resolve(authoritativeQuote(input,{fee:30000})),createStoreCheckout:async p=>{sent.push(p);return order()},storeOrderHref:()=>'/done'}});
 try{
  r.render('Checkout');await r.settle();const action=confirm(r).props.onClick();r.render();r.auth.session={...r.auth.session};r.render();r.flush();
  old.resolve(authoritativeQuote({delivery_date:DELIVERY_DATE,lines:[{product_id:PRODUCT_ID,quantity:1,use_quota:false}]},{fee:0}));await action;await r.settle();assert.equal(sent.length,0);assert.equal(reads,1);
  await confirm(r).props.onClick();assert.equal(reads,2);assert.equal(sent.length,1);assert.equal(sent[0].expected_shipping_fee_vnd,30000);
 }finally{r.dispose()}
});
test('invalid delivery day is a definite service rejection but schema validation is still uncertain',async()=>{
 const exports={};vm.runInNewContext(compile('src/store/checkout-intent.ts'),{exports,Date,require:name=>name==='./store-delivery.ts'?(()=>{const exp={};vm.runInNewContext(compile('src/store/store-delivery.ts'),{exports:exp,Date,Intl});return exp})():{}});
 assert.equal(exports.checkoutDefinitelyRejected({status:400,code:'store_delivery_date_invalid'}),true);assert.equal(exports.checkoutRequoteReason({status:400,code:'store_delivery_date_invalid'}),'delivery_date_invalid');assert.equal(exports.checkoutDefinitelyRejected({status:400,code:'validation_error'}),false);
});

test('calendar badges follow BE and missing or failed calendar blocks submission without inventing dates',async()=>{
 let reads=0;const r=checkout({autoSelect:false,services:{getStoreDeliveryDates:async()=>{if(++reads===1)throw Error('offline');return {serverTime:'2026-11-01T00:00:00Z',dates:Array.from({length:8},(_,i)=>({date:`2026-11-0${i+1}`,freeShipping:i===6}))}}}});
 r.render('Checkout');await r.settle();assert.equal(dateInputs(r).length,0);assert.equal(confirm(r).props.disabled,true);
 const failed=nodes(r.tree).find(n=>n.type==='DataState'&&n.props.title==='Chưa thể tải ngày giao.');assert.ok(failed);failed.props.action.onClick();await r.settle();assert.equal(dateInputs(r).length,8);assert.equal(nodes(r.tree).filter(n=>n.type==='small'&&text(n)==='Miễn phí').length,1);assert.equal(dateInputs(r)[6].props.checked,false);r.dispose();
});
test('guest address edits stay local and unmount discards an in-flight Continue quote',async()=>{
 let calls=0,submits=0;const late=deferred();const r=checkout({autoSelect:false,services:{getStoreQuote:()=>{calls++;return late.promise},createStoreCheckout:async()=>{submits++;return order()}}});
 r.render('Checkout');await r.settle();nodes(r.tree).find(n=>n.type==='GuestBuyerFields').props.onChange({...guest,phone:''});r.render();await chooseDate(r,0);assert.equal(calls,0);assert.equal(confirm(r).props.disabled,true);
 nodes(r.tree).find(n=>n.type==='GuestBuyerFields').props.onChange(guest);r.render();await r.settle();assert.equal(calls,0);
 const action=confirm(r).props.onClick();assert.equal(calls,1);r.dispose();late.resolve(authoritativeQuote({delivery_date:DELIVERY_DATE,guest:{},lines:[{product_id:PRODUCT_ID,quantity:1,use_quota:false}]}));await action;assert.equal(submits,0);
});
test('BE rejects an outdated day on Continue and refreshes the calendar without a retry loop',async()=>{
 let calendars=0,quotes=0,submits=0;const failure=new ApiError(400);failure.code='store_delivery_date_invalid';
 const r=checkout({autoSelect:false,services:{getStoreDeliveryDates:async()=>{calendars++;return {serverTime:'2026-11-01T00:00:00Z',dates:Array.from({length:8},(_,i)=>({date:`2026-11-0${i+1}`,freeShipping:false}))}},getStoreQuote:async input=>{if(++quotes===1)throw failure;return authoritativeQuote(input,{fee:30000})},createStoreCheckout:async()=>{submits++;return order()},storeOrderHref:()=>'/done'}});
 try{
  r.render('Checkout');await r.settle();await chooseDate(r,0);assert.equal(quotes,0);await confirm(r).props.onClick();await r.settle();assert.equal(calendars,2);assert.equal(quotes,1);assert.match(text(r.tree),/không còn hợp lệ/);assert.equal(confirm(r).props.disabled,true);
  await chooseDate(r,1);assert.equal(quotes,1);assert.equal(confirm(r).props.disabled,false);await confirm(r).props.onClick();assert.equal(quotes,2);assert.equal(submits,1);
 }finally{r.dispose()}
});
test('date selection, recipient and global cart controls are locked while the checkout is unresolved',async()=>{
 const late=deferred();const r=checkout({services:{createStoreCheckout:()=>late.promise}});r.render('Checkout');await r.settle();const submit=confirm(r).props.onClick();r.render();r.flush();assert.equal(r.context.ui.checkoutLocked,true);assert.ok(nodes(r.tree).some(n=>n.type==='fieldset'&&n.props.disabled===true));assert.equal(dateInputs(r)[0].props.checked,true);late.reject(Error('offline'));await submit;r.render();await r.settle();assert.equal(r.context.ui.checkoutLocked,true);r.dispose();assert.equal(r.context.ui.checkoutLocked,false);
});

test('member address editing is disabled during checkout and restored after definite rejection',async()=>{
 const late=deferred(),failure=new ApiError(503);failure.code='store_payment_unavailable';
 const r=voucherCheckout({services:{createStoreCheckout:()=>late.promise}});
 const addressAction=()=>nodes(r.tree).find(n=>n.type==='Button'&&text(n).trim()==='Sửa địa chỉ');
 let submission;
 try{
  r.render('Checkout');await r.settle();assert.equal(addressAction().props.disabled,false);assert.equal(confirm(r).props.disabled,false);
  submission=confirm(r).props.onClick();r.render();r.flush();
  assert.equal(addressAction().props.disabled,true);
  const edit=nodes(r.tree).find(n=>n.type==='Button'&&text(n).trim()==='Sửa địa chỉ');
  assert.ok(edit);assert.equal(edit.props.disabled,true);
  late.reject(failure);await submission;await r.settle();assert.equal(addressAction().props.disabled,false);
 }finally{late.reject(failure);await submission;r.dispose()}
});

const CONTINUATION_OWNER='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CONTINUATION_OTHER='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CONTINUATION_ID='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const CONTINUATION_KEY='nfv_checkout_continuation_v1';
function continuationStorage(draft={},returnTo='/store/checkout/vi'){
 return new Map([[CONTINUATION_KEY,JSON.stringify({version:1,id:CONTINUATION_ID,owner:CONTINUATION_OWNER,createdAt:Date.now(),returnTo,draft:{kind:'store',mode:'cart',buyAgainSessionId:null,deliveryDate:'2026-11-03',quota:{},voucher:'',...draft}})]]);
}
const continuationAuth=subject=>({status:'authenticated',session:{subject},lastConfirmedSubject:subject});

test('returning from address keeps current cart quantities, date and quota but fetches a fresh voucher quote',async()=>{
 const storage=continuationStorage({quota:{[PRODUCT_ID]:true},voucher:'SAVE'}),previewCalls=[];let submits=0;
 const r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,search:'?resume='+CONTINUATION_ID,services:{
  getStoreQuota:async()=>({active:true,products:[{productId:QUOTA_GROUP_ID,availableUnits:2}]}),
  previewStoreVoucher:async input=>{previewCalls.push(input);return voucherResponse('SAVE',{subtotalVnd:80000,eligibleSubtotalVnd:80000,discountAmountVnd:10000,totalVnd:100000,lines:[{product_id:PRODUCT_ID,quantity:4,use_quota:true,expected_unit_price_vnd:40000,expected_available_quantity:10,expected_quota_quantity:2}]});},
  createStoreCheckout:async()=>{submits++;return order()},
 }});
 r.context.ui.cart[PRODUCT_ID]=unitCartLine(4);
 r.context.data.storeProducts[PRODUCT_ID]={...product,csa_quota_group:{id:QUOTA_GROUP_ID,cost:1}};
 try{
  r.render('Checkout');await r.settle();
  assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,4);assert.equal(r.context.ui.applyCSA[PRODUCT_ID],true);
  assert.equal(dateInputs(r).find(node=>node.props.checked).props.value,'2026-11-03');
  assert.equal(nodes(r.tree).find(node=>node.props?.id==='storeDiscountCode').props.value,'SAVE');
  assert.equal(previewCalls.length,1);assert.equal(submits,0);
  const stored=JSON.parse(storage.get(CONTINUATION_KEY));
  assert.equal(stored.draft.deliveryDate,'2026-11-03');assert.equal(stored.draft.voucher,'SAVE');
  assert.equal('quote' in stored.draft,false);assert.equal('shippingAddress' in stored.draft,false);
 }finally{r.dispose()}
});

test('another owner cannot restore the previous owner date, voucher or quota',async()=>{
 const storage=continuationStorage({quota:{[PRODUCT_ID]:true},voucher:'PRIVATE-CODE'});
 const r=voucherCheckout({auth:continuationAuth(CONTINUATION_OTHER),storage,autoSelect:false,search:'?resume='+CONTINUATION_ID});
 try{
  r.render('Checkout');await r.settle();
  assert.equal(dateInputs(r).some(node=>node.props.checked),false);
  assert.equal(r.context.ui.applyCSA[PRODUCT_ID],undefined);
  assert.equal(voucherInput(r),undefined);assert.equal(confirm(r),undefined);
  assert.match(text(r.tree),/đã hết hạn hoặc được thay thế/);assert.equal(new URL(r.href,'https://site.test').searchParams.has('resume'),false);
  assert.doesNotMatch(text(r.tree),/PRIVATE-CODE/);
 }finally{r.dispose()}
});

test('restored delivery outside the current calendar is retained as invalid without auto submission',async()=>{
 let submits=0,quotes=0;
 const r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage:continuationStorage({deliveryDate:'2026-10-01'}),autoSelect:false,search:'?resume='+CONTINUATION_ID,services:{getStoreQuote:async()=>{quotes++;throw Error('must choose date')},createStoreCheckout:async()=>{submits++}}});
 try{
  r.render('Checkout');await r.settle();
  assert.match(text(r.tree),/không còn hợp lệ/);assert.equal(confirm(r).props.disabled,true);
  assert.equal(quotes,0);assert.equal(submits,0);
 }finally{r.dispose()}
});

test('address action stores choices and a safe return URL while storage failure keeps checkout in place',async()=>{
 const storage=new Map(),navigations=[];
 const r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,onNavigate:href=>navigations.push(href)});
 try{
  r.render('Checkout');await r.settle();
  nodes(r.tree).find(node=>node.type==='Button'&&text(node).trim()==='Sửa địa chỉ').props.onClick();
  assert.equal(navigations.length,1);
  const saved=JSON.parse(storage.get(CONTINUATION_KEY)),target=new URL(navigations[0],'https://site.test');
  assert.equal(target.pathname,'/account/vi');assert.equal(target.searchParams.get('tab'),'address');
  assert.equal(target.searchParams.get('checkout'),saved.id);assert.equal(saved.owner,CONTINUATION_OWNER);
  assert.equal(saved.draft.deliveryDate,DELIVERY_DATE);
 }finally{r.dispose()}
 const broken=new Map(),next=[];
 const failure=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage:broken,onNavigate:href=>next.push(href)});
 try{
  failure.render('Checkout');await failure.settle();broken.set=()=>{throw Error('blocked storage')};
  nodes(failure.tree).find(node=>node.type==='Button'&&text(node).trim()==='Sửa địa chỉ').props.onClick();failure.render();
  assert.equal(next.length,0);assert.match(text(failure.tree),/Không thể giữ các lựa chọn/);
  assert.equal(failure.context.ui.cart[PRODUCT_ID]?.quantity,1);
 }finally{failure.dispose()}
});

test('buy-again continuation restores its date without changing the normal cart',async()=>{
 const storage=continuationStorage({mode:'buy-again',buyAgainSessionId:SOURCE_SESSION},'/store/checkout/vi?source=buy-again');
 storage.set('nfv_store_buy_again_v1',JSON.stringify({owner:CONTINUATION_OWNER,orderId:SOURCE_ORDER,sessionId:SOURCE_SESSION,products:{[PRODUCT_ID]:unitCartLine(2)}}));
 const r=buyAgainCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,search:'?source=buy-again&resume='+CONTINUATION_ID,context:{accountSessionKey:CONTINUATION_OWNER}});
 try{
  r.render('Checkout');await r.settle();
  assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,7);
  assert.equal(dateInputs(r).find(node=>node.props.checked).props.value,'2026-11-03');
  assert.match(text(r.tree),/Fresh name/);
 }finally{r.dispose()}
});

test('submitted checkout recovery wins over an editable continuation and retains exact payload/key',async()=>{
 const storage=new Map(),auth=continuationAuth(CONTINUATION_OWNER),sent=[];
 const first=voucherCheckout({auth,storage,services:{createStoreCheckout:async payload=>{sent.push(payload);throw new ApiError(0)}}});
 first.render('Checkout');await first.settle();await confirm(first).props.onClick();await first.settle();first.dispose();
 const intentKey=[...storage.keys()].find(key=>key.startsWith('nfv_store_checkout_intent_v1:'));
 const before=storage.get(intentKey);
 storage.set(CONTINUATION_KEY,continuationStorage({deliveryDate:'2026-11-07',voucher:'UNSUBMITTED'}).get(CONTINUATION_KEY));
 const next=voucherCheckout({auth,storage,search:'?resume='+CONTINUATION_ID,services:{getStoreQuote:async()=>assert.fail('editable preview cannot supersede recovery'),createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done'}});
 try{
  next.render('Checkout');await next.settle();
  assert.equal(storage.get(intentKey),before);assert.equal(storage.has(CONTINUATION_KEY),false);
  assert.match(text(next.tree),/Kiểm tra đơn đã gửi/);
  await confirm(next).props.onClick();
  assert.deepEqual(JSON.parse(JSON.stringify(sent[1])),JSON.parse(JSON.stringify(sent[0])));
 }finally{next.dispose()}
});

test('local date and CSA edits update the estimate without any quote until Continue',async()=>{
 const quotes=[],sent=[],pending=deferred();
 const r=voucherCheckout({autoSelect:false,services:{
  getStoreDeliveryDates:async()=>({serverTime:'2026-11-01T00:00:00Z',dates:[{date:'2026-11-01',freeShipping:false},{date:'2026-11-02',freeShipping:true}]}),
  getStoreQuota:async()=>({active:true,products:[{productId:'g',availableUnits:1}]}),
  getStoreQuote:input=>{quotes.push(input);return pending.promise},createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done',
 }});
 r.context.data.storeProducts[PRODUCT_ID]={...product,csa_quota_group:{id:'g',cost:1}};
 const checkbox=()=>nodes(nodes(r.tree).find(n=>n.type==='StoreProductRow')?.props.actions).find(n=>n.type==='input');
 try{
  r.render('Checkout');await r.settle();await chooseDate(r,0);assert.equal(checkoutTotal(r),'70000');
  await chooseDate(r,1);assert.equal(checkoutTotal(r),'40000');
  checkbox().props.onChange({target:{checked:true}});r.render();await r.settle();assert.equal(checkoutTotal(r),'0');
  assert.equal(quotes.length,0);assert.equal(confirm(r).props.disabled,false);assert.equal(confirm(r).props.loading,false);
  confirm(r).props.onClick();confirm(r).props.onClick();r.render();assert.equal(quotes.length,1);assert.equal(sent.length,0);assert.equal(confirm(r).props.loading,true);
  assert.equal(checkbox().props.disabled,true);assert.ok(nodes(r.tree).some(n=>n.type==='fieldset'&&n.props.disabled));
  const response=authoritativeQuote(quotes[0],{fee:0,subtotal:0});response.lines[0].expected_quota_quantity=1;
  pending.resolve(response);await r.settle();assert.equal(sent.length,1);assert.equal(sent[0].delivery_date,'2026-11-02');assert.equal(sent[0].lines[0].expected_quota_quantity,1);
 }finally{r.dispose()}
});

test('Continue detects changed CSA allocation even when total and shipping stay equal',async()=>{
 const second='22222222-2222-4222-8222-222222222222',sent=[];let reads=0;
 const r=voucherCheckout({services:{getStoreQuota:async()=>({active:true,products:[{productId:'g',availableUnits:1}]}),getStoreQuote:async input=>{
  reads++;const result=authoritativeQuote(input,{fee:30000,subtotal:40000});
  result.lines=result.lines.map((line,index)=>({...line,expected_quota_quantity:index===1?1:0}));return result;
 },createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done'}});
 r.context.data.storeProducts[PRODUCT_ID]={...product,csa_quota_group:{id:'g',cost:1}};
 r.context.data.storeProducts[second]={...product,id:second,csa_quota_group:{id:'g',cost:1}};
 Object.assign(r.context.ui.cart,{[second]:unitCartLine(1)});Object.assign(r.context.ui.applyCSA,{[PRODUCT_ID]:true,[second]:true});r.context.ui.cartProductState[second]='ready';
 try{
  r.render('Checkout');await r.settle();assert.equal(checkoutTotal(r),'70000');await confirm(r).props.onClick();await r.settle();
  assert.equal(reads,1);assert.equal(sent.length,0);assert.equal(checkoutTotal(r),'70000');assert.equal(confirm(r).props.disabled,true);
  const accept=nodes(r.tree).find(n=>n.type==='Button'&&text(n).includes('Xác nhận thông tin mới'));assert.ok(accept);accept.props.onClick();r.render();
  await confirm(r).props.onClick();await r.settle();assert.equal(sent.length,1);assert.equal(sent[0].lines[1].expected_quota_quantity,1);
 }finally{r.dispose()}
});

test('refreshing the calendar during voucher preview permits an explicit retry after the stale response',async()=>{
 const old=deferred();let reads=0;
 const r=voucherCheckout({services:{previewStoreVoucher:async()=>++reads===1?old.promise:voucherResponse()}});
 try{
  r.render('Checkout');await r.settle();await applyCode(r);assert.equal(reads,1);r.focus();await r.settle();
  old.resolve(voucherResponse());await r.settle();assert.equal(confirm(r).props.disabled,true);
  applyVoucher(r).props.onClick();await r.settle();assert.equal(reads,2);assert.equal(confirm(r).props.disabled,false);
 }finally{r.dispose()}
});

test('accepted voucher amounts remain visible while the checkout request is pending',async()=>{
 const pending=deferred();let sent=0;
 const r=voucherCheckout({services:{previewStoreVoucher:async()=>voucherResponse(),createStoreCheckout:()=>{sent++;return pending.promise},storeOrderHref:()=>'/done'}});
 try{
  r.render('Checkout');await r.settle();await applyCode(r);const action=confirm(r).props.onClick();await tick();r.render();await r.settle();
  assert.equal(sent,1);assert.equal(checkoutTotal(r),'60000');assert.equal(nodes(r.tree).find(n=>n.type==='StoreProductRow').props.amount,'42000');assert.ok(nodes(r.tree).some(n=>n.type==='MoneyLine'&&n.props.label==='Voucher · SAVE'));
  pending.resolve(order());await action;
 }finally{pending.resolve(order());r.dispose()}
});

for(const change of ['price','shipping','stock']){
 test(`Continue shows changed ${change} before allowing a new confirmed checkout`,async()=>{
  const sent=[];let reads=0;
  const r=checkout({services:{getStoreDeliveryDates:async()=>({serverTime:'2026-11-01T00:00:00Z',dates:Array.from({length:8},(_,i)=>({date:`2026-11-0${i+1}`,freeShipping:change==='shipping'&&i===0}))}),getStoreQuote:async input=>{
   reads++;const q=authoritativeQuote(input,{fee:30000,subtotal:change==='price'?50000:40000});
   if(change==='price')q.lines[0].expected_unit_price_vnd=50000;
   if(change==='stock')q.lines[0].expected_available_quantity=9;
   return q;
  },createStoreCheckout:async p=>{sent.push(p);return order()},storeOrderHref:()=>'/done'}});
  try{
   r.render('Checkout');await r.settle();assert.equal(reads,0);assert.equal(checkoutTotal(r),change==='shipping'?'40000':'70000');
   await confirm(r).props.onClick();await r.settle();assert.equal(sent.length,0);assert.equal(reads,1);assert.equal(confirm(r).props.disabled,true);assert.equal(checkoutTotal(r),change==='price'?'80000':'70000');
   const accept=nodes(r.tree).find(n=>n.type==='Button'&&text(n).includes('Xác nhận thông tin mới'));assert.equal(accept.props.disabled,false);accept.props.onClick();r.render();
   await confirm(r).props.onClick();assert.equal(reads,2);assert.equal(sent.length,1);assert.equal(sent[0].expected_total_vnd,change==='price'?80000:70000);
  }finally{r.dispose()}
 });
}


for(const change of ['stock','price']){
 test(`voucher must be applied again after restoring changed product ${change}`,async()=>{
  let reads=0;const r=voucherCheckout({services:{previewStoreVoucher:async()=>{reads++;return voucherResponse()}}});
  try{
   r.render('Checkout');await r.settle();await applyCode(r);assert.equal(reads,1);assert.equal(checkoutTotal(r),'60000');
   const original=r.context.data.storeProducts[PRODUCT_ID];
   r.context.data.storeProducts[PRODUCT_ID]={...original,...(change==='stock'?{available_quantity:7}:{retail_price_vnd:50000})};r.render();await r.settle();
   assert.equal(confirm(r).props.disabled,true);assert.equal(checkoutTotal(r),'—');
   r.context.data.storeProducts[PRODUCT_ID]=original;r.render();await r.settle();
   assert.equal(reads,1);assert.equal(voucherInput(r).props.value,'SAVE');assert.equal(confirm(r).props.disabled,true);assert.equal(checkoutTotal(r),'—');
   assert.ok(!nodes(r.tree).some(n=>n.type==='MoneyLine'&&n.props.label==='Voucher · SAVE'));
   await applyVoucher(r).props.onClick();await r.settle();assert.equal(reads,2);assert.equal(checkoutTotal(r),'60000');assert.equal(confirm(r).props.disabled,false);
  }finally{r.dispose()}
 });
}

test("a Store voucher survives same-owner verification and is freshly checked only on Continue",async()=>{
 const attempts=[];
 let previews=0;
 const r=voucherCheckout({services:{previewStoreVoucher:async()=>{previews++;return voucherResponse()},createStoreCheckout:async input=>{attempts.push(input);return order()}}});
 r.auth.lastConfirmedSubject="A";
 try{
  r.render("Checkout");await r.settle();await applyCode(r);
  assert.equal(checkoutTotal(r),"60000");
  Object.assign(r.auth,{status:"checking",session:null});r.render();await r.settle();
  assert.equal(voucherInput(r),undefined);
  assert.equal(confirm(r),undefined);
  r.auth.status="error";r.render();await r.settle();
  assert.equal(voucherInput(r),undefined);
  const restored={subject:"A"};
  Object.assign(r.auth,{status:"authenticated",session:restored});r.render();await r.settle();
  assert.equal(voucherInput(r).props.value,"SAVE");
  assert.equal(checkoutTotal(r),"60000");
  assert.equal(confirm(r).props.disabled,false);
  assert.equal(previews,1);
  assert.equal(attempts.length,0);
  await confirm(r).props.onClick();await r.settle();
  assert.equal(previews,2);
  assert.equal(attempts.length,1);
  assert.equal(attempts[0].coupon_code,"SAVE");
 }finally{r.dispose()}
});

test("a confirmed replacement Store owner never inherits the previous owner's voucher draft",async()=>{
 const r=voucherCheckout({services:{previewStoreVoucher:async()=>voucherResponse()}});
 r.auth.lastConfirmedSubject="A";
 try{
  r.render("Checkout");await r.settle();await applyCode(r);
  Object.assign(r.auth,{status:"checking",session:null});r.render();await r.settle();
  Object.assign(r.auth,{status:"authenticated",session:{subject:"B"},lastConfirmedSubject:"B"});
  r.context.accountSessionKey="B";
  r.context.data.shippingAddress={...r.context.data.shippingAddress,name:"Owner B"};
  r.render();await r.settle();
  assert.equal(voucherInput(r).props.value,"");
  assert.doesNotMatch(text(r.tree),/Voucher · SAVE/);
 }finally{r.dispose()}
});

test("order retry presents the same cancellation key after a same-owner session check",async()=>{
 const auth={status:"authenticated",session:{subject:"A"},lastConfirmedSubject:"A"};
 const keys=[];
 const snapshot=order("ORDER",{status:"pending_review",workflowVersion:2});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{auth,services:{
  getStoreOrder:async()=>snapshot,
  cancelStoreOrder:async(_id,key)=>{keys.push(key);if(keys.length===1)throw new ApiError(0);return order("ORDER",{status:"cancelled"})},
 }});
 const button=label=>nodes(r.tree).find(n=>n.type==="Button"&&text(n)===label);
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"ORDER"},locale:"vi",initialOrder:snapshot});await r.settle();
  button("Hủy đơn").props.onClick();await r.settle();
  assert.ok(button("Thử lại"));
  assert.equal(keys.length,1);
  Object.assign(auth,{status:"checking",session:null});r.render();await r.settle();
  assert.equal(button("Thử lại"),undefined);
  r.auth.status="error";r.render();await r.settle();
  assert.doesNotMatch(text(r.tree),/ORDER/);
  Object.assign(auth,{status:"authenticated",session:{subject:"A"}});r.render();await r.settle();
  assert.equal(keys.length,1);
  assert.equal(button("Thử lại")?.props.disabled,false);
  button("Thử lại").props.onClick();await r.settle();
  assert.equal(keys.length,2);
  assert.equal(keys[1],keys[0]);
 }finally{r.dispose()}
});

test("a cancellation response from the previous owner cannot publish or replace the next order's retry",async()=>{
 const auth={status:"authenticated",session:{subject:"A"},lastConfirmedSubject:"A"};
 const pending=deferred(),keys=[];
 const first=order("OLD-ORDER",{status:"pending_review",workflowVersion:2});
 const next=order("NEXT-ORDER",{status:"pending_review",workflowVersion:2});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{auth,services:{
  getStoreOrder:async()=>next,
  cancelStoreOrder:(_id,key)=>{keys.push(key);return pending.promise},
 }});
 const button=label=>nodes(r.tree).find(n=>n.type==="Button"&&text(n)===label);
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:first.id},locale:"vi",initialOrder:first});await r.settle();
  button("Hủy đơn").props.onClick();await r.settle();
  assert.equal(keys.length,1);
  Object.assign(auth,{status:"checking",session:null});r.render();r.flush();
  assert.equal(nodes(r.tree).find(n=>n.type==="StorePageHeading"),undefined);
  Object.assign(auth,{status:"authenticated",session:{subject:"B"},lastConfirmedSubject:"B"});
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:next.id},locale:"vi"});await r.settle();
  pending.reject(new ApiError(0));await r.settle();
  assert.match(nodes(r.tree).find(n=>n.type==="StorePageHeading").props.title,/NEXT-ORDER/);
  assert.equal(button("Thử lại"),undefined);
  assert.equal(button("Hủy đơn")?.props.disabled,false);
  assert.equal(keys.length,1);
 }finally{r.dispose()}
});

for(const unlockAt of [30000,70000]){
 test(`calendar keeps its midnight deadline when checkout unlocks at ${unlockAt}ms`,async()=>{
  const pending=deferred();let elapsed=0,reads=0;
  const r=checkout({autoSelect:false,clock:{now:()=>elapsed},services:{getStoreDeliveryDates:async()=>{
   reads++;const rolled=elapsed>=60000,start=rolled?2:1;
   return {serverTime:rolled?'2026-11-01T17:00:10Z':'2026-11-01T16:59:00Z',dates:Array.from({length:8},(_,i)=>({date:`2026-11-${String(start+i).padStart(2,'0')}`,freeShipping:false}))};
  },getStoreQuote:()=>pending.promise}});
  try{
   r.render('Checkout');await r.settle();await chooseDate(r,0);assert.equal(reads,1);assert.equal(dateInputs(r)[0].props.checked,true);
   elapsed=20000;const action=confirm(r).props.onClick();r.render();r.flush();
   elapsed=unlockAt;pending.reject(Error('offline'));await action;await r.settle();
   elapsed=unlockAt<60000?60000:unlockAt+1;r.fireDueTimers();await r.settle();
   assert.equal(reads,2);assert.ok(dateInputs(r).every(n=>!n.props.checked));assert.equal(confirm(r).props.disabled,true);assert.match(text(r.tree),/không còn hợp lệ/);
  }finally{pending.reject(Error('offline'));r.dispose()}
 });
}

test("v2 QR is immediate with report and unified cancellation in both locales",async()=>{
 const paid=order("A",{workflowVersion:2,canBuyAgain:true,status:"payment_pending",paymentStatus:"unconfirmed",approvedAt:"2026-11-01T00:00:00Z",totalVnd:40000,payment:{bankBin:"970436",bankName:"Bank",accountNumber:"123",accountName:"NFV",transferContent:"A",qrPayload:{acqId:"970436",accountNo:"123",accountName:"NFV",amount:40000,addInfo:"A"}},expiresAt:"2099-11-01T00:00:00Z"});
 for(const locale of ["vi","en"])for(const status of ["payment_pending","payment_review"]){
 const calls=[],r=runtime("src/screens/store/StoreOrderDetail.tsx",{auth:{status:"authenticated",session:{subject:"buyer"}},services:{cancelStoreOrder:async(id,key,refund)=>{calls.push([id,key,refund]);return {...paid,status:"cancelled",refundStatus:"pending"}}}});
 try{
 r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale,initialOrder:{...paid,status}});await r.settle();
 const button=label=>nodes(r.tree).find(n=>n.type==="Button"&&text(n)===label),cancelLabel=locale==="vi"?"Hủy đơn và yêu cầu hoàn tiền":"Cancel order and request refund";
 assert.equal(nodes(r.tree).some(n=>n.type==="BankTransferPanel"),status==="payment_pending");
 assert.equal(!!button(locale==="vi"?"Xác nhận đã chuyển khoản":"Report bank transfer"),status==="payment_pending");
 assert.equal(nodes(r.tree).filter(n=>n.type==="Button").length,status==="payment_pending"?2:1);
 assert.equal(button(locale==="vi"?"Mua lại":"Buy again"),undefined);
 assert.equal(button(locale==="vi"?"Thanh toán":"Pay"),undefined);assert.equal(button(locale==="vi"?"Hủy đơn":"Cancel order"),undefined);
 button(cancelLabel).props.onClick();r.render();const modal=nodes(r.tree).find(n=>n.type==="ResponsiveDialog");assert.ok(modal);
 assert.doesNotMatch(text(modal),/Chưa chuyển|Đã chuyển —|Not transferred|Transferred —/);assert.equal(nodes(modal).filter(n=>n.type==="Button").length,1);
 await nodes(modal).find(n=>n.type==="Button").props.onClick();await r.settle();
 assert.equal(calls.length,1);assert.equal(calls[0][2],true);assert.equal(typeof calls[0][1],"string");
 assert.ok(nodes(r.tree).some(n=>n.type==="Status"&&n.props.label===(locale==="vi"?"Đã hủy · Chờ đối soát":"Cancelled · Awaiting reconciliation")));
 assert.equal(button(locale==="vi"?"Yêu cầu hoàn tiền":"Request refund"),undefined);
 }finally{r.dispose()}
 }
});

test("legacy refund request retries exact key after unknown result and cannot switch intent",async()=>{
 const item=order("A",{workflowVersion:1,status:"cancelled",paymentStatus:"unconfirmed",totalVnd:40000,refundStatus:null,approvedAt:"2026-11-01T00:00:00Z"});const calls=[];
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{requestStoreRefund:async(id,key)=>{calls.push([id,key]);if(calls.length===1)throw new ApiError(0);return {...item,refundStatus:"pending"}}}});
 r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();
 nodes(r.tree).find(n=>n.type==="Button"&&text(n)==="Yêu cầu hoàn tiền").props.onClick();r.render();
 await nodes(r.tree).filter(n=>n.type==="Button"&&text(n)==="Yêu cầu hoàn tiền").at(-1).props.onClick();await r.settle();
 const dialog=nodes(r.tree).find(n=>n.type==="ResponsiveDialog");dialog.props.onClose();r.render();await nodes(r.tree).find(n=>n.type==="Button"&&text(n)==="Thử lại").props.onClick();await r.settle();assert.deepEqual(calls[1],calls[0]);assert.ok(nodes(r.tree).some(n=>n.type==="Status"&&n.props.label==="Đã hủy · Chờ hoàn"));assert.equal(nodes(r.tree).some(n=>n.type==="Button"&&text(n)==="Yêu cầu hoàn tiền"),false);r.dispose();
});

test("order conflict refresh clears mutation busy and permits the next allowed action",async()=>{
 const item=order("A",{workflowVersion:2,status:"pending_review",paymentStatus:"unconfirmed",refundStatus:null,totalVnd:40000});let calls=0,gets=0;const refreshed=deferred();
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>{gets++;return refreshed.promise},cancelStoreOrder:async()=>{if(++calls===1)throw new ApiError(409);return {...item,status:"cancelled"}}}});
 r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();
 const cancel=()=>nodes(r.tree).find(n=>n.type==="Button"&&text(n)==="Hủy đơn");
 const mutation=cancel().props.onClick();await r.settle();assert.equal(gets,1);assert.equal(cancel().props.disabled,true);refreshed.resolve(item);await mutation;await r.settle();assert.equal(cancel().props.disabled,false);
 await cancel().props.onClick();await r.settle();assert.equal(calls,2);assert.equal(cancel(),undefined);r.dispose();
});

test("cancelled order begins background polling when a refund request becomes pending",async()=>{
 const item=order("A",{workflowVersion:1,status:"cancelled",paymentStatus:"unconfirmed",refundStatus:null,totalVnd:40000,approvedAt:"2026-11-01T00:00:00Z"});let gets=0;
 const pending={...item,refundStatus:"pending"};
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>{gets++;return pending},requestStoreRefund:async()=>pending}});
 r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();r.fireInterval(30000);await r.settle();assert.equal(gets,0);
 nodes(r.tree).find(n=>n.type==="Button"&&text(n)==="Yêu cầu hoàn tiền").props.onClick();r.render();
 await nodes(r.tree).filter(n=>n.type==="Button"&&text(n)==="Yêu cầu hoàn tiền").at(-1).props.onClick();await r.settle();
 r.fireInterval(30000);await r.settle();assert.equal(gets,1);r.dispose();
});

test("v2 cancelled orders never offer a new claim, including approved and closed reconciliation",async()=>{
 for(const closed of [false,true])for(const locale of ["vi","en"]){
 const item=order("A",{workflowVersion:2,status:"cancelled",paymentStatus:"unconfirmed",refundStatus:null,totalVnd:40000,approvedAt:"2026-11-01T00:00:00Z",refundRequestClosedAt:closed?"2026-11-01T01:00:00Z":null,refundRequestClosedReason:closed?"No funds received":null});
 let calls=0;const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{requestStoreRefund:async()=>{calls++;return item}}});
 try{r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale,initialOrder:item});await r.settle();
 assert.equal(nodes(r.tree).some(n=>n.type==="Button"&&/hoàn tiền|refund/i.test(text(n))),false);assert.equal(nodes(r.tree).some(n=>n.type==="BankTransferPanel"),false);
 assert.doesNotMatch(text(r.tree),/đối soát và xử lý hoàn tiền thủ công|reconciliation and a manual refund/);
 if(closed)assert.match(text(r.tree),/No funds received/);assert.equal(calls,0);
 }finally{r.dispose()}
 }
});

test("pending v2 reconciliation polls until closed without reopening a claim",async()=>{
 const item=order("A",{workflowVersion:2,status:"cancelled",paymentStatus:"unconfirmed",refundStatus:"pending",totalVnd:40000,approvedAt:"2026-11-01T00:00:00Z"});let gets=0;
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>{gets++;return {...item,refundStatus:null,refundRequestClosedAt:"2026-11-01T01:00:00Z",refundRequestClosedReason:"No funds received"}}}});
 try{r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();assert.ok(nodes(r.tree).some(n=>n.type==="Status"&&n.props.label==="Đã hủy · Chờ đối soát"));
 r.fireInterval(30000);await r.settle();assert.equal(gets,1);assert.match(text(r.tree),/No funds received/);assert.equal(nodes(r.tree).some(n=>n.type==="Button"&&text(n)==="Yêu cầu hoàn tiền"),false);
 r.fireInterval(30000);await r.settle();assert.equal(gets,1);
 }finally{r.dispose()}
});

for(const recoveryFails of [false,true]){
 test(`expiry and 409 share one recovery and release the mutation lock (read fails: ${recoveryFails})`,async()=>{
  let elapsed=0,gets=0;const recovery=deferred();
  const item=order("A",{workflowVersion:2,status:"payment_review",paymentStatus:"unconfirmed",totalVnd:40000,approvedAt:"2026-11-01T00:00:00Z",expiresAt:"2026-11-01T00:00:01Z"});
  const cancelled={...item,status:"cancelled",expiresAt:null};
  const r=runtime("src/screens/store/StoreOrderDetail.tsx",{clock:{now:()=>elapsed},services:{
   getStoreOrder:()=>{gets++;return gets===1?recovery.promise:Promise.resolve(cancelled)},
   cancelStoreOrder:async()=>{elapsed=1000;throw new ApiError(409)},
  }});
  try{
   r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();
   nodes(r.tree).find(n=>n.type==="Button"&&text(n)==="Hủy đơn và yêu cầu hoàn tiền").props.onClick();r.render();
   const mutation=nodes(r.tree).filter(n=>n.type==="Button"&&text(n)==="Hủy đơn và yêu cầu hoàn tiền").at(-1).props.onClick();
   await tick();r.render();r.flush();r.fireDueTimers();await r.settle();
   assert.equal(gets,1,"deadline refresh must not supersede the conflict recovery");
   if(recoveryFails)recovery.reject(Error("offline"));else recovery.resolve(cancelled);
   await mutation;await r.settle();
   if(recoveryFails){
    const error=nodes(r.tree).find(n=>n.type==="DataState"&&n.props.kind==="error");
    assert.ok(error);await error.props.action.onClick();await r.settle();
   }
   assert.ok(nodes(r.tree).some(n=>n.type==="Status"&&n.props.label==="Đã hủy"));
   assert.equal(nodes(r.tree).some(n=>n.type==="Button"&&text(n)==="Yêu cầu hoàn tiền"),false);
   assert.equal(nodes(r.tree).some(n=>n.type==="ResponsiveDialog"),false);
  }finally{recovery.resolve(cancelled);r.dispose()}
 });
}

test("refunded detail uses one combined badge and removes instructions for an outstanding refund",async()=>{
 for(const locale of ["vi","en"]){
  const item=order("A",{workflowVersion:2,status:"cancelled",paymentStatus:"refunded",refundStatus:"refunded",totalVnd:40000,refundAmountVnd:40000,refundNote:"Returned in full"});
  const r=runtime("src/screens/store/StoreOrderDetail.tsx");
  try{
   r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale,initialOrder:item});await r.settle();
   const badge=nodes(r.tree).find(n=>n.type==="Status"&&n.props.label===(locale==="vi"?"Đã hủy · Đã hoàn":"Cancelled · Refunded"));
   assert.ok(badge);assert.equal(badge.props.status,"cancelled");
   assert.doesNotMatch(text(r.tree),/để đối soát và xử lý hoàn tiền thủ công|reconciliation and a manual refund/);
   assert.match(text(r.tree),/Returned in full/);
  }finally{r.dispose()}
 }
});

test("history follows actual timestamps for v2 approval, transfer and post-cancellation refund",async()=>{
 const item=order("A",{workflowVersion:2,status:"cancelled",paymentStatus:"refunded",refundStatus:"refunded",totalVnd:40000,
  approvedAt:"2026-11-01T00:01:00Z",transferReportedAt:"2026-11-01T00:02:00Z",cancelledAt:"2026-11-01T00:03:00Z",
  refundRequestedAt:"2026-11-01T00:03:00Z",paymentReceivedAt:"2026-11-01T00:04:00Z",refundedAt:"2026-11-01T00:05:00Z"});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx");
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();
  const history=nodes(r.tree).find(n=>n.type==="ol"&&n.props["aria-label"]==="Lịch sử");
  const times=nodes(history).filter(n=>n.type==="time").map(n=>n.props.dateTime);
  assert.deepEqual(times,[item.createdAt,item.approvedAt,item.transferReportedAt,item.refundRequestedAt,item.cancelledAt,item.paymentReceivedAt,item.refundedAt]);
  assert.match(text(history),/Mở đối soát/);
 }finally{r.dispose()}
});

test("cancelling v2 before goods approval never offers a refund request or refund instructions",async()=>{
 const item=order("A",{workflowVersion:2,status:"pending_review",paymentStatus:"unconfirmed",totalVnd:40000,approvedAt:null});
 let claims=0;
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{cancelStoreOrder:async()=>({...item,status:"cancelled"}),requestStoreRefund:async()=>{claims++;throw Error("must not request a refund")}}});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();
  nodes(r.tree).find(n=>n.type==="Button"&&text(n)==="Hủy đơn").props.onClick();await r.settle();
  assert.ok(nodes(r.tree).some(n=>n.type==="Status"&&n.props.label==="Đã hủy"));
  assert.equal(nodes(r.tree).some(n=>n.type==="Button"&&/hoàn tiền/.test(text(n))),false);
  assert.doesNotMatch(text(r.tree),/đối soát và xử lý hoàn tiền thủ công/);
  assert.equal(claims,0);
 }finally{r.dispose()}
});

test("each distinct server deadline triggers one authoritative expiry refresh",async()=>{
 let elapsed=0,gets=0;
 const item=order("A",{workflowVersion:2,status:"payment_pending",paymentStatus:"unconfirmed",totalVnd:40000,approvedAt:"2026-11-01T00:00:00Z",expiresAt:"2026-11-01T00:00:01Z"});
 const review={...item,status:"payment_review",serverTime:"2026-11-01T00:00:01Z",expiresAt:"2026-11-01T00:00:03Z",transferReportedAt:"2026-11-01T00:00:00.900Z"};
 const cancelled={...review,status:"cancelled",serverTime:"2026-11-01T00:00:03Z",expiresAt:null,cancellationReason:"payment_review_expired"};
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{clock:{now:()=>elapsed},services:{getStoreOrder:async()=>++gets===1?review:cancelled}});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();
  elapsed=1000;r.fireDueTimers();await r.settle();assert.equal(gets,1);
  r.fireDueTimers();await r.settle();assert.equal(gets,1);
  elapsed=3000;r.fireDueTimers();await r.settle();assert.equal(gets,2);
  assert.ok(nodes(r.tree).some(n=>n.type==="Status"&&n.props.label==="Đã hủy"));
  r.fireDueTimers();await r.settle();assert.equal(gets,2);
 }finally{r.dispose()}
});

test('v2 unknown cancellation retries the exact key and cannot switch to a saved report intent',async()=>{
 const item=order('A',{workflowVersion:2,status:'payment_pending',paymentStatus:'unconfirmed',approvedAt:'2026-11-01T00:00:00Z',totalVnd:40000,payment:{bankBin:'970436',bankName:'Bank',accountNumber:'123',accountName:'NFV',transferContent:'A',qrPayload:{acqId:'970436',accountNo:'123',accountName:'NFV',amount:40000,addInfo:'A'}},expiresAt:'2099-11-01T00:00:00Z'});
 const calls=[];let reports=0;const r=runtime('src/screens/store/StoreOrderDetail.tsx',{services:{cancelStoreOrder:async(id,key,refund)=>{calls.push([id,key,refund]);if(calls.length===1)throw new ApiError(0);return {...item,status:'cancelled',refundStatus:'pending'}},reportStoreTransfer:async()=>{reports++;return item}}});
 try{
 r.render('StoreOrderDetail',{access:{mode:"owner",orderId:'A'},locale:'vi',initialOrder:item});await r.settle();const report=nodes(r.tree).find(n=>n.type==='Button'&&text(n)==='Xác nhận đã chuyển khoản');assert.ok(report);
 nodes(r.tree).find(n=>n.type==='Button'&&text(n)==='Hủy đơn và yêu cầu hoàn tiền').props.onClick();r.render();
 await nodes(nodes(r.tree).find(n=>n.type==='ResponsiveDialog')).find(n=>n.type==='Button').props.onClick();await r.settle();await report.props.onClick();await r.settle();assert.equal(reports,0);
 nodes(r.tree).find(n=>n.type==='ResponsiveDialog').props.onClose();r.render();await nodes(r.tree).find(n=>n.type==='Button'&&text(n)==='Thử lại').props.onClick();await r.settle();assert.deepEqual(calls[1],calls[0]);assert.equal(calls[0][2],true);
 }finally{r.dispose()}
});

test('v2 report keeps money unconfirmed and accepts the server twelve hour review deadline',async()=>{
 const item=order('A',{workflowVersion:2,status:'payment_pending',paymentStatus:'unconfirmed',approvedAt:'2026-11-01T00:00:00Z',totalVnd:40000,payment:{bankBin:'970436',bankName:'Bank',accountNumber:'123',accountName:'NFV',transferContent:'A',qrPayload:{acqId:'970436',accountNo:'123',accountName:'NFV',amount:40000,addInfo:'A'}},expiresAt:'2026-11-01T01:00:00Z'});
 let calls=0;const r=runtime('src/screens/store/StoreOrderDetail.tsx',{clock:{now:()=>0},services:{reportStoreTransfer:async()=>{calls++;return {...item,status:'payment_review',transferReportedAt:'2026-11-01T00:00:00Z',expiresAt:'2026-11-01T12:00:00Z'}}}});
 try{
 r.render('StoreOrderDetail',{access:{mode:"owner",orderId:'A'},locale:'vi',initialOrder:item});await r.settle();const report=nodes(r.tree).find(n=>n.type==='Button'&&text(n)==='Xác nhận đã chuyển khoản');assert.ok(report);await report.props.onClick();await r.settle();
 assert.equal(calls,1);assert.match(text(r.tree),/12:00:00/);assert.match(text(r.tree),/chưa phải xác nhận đã nhận tiền/);assert.ok(nodes(r.tree).some(n=>n.type==='Status'&&n.props.label==='Chờ xác nhận thanh toán'));assert.ok(nodes(r.tree).some(n=>n.type==='MoneyLine'&&n.props.value==='Chưa xác nhận'));assert.equal(nodes(r.tree).some(n=>n.type==='BankTransferPanel'),false);
 }finally{r.dispose()}
});

test('legacy payment cancellation keeps both explicit transfer choices and exact refund booleans',async()=>{
 const paid=order('A',{workflowVersion:1,status:'payment_pending',paymentStatus:'unconfirmed',totalVnd:40000,expiresAt:'2099-11-01T00:00:00Z'});
 for(const refund of [false,true]){
 const calls=[],r=runtime('src/screens/store/StoreOrderDetail.tsx',{services:{cancelStoreOrder:async(id,key,refund)=>{calls.push([id,key,refund]);return {...paid,status:'cancelled',refundStatus:refund?'pending':null}}}});
 try{
 r.render('StoreOrderDetail',{access:{mode:"owner",orderId:'A'},locale:'vi',initialOrder:paid});await r.settle();nodes(r.tree).find(n=>n.type==='Button'&&text(n)==='Hủy đơn').props.onClick();r.render();
 const modal=nodes(r.tree).find(n=>n.type==='ResponsiveDialog');assert.equal(modal.props.title,'Bạn đã chuyển khoản chưa?');
 const buttons=nodes(modal).filter(n=>n.type==='Button');assert.equal(buttons.length,2);
 await buttons.find(n=>text(n)===(refund?'Đã chuyển — Hủy và yêu cầu hoàn tiền':'Chưa chuyển — Hủy đơn')).props.onClick();await r.settle();assert.equal(calls.length,1);assert.equal(calls[0][2],refund);
 }finally{r.dispose()}
 }
});


const recoveryOrder=()=>order("A",{workflowVersion:2,status:"payment_review",paymentStatus:"unconfirmed",totalVnd:40000,expiresAt:"2099-11-01T00:00:00Z"});
const recoveryDialog=r=>nodes(r.tree).find(n=>n.type==="ResponsiveDialog");
const recoveryCancel=tree=>nodes(tree).find(n=>n.type==="Button"&&text(n)==="Hủy đơn và yêu cầu hoàn tiền");
const recoveryRead=tree=>nodes(tree).find(n=>n.type==="DataState"&&n.props.kind==="error");

test("failed focus refresh disables cancellation until an explicit GET recovery",async()=>{
 const item=recoveryOrder(),pending=deferred();let reads=0,posts=0;
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:()=>++reads===1?Promise.reject(Error("offline")):pending.promise,cancelStoreOrder:async()=>{posts++;return {...item,status:"cancelled",refundStatus:"pending"}}}});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();r.focus();await r.settle();
  assert.equal(recoveryCancel(r.tree).props.disabled,true);assert.equal(posts,0);
  recoveryRead(r.tree).props.action.onClick();r.render();assert.equal(recoveryCancel(r.tree).props.disabled,true);
  pending.resolve(item);await r.settle();assert.equal(posts,0);assert.equal(recoveryCancel(r.tree).props.disabled,false);
  recoveryCancel(r.tree).props.onClick();r.render();recoveryCancel(recoveryDialog(r)).props.onClick();await r.settle();assert.equal(posts,1);
 }finally{pending.resolve(item);r.dispose()}
});

test("open cancellation dialog recovers a failed GET without posting until confirmed",async()=>{
 const item=recoveryOrder(),pending=deferred();let reads=0,posts=0;
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:()=>++reads===1?Promise.reject(Error("offline")):pending.promise,cancelStoreOrder:async()=>{posts++;return {...item,status:"cancelled",refundStatus:"pending"}}}});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();recoveryCancel(r.tree).props.onClick();r.render();r.focus();await r.settle();
  assert.equal(recoveryCancel(recoveryDialog(r)).props.disabled,true);assert.ok(recoveryRead(recoveryDialog(r)));
  recoveryRead(recoveryDialog(r)).props.action.onClick();r.render();assert.equal(recoveryCancel(recoveryDialog(r)).props.disabled,true);
  assert.ok(nodes(recoveryDialog(r)).some(n=>n.type==="DataState"&&n.props.kind==="loading"));
  pending.resolve(item);await r.settle();assert.equal(posts,0);assert.equal(recoveryRead(recoveryDialog(r)),undefined);
  assert.equal(recoveryCancel(recoveryDialog(r)).props.disabled,false);recoveryCancel(recoveryDialog(r)).props.onClick();await r.settle();assert.equal(posts,1);assert.equal(recoveryDialog(r),undefined);
 }finally{pending.resolve(item);r.dispose()}
});

for(const closeDialog of [false,true]){
 test(`unknown cancellation preserves intent across failed GET recovery (close dialog: ${closeDialog})`,async()=>{
  const item=recoveryOrder(),read=deferred(),replay=deferred(),calls=[];let reads=0;
  const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:()=>++reads===1?Promise.reject(Error("offline")):read.promise,cancelStoreOrder:async(id,key,refund)=>{calls.push([id,key,refund]);if(calls.length===1)throw new ApiError(0);return replay.promise}}});
  const retry=()=>nodes(closeDialog?r.tree:recoveryDialog(r)).find(n=>n.type==="Button"&&text(n)==="Thử lại");
  try{
   r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();recoveryCancel(r.tree).props.onClick();r.render();recoveryCancel(recoveryDialog(r)).props.onClick();await r.settle();
   assert.equal(calls.length,1);assert.match(text(recoveryDialog(r)),/chưa rõ|unknown/i);
   if(closeDialog){recoveryDialog(r).props.onClose();r.render()}
   r.focus();await r.settle();assert.equal(retry().props.disabled,true);
   const error=recoveryRead(closeDialog?r.tree:recoveryDialog(r));assert.ok(error);error.props.action.onClick();r.render();assert.equal(retry().props.disabled,true);
   read.resolve({...item,status:"cancelled",refundStatus:"pending"});await r.settle();assert.equal(calls.length,1);assert.equal(retry().props.disabled,false);
   const click=retry().props.onClick;click();click();await r.settle();assert.equal(calls.length,2);assert.deepEqual(calls[1],calls[0]);assert.equal(calls[0][0],"A");assert.equal(calls[0][2],true);assert.match(calls[0][1],/^[0-9a-f-]{36}$/);
   replay.resolve({...item,status:"cancelled",refundStatus:"pending"});await r.settle();assert.equal(retry(),undefined);assert.equal(recoveryDialog(r),undefined);
  }finally{read.resolve(item);replay.resolve(item);r.dispose()}
 });
}

test("GET recovery cannot enable a saved confirmation after cancellation becomes invalid",async()=>{
 const item=recoveryOrder();let reads=0,posts=0;
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>{if(++reads===1)throw Error("offline");return {...item,status:"delivered",expiresAt:null}},cancelStoreOrder:async()=>{posts++;return item}}});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();recoveryCancel(r.tree).props.onClick();r.render();const savedConfirm=recoveryCancel(recoveryDialog(r));
  r.focus();await r.settle();const recovery=recoveryRead(recoveryDialog(r));assert.ok(recovery,"open dialog must expose GET recovery");recovery.props.action.onClick();await r.settle();
  const currentConfirm=recoveryCancel(recoveryDialog(r));assert.ok(!currentConfirm||currentConfirm.props.disabled);if(currentConfirm)currentConfirm.props.onClick();await r.settle();assert.equal(posts,0);
  assert.ok(savedConfirm);assert.ok(nodes(r.tree).some(n=>n.type==="Status"&&n.props.label==="Đã giao"));
 }finally{r.dispose()}
});


test("direct order detail keeps one centered loader until address names settle",async()=>{
 const names=deferred(),r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>order(),resolveAdministrativeAddressNames:()=>names.promise}});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi"});await r.settle();
  assert.ok(nodes(r.tree).some(n=>n.props?.className==="order-detail-initial-loading"));
  assert.equal(nodes(r.tree).filter(n=>n.type==="DataState"&&n.props.kind==="loading").length,1);
  assert.ok(!nodes(r.tree).some(n=>n.props?.className==="store-order-flow"));
  names.resolve({provinceName:"Tỉnh thử",wardName:"Phường thử"});await r.settle();
  assert.ok(text(r.tree).includes("12 Đường thử, Phường thử, Tỉnh thử"));
  assert.ok(!nodes(r.tree).some(n=>n.type==="DataState"&&n.props.kind==="loading"));
 }finally{r.dispose()}
});

test("order address lookup failure leaves the loader and uses snapshot codes",async()=>{
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>order(),resolveAdministrativeAddressNames:async()=>{throw Error("offline")}}});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi"});await r.settle();
  assert.ok(text(r.tree).includes("12 Đường thử, 1, 66"));
  assert.ok(!nodes(r.tree).some(n=>n.type==="DataState"&&n.props.kind==="loading"));
 }finally{r.dispose()}
});


test("checkout exposes product retry while delivery calendar is still pending",async()=>{
 const held=deferred();let retries=0;
 const r=checkout({services:{getStoreDeliveryDates:()=>held.promise}});
 r.context.ui.cartProductState[PRODUCT_ID]="error";
 r.context.retryCartProduct=()=>{retries++};
 try{
  r.render("Checkout");await r.settle();
  const error=nodes(r.tree).find(n=>n.type==="DataState"&&n.props.kind==="error"&&n.props.action);
  assert.ok(error,"pending calendar must not hide product recovery");
  error.props.action.onClick();assert.equal(retries,1);
  assert.equal(confirm(r).props.disabled,true);
 }finally{r.dispose()}
});

test("order history expansion never pins the whole order flow height",async()=>{
 const observers=[];
 class Observer{constructor(callback){this.callback=callback}observe(element){observers.push({element,callback:this.callback})}disconnect(){}}
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{resizeObserver:Observer});
 let naturalHeight=600;
 const flow={style:{minHeight:""},getBoundingClientRect:()=>({width:700,height:Math.max(naturalHeight,parseFloat(flow.style.minHeight)||0)})};
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:order()});
  const node=nodes(r.tree).find(n=>n.props?.className==="store-order-flow");
  if(node.props.ref)node.props.ref.current=flow;
  r.flush();await r.settle();
  naturalHeight=1000;observers.forEach(o=>o.callback());
  naturalHeight=600;observers.forEach(o=>o.callback());
  assert.equal(flow.style.minHeight,"","history should shrink with its content");
  assert.equal(flow.getBoundingClientRect().height,600);
 }finally{r.dispose()}
});

for(const voucher of ['', 'SAVE'])test(`automatic continuation preview retry stays read-only until explicit confirmation (${voucher||'no voucher'})`,async()=>{
 const storage=continuationStorage({voucher}),quotes=[],sent=[];
 const r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,search:'?resume='+CONTINUATION_ID,autoSelect:false,services:{
  getStoreQuote:async input=>{quotes.push(input);if(quotes.length===1)throw new ApiError('network_error',0);return authoritativeQuote(input,{fee:30000,code:voucher||null,token:voucher?'b'.repeat(40):null})},
  createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done',
 }});
 const assertNoSubmission=()=>{assert.equal(sent.length,0);assert.equal([...storage.keys()].some(key=>key.startsWith('nfv_store_checkout_intent_v1:')),false);assert.equal(storage.has('nfv_store_checkout_pending_owner_v1'),false)};
 try{
  r.render('Checkout');await r.settle();assert.equal(quotes.length,1);assertNoSubmission();
  assert.equal(dateInputs(r).find(node=>node.props.checked)?.props.value,'2026-11-03');
  const retry=voucher?applyVoucher(r):nodes(r.tree).find(node=>node.type==='DataState'&&node.props.title?.startsWith('Chưa thể tính đơn hàng.'));
  assert.ok(retry);
  if(voucher){assert.equal(retry.props.disabled,false);retry.props.onClick()}else retry.props.action.onClick();
  await r.settle();assert.equal(quotes.length,2);assertNoSubmission();
  assert.equal(confirm(r).props.disabled,false);
  await confirm(r).props.onClick();await r.settle();
  assert.equal(sent.length,1);assert.equal(quotes.length,3);assert.equal(sent[0].delivery_date,'2026-11-03');
  assert.equal(sent[0].coupon_code,voucher||undefined);assert.equal(storage.has(CONTINUATION_KEY),false);
 }finally{r.dispose()}
});

for(const status of ['guest','expired'])for(const source of ['', 'buy-again'])test(`member resume with ${status} preserves exact login destination (${source||'cart'})`,async()=>{
 const returnTo='/store/checkout/vi'+(source?'?source=buy-again':''),search=(source?'?source=buy-again&':'?')+'resume='+CONTINUATION_ID;
 const storage=continuationStorage({...(source?{mode:'buy-again',buyAgainSessionId:SOURCE_SESSION,buyAgainOrderId:SOURCE_ORDER}:{}),voucher:'PRIVATE-CODE',quota:{[PRODUCT_ID]:true}},returnTo);
 let creates=0,quotes=0,prepares=0;
 const r=checkout({storage,search,auth:{status,session:null},autoSelect:false,services:{getStoreQuote:async()=>{quotes++;throw Error('private quote must not run')},prepareBuyAgain:async()=>{prepares++;return []},createStoreCheckout:async()=>{creates++;return order()}}});
 try{
  r.render('Checkout');await r.settle();
  assert.equal(nodes(r.tree).some(node=>node.type==='GuestBuyerFields'),false);assert.equal(confirm(r),undefined);
  const login=nodes(r.tree).find(node=>node.type==='a'&&node.props.href?.startsWith('/api/auth/login?'));
  assert.ok(login);assert.equal(new URL(login.props.href,'https://site.test').searchParams.get('returnTo'),'/store/checkout/vi'+search);
  assert.doesNotMatch(text(r.tree),/PRIVATE-CODE/);assert.equal(r.context.ui.applyCSA[PRODUCT_ID],undefined);
  assert.equal(quotes,0);assert.equal(creates,0);assert.equal(prepares,0);assert.equal(storage.has(CONTINUATION_KEY),true);
 }finally{r.dispose()}
});

test('a page bound to a member cannot become guest checkout after its session retires',async()=>{
 let creates=0;const r=checkout({services:{createStoreCheckout:async()=>{creates++;return order()}}});
 try{
  const session=r.sessionContext;
  assert.equal(session.verifyPageSession(CONTINUATION_OWNER,session.browserSessionEpoch()),true);
  session.retirePageSession();
  r.render('Checkout');await r.settle();
  assert.equal(nodes(r.tree).some(node=>node.type==='GuestBuyerFields'),false);assert.equal(confirm(r),undefined);
  assert.ok(nodes(r.tree).some(node=>node.type==='a'&&node.props.href?.startsWith('/api/auth/login?')));assert.equal(creates,0);
 }finally{r.dispose()}
});

for(const status of ['guest','checking'])test(`a stale member confirmation callback cannot create an order after ${status}`,async()=>{
 let creates=0,quotes=0;const r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),services:{getStoreQuote:async input=>{quotes++;return authoritativeQuote(input,{fee:30000})},createStoreCheckout:async()=>{creates++;return order()}}});
 try{
  r.render('Checkout');await r.settle();const previous=confirm(r).props.onClick;
  r.auth.lastConfirmedSubject=CONTINUATION_OWNER;r.auth.status=status;r.auth.session=null;r.context.accountSessionKey=status==='guest'?'guest':CONTINUATION_OWNER;
  r.setHref('/store/checkout/vi?resume='+CONTINUATION_ID);r.render();r.flush();
  await previous();await r.settle();assert.equal(quotes,0);assert.equal(creates,0);
 }finally{r.dispose()}
});

test('fresh guest checkout remains available without a member resume boundary',async()=>{
 const storage=new Map(),sent=[];
 const r=checkout({storage,services:{createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done'}});
 try{
  r.render('Checkout');await r.settle();assert.ok(nodes(r.tree).some(node=>node.type==='GuestBuyerFields'));
  assert.equal(confirm(r).props.disabled,false);await confirm(r).props.onClick();assert.equal(sent.length,1);assert.ok(sent[0].guest);
 }finally{r.dispose()}
});

test('guest submitted recovery takes priority over member continuation URL and replays its exact payload',async()=>{
 const storage=new Map(),sent=[];
 const first=checkout({storage,services:{createStoreCheckout:async payload=>{sent.push(payload);throw Error('uncertain')}}});
 first.render('Checkout');await first.settle();await confirm(first).props.onClick();first.dispose();
 storage.set(CONTINUATION_KEY,continuationStorage({voucher:'MEMBER-PRIVATE'}).get(CONTINUATION_KEY));
 const original=storage.get('nfv_store_checkout_intent_v1:guest');
 const r=checkout({storage,search:'?resume='+CONTINUATION_ID,services:{getStoreQuote:async()=>assert.fail('recovery cannot preview'),createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done'}});
 try{
  r.render('Checkout');await r.settle();assert.match(text(r.tree),/Kiểm tra đơn đã gửi/);assert.doesNotMatch(text(r.tree),/MEMBER-PRIVATE/);
  assert.equal(storage.get('nfv_store_checkout_intent_v1:guest'),original);assert.equal(sent.length,1);
  await confirm(r).props.onClick();assert.equal(JSON.stringify(sent[1]),JSON.stringify(sent[0]));assert.equal(storage.has('nfv_store_checkout_intent_v1:guest'),false);
 }finally{r.dispose()}
});

test('bare member checkout does not adopt a stale editable continuation',async()=>{
 const storage=continuationStorage({voucher:'STALE-CODE',quota:{[PRODUCT_ID]:true}});let quotes=0;
 const r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,services:{getStoreQuote:async()=>{quotes++;throw Error('no automatic preview')}}});
 try{
  r.render('Checkout');await r.settle();assert.equal(dateInputs(r).some(node=>node.props.checked),false);
  assert.equal(voucherInput(r).props.value,'');assert.equal(r.context.ui.applyCSA[PRODUCT_ID],undefined);assert.equal(quotes,0);assert.doesNotMatch(text(r.tree),/STALE-CODE/);
 }finally{r.dispose()}
});

const addressEdit=r=>nodes(r.tree).find(node=>node.type==='Button'&&text(node).trim()==='Sửa địa chỉ');
test('BFCache return supports repeated address edits with fresh nonce and persists later selections',async()=>{
 const storage=new Map(),navigated=[],sent=[];let rechecks=0;
 const r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,onNavigate:href=>navigated.push(href),services:{getStoreQuote:async input=>authoritativeQuote(input,{fee:30000}),createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done'}});
 r.context.retryCartProduct=()=>{rechecks++};
 try{
  r.render('Checkout');await r.settle();await chooseDate(r,1);addressEdit(r).props.onClick();
  const first=JSON.parse(storage.get(CONTINUATION_KEY));assert.equal(new URL(r.href,'https://site.test').searchParams.get('resume'),first.id);
  assert.equal(new URL(navigated[0],'https://site.test').searchParams.get('checkout'),first.id);
  r.pageShow();r.render();await r.settle();assert.equal(rechecks,1);assert.equal(dateInputs(r).find(node=>node.props.checked).props.value,'2026-11-02');assert.equal(sent.length,0);
  await chooseDate(r,3);assert.equal(JSON.parse(storage.get(CONTINUATION_KEY)).draft.deliveryDate,'2026-11-04');
  addressEdit(r).props.onClick();const second=JSON.parse(storage.get(CONTINUATION_KEY));
  assert.notEqual(second.id,first.id);assert.equal(new URL(navigated[1],'https://site.test').searchParams.get('checkout'),second.id);
  r.context.data.shippingAddress={...r.context.data.shippingAddress,detail:'Updated in Account'};
  r.pageShow();r.render();await r.settle();assert.equal(rechecks,2);
  assert.equal(new URL(r.href,'https://site.test').searchParams.get('resume'),second.id);assert.equal(dateInputs(r).find(node=>node.props.checked).props.value,'2026-11-04');
  await chooseDate(r,4);assert.equal(JSON.parse(storage.get(CONTINUATION_KEY)).id,second.id);assert.equal(JSON.parse(storage.get(CONTINUATION_KEY)).draft.deliveryDate,'2026-11-05');
  await confirm(r).props.onClick();await r.settle();assert.equal(sent.length,1);assert.equal(storage.has(CONTINUATION_KEY),false);assert.equal(new URL(r.href,'https://site.test').searchParams.has('resume'),false);
 }finally{r.dispose()}
});

test('an old editable update cannot overwrite a replacement continuation',async()=>{
 const storage=continuationStorage(),r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,search:'?resume='+CONTINUATION_ID});
 try{
  r.render('Checkout');await r.settle();
  dateInputs(r)[4].props.onChange();r.render();r.flush();
  const replacement={...JSON.parse(storage.get(CONTINUATION_KEY)),id:CONTINUATION_OTHER,draft:{kind:'store',mode:'cart',buyAgainSessionId:null,deliveryDate:'2026-11-08',quota:{},voucher:'NEWER'}};
  const raw=JSON.stringify(replacement);storage.set(CONTINUATION_KEY,raw);await tick();r.render();await r.settle();
  assert.equal(storage.get(CONTINUATION_KEY),raw);assert.match(text(r.tree),/đã hết hạn hoặc được thay thế/);assert.doesNotMatch(text(r.tree),/NEWER/);
  assert.equal(confirm(r),undefined);assert.equal(new URL(r.href,'https://site.test').searchParams.has('resume'),false);
 }finally{r.dispose()}
});

test('successful checkout completion cannot delete a newer editable continuation',async()=>{
 const storage=continuationStorage(),pending=deferred();let creates=0;
 const r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,search:'?resume='+CONTINUATION_ID,services:{getStoreQuote:async input=>authoritativeQuote(input,{fee:30000}),createStoreCheckout:()=>{creates++;return pending.promise},storeOrderHref:()=>'/done'}});
 try{
  r.render('Checkout');await r.settle();const action=confirm(r).props.onClick();await tick();r.render();assert.equal(creates,1);
  const replacement={...JSON.parse(continuationStorage().get(CONTINUATION_KEY)),id:CONTINUATION_OTHER};const raw=JSON.stringify(replacement);storage.set(CONTINUATION_KEY,raw);
  pending.resolve(order());await action;await r.settle();assert.equal(storage.get(CONTINUATION_KEY),raw);assert.equal(new URL(r.href,'https://site.test').searchParams.has('resume'),false);
 }finally{pending.resolve(order());r.dispose()}
});

for(const locale of ['en','vi'])test(`member continuation adapts to ${locale} and fetches a new localized quote`,async()=>{
 const from=locale==='en'?'vi':'en',storage=continuationStorage({},'/store/checkout/'+from),quotes=[];
 const r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,search:'?resume='+CONTINUATION_ID,services:{getStoreQuote:async input=>{quotes.push(input);return authoritativeQuote(input,{fee:30000})}}});
 try{
  r.context.ui.locale=locale;r.setHref('/store/checkout/'+locale+'?resume='+CONTINUATION_ID);r.render('Checkout');await r.settle();
  assert.equal(dateInputs(r).find(node=>node.props.checked)?.props.value,'2026-11-03');assert.equal(quotes.length,1);assert.equal(quotes[0].locale,locale);
  assert.equal(JSON.parse(storage.get(CONTINUATION_KEY)).returnTo,'/store/checkout/'+locale);
 }finally{r.dispose()}
});

for(const invalidation of ['expired','replaced','malformed'])test(`submission rechecks an unchanged restored draft after its continuation is ${invalidation}`,async()=>{
 const storage=continuationStorage(),sent=[],quotes=[];
 const r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,search:'?resume='+CONTINUATION_ID,services:{
  getStoreQuote:async input=>{quotes.push(input);return authoritativeQuote(input,{fee:30000})},
  createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done',
 }});
 try{
  r.render('Checkout');await r.settle();assert.equal(quotes.length,1);assert.equal(confirm(r).props.disabled,false);
  const capturedConfirm=confirm(r).props.onClick,previous=JSON.parse(storage.get(CONTINUATION_KEY));
  const replacement=invalidation==='malformed'?'invalid JSON':JSON.stringify({...previous,...(invalidation==='expired'?{createdAt:Date.now()-30*60*1000}:{id:CONTINUATION_OTHER})});
  storage.set(CONTINUATION_KEY,replacement);
  // No field change or effect runs between external storage invalidation and Continue.
  await capturedConfirm();r.render();await r.settle();
  assert.equal(sent.length,0);assert.equal(quotes.length,1);assert.equal([...storage.keys()].some(key=>key.startsWith('nfv_store_checkout_intent_v1:')),false);
  assert.equal(storage.has('nfv_store_checkout_pending_owner_v1'),false);
  assert.match(text(r.tree),/đã hết hạn hoặc được thay thế/);assert.equal(confirm(r),undefined);assert.equal(r.href,'/store/checkout/vi');
  if(invalidation==='replaced')assert.equal(storage.get(CONTINUATION_KEY),replacement);
  const restart=nodes(r.tree).find(node=>node.type==='DataState'&&node.props.action?.label==='Kiểm tra lại lựa chọn');
  assert.ok(restart);restart.props.action.onClick();r.render();await r.settle();
  assert.equal(r.href,'/store/checkout/vi');assert.ok(confirm(r));assert.equal(sent.length,0);assert.equal(quotes.length,1);
 }finally{r.dispose()}
});

for(const failure of ['offline','unavailable','insufficient_stock'])test(`invalid authoritative buy-again source offers My orders and preserves normal cart (${failure})`,async()=>{
 const storage=continuationStorage({mode:'buy-again',buyAgainSessionId:SOURCE_SESSION,buyAgainOrderId:SOURCE_ORDER},'/store/checkout/vi?source=buy-again');
 let prepares=0,creates=0,quotes=0;
 const r=buyAgainCheckout({auth:continuationAuth(CONTINUATION_OWNER),context:{accountSessionKey:CONTINUATION_OWNER},storage,search:'?source=buy-again&resume='+CONTINUATION_ID,autoSelect:false,services:{
  prepareBuyAgain:async()=>{prepares++;if(failure==='offline')throw Error('offline');return [{productId:PRODUCT_ID,quantity:10,name:'Old source item',reason:failure,product:failure==='unavailable'?null:{...product,available_quantity:6}}]},
  getStoreQuote:async()=>{quotes++;throw Error('invalid source cannot quote')},createStoreCheckout:async()=>{creates++;return order()},
 }});
 try{
  r.render('Checkout');await r.settle();assert.ok(prepares>0);assert.equal(confirm(r).props.disabled,true);
  const restart=nodes(r.tree).find(node=>node.type==='a'&&text(node).trim()==='Đơn hàng của tôi');
  assert.ok(restart);assert.equal(restart.props.href,'/account/vi?tab=orders');
  assert.ok(nodes(r.tree).some(node=>node.type==='DataState'&&node.props.kind==='error'));
  await confirm(r).props.onClick();assert.equal(creates,0);assert.equal(quotes,0);
  assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,7);assert.equal(r.context.ui.applyCSA[PRODUCT_ID],true);
  assert.equal([...storage.keys()].some(key=>key.startsWith('nfv_store_checkout_intent_v1:')),false);
 }finally{r.dispose()}
});

for(const cta of ['address','profile'])for(const invalidation of ['replaced','expired','malformed','wrong-owner','wrong-route'])test(`FE-R10 ${cta} CTA rejects ${invalidation} continuation before any render`,async()=>{
 const storage=continuationStorage(),navigations=[],orders=[];
 const r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,search:'?resume='+CONTINUATION_ID,onNavigate:href=>navigations.push(href),services:{createStoreCheckout:async payload=>{orders.push(payload);return order()}}});
 if(cta==='profile')r.context.data.shippingAddress.phone='';
 try{
  r.render('Checkout');await r.settle();
  const edit=cta==='address'?addressEdit(r):nodes(r.tree).find(node=>node.type==='Button'&&text(node).trim()==='Thêm số điện thoại');
  assert.ok(edit);const captured=edit.props.onClick,saved=JSON.parse(storage.get(CONTINUATION_KEY));
  const replacement=invalidation==='malformed'?'invalid JSON':JSON.stringify({...saved,...(invalidation==='replaced'?{id:CONTINUATION_OTHER}:invalidation==='expired'?{createdAt:Date.now()-30*60*1000}:invalidation==='wrong-owner'?{owner:CONTINUATION_OTHER}:{returnTo:'/store/checkout/en?source=buy-again',draft:{...saved.draft,mode:'buy-again',buyAgainSessionId:SOURCE_SESSION,buyAgainOrderId:SOURCE_ORDER}})});
  storage.set(CONTINUATION_KEY,replacement);
  captured();
  assert.equal(navigations.length,0);assert.equal(orders.length,0);
  if(!['expired','malformed'].includes(invalidation))assert.equal(storage.get(CONTINUATION_KEY),replacement);
  assert.equal([...storage.keys()].some(key=>key.startsWith('nfv_store_checkout_intent_v1:')),false);
  r.render();await r.settle();const feedback=nodes(r.tree).find(node=>node.type==='DataState'&&node.props.kind==='error');
  assert.match(feedback.props.title,/đã hết hạn hoặc được thay thế/);assert.equal(typeof feedback.props.action.onClick,'function');
  assert.equal(r.href,'/store/checkout/vi');
 }finally{r.dispose()}
});

for(const outcome of ['definitive','ambiguous'])test(`FE-R11 retires editable resume synchronously before ${outcome} checkout response`,async()=>{
 const storage=continuationStorage(),attempts=[],snapshots=[];
 const r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,search:'?resume='+CONTINUATION_ID,fetcher:async()=>detailResponse(),services:{
  getStoreQuote:async input=>authoritativeQuote(input,{fee:30000}),
  createStoreCheckout:async payload=>{
   attempts.push(payload);snapshots.push({href:r.href,editable:storage.has(CONTINUATION_KEY),pending:storage.get('nfv_store_checkout_pending_owner_v1'),persisted:storage.get('nfv_store_checkout_intent_v1:'+CONTINUATION_OWNER)});
   if(attempts.length===1)throw outcome==='definitive'?new ApiError('store_requote_required',409,{reason:'total_changed'}):new ApiError('network_error',0);
   return order();
  },storeOrderHref:()=>'/done',
 }});
 try{
  r.render('Checkout');await r.settle();assert.equal(confirm(r).props.disabled,false);
  await confirm(r).props.onClick();
  assert.equal(snapshots[0].href,'/store/checkout/vi');assert.equal(snapshots[0].editable,false);
  assert.equal(snapshots[0].pending,CONTINUATION_OWNER);assert.deepEqual(JSON.parse(snapshots[0].persisted).payload,JSON.parse(JSON.stringify(attempts[0])));
  r.render();await r.settle();assert.doesNotMatch(text(r.tree),/đã hết hạn hoặc được thay thế/);
  if(outcome==='definitive'){
   assert.equal(storage.has('nfv_store_checkout_intent_v1:'+CONTINUATION_OWNER),false);
   const accept=nodes(r.tree).find(node=>node.type==='Button'&&text(node).includes('Xác nhận thông tin mới'));
   assert.ok(accept);assert.equal(accept.props.disabled,false);accept.props.onClick();r.render();await r.settle();
  }else{
   assert.match(text(r.tree),/Chưa xác định được kết quả/);
   assert.deepEqual(JSON.parse(storage.get('nfv_store_checkout_intent_v1:'+CONTINUATION_OWNER)).payload,JSON.parse(JSON.stringify(attempts[0])));
  }
  assert.equal(attempts.length,1);assert.equal(confirm(r).props.disabled,false);
  await confirm(r).props.onClick();await r.settle();assert.equal(attempts.length,2);
  if(outcome==='ambiguous')assert.deepEqual(JSON.parse(JSON.stringify(attempts[1])),JSON.parse(JSON.stringify(attempts[0])));
  else assert.notEqual(attempts[1].idempotency_key,attempts[0].idempotency_key);
  assert.equal(storage.has(CONTINUATION_KEY),false);assert.equal(storage.has('nfv_store_checkout_intent_v1:'+CONTINUATION_OWNER),false);
 }finally{r.dispose()}
});

test('FE-R11 failed submitted-intent persistence keeps the editable continuation and resume intact',async()=>{
 const storage=continuationStorage();let mutations=0;
 const r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,search:'?resume='+CONTINUATION_ID,services:{getStoreQuote:async input=>authoritativeQuote(input,{fee:30000}),createStoreCheckout:async()=>{mutations++;return order()}}});
 try{
  r.render('Checkout');await r.settle();const before=storage.get(CONTINUATION_KEY),set=storage.set.bind(storage);
  storage.set=(key,value)=>{if(key.startsWith('nfv_store_checkout_intent_v1:'))throw Error('storage blocked');return set(key,value)};
  await confirm(r).props.onClick();assert.equal(mutations,0);assert.equal(storage.get(CONTINUATION_KEY),before);
  assert.equal(new URL(r.href,'https://site.test').searchParams.get('resume'),CONTINUATION_ID);
 }finally{r.dispose()}
});

test('member Continue with a confirmed missing address opens the shared dialog without quote or order IO',async()=>{
 const quotes=[],orders=[],navigations=[];
 const r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),onNavigate:href=>navigations.push(href),services:{getStoreQuote:async input=>{quotes.push(input);throw Error('must not quote')},createStoreCheckout:async input=>{orders.push(input);throw Error('must not submit')}}});
 r.context.data.shippingAddress=null;r.context.data.profile={name:'Core member',phone:guest.phone,email:null};
 try{
  r.render('Checkout');await r.settle();assert.equal(confirm(r).props.disabled,false);
  assert.equal(nodes(r.tree).some(node=>node.type==='ShippingAddressRequiredDialog'),false);
  confirm(r).props.onClick();r.render();r.flush();const dialog=nodes(r.tree).find(node=>node.type==='ShippingAddressRequiredDialog');assert.ok(dialog);
  assert.equal(quotes.length,0);assert.equal(orders.length,0);assert.equal(navigations.length,0);
  dialog.props.onClose();await r.settle();assert.equal(nodes(r.tree).some(node=>node.type==='ShippingAddressRequiredDialog'),false);
  confirm(r).props.onClick();r.render();r.flush();nodes(r.tree).find(node=>node.type==='ShippingAddressRequiredDialog').props.onEditAddress();
  assert.match(navigations[0],/^\/account\/vi\?tab=address&checkout=/);assert.equal(quotes.length,0);assert.equal(orders.length,0);
 }finally{r.dispose()}
});
test('loading or failed member address cannot open the shared prerequisite dialog',async()=>{
 for(const state of ['loading','error']){
  const r=voucherCheckout();r.context.data.shippingAddress=null;r.context.data.profile={name:'Core member',phone:guest.phone,email:null};r.context.ui.accountFetchState.address=state;
  try{
   r.render('Checkout');await r.settle();const action=confirm(r);if(action){assert.equal(action.props.disabled,true);await action.props.onClick();r.render()}
   assert.equal(nodes(r.tree).some(node=>node.type==='ShippingAddressRequiredDialog'),false);
  }finally{r.dispose()}
 }
});
test('confirmed address prerequisite cannot bypass invalid cart',async()=>{
 const r=voucherCheckout();r.context.data.shippingAddress=null;r.context.data.profile={name:'Core member',phone:guest.phone,email:null};
 r.context.ui.cartProductState[PRODUCT_ID]='unavailable';
 try{
  r.render('Checkout');await r.settle();assert.equal(confirm(r).props.disabled,true);await confirm(r).props.onClick();r.render();
  assert.equal(nodes(r.tree).some(node=>node.type==='ShippingAddressRequiredDialog'),false);
 }finally{r.dispose()}
});
test('missing User contact without ShippingAddress retains the Core correction path',async()=>{
 const navigations=[],r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),onNavigate:href=>navigations.push(href)});
 r.context.data.shippingAddress=null;r.context.data.profile={name:'Core member',phone:'',email:null};
 try{
  r.render('Checkout');await r.settle();assert.equal(confirm(r).props.disabled,true);
  const correction=nodes(r.tree).find(node=>node.type==='DataState'&&/Số điện thoại|điện thoại/.test(node.props.title??''));assert.ok(correction);
  correction.props.action.onClick();assert.equal(nodes(r.tree).some(node=>node.type==='ShippingAddressRequiredDialog'),false);
  assert.match(navigations[0],/^\/api\/auth\/account\?/);
 }finally{r.dispose()}
});

const explicitMissingAddress=r=>nodes(r.tree).find(node=>node.type==='DataState'&&/bổ sung địa chỉ giao hàng/.test(node.props.title??''));
for(const problem of ['unavailable','revalidation','quote-loading','quote-error']){
 test(`C01 explicit address correction remains usable with unrelated ${problem}`,async()=>{
  const quota=deferred(),navigations=[],quotes=[],orders=[];let quotaReads=0;
  const r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),onNavigate:href=>navigations.push(href),services:{getStoreQuota:async()=>++quotaReads===1?{active:false,products:[]}:problem==='quote-error'?Promise.reject(Error('offline')):quota.promise,getStoreQuote:async input=>{quotes.push(input);throw Error('no checkout quote')},createStoreCheckout:async input=>{orders.push(input);throw Error('no order')}}});
  r.context.data.shippingAddress=null;
  try{
   r.render('Checkout');await r.settle();
   if(problem==='unavailable')r.context.ui.cartProductState[PRODUCT_ID]='unavailable';
   if(problem==='revalidation')r.context.ui.cartProductNotice[PRODUCT_ID]='price_changed';
   if(problem.startsWith('quote'))r.auth.session={...r.auth.session};
   r.render();await r.settle();
   const explicit=nodes(r.tree).find(node=>node.type==='DataState'&&/bổ sung địa chỉ giao hàng|Add a delivery address/.test(node.props.title??''));
   assert.ok(explicit);assert.equal(typeof explicit.props.action?.onClick,'function');
   assert.equal(confirm(r).props.disabled,true);explicit.props.action.onClick();r.render();
   const dialog=nodes(r.tree).find(node=>node.type==='ShippingAddressRequiredDialog');assert.ok(dialog);
   assert.equal(quotes.length,0);assert.equal(orders.length,0);assert.equal(navigations.length,0);
   r.context.ui.cartProductState[PRODUCT_ID]='unavailable';r.render();await r.settle();
   assert.ok(nodes(r.tree).some(node=>node.type==='ShippingAddressRequiredDialog'),'cart changes must not close an explicit dialog');
   nodes(r.tree).find(node=>node.type==='ShippingAddressRequiredDialog').props.onEditAddress();
   assert.match(navigations[0],/^\/account\/(vi|en)\?tab=address&checkout=/);
   assert.equal(quotes.length,0);assert.equal(orders.length,0);
  }finally{quota.resolve({active:false,products:[]});r.dispose()}
 });
}
test('C01 unavailable cart cannot submit but explicit address action uses owner continuation and returns safely',async()=>{
 const storage=new Map(),navigations=[],r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,onNavigate:href=>navigations.push(href)});
 r.context.data.shippingAddress=null;r.context.ui.cartProductState[PRODUCT_ID]='unavailable';
 try{
  r.render('Checkout');await r.settle();assert.equal(confirm(r).props.disabled,true);
  await confirm(r).props.onClick();assert.equal(navigations.length,0);
  explicitMissingAddress(r).props.action.onClick();r.render();r.flush();nodes(r.tree).find(node=>node.type==='ShippingAddressRequiredDialog').props.onEditAddress();
  const saved=JSON.parse(storage.get(CONTINUATION_KEY));assert.equal(saved.owner,CONTINUATION_OWNER);assert.equal(saved.draft.kind,'store');assert.equal(saved.returnTo,'/store/checkout/vi');
  assert.equal(new URL(navigations[0],'https://site.test').searchParams.get('checkout'),saved.id);
  assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,1);
 }finally{r.dispose()}
});
test('C01 explicit address action and dialog retire on owner change without submitting or navigating',async()=>{
 const navigations=[],r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),onNavigate:href=>navigations.push(href)});
 r.context.data.shippingAddress=null;
 try{
  r.render('Checkout');await r.settle();const captured=explicitMissingAddress(r).props.action.onClick;captured();r.render();
  const dialog=nodes(r.tree).find(node=>node.type==='ShippingAddressRequiredDialog');assert.ok(dialog);
  r.auth.session={subject:CONTINUATION_OTHER};r.context.accountSessionKey=CONTINUATION_OTHER;r.render();r.flush();
  captured();dialog.props.onEditAddress();r.render();
  assert.equal(navigations.length,0);assert.equal(nodes(r.tree).some(node=>node.type==='ShippingAddressRequiredDialog'),false);
 }finally{r.dispose()}
});
test('C01 unresolved submitted order keeps priority over explicit address correction',async()=>{
 const late=deferred(),r=voucherCheckout({services:{createStoreCheckout:()=>late.promise}});
 try{
  r.render('Checkout');await r.settle();const submission=confirm(r).props.onClick();r.render();r.flush();
  r.context.data.shippingAddress=null;late.reject(Error('lost order response'));await submission;await r.settle();
  assert.equal(explicitMissingAddress(r),undefined);assert.equal(nodes(r.tree).some(node=>node.type==='ShippingAddressRequiredDialog'),false);
  assert.match(text(r.tree),/Kiểm tra đơn đã gửi/);
 }finally{late.reject(Error('lost order response'));r.dispose()}
});

test('Store retires an address prompt and its captured edit when address readiness changes',async()=>{
 const storage=new Map(),navigations=[],quotes=[],orders=[],r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,onNavigate:href=>navigations.push(href),services:{getStoreQuote:async input=>{quotes.push(input);return authoritativeQuote(input,{fee:30000})},createStoreCheckout:async input=>{orders.push(input);return order()}}});
 const dialog=()=>storeAddressPrompt(r);
 const address=r.context.data.shippingAddress;
 r.context.data.shippingAddress=null;
 try{
  r.render('Checkout');await r.settle();
  for(const next of ['loading','error','valid','missing version','missing Core contact']){
   confirm(r).props.onClick();r.render();r.flush();assert.ok(dialog());
   const edit=dialog().props.onEditAddress;
   if(next==='valid')r.context.data.shippingAddress=address;
   else if(next==='missing version')r.context.data.shippingAddress={...address,isSupported:false,shippingAddressVersion:undefined};
   else if(next==='missing Core contact')r.context.data.profile.phone='';
   else r.context.ui.accountFetchState.address=next;
   await r.settle();assert.equal(dialog(),undefined);edit();
   assert.equal(navigations.length,0);assert.equal(storage.has(CONTINUATION_KEY),false);
   r.context.data.shippingAddress=null;r.context.data.profile.phone=guest.phone;
   r.context.ui.accountFetchState.address='ready';await r.settle();
   assert.equal(dialog(),undefined);edit();assert.equal(navigations.length,0);
  }
  r.context.data.shippingAddress=address;await r.settle();
  addressEdit(r).props.onClick();assert.equal(navigations.length,1);
  const saved=JSON.parse(storage.get(CONTINUATION_KEY));
  assert.equal(saved.owner,CONTINUATION_OWNER);assert.equal(saved.returnTo,'/store/checkout/vi');
  assert.equal(navigations[0],`/account/vi?tab=address&checkout=${saved.id}`);
  assert.equal(quotes.length,0);assert.equal(orders.length,0);
 }finally{r.dispose()}
});

const storeAddressPrompt=r=>nodes(r.tree).find(node=>node.type==='ShippingAddressRequiredDialog');

test('Store cancel retires only its own address prompt and the next edit uses the latest owner draft',async()=>{
 const storage=new Map(),navigations=[],r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,onNavigate:href=>navigations.push(href)});
 r.context.data.shippingAddress=null;
 try{
  r.render('Checkout');await r.settle();
  const trigger=new r.HTMLElement();r.document.activeElement=trigger;
  confirm(r).props.onClick();r.render();r.flush();
  const first=storeAddressPrompt(r).props;assert.equal(first.returnRef.current,trigger);
  first.onClose();first.onEditAddress();assert.equal(storage.has(CONTINUATION_KEY),false);
  await r.settle();assert.equal(storeAddressPrompt(r),undefined);
  explicitMissingAddress(r).props.action.onClick();r.render();r.flush();
  const second=storeAddressPrompt(r).props;
  first.onClose();first.onEditAddress();await r.settle();
  assert.ok(storeAddressPrompt(r));assert.equal(navigations.length,0);
  voucherInput(r).props.onChange({target:{value:'LATEST'}});await r.settle();
  second.onEditAddress();second.onEditAddress();
  assert.equal(navigations.length,1);
  const saved=JSON.parse(storage.get(CONTINUATION_KEY));
  assert.equal(saved.owner,CONTINUATION_OWNER);assert.equal(saved.draft.voucher,'LATEST');
  assert.equal(navigations[0],`/account/vi?tab=address&checkout=${saved.id}`);
 }finally{r.dispose()}
});

test('Store address prompt returns to visible retry when its continuation cannot be saved',async()=>{
 const storage=new Map(),navigations=[],r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,onNavigate:href=>navigations.push(href)});
 r.context.data.shippingAddress=null;
 try{
  r.render('Checkout');await r.settle();
  const set=storage.set.bind(storage);
  storage.set=(key,value)=>{if(key===CONTINUATION_KEY)throw Error('blocked continuation');return set(key,value);};
  explicitMissingAddress(r).props.action.onClick();r.render();r.flush();
  const edit=storeAddressPrompt(r).props.onEditAddress;edit();await r.settle();
  assert.equal(storeAddressPrompt(r),undefined);assert.match(text(r.tree),/Không thể giữ các lựa chọn/);
  assert.equal(navigations.length,0);assert.equal(storage.has(CONTINUATION_KEY),false);
  storage.set=set;
  explicitMissingAddress(r).props.action.onClick();r.render();r.flush();
  edit();assert.equal(navigations.length,0);
  storeAddressPrompt(r).props.onEditAddress();assert.equal(navigations.length,1);
  assert.equal(JSON.parse(storage.get(CONTINUATION_KEY)).owner,CONTINUATION_OWNER);
 }finally{r.dispose()}
});

for(const event of ['same-owner refresh','binding change','retired cookie','pagehide','pageshow','popstate','new route'])test(`Store address prompt rejects captured edits after ${event}`,async()=>{
 const storage=new Map(),navigations=[],auth=continuationAuth(CONTINUATION_OWNER);
 auth.session.binding=CONTINUATION_OWNER;
 const r=voucherCheckout({auth,storage,onNavigate:href=>navigations.push(href)});
 r.context.data.shippingAddress=null;
 try{
  const session=r.sessionContext;
  assert.equal(session.verifyPageSession(auth.session.binding,session.browserSessionEpoch()),true);
  r.render('Checkout');await r.settle();explicitMissingAddress(r).props.action.onClick();r.render();r.flush();
  const edit=storeAddressPrompt(r).props.onEditAddress;
  if(event==='pagehide'||event==='popstate')r.dispatch(event,{});
  else if(event==='pageshow')r.pageShow();
  else if(event==='binding change'){auth.session={...auth.session,binding:CONTINUATION_OTHER};r.render();r.flush();}
  else if(event==='retired cookie')r.document.cookie=`nfv_public_context_revoked_${auth.session.binding}=1`;
  else if(event==='new route')r.setHref('/store/checkout/vi?source=buy-again');
  else{auth.status='checking';r.render();r.flush();}
  edit();assert.equal(navigations.length,0);assert.equal(storage.has(CONTINUATION_KEY),false);
  if(event==='same-owner refresh')auth.status='authenticated';
  if(event==='retired cookie')auth.status='expired';
  await r.settle();assert.equal(storeAddressPrompt(r),undefined);
  edit();assert.equal(navigations.length,0);
 }finally{r.dispose()}
});

test('Store prompt gives newly saved order evidence priority before writing an address continuation',async()=>{
 const storage=new Map(),navigations=[],quotes=[],orders=[],r=voucherCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,onNavigate:href=>navigations.push(href),services:{getStoreQuote:async input=>{quotes.push(input);return authoritativeQuote(input,{fee:30000})},createStoreCheckout:async input=>{orders.push(input);return order()}}});
 r.context.data.shippingAddress=null;
 const pendingKey='nfv_store_checkout_intent_v1:'+CONTINUATION_OWNER;
 const pending=JSON.stringify({owner:CONTINUATION_OWNER,payload:{delivery_date:DELIVERY_DATE,locale:'vi',idempotency_key:CONTINUATION_ID,lines:[{product_id:PRODUCT_ID,quantity:1,use_quota:false,expected_unit_price_vnd:40000,expected_available_quantity:10,expected_quota_quantity:0}],expected_shipping_fee_vnd:30000,expected_total_vnd:70000,shipping_address_updated_at:'2026-11-01T00:00:00Z',shipping_address_version:ADDRESS_VERSION}});
 try{
  r.render('Checkout');await r.settle();explicitMissingAddress(r).props.action.onClick();r.render();r.flush();
  const edit=storeAddressPrompt(r).props.onEditAddress;storage.set(pendingKey,pending);
  edit();edit();await r.settle();
  assert.equal(navigations.length,0);assert.equal(storage.has(CONTINUATION_KEY),false);
  assert.equal(storage.get(pendingKey),pending);assert.equal(storeAddressPrompt(r),undefined);
  assert.match(text(r.tree),/Kiểm tra đơn đã gửi/);assert.equal(quotes.length,0);assert.equal(orders.length,0);
 }finally{r.dispose()}
});

test('new Store guest checkout blocks contact-only numbers and sends the approved domestic mobile canonically',async()=>{
 const sent=[],quotes=[],r=checkout({services:{getStoreQuote:async input=>{quotes.push(input);return authoritativeQuote(input,{fee:30000})},createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done'}});
 const fields=()=>nodes(r.tree).find(node=>node.type==='GuestBuyerFields').props;
 try{
  r.render('Checkout');await r.settle();
  for(const phone of ['02412345678','0612345678','090123456','09012345678']){
   fields().onChange({...fields().value,phone,phoneEntry:'ready'});await r.settle();
   assert.equal(confirm(r).props.disabled,true);await confirm(r).props.onClick();
   assert.equal(quotes.length,0);assert.equal(sent.length,0);
  }
  fields().onChange({...fields().value,phone:'0312345678',phoneEntry:'ready'});await r.settle();
  assert.equal(confirm(r).props.disabled,false);await confirm(r).props.onClick();
  const expected={recipient_name:guest.name,phone_number:'+84312345678',province_code:guest.provinceCode,ward_code:guest.wardCode,address:guest.address};
  assert.equal(quotes.length,1);assert.equal(sent.length,1);
  assert.deepEqual(JSON.parse(JSON.stringify(quotes[0].guest)),expected);
  assert.deepEqual(JSON.parse(JSON.stringify(sent[0].guest)),expected);
 }finally{r.dispose()}
});

test('Store guest draft reload blocks unfinished IME entry and lets a new valid entry replace it',async()=>{
 const storage=new Map([['nfv_store_checkout_guest_v1',JSON.stringify({...guest,phoneInput:'local',phoneEntry:'composing'})]]);
 const sent=[],r=checkout({storage,services:{createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done'}});
 const fields=()=>nodes(r.tree).find(node=>node.type==='GuestBuyerFields').props;
 try{
  r.render('Checkout');await r.settle();assert.equal(fields().value.phoneEntry,'rejected');assert.equal(confirm(r).props.disabled,true);
  await confirm(r).props.onClick();assert.equal(sent.length,0);
  fields().onChange({...fields().value,phone:'0912345678',phoneEntry:'ready'});await r.settle();
  assert.equal(confirm(r).props.disabled,false);await confirm(r).props.onClick();assert.equal(sent.length,1);
  assert.equal(sent[0].guest.phone_number,'+84912345678');
 }finally{r.dispose()}
});

const weightedFish={
 ...product,id:OTHER_PRODUCT_ID,slug:"ca",name:"Cá",sale_mode:"weight",min_order_quantity:100,
 price_basis_quantity:1000,retail_price_vnd:180500,available_quantity:2000,max_order_quantity:2000,
};

test("mixed checkout sends 535 grams, rounds once and replays the same v2 request after failure",async()=>{
 const storage=new Map(),attempts=[];
 const addMixed=r=>{
  r.context.data.storeProducts[PRODUCT_ID]={...product,retail_price_vnd:25000};
  r.context.data.storeProducts[OTHER_PRODUCT_ID]=weightedFish;
  r.context.ui.cart={[PRODUCT_ID]:unitCartLine(2),[OTHER_PRODUCT_ID]:{saleMode:"weight",quantity:535,saleConfigurationFingerprint:SALE_FINGERPRINT}};
  r.context.ui.cartProductState[OTHER_PRODUCT_ID]="ready";
 };
 const first=checkout({storage,services:{createStoreCheckout:async(body,version)=>{
  attempts.push({body,version});throw new ApiError("network_error",0);
 }}});
 addMixed(first);first.render("Checkout");await first.settle();
 const fishRow=nodes(first.tree).find(node=>node.type==="StoreProductRow"&&node.props.name==="Cá");
 assert.match(fishRow.props.meta,/0,535 kg × 180500\/kg/);
 assert.equal(fishRow.props.amount,"96568");
 await confirm(first).props.onClick();
 assert.equal(attempts.length,1);
 assert.equal(attempts[0].version,2);
 assert.equal(attempts[0].body.expected_total_vnd,176568);
 assert.deepEqual(JSON.parse(JSON.stringify(attempts[0].body.lines.map(line=>[line.sale_mode,line.quantity,line.use_quota]))),
  [["unit",2,false],["weight",535,false]]);
 first.dispose();
 const next=checkout({storage,services:{getStoreQuote:async()=>assert.fail("replay must not requote"),createStoreCheckout:async(body,version)=>{
  attempts.push({body,version});return order();
 },storeOrderHref:()=>"/done"}});
 addMixed(next);next.render("Checkout");await next.settle();await confirm(next).props.onClick();
 assert.equal(attempts.length,2);
 assert.equal(JSON.stringify(attempts[0]),JSON.stringify(attempts[1]));
 next.dispose();
});

test("changed stock keeps 2 kg in the draft and blocks new checkout at a 1.5 kg maximum",async()=>{
 const writes=[];
 const r=checkout({
  fetcher:async()=>detailResponse({...weightedFish,available_quantity:1500,max_order_quantity:1500}),
  services:{
   getStoreQuote:async input=>{
    const [line]=input.lines;
    if(line.quantity===2000)throw new ApiError("store_stock_changed",409,{product_id:OTHER_PRODUCT_ID,available_quantity:1500});
    assert.equal(line.quantity,1500);
    return {...authoritativeQuote(input,{fee:30000}),subtotalVnd:270750,eligibleSubtotalVnd:270750,totalVnd:300750,
     lines:[{...line,price_basis_quantity:1000,expected_unit_price_vnd:180500,expected_available_quantity:1500,expected_quota_quantity:0}]};
   },
   createStoreCheckout:async body=>{writes.push(body);return order();},storeOrderHref:()=>"/done",
  },
 });
 r.context.data.storeProducts={[OTHER_PRODUCT_ID]:weightedFish};
 r.context.ui.cart={[OTHER_PRODUCT_ID]:{saleMode:"weight",quantity:2000,saleConfigurationFingerprint:SALE_FINGERPRINT}};
 r.context.ui.cartProductState={[OTHER_PRODUCT_ID]:"ready"};
 r.render("Checkout");await r.settle();await confirm(r).props.onClick();await r.settle();
 assert.equal(writes.length,0);
 assert.equal(r.context.ui.cart[OTHER_PRODUCT_ID].quantity,2000);
 assert.match(text(r.tree),/Bạn chọn 2 kg\. Hiện có thể đặt tối đa 1,5 kg/);
 assert.equal(confirm(r).props.disabled,true);
 r.context.setCartWeight=(id,quantity)=>{r.context.ui.cart[id]={...r.context.ui.cart[id],saleMode:"weight",quantity};};
 r.context.patch({cartOpen:true});
 nodes(r.render("CartDrawer")).find(node=>node.type==="StoreWeightInput").props.onChange("1,5");
 r.context.patch({cartOpen:false});
 r.render("Checkout");await r.settle();
 const accept=nodes(r.tree).find(node=>node.type==="Button"&&text(node).includes("Xác nhận thông tin mới"));
 assert.equal(accept.props.disabled,false);
 accept.props.onClick();r.render();await r.settle();
 await confirm(r).props.onClick();
 assert.equal(writes.length,1);
 assert.equal(writes[0].lines[0].quantity,1500);
 assert.equal(writes[0].expected_total_vnd,300750);
 r.dispose();
});

test("pausing weight sales while applying a voucher shows the checkout error outside the voucher field",async()=>{
 const r=voucherCheckout({services:{getStoreQuote:async()=>{throw new ApiError("commerce_weight_disabled",409)}}});
 r.context.data.storeProducts[OTHER_PRODUCT_ID]=weightedFish;
 r.context.ui.cart={[OTHER_PRODUCT_ID]:{saleMode:"weight",quantity:535,saleConfigurationFingerprint:SALE_FINGERPRINT}};
 r.context.ui.cartProductState={[OTHER_PRODUCT_ID]:"ready"};
 r.render("Checkout");await r.settle();await applyCode(r);await r.settle();
 const children=nodes(r.tree);
 assert.ok(children.some(node=>node.type==="DataState"&&node.props.title==="Cửa hàng tạm ngừng nhận đơn bán theo cân."));
 assert.equal(voucherInput(r).props["aria-invalid"],false);
 assert.equal(confirm(r).props.disabled,true);
 r.dispose();
});

test("cart keeps an invalid weight edit uncommitted and lets the buyer correct it in place",()=>{
 const r=checkout();
 r.context.data.storeProducts={[OTHER_PRODUCT_ID]:weightedFish};
 r.context.ui.cartOpen=true;
 r.context.ui.cart={[OTHER_PRODUCT_ID]:{saleMode:"weight",quantity:535,saleConfigurationFingerprint:SALE_FINGERPRINT}};
 r.context.ui.cartProductState={[OTHER_PRODUCT_ID]:"ready"};
 let proceeded=0;
 r.context.setCartWeight=(id,quantity)=>{r.context.ui.cart[id]={...r.context.ui.cart[id],saleMode:"weight",quantity};};
 r.context.beginCheckout=()=>proceeded++;
 const render=()=>nodes(r.render("CartDrawer"));
 const input=tree=>tree.find(node=>node.type==="StoreWeightInput");
 const button=tree=>tree.find(node=>node.type==="Button"&&node.props["aria-label"]==="Tiến hành đặt hàng");
 let tree=render();
 assert.equal(input(tree).props.value,"0,535");
 assert.equal(button(tree).props.disabled,false);
 input(tree).props.onChange("0,05");tree=render();
 assert.equal(input(tree).props.value,"0,05");
 assert.equal(input(tree).props.invalid,true);
 assert.equal(input(tree).props.error,undefined);
 assert.ok(!tree.some(node=>node.type==="Button"&&text(node).includes("Bỏ thay đổi khối lượng")));
 assert.equal(button(tree).props.disabled,true);
 assert.equal(r.context.ui.cart[OTHER_PRODUCT_ID].quantity,535);
 assert.equal(proceeded,0);
 for(const invalid of ["0,5359","2,001"]){
  input(tree).props.onChange(invalid);tree=render();
  assert.equal(input(tree).props.value,invalid);
  assert.equal(input(tree).props.invalid,true);
  assert.equal(button(tree).props.disabled,true);
  assert.equal(r.context.ui.cart[OTHER_PRODUCT_ID].quantity,535);
 }
 assert.ok(tree.some(node=>node.props.role==="status"&&text(node).includes("2,001 kg")));
 input(tree).props.onChange("1,25");tree=render();
 assert.equal(input(tree).props.invalid,false);
 assert.equal(r.context.ui.cart[OTHER_PRODUCT_ID].quantity,1250);
 assert.equal(button(tree).props.disabled,false);
});

test("closing the cart with an invalid weight edit cannot submit the old quantity from checkout",async()=>{
 let quotes=0;
 const r=checkout({services:{getStoreQuote:async()=>{quotes++;throw Error("must validate draft first");}}});
 r.context.data.storeProducts={[OTHER_PRODUCT_ID]:weightedFish};
 r.context.ui.cart={[OTHER_PRODUCT_ID]:{saleMode:"weight",quantity:535,saleConfigurationFingerprint:SALE_FINGERPRINT}};
 r.context.ui.cartProductState={[OTHER_PRODUCT_ID]:"ready"};
 r.context.ui.cartOpen=true;
 const drawer=nodes(r.render("CartDrawer"));
 drawer.find(node=>node.type==="StoreWeightInput").props.onChange("0,5359");
 r.context.patch({cartOpen:false});
 r.render("Checkout");await r.settle();
 assert.equal(confirm(r).props.disabled,true);
 const row=nodes(r.tree).find(node=>node.type==="StoreProductRow");
 assert.equal(row.props.amount,"—");
 assert.doesNotMatch(row.props.meta,/0,535/);
 const edit=nodes(row).find(node=>node.type==="DataState"&&node.props.action?.label==="Giỏ đi chợ");
 assert.ok(edit);
 edit.props.action.onClick();
 assert.equal(r.context.ui.cartOpen,true);
 await confirm(r).props.onClick();
 assert.equal(quotes,0);
 r.context.ui.cartWeightDrafts={};
 r.render();await r.settle();
 assert.equal(confirm(r).props.disabled,false);
 r.dispose();
});

test("switching languages translates the decimal separator of a pending cart edit",()=>{
 const r=checkout();
 Object.assign(r.context.ui,{locale:"en",cartOpen:true,cart:{[OTHER_PRODUCT_ID]:{saleMode:"weight",quantity:535,saleConfigurationFingerprint:SALE_FINGERPRINT}},
  cartProductState:{[OTHER_PRODUCT_ID]:"ready"},cartWeightDrafts:{[OTHER_PRODUCT_ID]:{value:"0,05",locale:"vi"}}});
 r.context.data.storeProducts={[OTHER_PRODUCT_ID]:weightedFish};
 r.context.setCartWeight=(id,quantity)=>{r.context.ui.cart[id]={...r.context.ui.cart[id],saleMode:"weight",quantity};};
 const input=()=>nodes(r.render("CartDrawer")).find(node=>node.type==="StoreWeightInput");
 assert.equal(input().props.value,"0.05");
 assert.equal(input().props.invalid,true);
 input().props.onChange("0.5");
 assert.equal(input().props.invalid,false);
 assert.equal(r.context.ui.cart[OTHER_PRODUCT_ID].quantity,500);
 r.dispose();
});

test("cart loading reserves the wrapped stock warning from the verified snapshot",()=>{
 const r=checkout();
 Object.assign(r.context.ui,{cartOpen:true,cart:{[OTHER_PRODUCT_ID]:{saleMode:"weight",quantity:2000,saleConfigurationFingerprint:SALE_FINGERPRINT}},cartProductState:{[OTHER_PRODUCT_ID]:"ready"}});
 r.context.data.storeProducts={[OTHER_PRODUCT_ID]:weightedFish};
 r.context.storeAvailability={[OTHER_PRODUCT_ID]:1500};
 const warning="Bạn chọn 2 kg. Hiện có thể đặt tối đa 1,5 kg.";
 const spans=()=>nodes(r.render("CartDrawer")).filter(node=>node.type==="span");
 assert.ok(spans().some(span=>span.props.role==="status"&&text(span)===warning));
 r.context.ui.cartProductState[OTHER_PRODUCT_ID]="loading";
 const loading=spans();
 assert.ok(loading.some(span=>span.props.role==="status"&&text(span)==="Đang làm mới sản phẩm…"));
 assert.ok(loading.some(span=>span.props.className==="cart-availability-space"&&span.props["aria-hidden"]&&text(span)===warning));
 r.dispose();
});

test("cart and checkout allow a safe cash subtotal when CSA covers the amount above the safe integer limit",async()=>{
 const writes=[];
 const r=voucherCheckout({services:{getStoreQuota:async()=>({active:true,products:[{productId:QUOTA_GROUP_ID,availableUnits:2}]}),
  createStoreCheckout:async body=>{writes.push(body);return order();},storeOrderHref:()=>"/done"}});
 const products=[{...product,retail_price_vnd:999999999,csa_quota_group:{id:QUOTA_GROUP_ID,name:"Rau",cost:1}}];
 const quantities={[PRODUCT_ID]:unitCartLine(1)};
 for(const [index,grams] of [2147483647,2147483647,2147483647,2147483647,417264412].entries()){
  const id=`22222222-2222-4222-8222-${String(index+1).padStart(12,"0")}`;
  products.push({...weightedFish,id,available_quantity:grams,max_order_quantity:grams,retail_price_vnd:1_000_000_000});
  quantities[id]={saleMode:"weight",quantity:grams,saleConfigurationFingerprint:SALE_FINGERPRINT};
 }
 r.context.data.storeProducts=Object.fromEntries(products.map(item=>[item.id,item]));
 Object.assign(r.context.ui,{cartOpen:true,cart:quantities,cartProductState:Object.fromEntries(products.map(item=>[item.id,"ready"]))});
 const cart=nodes(r.render("CartDrawer"));
 assert.equal(cart.find(node=>node.type==="Button"&&node.props["aria-label"]==="Tiến hành đặt hàng").props.disabled,false);
 assert.equal(cart.find(node=>node.type==="MoneyLine"&&node.props.label==="Tiền hàng").props.value,"9007199999999999");
 r.context.ui.cartOpen=false;
 r.render("Checkout");await r.settle();
 assert.equal(checkoutTotal(r),"—");
 r.context.patch({applyCSA:{[PRODUCT_ID]:true}});
 r.render();await r.settle();
 assert.equal(confirm(r).props.disabled,false);
 await confirm(r).props.onClick();
 assert.equal(writes[0].expected_total_vnd,9007199000030000);
 r.dispose();
});

for(const limit of ["cash subtotal","payable total"])test(`Core can refresh an over-limit local ${limit} before checkout`,async()=>{
 const requests=[],writes=[];
 const serverSubtotal=limit==="cash subtotal"?9007199000000000:40000;
 const serverTotal=serverSubtotal+30000;
 const r=checkout({services:{
  getShippingQuote:async()=>({supported:true,shippingFeeVnd:limit==="cash subtotal"?30000:Number.MAX_SAFE_INTEGER}),
  getStoreQuote:async input=>{
   requests.push(input);
   const lines=input.lines.map(line=>{
    const current=r.context.data.storeProducts[line.product_id];
    return {...line,expected_unit_price_vnd:line.product_id===PRODUCT_ID&&limit==="cash subtotal"?40000:current.retail_price_vnd,
      expected_available_quantity:current.available_quantity,expected_quota_quantity:0,
      price_basis_quantity:line.sale_mode==="weight"?1000:1};
   });
   return {...authoritativeQuote(input,{fee:30000,subtotal:serverSubtotal}),lines};
  },
  createStoreCheckout:async body=>{writes.push(body);return order();},storeOrderHref:()=>"/done",
 }});
 if(limit==="cash subtotal"){
  const products=[{...product,retail_price_vnd:999999999}];
  const cart={[PRODUCT_ID]:unitCartLine(1)};
  for(const [index,grams] of [2147483647,2147483647,2147483647,2147483647,417264372].entries()){
   const id=`22222222-2222-4222-8222-${String(index+1).padStart(12,"0")}`;
   products.push({...weightedFish,id,available_quantity:grams,max_order_quantity:grams,retail_price_vnd:1_000_000_000});
   cart[id]={saleMode:"weight",quantity:grams,saleConfigurationFingerprint:SALE_FINGERPRINT};
  }
  r.context.data.storeProducts=Object.fromEntries(products.map(item=>[item.id,item]));
  Object.assign(r.context.ui,{cart,cartProductState:Object.fromEntries(products.map(item=>[item.id,"ready"]))});
 }
 try{
  r.render("Checkout");await r.settle();
  assert.equal(checkoutTotal(r),"—");
  assert.equal(confirm(r).props.disabled,false);
  await confirm(r).props.onClick();await r.settle();
  assert.equal(requests.length,1);
  assert.equal(writes.length,0);
  assert.equal(checkoutTotal(r),String(serverTotal));
  const accept=nodes(r.tree).find(node=>node.type==="Button"&&text(node).includes("Xác nhận thông tin mới"));
  assert.ok(accept);
  accept.props.onClick();r.render();await r.settle();
  await confirm(r).props.onClick();
  assert.equal(requests.length,2);
  assert.equal(writes.length,1);
  assert.equal(writes[0].expected_total_vnd,serverTotal);
 }finally{r.dispose()}
});

test("a new binding for the same buyer requires a fresh voucher application",async()=>{
 const auth={status:"authenticated",session:{subject:"A",binding:"original"}};
 let reads=0;
 const r=voucherCheckout({auth,services:{previewStoreVoucher:async()=>{reads++;return voucherResponse()}}});
 try{
  r.render("Checkout");await r.settle();await applyCode(r);
  assert.equal(checkoutTotal(r),"60000");
  auth.session={subject:"A",binding:"replacement"};
  r.render();await r.settle();
  assert.equal(checkoutTotal(r),"—");
  assert.equal(confirm(r).props.disabled,true);
  assert.equal(voucherInput(r).props.value,"SAVE");
  assert.equal(reads,1);
  await applyVoucher(r).props.onClick();await r.settle();
  assert.equal(reads,2);
  assert.equal(checkoutTotal(r),"60000");
 }finally{r.dispose()}
});

test("verifying the same binding preserves the displayed voucher",async()=>{
 const session={subject:"A",binding:"current"};
 const auth={status:"authenticated",session,lastConfirmedSubject:"A"};
 let reads=0;
 const r=voucherCheckout({auth,services:{previewStoreVoucher:async()=>{reads++;return voucherResponse()}}});
 try{
  r.render("Checkout");await r.settle();await applyCode(r);
  assert.equal(checkoutTotal(r),"60000");
  Object.assign(auth,{status:"checking",session:null});
  r.render();await r.settle();
  Object.assign(auth,{status:"authenticated",session:{...session}});
  r.render();await r.settle();
  assert.equal(checkoutTotal(r),"60000");
  assert.equal(confirm(r).props.disabled,false);
  assert.equal(reads,1);
 }finally{r.dispose()}
});

function configuredBuyAgainStorage(){return new Map([["nfv_store_buy_again_v1",JSON.stringify({owner:"A",orderId:SOURCE_ORDER,sessionId:SOURCE_SESSION,products:{[PRODUCT_ID]:unitCartLine(2)}})]]);}
for(const kind of ["sale_mode_changed","sale_configuration_changed"])test(`Buy Again retains BE ${kind} across failed refresh, reload, locale and BFCache`,async()=>{
 const storage=configuredBuyAgainStorage();let prepares=0,orders=0;
 const first=buyAgainCheckout({storage,services:{prepareBuyAgain:async()=>{if(++prepares>1)throw Error("offline");return [{productId:PRODUCT_ID,quantity:2,saleMode:"unit",name:"Rau",reason:null,product}]},createStoreCheckout:async()=>{orders++;throw new ApiError(409,{reason:kind,product_id:PRODUCT_ID})}}});
 first.render("Checkout");await first.settle();await confirm(first).props.onClick();await first.settle();
 assert.equal(JSON.parse(storage.get("nfv_store_buy_again_v1")).products[PRODUCT_ID].saleConfigurationReview.kind,kind);
 assert.equal(confirm(first).props.disabled,true);first.dispose();
 const restored=buyAgainCheckout({storage});restored.render("Checkout");await restored.settle();
 assert.equal(confirm(restored).props.disabled,true);
 restored.context.ui.locale="en";restored.render();await restored.settle();restored.pageShow();await restored.settle();
 const pending=JSON.parse(storage.get("nfv_store_buy_again_v1")).products[PRODUCT_ID];
 assert.equal(pending.saleConfigurationReview.kind,kind);
 assert.equal(restored.context.ui.cart[PRODUCT_ID].quantity,7);
 assert.equal(restored.context.ui.cart[PRODUCT_ID].saleConfigurationReview,undefined);
 assert.equal(orders,1);restored.dispose();
});

test("Buy Again requires the latest fingerprint after consecutive configuration changes and same-owner reauthentication",async()=>{
 const storage=configuredBuyAgainStorage();let live={...product,sale_configuration_fingerprint:NEXT_SALE_FINGERPRINT};
 const auth={status:"authenticated",session:{subject:"A",binding:"one"}};
 const r=buyAgainCheckout({storage,auth,services:{prepareBuyAgain:async()=>[{productId:PRODUCT_ID,quantity:2,saleMode:"unit",name:"Rau",reason:null,product:live}]}});
 r.render("Checkout");await r.settle();assert.equal(confirm(r).props.disabled,true);
 const oldAck=nodes(r.tree).find(n=>n.type==="Button"&&text(n).trim()==="Dùng thông tin mới");assert.ok(oldAck);
 live={...product,sale_configuration_fingerprint:"c".repeat(64)};
 auth.status="error";auth.lastConfirmedSubject="A";r.render();await r.settle();
 auth.status="authenticated";auth.session={subject:"A",binding:"two"};r.render();await r.settle();
 oldAck.props.onClick();r.render();await r.settle();assert.equal(confirm(r).props.disabled,true);
 nodes(r.tree).find(n=>n.type==="Button"&&text(n).trim()==="Dùng thông tin mới").props.onClick();r.render();await r.settle();
 assert.equal(JSON.parse(storage.get("nfv_store_buy_again_v1")).products[PRODUCT_ID].saleConfigurationFingerprint,"c".repeat(64));
 assert.equal(confirm(r).props.disabled,false);r.dispose();
});

for(const origin of ["quote","voucher","checkout"])for(const kind of ["sale_mode_changed","sale_configuration_changed"])test(`${origin} persists ${kind} before failed Product refresh`,async()=>{
 const storage=new Map();let fetches=0,orders=0;
 const auth=origin==="voucher"?{status:"authenticated",session:{subject:"A"}}:undefined;
 const context=auth?{accountSessionKey:"A",data:{storeProducts:{[PRODUCT_ID]:product},shippingAddress:{...guest,detail:guest.address,updatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION}},ui:{locale:"vi",cart:{[PRODUCT_ID]:unitCartLine(1)},applyCSA:{},cartProductState:{[PRODUCT_ID]:"ready"},cartProductNotice:{},accountFetchState:{address:"ready"}}}:undefined;
 const r=checkout({storage,auth,context,fetcher:async()=>{fetches++;throw Error("offline")},services:{
  getStoreQuote:async input=>{if(origin!=="checkout")throw new ApiError(409,{reason:kind,product_id:PRODUCT_ID});return authoritativeQuote(input,{fee:30000})},
  createStoreCheckout:async()=>{orders++;throw new ApiError(409,{reason:kind,product_id:PRODUCT_ID})},
 }});
 r.render("Checkout");await r.settle();
 if(origin==="voucher"){
  await applyCode(r);
 }else{await confirm(r).props.onClick();await r.settle();}
 const line=JSON.parse(storage.get("nfv-cart-v2"))[PRODUCT_ID];
 assert.equal(line.saleConfigurationReview.kind,kind);assert.equal(line.saleConfigurationReview.fingerprint,undefined);
 assert.equal(confirm(r).props.disabled,true);assert.ok(fetches>0);assert.equal(orders,origin==="checkout"?1:0);
 assert.equal(nodes(r.tree).find(n=>n.type==="Button"&&text(n).trim()==="Áp dụng").props.disabled,true);
 r.dispose();
});

test("Buy Again without an accepted baseline asks for acknowledgement instead of accepting fresh configuration",async()=>{
 const storage=new Map([["nfv_store_buy_again_v1",JSON.stringify({owner:"A",orderId:SOURCE_ORDER,sessionId:SOURCE_SESSION})]]);
 const r=buyAgainCheckout({storage});r.render("Checkout");await r.settle();
 assert.equal(confirm(r).props.disabled,true);assert.match(text(r.tree),/Cấu hình bán đã thay đổi/);r.dispose();
});

test("Share Detail renders a Store parent, coalesces focus/poll and uses the generic retired state",async()=>{
 let elapsed=0,reads=0,reports=0;
 const credential="b".repeat(64),next=deferred();
 const snapshot=order("A",{referenceCode:"CHECK-1",workflowVersion:2,csa:{round:{id:"round",name:"CSA round",deliveryDate:"2026-12-05"},selection:{state:"reselecting"}}});
 const auth={status:"checking"};
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{clock:{now:()=>elapsed},auth,services:{
  lookupSharedStoreOrder:token=>{assert.equal(token,credential);return ++reads===1?Promise.resolve(snapshot):next.promise},
  reportSharedStoreTransfer:()=>{reports++;throw Error("unexpected report")},
 }});
 try{
  const props={access:{mode:"share",entryId:1,token:credential,isCurrent:()=>true},locale:"en"};
  r.render("StoreOrderDetail",props);
  assert.ok(nodes(r.tree).some(node=>node.type==="DataState"&&node.props.kind==="loading"));
  assert.equal(nodes(r.tree).find(node=>node.type==="StorePageHeading")?.props.parent.href,"/store/en");
  await r.settle();
  assert.equal(reads,1);
  assert.match(text(r.tree),/Order CHECK-1|CSA round/);
  assert.doesNotMatch(JSON.stringify(r.tree),/account\/csa-rounds|Buy again|Sign in|Look up another order|b{64}/);
  auth.status="error";
  r.render("StoreOrderDetail",props);await r.settle();
  r.focus();await r.settle();
  assert.equal(reads,1);
  elapsed=30000;r.document.visibilityState="hidden";
  r.focus();r.fireInterval(30000);await r.settle();assert.equal(reads,1);
  r.document.visibilityState="visible";
  r.pageShow(false);await r.settle();assert.equal(reads,1);
  r.pageShow();r.focus();r.focus();r.fireInterval(30000);await r.settle();assert.equal(reads,2);
  next.reject(Object.assign(new ApiError("store_order_not_found",404),{source:"backend"}));await r.settle();
  assert.doesNotMatch(text(r.tree),/CHECK-1/);
  assert.match(text(r.tree),/Order unavailable This share link is invalid or no longer available/);
  assert.equal(nodes(r.tree).find(node=>node.type==="StorePageHeading")?.props.parent.href,"/store/en");
  elapsed=70000;r.focus();r.fireInterval(30000);await r.settle();
  assert.equal(reads,2);assert.equal(reports,0);
 }finally{r.dispose()}
});

test("Share retries transient failures and only retires on confirmed backend denial",async()=>{
 const snapshot=order("A",{referenceCode:"SHARED-1"});
 const outcomes=[new ApiError("not_found",404),new ApiError("invalid_origin",403),new ApiError("network_error",0),new ApiError("throttled",429),snapshot,Object.assign(new ApiError("permission_denied",403),{source:"backend"})];
 let elapsed=0,reads=0;
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{clock:{now:()=>elapsed},services:{
  lookupSharedStoreOrder:async()=>{reads++;const value=outcomes.shift();if(value instanceof Error)throw value;return value},
 }});
 try{
  r.render("StoreOrderDetail",{access:{mode:"share",entryId:1,token:"1".repeat(64),isCurrent:()=>true},locale:"en"});
  for(let i=0;i<4;i++){
   await r.settle();
   const feedback=nodes(r.tree).find(node=>node.type==="DataState");
   assert.equal(feedback.props.title,"Order could not be loaded");
   assert.equal(feedback.props.action.label,"Try again");
   assert.equal(reads,i+1);
   feedback.props.action.onClick();
  }
  await r.settle();assert.match(text(r.tree),/SHARED-1/);
  elapsed=29999;r.focus();await r.settle();assert.equal(reads,5);
  elapsed=30000;r.fireInterval(30000);await r.settle();assert.equal(reads,6);
  assert.match(text(r.tree),/Order unavailable/);
  assert.doesNotMatch(text(r.tree),/SHARED-1/);
 }finally{r.dispose()}
});

for(const version of [1,2])test(`Share workflow v${version} reports via the existing button and reconciles only on an explicit retry`,async()=>{
 let reads=0,reports=0;
 const token="c".repeat(64),first=deferred();
 const payable=order("A",{workflowVersion:version,status:"payment_pending",paymentStatus:"unconfirmed",approvedAt:"2026-11-01T00:00:00Z",totalVnd:40000,
  payment:{bankBin:"970436",bankName:"Bank",accountNumber:"123",accountName:"NFV",transferContent:"A",qrPayload:{acqId:"970436",accountNo:"123",accountName:"NFV",amount:40000,addInfo:"A"}},expiresAt:"2026-11-01T00:05:00Z"});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{clock:{now:()=>0},services:{
  lookupSharedStoreOrder:async received=>{assert.equal(received,token);reads++;return payable;},
  reportSharedStoreTransfer:received=>{assert.equal(received,token);return ++reports===1?first.promise:Promise.resolve({...payable,status:version===2?"payment_review":"pending_review",transferReportedAt:"2026-11-01T00:00:00Z",expiresAt:null})},
 }});
 const button=label=>nodes(r.tree).find(node=>node.type==="Button"&&node.props.children===label);
 try{
  r.render("StoreOrderDetail",{access:{mode:"share",entryId:1,token,isCurrent:()=>true},locale:"en"});await r.settle();
  assert.ok(nodes(r.tree).some(node=>node.type==="BankTransferPanel"));
  assert.equal(nodes(r.tree).filter(node=>node.type==="Button").length,1);
  const report=button(version===2?"Report bank transfer":"I have transferred");
  assert.equal(report.props.disabled,false);
  report.props.onClick();report.props.onClick();await r.settle();assert.equal(reports,1);
  first.reject(new ApiError("upstream_timeout",504));await r.settle();
  assert.match(text(r.tree),/The action result is unknown/);
  assert.equal(reports,1);assert.equal(reads,1);
  button("Try again").props.onClick();await r.settle();
  assert.equal(reports,2);assert.equal(reads,1);
  assert.match(text(r.tree),/You reported the transfer/);
  assert.equal(nodes(r.tree).some(node=>node.type==="BankTransferPanel"),false);
 }finally{r.dispose()}
});

for(const [status,refundStatus,hasPolling] of [["delivered",null,false],["cancelled","refunded",false],["cancelled","pending",true]]){
 test(`Share ${status} with refund ${refundStatus} preserves terminal polling and cleanup policy`,async()=>{
  const snapshot=order("A",{status,refundStatus,isHistorical:status==="delivered"});
  let now=0,reads=0;
  const r=runtime("src/screens/store/StoreOrderDetail.tsx",{clock:{now:()=>now},services:{lookupSharedStoreOrder:async()=>{reads++;return snapshot}}});
  try{
   r.render("StoreOrderDetail",{access:{mode:"share",entryId:1,token:"d".repeat(64),isCurrent:()=>true},locale:"vi"});
   await r.settle();assert.equal(reads,1);
   assert.ok(!nodes(r.tree).some(node=>node.type==="BankTransferPanel"||node.type==="Button"));
   now=30_000;r.fireInterval(30000);await r.settle();assert.equal(reads,hasPolling?2:1);
   r.dispose();now=60_000;r.fireInterval(30000);r.focus();r.pageShow();await tick();
   assert.equal(reads,hasPolling?2:1);
  }finally{r.dispose()}
 });
}

const sharePaymentFixture={bankBin:"970436",bankName:"Bank",accountNumber:"123",accountName:"NFV",transferContent:"A",qrPayload:{acqId:"970436",accountNo:"123",accountName:"NFV",amount:40000,addInfo:"A"}};

test("Share keeps address and clipboard ownership across A → B → A while resolutions are pending",async()=>{
 const a="a".repeat(64),b="b".repeat(64),reads=[],addresses=[],copies=[];
 const pendingAddress=()=>{const request=deferred();addresses.push(request);return request.promise};
 const snapshot=order("A",{status:"payment_pending",paymentStatus:"unconfirmed",totalVnd:40000,payment:sharePaymentFixture});
 let current=1;
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{context:{
  copyToClipboard:async(value,isCurrent)=>{copies.push({value,isCurrent});return true},
 },services:{
  lookupSharedStoreOrder:async token=>{reads.push(token);return token===a?snapshot:order("B")},
  resolveAdministrativeAddressNames:pendingAddress,
 }});
 const render=(token,entryId)=>r.render("StoreOrderDetail",{access:{mode:"share",token,entryId,isCurrent:()=>current===entryId},locale:"vi"});
 const heading=()=>nodes(r.tree).find(node=>node.type==="StorePageHeading");
 try{
  render(a,1);await r.settle();
  assert.equal(addresses.length,1);
  current=2;render(b,2);await r.settle();
  assert.equal(addresses.length,2);
  current=3;render(a,3);await r.settle();
  assert.equal(addresses.length,3);
  addresses[1].resolve({provinceName:"OBSOLETE-B",wardName:"OBSOLETE-B"});
  addresses[0].reject(Error("offline"));await r.settle();
  assert.doesNotMatch(text(r.tree),/OBSOLETE|Đơn hàng B/);
  assert.equal(heading().props.title,"Đơn hàng");
  addresses[2].resolve({provinceName:"CURRENT-PROVINCE",wardName:"CURRENT-WARD"});await r.settle();
  assert.match(text(r.tree),/CURRENT-WARD, CURRENT-PROVINCE/);
  assert.equal(heading().props.title,"Đơn hàng A");
  heading().props.titleAction.props.onClick();
  assert.equal(copies[0].value,"A");
  const bank=nodes(r.tree).find(node=>node.type==="BankTransferPanel");
  assert.equal(bank.props.isViewCurrent(),true);
  assert.equal(copies[0].isCurrent(),true);
  current=4;
  assert.equal(bank.props.isViewCurrent(),false);
  assert.equal(copies[0].isCurrent(),false);
  assert.deepEqual(reads,[a,b,a]);
 }finally{r.dispose()}
});

test("Share polling reconciles an overdue deadline after a report cooldown",async()=>{
 let now=0,reads=0,reports=0;
 const after=deferred();
 const snapshot=order("A",{workflowVersion:2,status:"payment_pending",paymentStatus:"unconfirmed",totalVnd:40000,payment:sharePaymentFixture,approvedAt:"2026-11-01T00:00:00Z",expiresAt:"2026-11-01T00:00:30Z"});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{clock:{now:()=>now},services:{
  lookupSharedStoreOrder:async()=>++reads===1?snapshot:after.promise,
  reportSharedStoreTransfer:async()=>{reports++;throw Object.assign(new ApiError("throttled",429),{retryAfterMs:20_000})},
 }});
 const report=()=>nodes(r.tree).find(node=>node.type==="Button"&&node.props.children==="Xác nhận đã chuyển khoản");
 try{
  r.render("StoreOrderDetail",{access:{mode:"share",token:"a".repeat(64),entryId:1,isCurrent:()=>true},locale:"vi"});await r.settle();
  now=29_000;assert.ok(report());report().props.onClick();await r.settle();
  assert.equal(reports,1);assert.equal(reads,1);
  now=30_000;r.fireDueTimers();r.fireInterval(30_000);await r.settle();
  assert.equal(reads,1);assert.equal(report(),undefined);
  now=60_000;r.fireInterval(30_000);r.focus();await r.settle();
  assert.equal(reads,2);
  assert.ok(nodes(r.tree).some(node=>node.type==="DataState"&&node.props.kind==="loading"));
  after.resolve({...snapshot,status:"cancelled"});await r.settle();
  now=90_000;r.fireInterval(30_000);await r.settle();
  assert.equal(reads,2);assert.equal(reports,1);
 }finally{r.dispose()}
});
