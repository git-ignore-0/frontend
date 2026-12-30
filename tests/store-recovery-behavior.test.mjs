import {loadStoreModule,loadStoreDependency,unitCartLine as legacyUnitCartLine,unitProductV2} from "./helpers/load-store-module.mjs";
import {orderLookupStub} from "./helpers/order-lookup-stub.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";

const require=createRequire(import.meta.url),ts=require("typescript");
const compile=path=>ts.transpileModule(readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const jsx={jsx:(type,props,key)=>({type,props,key}),jsxs:(type,props,key)=>({type,props,key})};
const nodes=t=>!t||typeof t!=="object"?[]:typeof t.type==="function"?nodes(t.type(t.props)):[t,...[t.props?.children,...SLOTS.map(slot=>t.props?.[slot])].flat(Infinity).flatMap(nodes)];
// Where the pages of an order and of the checkout put their parts besides `children`.
const SLOTS=["notice","delivery","main","status","side","action","actions"];
// These Foundation primitives are string stubs in this harness; include the
// visible props that their real renderers display alongside children.
const text=t=>nodes(t).flatMap(n=>[
 ...(n.type==="DataState"?[n.props.title,n.props.description]:n.type==="CheckoutIssue"?[n.props.message]:n.type==="PaymentOption"?[n.props.label]:n.type==="DeliveryDateSelector"?[n.props.error]:n.type==="CheckoutRecipient"?[n.props.contact,n.props.address]:n.type==="CheckoutPage"||n.type==="CheckoutLayout"||n.type==="CheckoutCard"?[n.props.title]:n.type==="ProductRow"?[n.props.name,n.props.quantityText]:n.type==="OrderHeading"||n.type==="OrderSection"?[n.props.title,n.props.badge?.label]:n.type==="OrderRows"?n.props.rows.flatMap(row=>[row.label,row.value]):[]),
 ...[n.props?.children].flat(Infinity),
]).filter(v=>typeof v==="string").join(" ");
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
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
const section=(tree,match)=>nodes(tree).find(n=>n.type==="OrderSection"&&match(n.props))?.props;
const statusTitle=tree=>section(tree,props=>props.tone)?.title;
const isCancelled=tree=>section(tree,props=>props.tone)?.tone==="cancelled";
const paymentValue=tree=>section(tree,props=>props.badge)?.badge.label;
const heading=tree=>nodes(tree).find(n=>n.type==="OrderHeading")?.props.title;
/** Presses "Hủy đơn" and confirms, as the customer does. */
const cancelOrder=async r=>{
 const button=nodes(r.tree).find(n=>n.type==="Button"&&text(n)==="Hủy đơn");
 assert.ok(!button.props.disabled);
 button.props.onClick();r.render();
 const dialog=nodes(r.tree).find(n=>n.type==="CancelOrderDialog");
 assert.equal(dialog.props.opened,true);
 dialog.props.onConfirm();await r.settle();
};
const order=(id="A",overrides={})=>({source:"customer",allowedActions:(overrides.status??"pending_review")==="pending_review"?["cancel"]:[],orderedSubtotalVnd:overrides.subtotalVnd??0,orderedTotalVnd:overrides.totalVnd??0,confirmedAt:null,preparedAt:null,shippingAt:null,paymentMethod:null,placedAt:overrides.createdAt??"2026-11-01T00:00:00Z",id,referenceCode:id,status:"pending_review",paymentStatus:"not_required",locale:"vi",lines:[],shippingAddress:{provinceCode:"66",wardCode:"1",recipientName:"Khách thử",phoneNumber:"0901234567",address:"12 Đường thử"},subtotalVnd:0,shippingFeeVnd:0,totalVnd:0,serverTime:"2026-11-01T00:00:00Z",createdAt:"2026-11-01T00:00:00Z",...overrides});

function runtime(path,{services={},context={},auth={status:"guest",session:null},storage=new Map(),onNavigate=()=>{},onReplace=onNavigate,search="",searchState={value:search},fetcher=async()=>{throw Error("offline")},clock=performance,resizeObserver}={}){
 let cursor=0,states=[],deps=[],effects=[],cleanups=[],tree;const timers=new Map(),listeners=new Map(),document={visibilityState:"visible",cookie:"",addEventListener:(name,fn)=>{if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name).add(fn)},removeEventListener:(name,fn)=>listeners.get(name)?.delete(fn)};let timerId=0;
 const HTMLElement=class HTMLElement{};
 const react={
  useState(initial){const i=cursor++;if(!(i in states))states[i]=typeof initial==="function"?initial():initial;return [states[i],v=>states[i]=typeof v==="function"?v(states[i]):v]},
  useSyncExternalStore(_subscribe,getSnapshot){return getSnapshot()},
  useRef(initial){const i=cursor++;return states[i]??={current:initial}},
  useMemo(fn,next){const i=cursor++,saved=states[i];if(!saved||next.some((v,j)=>v!==saved.deps[j]))states[i]={value:fn(),deps:next};return states[i].value},useCallback(fn,next){const i=cursor++;const saved=states[i];if(!saved||next.some((v,j)=>v!==saved.deps[j]))states[i]={fn,deps:next};return states[i].fn},
  useEffect(fn,next){const i=cursor++;if(!deps[i]||next.some((v,j)=>v!==deps[i][j])){deps[i]=next;effects.push({i,fn})}},
 };
 react.useLayoutEffect=react.useEffect;
 react.useEffectEvent=callback=>callback;
 context.ui??={locale:"vi"};
 if(context.data&&!context.data.profile)context.data.profile={name:"Core member",phone:guest.phone,email:null};
 const location={pathname:path.endsWith("Checkout.tsx")?`/store/checkout/${context.ui.locale}`:`/account/${context.ui.locale}`,get search(){return searchState.value},assign:onNavigate};
 let pageSessionModule;
 const load=(file,extra={})=>{if(file==="src/auth/public-session-context.ts"&&pageSessionModule)return pageSessionModule;const exports={};vm.runInNewContext(compile(file),{exports,ResizeObserver:resizeObserver,AbortController,Date,Intl,performance:clock,crypto,URL,URLSearchParams,console,queueMicrotask,document,HTMLElement,fetch:fetcher,window:{setTimeout:(fn,delay)=>{const id=++timerId;timers.set(id,{fn,delay,once:true,createdAt:clock.now()});return id},clearTimeout:id=>timers.delete(id),location,history:{state:null,replaceState(_state,_unused,href){const next=new URL(href,"https://site.test");location.pathname=next.pathname;searchState.value=next.search;}},matchMedia:()=>({matches:false}),addEventListener:(name,fn)=>{if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name).add(fn)},removeEventListener:(name,fn)=>listeners.get(name)?.delete(fn),setInterval:(fn,delay)=>{const id=++timerId;timers.set(id,{fn,delay});return id},clearInterval:id=>timers.delete(id),sessionStorage:{get length(){return storage.size},key:index=>[...storage.keys()][index]??null,getItem:key=>storage.get(key)??(key==="nfv_store_checkout_guest_v1"?JSON.stringify(guest):null),setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)}},require:name=>{
  if(name in extra)return extra[name];
  if(name==="@/auth/public-session-context"||name==="../auth/public-session-context.ts")return load("src/auth/public-session-context.ts");
  if(name==="@/lib/phone-number"||name.endsWith("/phone-number.ts"))return load("src/lib/phone-number.ts");
  if(name==="@/store/use-store-voucher")return load("src/store/use-store-voucher.ts");
  if(name==="@/lib/voucher-copy")return load("src/lib/voucher-copy.ts");
  if(name==="@/screens/account/AddressEditor")return {AddressEditor:"AddressEditor"};
  if(name==="@/hooks/useSupportedShippingAreas")return {forgetShippingAreas:services.forgetShippingAreas??(()=>{}),readShippingAreas:services.getSupportedShippingAreas??(async()=>[{code:"66",wards:[{code:"1"}]}])};
  if(name==="@/hooks/useTitleFocus")return {useTitleFocus:()=>undefined};
  if(name.startsWith("@/screens/store/checkout/"))return load(`src/${name.slice(2)}.tsx`);
  if(name==="@/data/address-copy")return load("src/data/address-copy.ts");
  if(name==="@/store/use-checkout")return load("src/store/use-checkout.ts");
  if(/^@\/store\/(checkout-quote|use-buy-again-source|use-checkout-(address|continuation|guest))$/.test(name))return load(`src/${name.slice(2)}.ts`);
  if(name==="@/store/placed-order")return {rememberPlacedOrder:services.rememberPlacedOrder??(()=>{}),placedOrder:()=>null,forgetPlacedOrder:()=>false};
  if(name==="@/data/checkout-copy")return load("src/data/checkout-copy.ts");
  if(name==="@/store/use-checkout-delivery")return load("src/store/use-checkout-delivery.ts");
  if(name==="@/store/store-delivery"||name==="./store-delivery.ts"||name==="../store/store-delivery.ts")return load("src/store/store-delivery.ts");
  if(name==="@/account/checkout-continuation")return load("src/account/checkout-continuation.ts");
  if(name==="../lib/csa-navigation.ts")return load("src/lib/csa-navigation.ts");
  if(name==="@/data/checkout-continuation-copy")return load("src/data/checkout-continuation-copy.ts");
  if(name==="@/lib/date-format")return load("src/lib/date-format.ts");
  if(name==="@/data/account-copy")return load("src/data/account-copy.ts");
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
  if(name==="@/screens/store/OrderDetailView")return load("src/screens/store/OrderDetailView.tsx");
  if(name==="@/screens/store/ContactLine"||name==="@/screens/store/ReturnStatus")return load(`src/${name.slice(2)}.tsx`);
  if(name==="@/screens/store/CancelOrderDialog")return {CancelOrderDialog:"CancelOrderDialog"};
  if(name==="@/screens/store/ReturnRequest")return {ReturnRequest:"ReturnRequest"};
  if(name==="@/data/phone-copy")return load("src/data/phone-copy.ts");
  if(name==="@/screens/store/PageUpgrade")return load("src/screens/store/PageUpgrade.tsx");
  if(name==="@/data/order-copy")return load("src/data/order-copy.ts");
  if(name==="@/lib/account-navigation")return load("src/lib/account-navigation.ts");
  if(name==="@/data/account-navigation")return load("src/data/account-navigation.ts");
  if(name==="@/lib/csa-navigation")return load("src/lib/csa-navigation.ts");
  if(name==="@mantine/core")return {Button:"Button",Group:"Group",Stack:"Stack"};
  if(name==="@mantine/hooks")return {useMergedRef:()=>()=>{}};
  if(name.endsWith(".module.css"))return {default:{}};
  if(name.startsWith("@/ui/"))return new Proxy({},{get:(_target,key)=>key==="IssueButton"?"Button":key});
  if(name==="@/store/use-store-session")return load("src/store/use-store-session.ts");
  if(name==="@/auth/site-auth")return load("src/auth/site-auth.ts");
  if(name==="@/auth/auth-service")return {isUnauthorized:error=>error?.status===401};
  if(name==="@/store/store-order-service")return services;
  if(name==="@/store/checkout-intent")return load("src/store/checkout-intent.ts");
  if(/\/csa-units(\.ts)?$/.test(name))return load("src/lib/csa-units.ts");
  if(name==="@/store/store-quote")return load("src/store/store-quote.ts");
  if(name==="@/store/store-order-presentation"||name==="./store-order-presentation")return load("src/store/store-order-presentation.ts");
  if(name==="@/store/use-order-detail")return load("src/store/use-order-detail.ts");
  if(name==="./order-detail-controller")return load("src/store/order-detail-controller.ts");
  if(name==="@/store/store-order-access"||name==="./store-order-access")return load("src/store/store-order-access.ts");
  if(name==="./store-order-deadline")return load("src/store/store-order-deadline.ts");
  if(name==="../account/csa-rounds-model")return loadStoreModule(new URL("../src/account/csa-rounds-model.ts",import.meta.url));
  if(name==="./store-delivery")return load("src/store/store-delivery.ts");
  if(name==="@/store/store-format")return loadStoreDependency(name);
  if(name==="@/store/cart-product-refresh")return load("src/store/cart-product-refresh.ts");
  if(name==="@/store/store-model"||name==="./store-model")return load("src/store/store-model.ts");
  if(name==="@/account/administrative-units-service")return {resolveAdministrativeAddressNames:services.resolveAdministrativeAddressNames??(async()=>({provinceName:"Tỉnh thử",wardName:"Phường thử"}))};
  if(name==="@/account/shipping-address-model")return load("src/account/shipping-address-model.ts");
  if(name==="@/account/account-api")return {AccountApiError:ApiError,isPublicAccessDenied:error=>error instanceof ApiError&&error.status===403&&error.code!=="invalid_origin"};
  if(name==="@/hooks/useSiteSettings")return {useSiteSettings:()=>null};
  if(name==="@/lib/contact-settings")return {contactPresentation:()=>({})};
  if(name==="@/lib/format")return {money:String,dateLabel:String,formatXu:value=>`${value} xu`};
  if(name==="@/account/coins-service")return {getCoinBalance:services.getCoinBalance??(async()=>0)};
  return loadStoreDependency(name)??{};
 }});if(file==="src/auth/public-session-context.ts")pageSessionModule=exports;return exports};
 const exports=load(path,path.endsWith("OrderLookup.tsx")?{"@/ui/commerce/order/OrderLookupForm":orderLookupStub(jsx),"@/screens/store/StoreOrderDetail":{StoreOrderDetail:"Detail"}}:{});
 let component,props;
 const render=(name=component,next=props)=>{component=name;props=next;cursor=0;return tree=exports[name](next)};
 const flush=()=>{const pending=effects;effects=[];for(const {i,fn}of pending){cleanups[i]?.();cleanups[i]=fn()}};
 const dispatch=(name,event)=>{for(const fn of [...(listeners.get(name)??[])])fn(event)};
 return {auth,context,render,flush,document,HTMLElement,dispatch,get sessionContext(){return load("src/auth/public-session-context.ts")},get productVerification(){return load("src/store/cart-product-refresh.ts")},pageShow:(persisted=true)=>dispatch("pageshow",{persisted}),setHref:href=>{const next=new URL(href,"https://site.test");location.pathname=next.pathname;searchState.value=next.search;},get href(){return location.pathname+location.search},fireDueTimers:()=>{for(const [id,timer] of [...timers])if(timer.once&&timer.createdAt+timer.delay<=clock.now()){timers.delete(id);timer.fn()}},fireInterval:delay=>{for(const timer of [...timers.values()])if(timer.delay===delay){if(timer.once)timers.delete([...timers].find(([,v])=>v===timer)?.[0]);timer.fn()}},focus:()=>{for(const fn of [...(listeners.get("focus")??[])])fn()},async settle(){for(let i=0;i<8;i++){flush();await tick();render()}},get tree(){return tree},dispose(){cleanups.forEach(fn=>fn?.())}};
}

test("guest lookup blocks unsafe retained digits and ignores a slow restore after a newer lookup succeeds",async()=>{
 const calls=[],old=deferred(),r=runtime("src/screens/account/OrderLookup.tsx",{context:{ui:{locale:"vi"}},services:{currentLookupStoreOrder:()=>old.promise,lookupStoreOrder:async(...args)=>{calls.push(args);return order("NEW")}}});
 const phone=()=>nodes(r.tree).find(n=>n.props?.id==="guestOrderPhone").props;
 r.render("OrderLookup",{});r.flush();
 nodes(r.tree).find(n=>n.props?.id==="guestOrderReference").props.onChange({target:{value:"NEW"}});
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
 const r=runtime("src/screens/account/OrderLookup.tsx",{services:{
  currentLookupStoreOrder:async()=>null,
  lookupStoreOrder:(...args)=>{calls.push(args);return calls.length===1?pending.promise:Promise.resolve(order(args[0]));},
 }});
 const input=id=>nodes(r.tree).find(node=>node.props?.id===id).props;
 const edit=(id,value)=>input(id).onChange(id==="guestOrderPhone"?{value,entry:"ready"}:{target:{value}});
 const submit=()=>nodes(r.tree).find(node=>node.type==="form").props.onSubmit({preventDefault(){}});
 r.render("OrderLookup",{});await r.settle();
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
 assert.equal(detail.props.back.label,"Tra cứu đơn hàng khác");
 let prevented=false;
 detail.props.back.onClick({preventDefault(){prevented=true}});r.render();
 assert.ok(prevented);
 assert.equal(input("guestOrderReference").disabled,false);
 assert.equal(input("guestOrderPhone").disabled,false);
 r.dispose();
});

test("return to lookup drops the Detail entry and aborts its pending read without restoring again",async()=>{
 const pending=deferred();let restores=0,reads=0,posts=0,readSignal;
 const chrome={type:"h1",props:{children:"Guest account"}};
 const shell=runtime("src/screens/account/OrderLookup.tsx",{services:{
  currentLookupStoreOrder:async()=>{restores++;return order()},
  lookupStoreOrder:async()=>{posts++;return order()},
 }});
 const detail=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{
  currentLookupStoreOrder:signal=>{reads++;readSignal=signal;return pending.promise},
 }});
 try{
  shell.render("OrderLookup",{children:chrome});await shell.settle();
  const initial=nodes(shell.tree).find(node=>node.type==="Detail");
  assert.equal(shell.tree,initial);
  detail.render("StoreOrderDetail",initial.props);await detail.settle();
  assert.equal(reads,0);
  detail.focus();await detail.settle();
  assert.equal(reads,1);
  const page=nodes(detail.tree).find(node=>node.type==="OrderPage");
  page.props.back.onClick({preventDefault(){}});shell.render();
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

test("a copy that fails after the order left the screen says nothing",async()=>{
 const toasts=[],snapshot=order("A",{referenceCode:"SO-001"});
 const detail=runtime("src/screens/store/StoreOrderDetail.tsx",{context:{
  toast:(...args)=>toasts.push(args),
 }});
 try{
  detail.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"en",initialOrder:snapshot});
  await detail.settle();
  const copy=nodes(detail.tree).find(node=>node.type==="CopyActionIcon").props;
  assert.equal(copy.label,"Copy order code");
  assert.equal(copy.value,"SO-001");
  copy.onCopyError();
  assert.equal(toasts.length,1);
  detail.dispose();
  copy.onCopyError();
  assert.equal(toasts.length,1);
 }finally{detail.dispose()}
});

function checkout(options={}){
 const context={data:{authenticated:false,storeProducts:{[PRODUCT_ID]:{...product}}},ui:{locale:"vi",cart:{[PRODUCT_ID]:unitCartLine(1)},applyCSA:{},cartProductState:{[PRODUCT_ID]:"ready"},cartProductNotice:{},accountFetchState:{}},storeAvailability:{},cartHydrated:true,accountSessionKey:"guest",refreshResource:async()=>{},retryCartProduct(){},acknowledgeCartProduct(){},updateCart(){},...options.context};
 context.markCartProductsUnavailable=ids=>{for(const id of ids)if(context.ui.cart[id])context.ui.cartProductState[id]="unavailable"};
 context.patch=update=>Object.assign(context.ui,update);context.setUI=update=>Object.assign(context.ui,typeof update==="function"?update(context.ui):update);
 // What Core says of a saved address, unless the test does.
 if(context.data.shippingAddress)context.data.shippingAddress={isSupported:true,shippingFeeVnd:"30000",...context.data.shippingAddress};
 let buyAgainProducts=[],serverFee=30000;
 const defaultQuote=async input=>{
  const lines=input.lines.map(line=>{
   const p=buyAgainProducts.find(p=>p?.id===line.product_id)??context.data.storeProducts[line.product_id]??product;
   const quotaQuantity=line.use_quota&&p.csa_quota_group?Math.min(line.quantity,2):0;
   const sale_mode=line.sale_mode??"unit",price_basis_quantity=sale_mode==="weight"?1000:1;
   const cash_subtotal_vnd=Math.round((line.quantity-quotaQuantity)*p.retail_price_vnd/price_basis_quantity);
   return {product_id:line.product_id,quantity:line.quantity,use_quota:line.use_quota,expected_unit_price_vnd:p.retail_price_vnd,
    expected_available_quantity:p.available_quantity,expected_quota_quantity:quotaQuantity,sale_mode,price_basis_quantity,cash_subtotal_vnd};
  });
  const subtotal=lines.reduce((sum,line)=>sum+line.cash_subtotal_vnd,0);
  const fee=input.guest?serverFee:Number(context.data.shippingAddress.shippingFeeVnd);
  return {deliveryDate:input.delivery_date,shippingDiscountReason:null,subtotalVnd:subtotal,shippingFeeVnd:fee,totalVnd:subtotal+fee,shippingAddressUpdatedAt:input.guest?null:context.data.shippingAddress?.updatedAt,shippingAddressVersion:input.guest?undefined:context.data.shippingAddress?.shippingAddressVersion,lines};
 };
 const storage=options.storage??new Map();
 const r=runtime("src/screens/Checkout.tsx",{...options,storage,context,services:{getStoreDeliveryDates:async()=>({serverTime:"2026-11-01T00:00:00Z",dates:Array.from({length:8},(_,i)=>({date:`2026-11-0${i+1}`,freeShipping:false}))}),getStoreQuote:defaultQuote,getShippingQuote:async()=>({supported:true,shippingFeeVnd:30000}),getStoreQuota:async()=>({active:false,products:[]}),...options.services,getStoreQuote:async(input,version,saleConfigurationVersion)=>{
  const quote=await (options.services?.getStoreQuote??defaultQuote)(input,version,saleConfigurationVersion);
  return {discountVnd:0,couponCode:null,...quote,lines:quote.lines.map(line=>({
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
 r.settle=async()=>{await settle();if(options.autoSelect!==false){const days=deliveryDates(r);if(days&&!days.dates.some(day=>day.value===days.value)){days.onChange(days.dates[0].value);r.render();await settle();}}};
 return r;
}
const confirm=r=>nodes(r.tree).find(n=>n.type==="Button"&&/Đặt hàng|Kiểm tra lại đơn/.test(text(n)));
const deliveryDates=r=>nodes(r.tree).find(n=>n.type==="DeliveryDateSelector")?.props;
const guestForm=r=>nodes(r.tree).find(n=>n.type==="GuestBuyerForm")?.props;
/** Types into the guest form, in the shape of the saved draft. */
const fillGuest=(r,{phone,phoneEntry="ready",...change})=>guestForm(r).onChange({...change,...(phone!==undefined&&{phone:{value:phone,entry:phoneEntry}})});
/** What the guest form holds, in the shape of the saved draft. */
const guestValue=r=>{const {phone,...value}=guestForm(r).value;return {...value,phone:phone.value,phoneEntry:phone.entry}};
const checkoutRow=(r,label)=>nodes(r.tree).filter(n=>n.type==="OrderRows").flatMap(n=>n.props.rows).find(row=>row.label===label);
const csaChoice=r=>nodes(r.tree).find(n=>n.type==="PaymentOption")?.props;
const issues=(r,message=/./)=>nodes(r.tree).filter(n=>n.type==="CheckoutIssue"&&message.test(n.props.message));
/** The button, or the button-like link, of the first issue with this message. */
const issueAction=(r,message,label="Thử lại")=>nodes(issues(r,message)[0]).find(n=>n.type==="Button"&&text(n).trim()===label)?.props;
const addressEditor=r=>nodes(r.tree).find(n=>n.type==="AddressEditor")?.props;
const isLoading=r=>nodes(r.tree).some(n=>n.type==="DataState"&&n.props.state==="loading");
const linkTo=(r,href)=>nodes(r.tree).find(n=>n.props?.href?.startsWith(href));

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
 r.render("Checkout");assert.ok(isLoading(r));r.dispose();
});

test("checkout hides the transfer total while shipping is unresolved",()=>{
 const r=checkout();r.render("Checkout");assert.ok(isLoading(r));r.flush();r.render();assert.ok(!checkoutRow(r,"Tổng đơn hàng"));r.dispose();
});

test("checkout exposes product refresh failure with a working retry",async()=>{
 let retried=false;const r=checkout();r.context.ui.cartProductState[PRODUCT_ID]="error";r.context.retryCartProduct=()=>{retried=true};
 r.render("Checkout");await r.settle();assert.equal(confirm(r).props.disabled,true);
 const retry=issueAction(r);assert.ok(retry);retry.onClick();assert.ok(retried);r.dispose();
});

test("retry after a failed requote reloads product data before allowing confirmation",async()=>{
 let requests=0;const r=checkout({fetcher:async()=>{if(++requests===1)throw Error("offline");return detailResponse({...product,retail_price_vnd:50000})},services:{createStoreCheckout:async()=>{throw new ApiError(409,{reason:"price_changed"})}}});
 r.render("Checkout");await r.settle();confirm(r).props.onClick();await tick();r.render();
 const retry=issueAction(r);assert.ok(retry);retry.onClick();await r.settle();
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
  assert.equal(confirm(r).props.disabled,true);
  await confirm(r).props.onClick();
  assert.equal(quotes,1);
  assert.equal(submits,0);
  issueAction(r,/^Sản phẩm không còn bán$/,"Xóa").onClick();await r.settle();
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
  const error=issues(r,/^Chưa thể tải dữ liệu checkout/)[0];
  assert.ok(error);assert.ok(issueAction(r,/^Chưa thể tải dữ liệu checkout/));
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
 const loadFailure=()=>issues(r,/^Chưa thể tải dữ liệu checkout/)[0];
 try{
  r.render("Checkout");await r.settle();
  await confirm(r).props.onClick();await r.settle();
  assert.ok(loadFailure());
  assert.equal(r.context.ui.cartProductState[other.id],"ready");
  discontinued.resolve({ok:false,status:404});await r.settle();

  const unavailable=issues(r,/^Sản phẩm không còn bán$/)[0];
  assert.ok(unavailable);
  issueAction(r,/^Sản phẩm không còn bán$/,"Xóa").onClick();await r.settle();
  assert.equal(confirm(r).props.disabled,true);
  assert.equal(created.length,0);

  offline=false;
  issueAction(r,/^Chưa thể tải dữ liệu checkout/).onClick();await r.settle();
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
  const retry=issues(r,/^Chưa thể tải dữ liệu checkout/)[0];
  offline=false;
  assert.ok(retry);issueAction(r,/^Chưa thể tải dữ liệu checkout/).onClick();await r.settle();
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
 const address={name:"Owner A",phone:guest.phone,provinceCode:"66",wardCode:"1",detail:guest.address,updatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION,isSupported:true,shippingFeeVnd:"30000"};
 const r=checkout({auth,context:{accountSessionKey:"A",data:{authenticated:true,shippingAddress:address,storeProducts:{[PRODUCT_ID]:{...product,csa_quota_group:{id:"g",cost:1}}}}},services:{getStoreQuota:()=>++requests===1?Promise.resolve({active:true,products:[{productId:"g",availableUnits:1}]}):pending.promise}});
 r.context.ui.accountFetchState.address="ready";r.context.ui.applyCSA={[PRODUCT_ID]:true};r.render("Checkout");await r.settle();
 assert.equal(checkoutRow(r,"Tổng đơn hàng").value,"30000");
 auth.session={subject:"B"};r.render();assert.ok(!text(r.tree).includes("Owner A"));r.flush();assert.equal(r.context.ui.applyCSA[PRODUCT_ID],undefined);
 r.context.accountSessionKey="B";r.context.data.shippingAddress={...address,name:"Owner B"};r.render();
 assert.ok(!checkoutRow(r,"Tổng đơn hàng"));
 assert.ok(isLoading(r));
 pending.resolve({active:false,products:[]});await r.settle();assert.equal(checkoutRow(r,"Tổng đơn hàng").value,"70000");r.dispose();
});

test("returning to Store Checkout with the same account keeps the selected CSA quota",async()=>{
 const auth={status:"authenticated",session:{subject:"A"},lastConfirmedSubject:"A"};
 const address={name:"Owner A",phone:guest.phone,provinceCode:"66",wardCode:"1",detail:guest.address,updatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION,isSupported:true,shippingFeeVnd:"30000"};
 const sent=[];
 const r=checkout({auth,context:{accountSessionKey:"A",data:{authenticated:true,shippingAddress:address,storeProducts:{[PRODUCT_ID]:{...product,csa_quota_group:{id:"g",cost:1}}}}},services:{getStoreQuota:async()=>({active:true,products:[{productId:"g",availableUnits:1}]}),createStoreCheckout:async payload=>{sent.push(payload);return order()}}});
 const quotaCheckbox=()=>csaChoice(r);
 r.context.ui.accountFetchState.address="ready";
 r.render("Checkout");await r.settle();
 quotaCheckbox().onChange(true);r.render();await r.settle();
 assert.equal(quotaCheckbox().checked,true);

 Object.assign(auth,{status:"checking",session:null});
 r.render();await r.settle();
 assert.ok(!text(r.tree).includes("Owner A"));
 assert.equal(confirm(r),undefined);
 Object.assign(auth,{status:"authenticated",session:{subject:"A"}});
 r.render();await r.settle();
 assert.equal(quotaCheckbox().checked,true);

 // The context drops account data after a failed check. A retry for A still restores the draft.
 Object.assign(auth,{status:"checking",session:null});r.render();await r.settle();
 auth.status="error";r.render();r.flush();
 r.context.accountSessionKey="error";r.context.ui.applyCSA={};r.context.data.shippingAddress=null;
 r.render();await r.settle();
 assert.ok(nodes(r.tree).some(node=>node.type==="DataState"&&node.props.state==="error"));
 assert.equal(confirm(r),undefined);
 auth.status="checking";r.render();r.flush();
 Object.assign(auth,{status:"authenticated",session:{subject:"A"}});
 r.context.accountSessionKey="A";r.context.data.shippingAddress=address;
 r.render();await r.settle();
 assert.equal(quotaCheckbox().checked,true);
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
  const r=memberCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,onNavigate:href=>navigations.push(href)});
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
 const products=deferred();const r=addressCheckout({fetcher:()=>products.promise,services:{createStoreCheckout:async()=>{throw new ApiError(409,{reason:"shipping_address_changed"})}}});
 r.context.refreshResource=async()=>{r.context.data.shippingAddress={...r.context.data.shippingAddress,provinceCode:"77",wardCode:"2",shippingFeeVnd:"50000",updatedAt:"2026-11-02T00:00:00Z"}};
 r.render("Checkout");await r.settle();confirm(r).props.onClick();await tick();await r.settle();
 products.resolve(detailResponse(product));await r.settle();
 assert.equal(checkoutRow(r,"Tổng đơn hàng").value,"90000");
 assert.equal(nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới")).props.disabled,false);r.dispose();
});

test("a failed saved-address refresh cannot publish or accept a final requote",async()=>{
 const r=addressCheckout({fetcher:async()=>detailResponse(product),services:{createStoreCheckout:async()=>{throw new ApiError(409,{reason:"shipping_address_changed"})}}});
 r.context.refreshResource=async()=>{r.context.ui.accountFetchState.address="error"};
 r.render("Checkout");await r.settle();confirm(r).props.onClick();await tick();await r.settle();
 assert.equal(checkoutRow(r,"Tổng đơn hàng").value,"—");
 assert.equal(nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới")).props.disabled,true);r.dispose();
});

test("order core preserves a verified snapshot on generic 404 and retires it on semantic denial",async()=>{
 let reason=new ApiError("backend_route_not_allowed",404);
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>{throw reason}}});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:order()});await r.settle();
  r.focus();await r.settle();
  assert.equal(heading(r.tree),"Đơn A");
  reason=new ApiError("store_order_not_found",404);
  r.focus();await r.settle();
  assert.equal(heading(r.tree),"Đơn hàng");
  assert.doesNotMatch(text(r.tree),/Khách thử/);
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
  assert.match(text(r.tree),/Đơn B/);
 }finally{r.dispose()}
});

test("order core rejects a response with a different order id before presenting it",async()=>{
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>order("OTHER")}});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi"});await r.settle();
  assert.doesNotMatch(text(r.tree),/OTHER/);
  assert.ok(nodes(r.tree).some(n=>n.type==="DataState"&&n.props.state==="error"));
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
  assert.match(text(r.tree),/Đơn A/);
  r.focus();await r.settle();
  assert.equal(reads,1);
  assert.equal(retired,1);
  assert.equal(expired,0);
  assert.doesNotMatch(text(r.tree),/Đơn A|OTHER/);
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
   assert.match(text(r.tree),/Đơn A/);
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
   assert.doesNotMatch(text(retired),/Đơn A/);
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
  assert.match(text(r.tree),/Đơn A/);
  r.focus();r.fireInterval(30000);await r.settle();
  assert.equal(reads,1);
  elapsed=30000;r.fireInterval(30000);await r.settle();
  assert.equal(reads,2);
  assert.equal(addresses,1);
 }finally{r.dispose()}
});

test("an old mutation cannot unlock or overwrite a pending mutation on the next order",async()=>{
 const pendingA=deferred(),pendingB=deferred(),sent=[];
 const a=order("A",{}),b=order("B",{});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{
  getStoreOrder:async()=>b,
  cancelStoreOrder:(id)=>{sent.push(id);return id==="A"?pendingA.promise:pendingB.promise},
 }});
 const cancel=()=>nodes(r.tree).find(n=>n.type==="Button"&&text(n)==="Hủy đơn");
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:a});await r.settle();
  await cancelOrder(r);
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"B"},locale:"vi"});await r.settle();
  const click=nodes(r.tree).find(n=>n.type==="CancelOrderDialog").props.onConfirm;
  click();await r.settle();
  pendingA.resolve({...a,status:"cancelled"});await r.settle();
  click();await r.settle();
  assert.deepEqual(sent,["A","B"]);
  assert.match(text(r.tree),/Đơn B/);
  assert.equal(cancel().props.loading,true);
  pendingB.resolve({...b,status:"cancelled"});await r.settle();
  assert.ok(isCancelled(r.tree));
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
  assert.doesNotMatch(text(r.tree),/Đơn A/);
  assert.ok(nodes(r.tree).some(n=>n.type==="DataState"&&n.props.onAction));
  r.focus();r.fireInterval(30000);await r.settle();
  assert.equal(reads,1);
 }finally{r.dispose()}
});

test("retirement invalidates a buffered read and removes mutation recovery",async()=>{
 const pending=deferred();let signal,posts=0;
 const item=recoveryOrder();
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{
  getStoreOrder:(_id,requestSignal)=>{signal=requestSignal;return pending.promise},
  cancelStoreOrder:async()=>{posts++;throw new ApiError("store_order_not_found",404)},
 }});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();
  r.focus();await r.settle();
  await cancelOrder(r);
  assert.equal(posts,1);
  assert.equal(signal.aborted,true);
  pending.resolve(item);await r.settle();
  assert.ok(!nodes(r.tree).some(n=>n.type==="Button"||n.type==="CancelOrderDialog"));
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

test("delivered orders poll until payment completes them",async()=>{
 let reads=0;
 const item=order("A",{status:"delivered",paymentStatus:"unconfirmed",totalVnd:40000});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{
  getStoreOrder:async()=>{reads++;return {...item,status:"completed",paymentStatus:"received",paymentMethod:"cash"}},
 }});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();
  r.document.visibilityState="hidden";r.focus();r.fireInterval(30000);await r.settle();
  assert.equal(reads,0);
  r.document.visibilityState="visible";r.fireInterval(30000);await r.settle();
  assert.equal(reads,1);
  assert.equal(paymentValue(r.tree),"Đã thanh toán");
  r.fireInterval(30000);await r.settle();
  assert.equal(reads,1);
 }finally{r.dispose()}
});

test("order detail hides a private snapshot immediately when the session changes",async()=>{
 const auth={status:"authenticated",session:{subject:"A"}},pending=deferred();
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{auth,services:{getStoreOrder:()=>pending.promise}});
 r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:order()});await r.settle();
 auth.status="guest";auth.session=null;r.render();assert.ok(nodes(r.tree).some(n=>n.type==="DataState"&&n.props.state==="loading"));
 r.flush();pending.reject(Error("not found"));await r.settle();assert.ok(nodes(r.tree).some(n=>n.type==="DataState"&&n.props.state==="error"));r.dispose();
});

test("guest Store continue uses the shared validation and reveals missing fields without creating an order",async()=>{
 let submitted=0;
 const r=checkout({services:{createStoreCheckout:async()=>{submitted++;return order()}}});
 r.render("Checkout");await r.settle();
 assert.equal(guestForm(r).message,undefined);
 fillGuest(r,{...guest,phone:"123",wardCode:"999"});r.render();await r.settle();
 assert.equal(confirm(r).props.disabled,false,"the press is what says which details are missing");
 await confirm(r).props.onClick();r.render();
 const form=guestForm(r);
 assert.match(form.message,/đầy đủ họ tên/);
 assert.equal(form.errors.wardCode,true);assert.equal(form.phoneMissing,true);assert.equal(form.errors.name,false);
 assert.equal(submitted,0);
 r.dispose();
});

test("missing guest details open the button only when nothing else blocks the order",async()=>{
 const incomplete=async(change,options={})=>{
  const r=checkout(options);r.render("Checkout");await r.settle();
  fillGuest(r,{name:""});r.render();await r.settle();
  assert.equal(confirm(r).props.disabled,options.autoSelect===false);
  await change(r);r.render();
  const {disabled}=confirm(r).props;r.dispose();return disabled;
 };
 assert.equal(await incomplete(()=>{},{autoSelect:false}),true,"no delivery date");
 assert.equal(await incomplete(r=>{r.context.ui.cartProductNotice[PRODUCT_ID]="price_changed"}),true,"a price to review");
 assert.equal(await incomplete(r=>{r.context.ui.cartProductState[PRODUCT_ID]="unavailable"}),true,"a product that is gone");
 assert.equal(await incomplete(r=>{nodes(r.tree).find(n=>n.type==="OrderNoteField").props.onChange("a".repeat(121))}),true,"a note that is too long");
});

test("valid guest Store submit sends the same normalized address review used by CSA",async()=>{
 let sent;
 const r=checkout({services:{createStoreCheckout:async payload=>{sent=payload;return order()}}});
 r.render("Checkout");await r.settle();
 fillGuest(r,{...guest,name:"  Khách thử  ",phone:"0901234567",address:"  12 Đường thử  "});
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
 const initial=checkout(options);
 initial.render("Checkout");await initial.settle();
 assert.equal(guestValue(initial).phone,"0901234567");
 fillGuest(initial,{...guestValue(initial),phone,phoneEntry:"ready"});
 initial.render();await initial.settle();initial.dispose();

 const restored=checkout(options);
 restored.render("Checkout");await restored.settle();
 assert.equal(guestValue(restored).phone,phone);
 assert.equal(confirm(restored).props.disabled,false);
 await confirm(restored).props.onClick();
 assert.equal(submitted,0);
 restored.dispose();
});

test("guest Store still restores a legacy draft with whitespace inside the phone",async()=>{
 const storage=new Map([["nfv_store_checkout_guest_v1",JSON.stringify({...guest,phone:"+84\t901-234-567"})]]);
 const r=checkout({storage});
 r.render("Checkout");await r.settle();
 assert.equal(guestValue(r).phone,guest.phone);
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
 assert.equal(checkoutRow(next,"Tổng đơn hàng").value,"70000");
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

test("checkout does not send an order when durable attempt storage is unavailable",async()=>{
 let calls=0;
 const storage=new Map();storage.set=()=>{throw Error("blocked")};
 const r=checkout({storage,services:{createStoreCheckout:async()=>{calls++;return order()},storeOrderHref:()=>"/store/orders/A/vi"}});
 r.render("Checkout");await r.settle();await confirm(r).props.onClick();await tick();r.render();
 assert.equal(calls,0);assert.equal(confirm(r).props.disabled,true);
 assert.ok(issueAction(r));r.dispose();
});

test("guest auth errors block checkout without changing the outstanding guest attempt",async()=>{
 const storage=new Map(),payloads=[],auth={status:"guest",session:null};
 const r=checkout({storage,auth,services:{createStoreCheckout:async payload=>{payloads.push(payload);throw new ApiError(0)}}});
 r.render("Checkout");await r.settle();await confirm(r).props.onClick();await tick();r.render();
 auth.status="error";r.context.accountSessionKey="error";r.render();r.flush();
 assert.ok(nodes(r.tree).some(n=>n.type==="DataState"&&n.props.state==="error"));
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
  assert.ok(linkTo(r,"/account/vi?tab=orders"));
  issueAction(r,/khôi phục/).onClick();await r.settle();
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
 assert.equal(heading(r.tree),"Đơn A");
 current=order("A",{status:"pending_delivery",preparedAt:"2026-11-01T01:00:00Z"});pending.resolve(current);await r.settle();
 assert.equal(statusTitle(r.tree),"Đã chốt hàng");
 current=order("A",{status:"completed",paymentStatus:"received",paymentMethod:"cash"});r.focus();await r.settle();
 assert.equal(paymentValue(r.tree),"Đã thanh toán");
 const before=calls;r.fireInterval(30000);await r.settle();assert.equal(calls,before);
 r.dispose();r.focus();assert.equal(calls,before);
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
 r.render("Checkout");await r.settle();assert.equal(confirm(r).props.disabled,true);assert.match(text(r.tree),/50/);assert.equal(issues(r,/khôi phục/).length,0);assert.equal(calls,0);
 delete r.context.ui.cart[products[50].id];r.render();await r.settle();assert.equal(confirm(r).props.disabled,false);await confirm(r).props.onClick();assert.equal(calls,1);r.dispose();
});

test("member checkout submits only verified lines after removal and requote confirmation",async()=>{
 const other="22222222-2222-4222-8222-222222222222",payloads=[],fetched=[];const failure=new ApiError(400);failure.code="store_product_changed";
 const r=addressCheckout({fetcher:async url=>{fetched.push(url);return url.includes("/rau?")?{ok:false,status:404}:detailResponse({...product,id:other,slug:"other",retail_price_vnd:50000})},services:{createStoreCheckout:async payload=>{payloads.push(payload);if(payloads.length===1)throw failure;return order()},storeOrderHref:()=>"/store/orders/A/vi"}});
 r.context.data.storeProducts[other]={...product,id:other,slug:"other"};r.context.ui.cart[other]=unitCartLine(1);r.context.ui.cartProductState[other]="ready";
 r.context.updateCart=(id,delta)=>{r.context.ui.cart[id].quantity+=delta;if(r.context.ui.cart[id].quantity<=0)delete r.context.ui.cart[id]};
 r.render("Checkout");await r.settle();confirm(r).props.onClick();await r.settle();
 assert.equal(fetched.length,2);assert.equal(r.context.ui.cartProductState[PRODUCT_ID],"unavailable");assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,1);assert.equal(r.context.data.storeProducts[other].retail_price_vnd,50000);assert.equal(confirm(r).props.disabled,true);
 issueAction(r,/^Sản phẩm không còn bán$/,"Xóa").onClick();r.render();await r.settle();
 await confirm(r).props.onClick();
 assert.equal(payloads.length,1);
 const accept=nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới"));assert.equal(accept.props.disabled,false);accept.props.onClick();r.render();confirm(r).props.onClick();await tick();
 assert.equal(payloads.length,2);assert.equal(payloads[1].lines.length,1);assert.equal(payloads[1].lines[0].product_id,other);assert.equal(payloads[1].expected_total_vnd,80000);assert.notEqual(payloads[0].idempotency_key,payloads[1].idempotency_key);r.dispose();
});

test("unsupported area rejection refreshes guest choices and permits a supported replacement address",async()=>{
 let areasCalls=0;const payloads=[],shippingCalls=[],failure=new ApiError(400);failure.code="store_shipping_area_unsupported";
 const r=checkout({fetcher:async()=>detailResponse(product),services:{getSupportedShippingAreas:async()=>[{code:"66",name:"Province",wards:[{code:++areasCalls===1?"1":"2",name:"Ward",shippingFeeVnd:"40000"}]}],getShippingQuote:async(_province,ward)=>{shippingCalls.push(ward);return ward==="2"?{supported:true,shippingFeeVnd:40000}:shippingCalls.length===1?{supported:true,shippingFeeVnd:30000}:{supported:false,shippingFeeVnd:null}},createStoreCheckout:async payload=>{payloads.push(payload);if(payloads.length===1)throw failure;return order()},storeOrderHref:()=>"/store/orders/A/vi"}});
 r.render("Checkout");await r.settle();confirm(r).props.onClick();await r.settle();assert.equal(areasCalls,2);assert.equal(shippingCalls.length,2);assert.equal(confirm(r).props.disabled,true);assert.match(text(r.tree),/Khu vực này chưa được hỗ trợ/);
 assert.equal(guestForm(r).wards[0].code,"2");fillGuest(r,{...guest,wardCode:"2"});await r.settle();
 const accept=nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới"));assert.equal(accept.props.disabled,false);accept.props.onClick();r.render();confirm(r).props.onClick();await tick();
 assert.equal(payloads.length,2);assert.equal(payloads[1].guest.ward_code,"2");assert.equal(payloads[1].expected_shipping_fee_vnd,40000);assert.notEqual(payloads[1].idempotency_key,payloads[0].idempotency_key);r.dispose();
});

test("address rejection reloads the member address and does not replay its obsolete timestamp",async()=>{
 for(const code of ["store_shipping_address_invalid","store_shipping_address_required"]){
  const failure=new ApiError(400);failure.code=code;let refreshes=0,mutations=0;
  const r=addressCheckout({fetcher:async()=>detailResponse(product),services:{createStoreCheckout:async()=>{mutations++;throw failure}}});
  r.context.refreshResource=async resource=>{assert.equal(resource,"address");refreshes++;r.context.data.shippingAddress=null};
  r.render("Checkout");await r.settle();confirm(r).props.onClick();await r.settle();assert.equal(refreshes,1);assert.ok(!text(r.tree).includes("Chưa xác định được kết quả"));
  assert.ok(issues(r,/thêm địa chỉ giao hàng/).length);assert.ok(addressEditor(r));
  assert.equal(confirm(r).props.disabled,true);
  assert.equal(mutations,1);r.dispose();
 }
});

test("an area refused by Core is not offered again by the member's address form",async()=>{
 const failure=new ApiError(400);failure.code="store_shipping_area_unsupported";let forgotten=0;
 const r=addressCheckout({fetcher:async()=>detailResponse(product),services:{forgetShippingAreas:()=>{forgotten++},createStoreCheckout:async()=>{throw failure}}});
 r.context.refreshResource=async()=>{assert.equal(forgotten,1,"before the form can open");r.context.data.shippingAddress={...r.context.data.shippingAddress,isSupported:false,shippingFeeVnd:null}};
 r.render("Checkout");await r.settle();assert.equal(forgotten,0);confirm(r).props.onClick();await r.settle();
 assert.equal(forgotten,1);assert.ok(addressEditor(r));r.dispose();
});

test("a failed resource refresh after product rejection stays blocked until retry succeeds",async()=>{
 let fail=true,gets=0;const failure=new ApiError(400);failure.code="store_product_changed";
 const r=checkout({fetcher:async()=>{gets++;if(fail)throw Error("offline");return detailResponse({...product,retail_price_vnd:50000})},services:{createStoreCheckout:async()=>{throw failure}}});
 r.render("Checkout");await r.settle();confirm(r).props.onClick();await r.settle();assert.equal(confirm(r).props.disabled,true);
 const retry=issueAction(r,/checkout/);assert.ok(retry);fail=false;retry.onClick();await r.settle();
 assert.equal(gets,2);assert.equal(r.context.data.storeProducts[PRODUCT_ID].retail_price_vnd,50000);const accept=nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới"));assert.equal(accept.props.disabled,false);r.dispose();
});

test("Store checkout expires the current session on 401 and preserves its owner-scoped intent for sign-in",async()=>{
 const storage=new Map();let expired=0;
 const auth={status:"authenticated",session:{subject:"A"},expire(){expired++;auth.status="expired";auth.session=null;r.render();r.flush()}};
 const r=checkout({storage,auth,context:{accountSessionKey:"A",data:{authenticated:true,storeProducts:{[PRODUCT_ID]:product},shippingAddress:{name:"A",phone:guest.phone,provinceCode:"66",wardCode:"1",detail:guest.address,updatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION,isSupported:true}}},services:{createStoreCheckout:async()=>{throw new ApiError(401)}}});
 r.context.ui.accountFetchState.address="ready";
 r.render("Checkout");await r.settle();await confirm(r).props.onClick();await r.settle();
 assert.equal(expired,1);assert.ok(storage.has("nfv_store_checkout_intent_v1:A"));
 const login=linkTo(r,"/api/auth/login");assert.ok(login);
 assert.equal(new URL(login.props.href,"https://site.test").searchParams.get("returnTo"),"/store/checkout/vi");
 auth.status="authenticated";auth.session={subject:"A"};r.context.accountSessionKey="A";r.render();await r.settle();
 assert.match(text(r.tree),/Chưa xác định/);r.dispose();
});

test("a Store quota 401 expires the current session",async()=>{
 let expired=0;const auth={status:"authenticated",session:{subject:"A"},expire(){expired++}};
 const r=checkout({auth,context:{accountSessionKey:"A"},services:{getStoreQuota:async()=>{throw new ApiError(401)}}});
 r.render("Checkout");await r.settle();assert.equal(expired,1);r.dispose();
});

test("an expired checkout stays blocked after guest reload and resumes only for its original account",async()=>{
 const storage=new Map();const auth={status:"authenticated",session:{subject:"A"},expire(){auth.status="expired";auth.session=null}};
 const r=checkout({storage,auth,context:{accountSessionKey:"A",data:{authenticated:true,storeProducts:{[PRODUCT_ID]:product},shippingAddress:{name:"A",phone:guest.phone,provinceCode:"66",wardCode:"1",detail:guest.address,updatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION,isSupported:true}}},services:{createStoreCheckout:async()=>{throw new ApiError(401)}}});
 r.context.ui.accountFetchState.address="ready";r.render("Checkout");await r.settle();await confirm(r).props.onClick();await r.settle();r.dispose();
 let calls=0;const restored=checkout({storage,services:{createStoreCheckout:async()=>{calls++;return order()}}});
 restored.render("Checkout");await restored.settle();assert.ok(!confirm(restored));assert.ok(linkTo(restored,"/api/auth/login"));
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
 const retry=nodes(r.tree).find(node=>node.type==="DataState"&&node.props.state==="error")?.props.onAction;
 assert.ok(retry);retry();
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
 const retry=nodes(r.tree).find(node=>node.type==="DataState"&&node.props.state==="error")?.props.onAction;
 assert.ok(retry);retry();
 assert.equal(retries,1);assert.equal(reads,1);
 r.dispose();
});

test("Store detail expires only OAuth owners on 401, never a guest authority",async()=>{
 for(const authenticated of [false,true]){
  let expired=0;const auth={status:authenticated?"authenticated":"guest",session:authenticated?{subject:"A"}:null,expire(){expired++}};
  const r=runtime("src/screens/store/StoreOrderDetail.tsx",{auth,context:{copyToClipboard:async()=>true},services:{getStoreOrder:async()=>{throw new ApiError(401)}}});
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi"});await r.settle();assert.equal(expired,authenticated?1:0);r.dispose();
 }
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
 const address={name:"Owner A",phone:guest.phone,provinceCode:"66",wardCode:"1",detail:guest.address,updatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION,isSupported:true,shippingFeeVnd:"30000"};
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
 assert.ok(nodes(r.tree).some(n=>n.type==="ProductRow"&&n.props.name==="Fresh name"));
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
  assert.ok(issues(r,message).length);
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


test("order detail keeps the purchased snapshot when the product is no longer sold",async()=>{
 const line={id:"line",productId:PRODUCT_ID,name:"Rau mồng tơi cũ",quantity:2,unitSize:"0.500",unitLabel:"kg",unitPriceVnd:25000,quotaQuantity:0,cashQuantity:2,cashSubtotalVnd:50000,orderedQuantity:2,orderedQuotaQuantity:0,orderedCashQuantity:2,orderedCashSubtotalVnd:50000};
 const snapshot=order(SOURCE_ORDER,{referenceCode:"SO-OLD",status:"delivered",paymentStatus:"received",canBuyAgain:true,createdAt:"2025-01-14T08:00:00Z",lines:[line],subtotalVnd:50000,totalVnd:50000});
 const auth={status:"authenticated",session:{subject:"A"}};
 const context={data:{storeProducts:{}},ui:{locale:"vi"},navigate(){}};
 const redirects=[];
 const detail=runtime("src/screens/store/StoreOrderDetail.tsx",{auth,context,onNavigate:href=>redirects.push(href),services:{
  getStoreOrder:async id=>{assert.equal(id,SOURCE_ORDER);return snapshot},
  prepareBuyAgain:async()=>[{productId:PRODUCT_ID,quantity:line.quantity,name:line.name,reason:"unavailable",product:null}],
 }});
 try{
  detail.render("StoreOrderDetail",{access:{mode:"owner",orderId:SOURCE_ORDER},locale:"vi"});await detail.settle();
  const purchasedRow=()=>nodes(detail.tree).find(node=>node.type==="ProductRow"&&node.props.name===line.name);
  assert.equal(purchasedRow().props.amountText,"50000");
  const buyAgain=nodes(detail.tree).find(node=>node.type==="Button"&&text(node).includes("Mua lại"));
  await buyAgain.props.onClick();await detail.settle();
  assert.match(text(detail.tree),/Rau mồng tơi cũ không còn được bán/);
  assert.equal(purchasedRow().props.amountText,"50000");
  assert.deepEqual(redirects,[]);
 }finally{detail.dispose()}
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
   assert.equal(heading(detail.tree),"Đơn hàng");
  }finally{prepare.resolve([]);detail.dispose()}
 });
}

test("changing checkout source marker returns to the untouched regular cart",async()=>{
 const searchState={value:"?source=buy-again"},r=buyAgainCheckout({searchState});
 r.render("Checkout");await r.settle();assert.equal(nodes(r.tree).find(n=>n.type==="ProductRow").props.name,"Fresh name");
 searchState.value="";r.render();await r.settle();
 assert.equal(nodes(r.tree).find(n=>n.type==="ProductRow").props.name,"Rau");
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
 assert.equal(nodes(r.tree).find(n=>n.type==="ProductRow").props.name,"Rau");
 assert.equal(nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới")).props.disabled,false);
 assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,7);r.dispose();
});

test("detail buy again button requires backend ownership eligibility and an authenticated viewer",async()=>{
 for(const [authenticated,eligible,status,expected] of [[true,true,"delivered",true],[true,true,"cancelled",true],[true,true,"pending_delivery",true],[true,true,"completed",true],[true,false,"delivered",false],[false,true,"delivered",false]]){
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

test("a placed order takes the place of the checkout in the history and is handed to its page",async()=>{
 const pushed=[],replaced=[],handed=[],placed=order("new");
 const r=checkout({onNavigate:href=>pushed.push(href),onReplace:href=>{assert.equal(handed.length,1);replaced.push(href)},services:{
  createStoreCheckout:async()=>placed,storeOrderHref:()=>"/store/orders/new/vi",rememberPlacedOrder:(...args)=>handed.push(args)}});
 r.render("Checkout");await r.settle();await confirm(r).props.onClick();await tick();
 assert.deepEqual(replaced,["/store/orders/new/vi"]);assert.deepEqual(pushed,[]);
 assert.deepEqual(handed,[[placed,"guest"]]);r.dispose();
});

test("returning to an already completed buy again URL shows an ended session without retries or cart checkout",async()=>{
 const storage=new Map();let prepares=0,creates=0;
 const r=buyAgainCheckout({storage,services:{prepareBuyAgain:async()=>{prepares++;throw Error("must_not_prepare")},createStoreCheckout:async()=>{creates++;return order("duplicate")}}});
 r.render("Checkout");await r.settle();
 const state=nodes(r.tree).find(n=>n.type==="DataState"&&/Phiên mua lại/.test(n.props.title));
 assert.ok(state);assert.equal(state.props.state,"empty");
 assert.ok(nodes(r.tree).some(n=>n.type==="Button"&&text(n).trim()==="Đơn hàng của tôi"));assert.equal(confirm(r),undefined);
 assert.equal(issues(r,/Chưa thể kiểm tra sản phẩm/).length,0);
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
 const login=linkTo(expired,"/api/auth/login");
 assert.ok(login);
 const returnTo=new URL(login.props.href,"https://example.test").searchParams.get("returnTo");
 assert.equal(returnTo,"/store/checkout/vi?source=buy-again");expired.dispose();
 const resumed=buyAgainCheckout({storage,searchState:{value:new URL(returnTo,"https://example.test").search},services:{createStoreCheckout:async()=>order("new")}});
 resumed.render("Checkout");await resumed.settle();
 assert.ok(nodes(resumed.tree).some(n=>n.type==="ProductRow"&&n.props.name==="Fresh name"));
 assert.equal(resumed.context.ui.cart[PRODUCT_ID]?.quantity,7);resumed.dispose();
});


test("successful buy again stays locked while order navigation is pending",async()=>{
 const payloads=[],navigated=[];
 const r=buyAgainCheckout({onReplace:href=>navigated.push(href),services:{createStoreCheckout:async payload=>{payloads.push(payload);return order("new")},storeOrderHref:()=>"/new"}});
 r.render("Checkout");await r.settle();
 const originalSubmit=confirm(r).props.onClick;
 await originalSubmit();await r.settle();
 // Next navigation may not unmount checkout immediately after the API succeeds.
 assert.equal(confirm(r),undefined);
 await originalSubmit();await r.settle();
 assert.equal(payloads.length,1);assert.deepEqual(navigated,["/new"]);
 assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,7);
 r.context.ui.locale="en";r.render();await r.settle();
 assert.equal(confirm(r),undefined);
 await originalSubmit();assert.equal(payloads.length,1);r.dispose();
});

test("successful buy again recovery cannot submit a new order before navigation",async()=>{
 const storage=new Map([["nfv_store_buy_again_v1",JSON.stringify({owner:"A",orderId:SOURCE_ORDER,sessionId:SOURCE_SESSION,products:{[PRODUCT_ID]:unitCartLine(2)}})]]),payloads=[];
 const first=buyAgainCheckout({storage,services:{createStoreCheckout:async payload=>{payloads.push(payload);throw Error("offline")}}});
 first.render("Checkout");await first.settle();await confirm(first).props.onClick();first.dispose();
 const next=buyAgainCheckout({storage,services:{createStoreCheckout:async payload=>{payloads.push(payload);return order("new")},storeOrderHref:()=>"/new"}});
 next.render("Checkout");await next.settle();
 const replay=confirm(next).props.onClick;await replay();await next.settle();
 assert.equal(confirm(next),undefined);await replay();
 assert.equal(payloads.length,2);assert.equal(JSON.stringify(payloads[0]),JSON.stringify(payloads[1]));next.dispose();
});

function memberCheckout(options={}){
 const auth=options.auth??{status:"authenticated",session:{subject:"A"}};
 return checkout({...options,auth,context:{accountSessionKey:auth.session?.subject??"guest",ui:{locale:"vi",cart:{[PRODUCT_ID]:unitCartLine(1)},applyCSA:{},cartProductState:{[PRODUCT_ID]:"ready"},cartProductNotice:{},accountFetchState:{address:"ready"}},data:{authenticated:true,storeProducts:{[PRODUCT_ID]:product},shippingAddress:{name:"A",phone:guest.phone,provinceCode:"66",wardCode:"1",detail:guest.address,updatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:ADDRESS_VERSION,isSupported:true}},...options.context}});
}
test('frozen checkout is a definite rejection and leaves no pending order recovery',async()=>{
 const storage=new Map();let calls=0;
 const r=addressCheckout({storage,services:{createStoreCheckout:async()=>{calls++;const error=new ApiError(409);error.code='store_membership_frozen';throw error}}});
 try{r.render('Checkout');await r.settle();await confirm(r).props.onClick();await tick();r.render();
  assert.match(text(r.tree),/đóng băng/);assert.doesNotMatch(text(r.tree),/Chưa xác định được kết quả/);
  assert.equal(storage.has('nfv_store_checkout_intent_v1:A'),false);assert.equal(storage.has('nfv_store_checkout_pending_owner_v1'),false);assert.equal(calls,1);
 }finally{r.dispose()}
});

/** The delivery dates as radio buttons. */
const dateInputs=r=>{const days=deliveryDates(r);return (days?.dates??[]).map(day=>({note:day.note,props:{value:day.value,checked:day.value===days.value,disabled:days.disabled,onChange:()=>days.onChange(day.value)}}));};
const chooseDate=async(r,index)=>{dateInputs(r)[index].props.onChange();r.render();await r.settle();};
const checkoutTotal=r=>checkoutRow(r,'Tổng đơn hàng')?.value;
function authoritativeQuote(input,{fee=17000,subtotal=40000}={}){
 return {deliveryDate:input.delivery_date,shippingDiscountReason:fee===0?'csa_companion_delivery':null,subtotalVnd:subtotal,shippingFeeVnd:fee,totalVnd:subtotal+fee,shippingAddressUpdatedAt:input.guest?null:'2026-11-01T00:00:00Z',shippingAddressVersion:input.guest?undefined:ADDRESS_VERSION,lines:input.lines.map(line=>({product_id:line.product_id,quantity:line.quantity,use_quota:line.use_quota,expected_unit_price_vnd:40000,expected_available_quantity:10,expected_quota_quantity:0}))};
}
test('Buy Again explains an order line above the Store limit even when current stock is sufficient',async()=>{
 const r=buyAgainCheckout({services:{prepareBuyAgain:async()=>[{productId:PRODUCT_ID,quantity:1000,name:"Rau",reason:null,product:{...product,available_quantity:1500}}]}});
 try{
  r.render('Checkout');await r.settle();
  const messages=issues(r).map(n=>n.props.message);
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
  await chooseDate(r,3);assert.equal(checkoutTotal(r),'40000');assert.equal(checkoutRow(r,'Phí giao hàng').value,'Miễn phí');assert.equal(checkoutRow(r,'Phí giao hàng').caption,'Giao kèm đợt CSA');
  await chooseDate(r,4);assert.equal(checkoutTotal(r),'70000');assert.equal(requests.length,0);assert.equal(confirm(r).props.loading,false);
  await confirm(r).props.onClick();assert.equal(requests.length,1);assert.equal(sent[0].delivery_date,'2026-11-05');assert.equal(sent[0].expected_shipping_fee_vnd,30000);assert.equal(sent[0].expected_total_vnd,70000);
 }finally{r.dispose()}
});
test('rapid delivery choices remain local including reselecting the current day',async()=>{
 const calls=[];const r=memberCheckout({autoSelect:false,services:{getStoreQuote:async input=>{calls.push(input);return authoritativeQuote(input,{fee:30000})}}});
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
  assert.equal(checkoutTotal(r),'70000');assert.equal(sent.length,0);assert.equal(storage.has('nfv_store_checkout_intent_v1:guest'),false);assert.equal(confirm(r).props.disabled,false);assert.ok(issues(r,/Chưa thể tính đơn hàng/).length);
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
 const resumed=checkout({storage,services:{getStoreQuote:async()=>{throw Error('must not quote legacy')},createStoreCheckout:async()=>{throw Error('must not submit legacy')}}});resumed.render('Checkout');await resumed.settle();assert.ok(issues(resumed,/Không thể khôi phục/).length);assert.equal(storage.get(key),before);assert.equal(sent.length,1);assert.equal(confirm(resumed).props.disabled,true);resumed.dispose();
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
 const r=memberCheckout({services:{getStoreQuote:input=>++reads===1?old.promise:Promise.resolve(authoritativeQuote(input,{fee:30000})),createStoreCheckout:async p=>{sent.push(p);return order()},storeOrderHref:()=>'/done'}});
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
 const failed=issueAction(r,/^Chưa thể tải ngày giao\.$/);assert.ok(failed);failed.onClick();await r.settle();assert.equal(dateInputs(r).length,8);assert.equal(dateInputs(r).filter(day=>day.note==='Miễn phí').length,1);assert.equal(dateInputs(r)[6].props.checked,false);r.dispose();
});
test('guest address edits stay local and unmount discards an in-flight Continue quote',async()=>{
 let calls=0,submits=0;const late=deferred();const r=checkout({autoSelect:false,services:{getStoreQuote:()=>{calls++;return late.promise},createStoreCheckout:async()=>{submits++;return order()}}});
 r.render('Checkout');await r.settle();fillGuest(r,{...guest,phone:''});r.render();await chooseDate(r,0);assert.equal(calls,0);assert.equal(confirm(r).props.disabled,false);
 fillGuest(r,guest);r.render();await r.settle();assert.equal(calls,0);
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
 const late=deferred();const r=checkout({services:{createStoreCheckout:()=>late.promise}});r.render('Checkout');await r.settle();const submit=confirm(r).props.onClick();r.render();r.flush();assert.equal(r.context.ui.checkoutLocked,true);assert.equal(guestForm(r).disabled,true);assert.equal(dateInputs(r)[0].props.disabled,true);assert.equal(dateInputs(r)[0].props.checked,true);late.reject(Error('offline'));await submit;r.render();await r.settle();assert.equal(r.context.ui.checkoutLocked,true);r.dispose();assert.equal(r.context.ui.checkoutLocked,false);
});

test('member address editing is disabled during checkout and restored after definite rejection',async()=>{
 const late=deferred(),failure=new ApiError(409);failure.code='store_stock_changed';
 const r=memberCheckout({services:{createStoreCheckout:()=>late.promise}});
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
 return new Map([[CONTINUATION_KEY,JSON.stringify({version:1,id:CONTINUATION_ID,owner:CONTINUATION_OWNER,createdAt:Date.now(),returnTo,draft:{kind:'store',mode:'cart',buyAgainSessionId:null,deliveryDate:'2026-11-03',quota:{},...draft}})]]);
}
const continuationAuth=subject=>({status:'authenticated',session:{subject},lastConfirmedSubject:subject});
/** An old account without a phone number: the one trip checkout still makes to the account. */
const withoutPhone=r=>{r.context.data.shippingAddress.phone='';return r};
const addPhone=r=>nodes(r.tree).find(node=>node.type==='Button'&&text(node).trim()==='Thêm số điện thoại')?.props;
/** The saved checkout the account page will return to. */
const tripResume=href=>new URL(new URL(href,'https://site.test').searchParams.get('returnTo'),'https://site.test').searchParams.get('resume');

test('restored delivery outside the current calendar is retained as invalid without auto submission',async()=>{
 let submits=0,quotes=0;
 const r=memberCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage:continuationStorage({deliveryDate:'2026-10-01'}),autoSelect:false,search:'?resume='+CONTINUATION_ID,services:{getStoreQuote:async()=>{quotes++;throw Error('must choose date')},createStoreCheckout:async()=>{submits++}}});
 try{
  r.render('Checkout');await r.settle();
  assert.match(text(r.tree),/không còn hợp lệ/);assert.equal(confirm(r).props.disabled,true);
  assert.equal(quotes,0);assert.equal(submits,0);
 }finally{r.dispose()}
});

test('the trip to add a phone number stores the choices, and a storage failure keeps checkout in place',async()=>{
 const storage=new Map(),navigations=[];
 const r=withoutPhone(memberCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,onNavigate:href=>navigations.push(href)}));
 try{
  r.render('Checkout');await r.settle();addPhone(r).onClick();
  assert.equal(navigations.length,1);
  const saved=JSON.parse(storage.get(CONTINUATION_KEY));
  assert.equal(tripResume(navigations[0]),saved.id);assert.equal(saved.owner,CONTINUATION_OWNER);
  assert.equal(saved.draft.deliveryDate,DELIVERY_DATE);
 }finally{r.dispose()}
 const broken=new Map(),next=[];
 const failure=withoutPhone(memberCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage:broken,onNavigate:href=>next.push(href)}));
 try{
  failure.render('Checkout');await failure.settle();broken.set=()=>{throw Error('blocked storage')};
  addPhone(failure).onClick();failure.render();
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
 const first=memberCheckout({auth,storage,services:{createStoreCheckout:async payload=>{sent.push(payload);throw new ApiError(0)}}});
 first.render('Checkout');await first.settle();await confirm(first).props.onClick();await first.settle();first.dispose();
 const intentKey=[...storage.keys()].find(key=>key.startsWith('nfv_store_checkout_intent_v1:'));
 const before=storage.get(intentKey);
 storage.set(CONTINUATION_KEY,continuationStorage({deliveryDate:'2026-11-07'}).get(CONTINUATION_KEY));
 const next=memberCheckout({auth,storage,search:'?resume='+CONTINUATION_ID,services:{getStoreQuote:async()=>assert.fail('editable preview cannot supersede recovery'),createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done'}});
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
 const r=memberCheckout({autoSelect:false,services:{
  getStoreDeliveryDates:async()=>({serverTime:'2026-11-01T00:00:00Z',dates:[{date:'2026-11-01',freeShipping:false},{date:'2026-11-02',freeShipping:true}]}),
  getStoreQuota:async()=>({active:true,products:[{productId:'g',availableUnits:1}]}),
  getStoreQuote:input=>{quotes.push(input);return pending.promise},createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done',
 }});
 r.context.data.storeProducts[PRODUCT_ID]={...product,csa_quota_group:{id:'g',cost:1}};
 const checkbox=()=>csaChoice(r);
 try{
  r.render('Checkout');await r.settle();await chooseDate(r,0);assert.equal(checkoutTotal(r),'70000');
  await chooseDate(r,1);assert.equal(checkoutTotal(r),'40000');
  checkbox().onChange(true);r.render();await r.settle();assert.equal(checkoutTotal(r),'0');
  assert.equal(quotes.length,0);assert.equal(confirm(r).props.disabled,false);assert.equal(confirm(r).props.loading,false);
  confirm(r).props.onClick();confirm(r).props.onClick();r.render();assert.equal(quotes.length,1);assert.equal(sent.length,0);assert.equal(confirm(r).props.loading,true);
  assert.equal(checkbox().disabled,true);assert.equal(dateInputs(r)[0].props.disabled,true);
  const response=authoritativeQuote(quotes[0],{fee:0,subtotal:0});response.lines[0].expected_quota_quantity=1;
  pending.resolve(response);await r.settle();assert.equal(sent.length,1);assert.equal(sent[0].delivery_date,'2026-11-02');assert.equal(sent[0].lines[0].expected_quota_quantity,1);
 }finally{r.dispose()}
});

test('Continue detects changed CSA allocation even when total and shipping stay equal',async()=>{
 const second='22222222-2222-4222-8222-222222222222',sent=[];let reads=0;
 const r=memberCheckout({services:{getStoreQuota:async()=>({active:true,products:[{productId:'g',availableUnits:1}]}),getStoreQuote:async input=>{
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


test("order retry presents the same cancellation key after a same-owner session check",async()=>{
 const auth={status:"authenticated",session:{subject:"A"},lastConfirmedSubject:"A"};
 const keys=[];
 const snapshot=order("ORDER",{status:"pending_review"});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{auth,services:{
  getStoreOrder:async()=>snapshot,
  cancelStoreOrder:async(_id,key)=>{keys.push(key);if(keys.length===1)throw new ApiError(0);return order("ORDER",{status:"cancelled"})},
 }});
 const button=label=>nodes(r.tree).find(n=>n.type==="Button"&&text(n)===label);
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"ORDER"},locale:"vi",initialOrder:snapshot});await r.settle();
  await cancelOrder(r);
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
 const first=order("OLD-ORDER",{status:"pending_review"});
 const next=order("NEXT-ORDER",{status:"pending_review"});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{auth,services:{
  getStoreOrder:async()=>next,
  cancelStoreOrder:(_id,key)=>{keys.push(key);return pending.promise},
 }});
 const button=label=>nodes(r.tree).find(n=>n.type==="Button"&&text(n)===label);
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:first.id},locale:"vi",initialOrder:first});await r.settle();
  await cancelOrder(r);
  assert.equal(keys.length,1);
  Object.assign(auth,{status:"checking",session:null});r.render();r.flush();
  assert.equal(heading(r.tree),"Đơn hàng");
  Object.assign(auth,{status:"authenticated",session:{subject:"B"},lastConfirmedSubject:"B"});
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:next.id},locale:"vi"});await r.settle();
  pending.reject(new ApiError(0));await r.settle();
  assert.equal(heading(r.tree),"Đơn NEXT-ORDER");
  assert.equal(button("Thử lại"),undefined);
  assert.equal(button("Hủy đơn")?.props.disabled,false);
  assert.equal(keys.length,1);
 }finally{r.dispose()}
});

test("order conflict refresh clears mutation busy and permits the next allowed action",async()=>{
 const item=order("A",{status:"pending_review",paymentStatus:"unconfirmed",totalVnd:40000});let calls=0,gets=0;const refreshed=deferred();
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>{gets++;return refreshed.promise},cancelStoreOrder:async()=>{if(++calls===1)throw new ApiError(409);return {...item,status:"cancelled",allowedActions:[]}}}});
 r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();
 const cancel=()=>nodes(r.tree).find(n=>n.type==="Button"&&text(n)==="Hủy đơn");
 await cancelOrder(r);assert.equal(gets,1);assert.equal(cancel().props.disabled,true);refreshed.resolve(item);await r.settle();assert.equal(cancel().props.disabled,false);
 await cancelOrder(r);assert.equal(calls,2);assert.equal(cancel(),undefined);r.dispose();
});

test("timeline follows actual timestamps, payment included",async()=>{
 const item=order("A",{status:"completed",paymentStatus:"received",paymentMethod:"cash",totalVnd:40000,
  confirmedAt:"2026-11-01T00:01:00Z",deliveredAt:"2026-11-01T00:03:00Z",paymentReceivedAt:"2026-11-01T00:02:00Z"});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx");
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();
  const {events}=nodes(r.tree).find(n=>n.type==="OrderTimeline").props;
  assert.equal(events.map(event=>event.timeText).join(),"01/11/2026 · 07:03,01/11/2026 · 07:02,01/11/2026 · 07:01,01/11/2026 · 07:00");
 }finally{r.dispose()}
});

test("cancelling before confirmation shows the cancelled state without refund actions",async()=>{
 const item=order("A",{status:"pending_review",paymentStatus:"unconfirmed",totalVnd:40000});
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{cancelStoreOrder:async()=>({...item,status:"cancelled",allowedActions:[]})}});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();
  await cancelOrder(r);
  assert.ok(isCancelled(r.tree));
  assert.equal(nodes(r.tree).some(n=>n.type==="Button"&&/hoàn tiền/.test(text(n))),false);
 }finally{r.dispose()}
});

const recoveryOrder=()=>order("A",{status:"pending_review",paymentStatus:"unconfirmed",totalVnd:40000});
const recoveryCancel=tree=>nodes(tree).find(n=>n.type==="Button"&&text(n)==="Hủy đơn");
const recoveryRead=tree=>nodes(tree).find(n=>n.type==="DataState"&&n.props.state==="errorInline");

test("failed focus refresh disables cancellation until an explicit GET recovery",async()=>{
 const item=recoveryOrder(),pending=deferred();let reads=0,posts=0;
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:()=>++reads===1?Promise.reject(Error("offline")):pending.promise,cancelStoreOrder:async()=>{posts++;return {...item,status:"cancelled",allowedActions:[]}}}});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();r.focus();await r.settle();
  assert.equal(recoveryCancel(r.tree).props.disabled,true);assert.equal(posts,0);
  recoveryRead(r.tree).props.onAction();r.render();assert.equal(recoveryCancel(r.tree).props.disabled,true);
  pending.resolve(item);await r.settle();assert.equal(posts,0);assert.equal(recoveryCancel(r.tree).props.disabled,false);
  await cancelOrder(r);assert.equal(posts,1);
 }finally{pending.resolve(item);r.dispose()}
});

test("unknown cancellation preserves intent across failed GET recovery",async()=>{
 const item=recoveryOrder(),read=deferred(),replay=deferred(),calls=[];let reads=0;
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:()=>++reads===1?Promise.reject(Error("offline")):read.promise,cancelStoreOrder:async(id,key)=>{calls.push([id,key]);if(calls.length===1)throw new ApiError(0);return replay.promise}}});
 const retry=()=>nodes(r.tree).find(n=>n.type==="Button"&&text(n)==="Thử lại");
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();await cancelOrder(r);
  assert.equal(calls.length,1);assert.match(text(r.tree),/chưa rõ|unknown/i);
  r.focus();await r.settle();assert.equal(retry().props.disabled,true);
  const error=recoveryRead(r.tree);assert.ok(error);error.props.onAction();r.render();assert.equal(retry().props.disabled,true);
  read.resolve(item);await r.settle();assert.equal(calls.length,1);assert.equal(retry().props.disabled,false);
  const click=retry().props.onClick;click();click();await r.settle();assert.equal(calls.length,2);assert.deepEqual(calls[1],calls[0]);assert.equal(calls[0][0],"A");assert.match(calls[0][1],/^[0-9a-f-]{36}$/);
  replay.resolve({...item,status:"cancelled"});await r.settle();assert.equal(retry(),undefined);
 }finally{read.resolve(item);replay.resolve(item);r.dispose()}
});

test("GET recovery cannot reuse a saved cancel action after cancellation becomes invalid",async()=>{
 const item=recoveryOrder();let reads=0,posts=0;
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>{if(++reads===1)throw Error("offline");return {...item,status:"pending_delivery",allowedActions:[]}},cancelStoreOrder:async()=>{posts++;return item}}});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi",initialOrder:item});await r.settle();const savedCancel=nodes(r.tree).find(n=>n.type==="CancelOrderDialog");
  r.focus();await r.settle();const recovery=recoveryRead(r.tree);assert.ok(recovery,"detail must expose GET recovery");recovery.props.onAction();await r.settle();
  assert.equal(recoveryCancel(r.tree),undefined);savedCancel.props.onConfirm();await r.settle();assert.equal(posts,0);
  assert.equal(recoveryCancel(r.tree),undefined);
 }finally{r.dispose()}
});


test("direct order detail keeps one centered loader until address names settle",async()=>{
 const names=deferred(),r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>order(),resolveAdministrativeAddressNames:()=>names.promise}});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi"});await r.settle();
  assert.equal(nodes(r.tree).filter(n=>n.type==="DataState"&&n.props.state==="loading").length,1);
  assert.ok(!nodes(r.tree).some(n=>n.type==="OrderDetailLayout"));
  names.resolve({provinceName:"Tỉnh thử",wardName:"Phường thử"});await r.settle();
  assert.ok(text(r.tree).includes("12 Đường thử, Phường thử, Tỉnh thử"));
  assert.ok(!nodes(r.tree).some(n=>n.type==="DataState"&&n.props.state==="loading"));
 }finally{r.dispose()}
});

test("order address lookup failure leaves the loader and hides the codes",async()=>{
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{services:{getStoreOrder:async()=>order(),resolveAdministrativeAddressNames:async()=>{throw Error("offline")}}});
 try{
  r.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"vi"});await r.settle();
  assert.ok(text(r.tree).includes("12 Đường thử"));assert.ok(!text(r.tree).includes("12 Đường thử,"));
  assert.ok(!nodes(r.tree).some(n=>n.type==="DataState"&&n.props.state==="loading"));
 }finally{r.dispose()}
});


test("checkout exposes product retry while delivery calendar is still pending",async()=>{
 const held=deferred();let retries=0;
 const r=checkout({services:{getStoreDeliveryDates:()=>held.promise}});
 r.context.ui.cartProductState[PRODUCT_ID]="error";
 r.context.retryCartProduct=()=>{retries++};
 try{
  r.render("Checkout");await r.settle();
  const retry=issueAction(r,/^Chưa thể làm mới sản phẩm$/);
  assert.ok(retry,"pending calendar must not hide product recovery");
  retry.onClick();assert.equal(retries,1);
  assert.equal(confirm(r).props.disabled,true);
 }finally{r.dispose()}
});

for(const status of ['guest','expired'])for(const source of ['', 'buy-again'])test(`member resume with ${status} preserves exact login destination (${source||'cart'})`,async()=>{
 const returnTo='/store/checkout/vi'+(source?'?source=buy-again':''),search=(source?'?source=buy-again&':'?')+'resume='+CONTINUATION_ID;
 const storage=continuationStorage({...(source?{mode:'buy-again',buyAgainSessionId:SOURCE_SESSION,buyAgainOrderId:SOURCE_ORDER}:{}),deliveryDate:'2026-11-09',quota:{[PRODUCT_ID]:true}},returnTo);
 let creates=0,quotes=0,prepares=0;
 const r=checkout({storage,search,auth:{status,session:null},autoSelect:false,services:{getStoreQuote:async()=>{quotes++;throw Error('private quote must not run')},prepareBuyAgain:async()=>{prepares++;return []},createStoreCheckout:async()=>{creates++;return order()}}});
 try{
  r.render('Checkout');await r.settle();
  assert.equal(!!guestForm(r),false);assert.equal(confirm(r),undefined);
  const login=linkTo(r,'/api/auth/login?');
  assert.ok(login);assert.equal(new URL(login.props.href,'https://site.test').searchParams.get('returnTo'),'/store/checkout/vi'+search);
  assert.equal(dateInputs(r).some(node=>node.props.checked),false);assert.equal(r.context.ui.applyCSA[PRODUCT_ID],undefined);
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
  assert.equal(!!guestForm(r),false);assert.equal(confirm(r),undefined);
  assert.ok(linkTo(r,'/api/auth/login?'));assert.equal(creates,0);
 }finally{r.dispose()}
});

for(const status of ['guest','checking'])test(`a stale member confirmation callback cannot create an order after ${status}`,async()=>{
 let creates=0,quotes=0;const r=memberCheckout({auth:continuationAuth(CONTINUATION_OWNER),services:{getStoreQuote:async input=>{quotes++;return authoritativeQuote(input,{fee:30000})},createStoreCheckout:async()=>{creates++;return order()}}});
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
  r.render('Checkout');await r.settle();assert.ok(!!guestForm(r));
  assert.equal(confirm(r).props.disabled,false);await confirm(r).props.onClick();assert.equal(sent.length,1);assert.ok(sent[0].guest);
 }finally{r.dispose()}
});

test('guest submitted recovery takes priority over member continuation URL and replays its exact payload',async()=>{
 const storage=new Map(),sent=[];
 const first=checkout({storage,services:{createStoreCheckout:async payload=>{sent.push(payload);throw Error('uncertain')}}});
 first.render('Checkout');await first.settle();await confirm(first).props.onClick();first.dispose();
 storage.set(CONTINUATION_KEY,continuationStorage({deliveryDate:'2026-11-09'}).get(CONTINUATION_KEY));
 const original=storage.get('nfv_store_checkout_intent_v1:guest');
 const r=checkout({storage,search:'?resume='+CONTINUATION_ID,services:{getStoreQuote:async()=>assert.fail('recovery cannot preview'),createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done'}});
 try{
  r.render('Checkout');await r.settle();assert.match(text(r.tree),/Kiểm tra đơn đã gửi/);assert.equal(dateInputs(r).some(node=>node.props.checked),false);
  assert.equal(storage.get('nfv_store_checkout_intent_v1:guest'),original);assert.equal(sent.length,1);
  await confirm(r).props.onClick();assert.equal(JSON.stringify(sent[1]),JSON.stringify(sent[0]));assert.equal(storage.has('nfv_store_checkout_intent_v1:guest'),false);
 }finally{r.dispose()}
});

test('bare member checkout does not adopt a stale editable continuation',async()=>{
 const storage=continuationStorage({deliveryDate:'2026-11-09',quota:{[PRODUCT_ID]:true}});let quotes=0;
 const r=memberCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,services:{getStoreQuote:async()=>{quotes++;throw Error('no automatic preview')}}});
 try{
  r.render('Checkout');await r.settle();assert.equal(dateInputs(r).some(node=>node.props.checked),false);
  assert.equal(r.context.ui.applyCSA[PRODUCT_ID],undefined);assert.equal(quotes,0);
 }finally{r.dispose()}
});

const addressEdit=r=>nodes(r.tree).find(node=>node.type==='Button'&&text(node).trim()==='Sửa địa chỉ')?.props;
test('BFCache return supports repeated trips to the account with fresh nonce and persists later selections',async()=>{
 const storage=new Map(),navigated=[],sent=[];
 const r=withoutPhone(memberCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,onNavigate:href=>navigated.push(href),services:{getStoreQuote:async input=>authoritativeQuote(input,{fee:30000}),createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done'}}));
 try{
  r.render('Checkout');await r.settle();await chooseDate(r,1);addPhone(r).onClick();
  const first=JSON.parse(storage.get(CONTINUATION_KEY));assert.equal(new URL(r.href,'https://site.test').searchParams.get('resume'),first.id);
  assert.equal(tripResume(navigated[0]),first.id);
  r.pageShow();r.render();await r.settle();assert.equal(dateInputs(r).find(node=>node.props.checked).props.value,'2026-11-02');assert.equal(sent.length,0);
  await chooseDate(r,3);assert.equal(JSON.parse(storage.get(CONTINUATION_KEY)).draft.deliveryDate,'2026-11-04');
  addPhone(r).onClick();const second=JSON.parse(storage.get(CONTINUATION_KEY));
  assert.notEqual(second.id,first.id);assert.equal(tripResume(navigated[1]),second.id);
  r.context.data.shippingAddress={...r.context.data.shippingAddress,phone:guest.phone};
  r.pageShow();r.render();await r.settle();
  assert.equal(new URL(r.href,'https://site.test').searchParams.get('resume'),second.id);assert.equal(dateInputs(r).find(node=>node.props.checked).props.value,'2026-11-04');
  await chooseDate(r,4);assert.equal(JSON.parse(storage.get(CONTINUATION_KEY)).id,second.id);assert.equal(JSON.parse(storage.get(CONTINUATION_KEY)).draft.deliveryDate,'2026-11-05');
  await confirm(r).props.onClick();await r.settle();assert.equal(sent.length,1);assert.equal(storage.has(CONTINUATION_KEY),false);assert.equal(new URL(r.href,'https://site.test').searchParams.has('resume'),false);
 }finally{r.dispose()}
});

test('an old editable update cannot overwrite a replacement continuation',async()=>{
 const storage=continuationStorage(),r=memberCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,search:'?resume='+CONTINUATION_ID});
 try{
  r.render('Checkout');await r.settle();
  dateInputs(r)[4].props.onChange();r.render();r.flush();
  const replacement={...JSON.parse(storage.get(CONTINUATION_KEY)),id:CONTINUATION_OTHER,draft:{kind:'store',mode:'cart',buyAgainSessionId:null,deliveryDate:'2026-11-08',quota:{}}};
  const raw=JSON.stringify(replacement);storage.set(CONTINUATION_KEY,raw);await tick();r.render();await r.settle();
  assert.equal(storage.get(CONTINUATION_KEY),raw);assert.match(text(r.tree),/đã hết hạn hoặc được thay thế/);
  assert.equal(confirm(r),undefined);assert.equal(new URL(r.href,'https://site.test').searchParams.has('resume'),false);
 }finally{r.dispose()}
});

test('successful checkout completion cannot delete a newer editable continuation',async()=>{
 const storage=continuationStorage(),pending=deferred();let creates=0;
 const r=memberCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,search:'?resume='+CONTINUATION_ID,services:{getStoreQuote:async input=>authoritativeQuote(input,{fee:30000}),createStoreCheckout:()=>{creates++;return pending.promise},storeOrderHref:()=>'/done'}});
 try{
  r.render('Checkout');await r.settle();const action=confirm(r).props.onClick();await tick();r.render();assert.equal(creates,1);
  const replacement={...JSON.parse(continuationStorage().get(CONTINUATION_KEY)),id:CONTINUATION_OTHER};const raw=JSON.stringify(replacement);storage.set(CONTINUATION_KEY,raw);
  pending.resolve(order());await action;await r.settle();assert.equal(storage.get(CONTINUATION_KEY),raw);assert.equal(new URL(r.href,'https://site.test').searchParams.has('resume'),false);
 }finally{pending.resolve(order());r.dispose()}
});

for(const locale of ['en','vi'])test(`member continuation adapts to ${locale} and fetches a new localized quote`,async()=>{
 const from=locale==='en'?'vi':'en',storage=continuationStorage({},'/store/checkout/'+from),quotes=[];
 const r=memberCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,search:'?resume='+CONTINUATION_ID,services:{getStoreQuote:async input=>{quotes.push(input);return authoritativeQuote(input,{fee:30000})}}});
 try{
  r.context.ui.locale=locale;r.setHref('/store/checkout/'+locale+'?resume='+CONTINUATION_ID);r.render('Checkout');await r.settle();
  assert.equal(dateInputs(r).find(node=>node.props.checked)?.props.value,'2026-11-03');assert.equal(quotes.length,1);assert.equal(quotes[0].locale,locale);
  assert.equal(JSON.parse(storage.get(CONTINUATION_KEY)).returnTo,'/store/checkout/'+locale);
 }finally{r.dispose()}
});

for(const invalidation of ['expired','replaced','malformed'])test(`submission rechecks an unchanged restored draft after its continuation is ${invalidation}`,async()=>{
 const storage=continuationStorage(),sent=[],quotes=[];
 const r=memberCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,search:'?resume='+CONTINUATION_ID,services:{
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
  const restart=nodes(r.tree).find(node=>node.type==='Button'&&text(node).trim()==='Kiểm tra lại lựa chọn');
  assert.ok(restart);restart.props.onClick();r.render();await r.settle();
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
  const restart=nodes(r.tree).find(node=>node.type==='Button'&&text(node).trim()==='Đơn hàng của tôi');
  assert.ok(restart);assert.equal(restart.props.href,'/account/vi?tab=orders');
  assert.ok(issues(r).length);
  await confirm(r).props.onClick();assert.equal(creates,0);assert.equal(quotes,0);
  assert.equal(r.context.ui.cart[PRODUCT_ID]?.quantity,7);assert.equal(r.context.ui.applyCSA[PRODUCT_ID],true);
  assert.equal([...storage.keys()].some(key=>key.startsWith('nfv_store_checkout_intent_v1:')),false);
 }finally{r.dispose()}
});

for(const invalidation of ['replaced','expired','malformed','wrong-owner','wrong-route'])test(`FE-R10 the account trip rejects ${invalidation} continuation before any render`,async()=>{
 const storage=continuationStorage(),navigations=[],orders=[];
 const r=memberCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,search:'?resume='+CONTINUATION_ID,onNavigate:href=>navigations.push(href),services:{createStoreCheckout:async payload=>{orders.push(payload);return order()}}});
 withoutPhone(r);
 try{
  r.render('Checkout');await r.settle();
  const edit=addPhone(r);
  assert.ok(edit);const captured=edit.onClick,saved=JSON.parse(storage.get(CONTINUATION_KEY));
  const replacement=invalidation==='malformed'?'invalid JSON':JSON.stringify({...saved,...(invalidation==='replaced'?{id:CONTINUATION_OTHER}:invalidation==='expired'?{createdAt:Date.now()-30*60*1000}:invalidation==='wrong-owner'?{owner:CONTINUATION_OTHER}:{returnTo:'/store/checkout/en?source=buy-again',draft:{...saved.draft,mode:'buy-again',buyAgainSessionId:SOURCE_SESSION,buyAgainOrderId:SOURCE_ORDER}})});
  storage.set(CONTINUATION_KEY,replacement);
  captured();
  assert.equal(navigations.length,0);assert.equal(orders.length,0);
  if(!['expired','malformed'].includes(invalidation))assert.equal(storage.get(CONTINUATION_KEY),replacement);
  assert.equal([...storage.keys()].some(key=>key.startsWith('nfv_store_checkout_intent_v1:')),false);
  r.render();await r.settle();const feedback=nodes(r.tree).find(node=>node.type==='DataState'&&node.props.state==='error');
  assert.match(feedback.props.description,/đã hết hạn hoặc được thay thế/);assert.ok(nodes(r.tree).some(node=>node.type==='Button'&&text(node).trim()==='Kiểm tra lại lựa chọn'));
  assert.equal(r.href,'/store/checkout/vi');
 }finally{r.dispose()}
});

for(const outcome of ['definitive','ambiguous'])test(`FE-R11 retires editable resume synchronously before ${outcome} checkout response`,async()=>{
 const storage=continuationStorage(),attempts=[],snapshots=[];
 const r=memberCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,search:'?resume='+CONTINUATION_ID,fetcher:async()=>detailResponse(),services:{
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
 const r=memberCheckout({auth:continuationAuth(CONTINUATION_OWNER),storage,autoSelect:false,search:'?resume='+CONTINUATION_ID,services:{getStoreQuote:async input=>authoritativeQuote(input,{fee:30000}),createStoreCheckout:async()=>{mutations++;return order()}}});
 try{
  r.render('Checkout');await r.settle();const before=storage.get(CONTINUATION_KEY),set=storage.set.bind(storage);
  storage.set=(key,value)=>{if(key.startsWith('nfv_store_checkout_intent_v1:'))throw Error('storage blocked');return set(key,value)};
  await confirm(r).props.onClick();assert.equal(mutations,0);assert.equal(storage.get(CONTINUATION_KEY),before);
  assert.equal(new URL(r.href,'https://site.test').searchParams.get('resume'),CONTINUATION_ID);
 }finally{r.dispose()}
});

const NEW_VERSION='c'.repeat(64);
/** What the editor does once the account has the new address. */
const saveAddress=(r,change={})=>{
 r.context.data.shippingAddress={name:'Khách thử',phone:guest.phone,provinceCode:'77',wardCode:'2',detail:'5 Đường mới',updatedAt:'2026-11-02T00:00:00Z',shippingAddressVersion:NEW_VERSION,isSupported:true,shippingFeeVnd:'50000',...change};
 addressEditor(r).onSaved();r.render();
};
const withoutAddress=r=>{r.context.data.shippingAddress=null;return r};
/** A member checkout that collects every order and navigation. */
const watchedCheckout=(services={},options={})=>{
 const orders=[],navigations=[];
 const r=memberCheckout({auth:continuationAuth(CONTINUATION_OWNER),onNavigate:href=>navigations.push(href),...options,services:{
  createStoreCheckout:async payload=>{orders.push(payload);return order()},storeOrderHref:()=>'/done',...services,
 }});
 return {r,orders,navigations};
};
test('a member edits the address in the card, and the order waits until it is saved',async()=>{
 const {r,orders,navigations}=watchedCheckout();
 try{
  r.render('Checkout');await r.settle();await chooseDate(r,2);
  assert.equal(addressEditor(r),undefined);assert.equal(confirm(r).props.disabled,false);
  addressEdit(r).onClick();r.render();r.flush();
  const {provinceCode,wardCode,address}=addressEditor(r).value;
  assert.deepEqual([provinceCode,wardCode,address],['66','1',guest.address]);
  assert.equal(addressEditor(r).blocked,false);assert.equal(addressEditor(r).isNew,false);
  assert.equal(addressEdit(r),undefined);
  assert.equal(confirm(r).props.disabled,true);assert.match(text(r.tree),/Lưu địa chỉ giao hàng trước khi đặt hàng/);
  await confirm(r).props.onClick();await r.settle();assert.equal(orders.length,0);
  addressEditor(r).onChange({...addressEditor(r).value,address:'Chưa lưu'});r.render();
  assert.equal(addressEditor(r).value.address,'Chưa lưu');assert.equal(addressEditor(r).initial.address,guest.address);
  addressEditor(r).onCancel();r.render();await r.settle();
  assert.equal(addressEditor(r),undefined);assert.equal(confirm(r).props.disabled,false);
  addressEdit(r).onClick();r.render();assert.equal(addressEditor(r).value.address,guest.address,'cancelling drops the typed text');
  assert.equal(navigations.length,0);
 }finally{r.dispose()}
});
test('saving the address prices the order for it and keeps the date and the note',async()=>{
 const {r,orders,navigations}=watchedCheckout();
 const noteField=()=>nodes(r.tree).find(n=>n.type==='OrderNoteField').props;
 try{
  r.render('Checkout');await r.settle();await chooseDate(r,2);noteField().onChange('Gọi trước');r.render();
  assert.equal(checkoutRow(r,'Tổng đơn hàng').value,'70000');
  addressEdit(r).onClick();r.render();saveAddress(r);await r.settle();
  assert.equal(addressEditor(r),undefined);assert.equal(checkoutRow(r,'Tổng đơn hàng').value,'90000');
  assert.equal(dateInputs(r).find(node=>node.props.checked).props.value,'2026-11-03');
  assert.equal(confirm(r).props.disabled,false);await confirm(r).props.onClick();await r.settle();
  assert.equal(orders.length,1);assert.equal(orders[0].shipping_address_version,NEW_VERSION);
  assert.equal(orders[0].expected_shipping_fee_vnd,50000);assert.equal(orders[0].customer_note,'Gọi trước');
  assert.equal(orders[0].delivery_date,'2026-11-03');assert.equal(navigations.filter(href=>href.startsWith('/account')).length,0);
 }finally{r.dispose()}
});
test('no quote is asked for an address that is about to change',async()=>{
 const quotes=[],{r}=watchedCheckout({getStoreQuote:async input=>{quotes.push(input);return authoritativeQuote(input,{fee:30000})}});
 const code=()=>nodes(r.tree).find(n=>n.type==='VoucherField').props;
 try{
  r.render('Checkout');await r.settle();
  code().onChange('GIAM');r.render();assert.equal(code().canApply,true);
  addressEdit(r).onClick();r.render();assert.equal(code().canApply,false);
  await r.settle();assert.equal(quotes.length,0);
 }finally{r.dispose()}
});
for(const [problem,change] of [['missing',null],['unsupported',{isSupported:false,shippingFeeVnd:null}],['incomplete',{detail:' '}]])test(`a member with a ${problem} address starts in the form and cannot order before saving`,async()=>{
 const {r,orders,navigations}=watchedCheckout();
 r.context.data.shippingAddress=change&&{...r.context.data.shippingAddress,...change};
 try{
  r.render('Checkout');await r.settle();
  assert.ok(addressEditor(r));assert.equal(addressEditor(r).isNew,problem==='missing');
  assert.equal(addressEditor(r).onCancel,undefined);assert.equal(addressEdit(r),undefined);
  assert.equal(issues(r,/thêm địa chỉ giao hàng/).length,problem==='missing'?1:0);
  assert.equal(issues(r,/chưa được hỗ trợ/).length,problem==='unsupported'?1:0);
  assert.equal(confirm(r).props.disabled,true);await confirm(r).props.onClick();assert.equal(orders.length,0);
  saveAddress(r);await r.settle();
  assert.equal(addressEditor(r),undefined);assert.equal(confirm(r).props.disabled,false);
  await confirm(r).props.onClick();assert.equal(orders.length,1);
  assert.equal(navigations.filter(href=>href.startsWith('/account')).length,0);
 }finally{r.dispose()}
});
test('the saved address already tells the delivery fee, so only a guest asks for it',async()=>{
 const asked=[],reads=[],getShippingQuote=async(...area)=>{asked.push(area);return {supported:true,shippingFeeVnd:30000}};
 const {r}=watchedCheckout({getShippingQuote,createStoreCheckout:async()=>{throw new ApiError('store_requote_required',409,{reason:'total_changed'})}},{fetcher:async()=>detailResponse(product)});
 r.context.data.shippingAddress.shippingFeeVnd='45000';
 r.context.refreshResource=async resource=>{reads.push(resource);r.context.data.shippingAddress={...r.context.data.shippingAddress,shippingFeeVnd:'50000'}};
 try{
  r.render('Checkout');await r.settle();
  assert.equal(checkoutRow(r,'Tổng đơn hàng').value,'85000');
  await confirm(r).props.onClick();await r.settle();
  assert.deepEqual(reads,['address'],'a new price check reads the fee again');
  assert.equal(checkoutRow(r,'Tổng đơn hàng').value,'90000');
  assert.deepEqual(asked,[]);
 }finally{r.dispose()}
 const visitor=checkout({services:{getShippingQuote}});
 try{visitor.render('Checkout');await visitor.settle();assert.deepEqual(asked,[['66','1']])}finally{visitor.dispose()}
});
test('typed text outlives a failed save, which reads the address again',async()=>{
 const {r}=watchedCheckout();const reads=[];r.context.refreshResource=async resource=>{reads.push(resource)};
 withoutAddress(r);
 try{
  r.render('Checkout');await r.settle();
  addressEditor(r).onChange({...addressEditor(r).value,address:'5 Đường mới'});r.render();
  for(const state of ['loading','error']){
   r.context.ui.accountFetchState.address=state;r.render();await r.settle();
   assert.equal(addressEditor(r).value.address,'5 Đường mới');assert.equal(addressEditor(r).blocked,true);
  }
  issueAction(r,/Chưa thể tải địa chỉ/).onClick();assert.deepEqual(reads,['address']);
  r.context.ui.accountFetchState.address='ready';r.render();await r.settle();
  assert.equal(addressEditor(r).value.address,'5 Đường mới');assert.equal(addressEditor(r).blocked,false);
 }finally{r.dispose()}
});
test('a failure left by another page is not shown as this address',async()=>{
 const {r}=watchedCheckout();withoutAddress(r);r.context.ui.error='offline';
 try{r.render('Checkout');await r.settle();assert.equal(r.context.ui.error,'')}finally{r.dispose()}
});
test('a loading or unreadable address opens no form',async()=>{
 for(const state of ['loading','error']){
  const {r,orders}=watchedCheckout();withoutAddress(r).context.ui.accountFetchState.address=state;
  try{
   r.render('Checkout');await r.settle();const action=confirm(r);if(action){assert.equal(action.props.disabled,true);await action.props.onClick();r.render()}
   assert.equal(addressEditor(r),undefined);assert.equal(orders.length,0);
  }finally{r.dispose()}
 }
});
test('an account without a phone number is sent to add it, not to the address form',async()=>{
 const {r,navigations}=watchedCheckout();withoutAddress(r).context.data.profile={name:'Core member',phone:'',email:null};
 try{
  r.render('Checkout');await r.settle();assert.equal(confirm(r).props.disabled,true);
  assert.equal(addressEditor(r),undefined);addPhone(r).onClick();
  assert.match(navigations[0],/^\/api\/auth\/account\?/);
 }finally{r.dispose()}
});
for(const problem of ['unavailable','revalidation','quote-loading','quote-error'])test(`the address form stays usable with unrelated ${problem}`,async()=>{
 const quota=deferred();let quotaReads=0;
 const {r,orders}=watchedCheckout({getStoreQuota:async()=>++quotaReads===1?{active:false,products:[]}:problem==='quote-error'?Promise.reject(Error('offline')):quota.promise});
 withoutAddress(r);
 try{
  r.render('Checkout');await r.settle();
  if(problem==='unavailable')r.context.ui.cartProductState[PRODUCT_ID]='unavailable';
  if(problem==='revalidation')r.context.ui.cartProductNotice[PRODUCT_ID]='price_changed';
  if(problem.startsWith('quote'))r.auth.session={...r.auth.session};
  r.render();await r.settle();
  assert.ok(addressEditor(r));assert.equal(addressEditor(r).blocked,false);
  assert.equal(confirm(r).props.disabled,true);await confirm(r).props.onClick();assert.equal(orders.length,0);
 }finally{quota.resolve({active:false,products:[]});r.dispose()}
});
test('typed address text is not shown to another account',async()=>{
 const {r}=watchedCheckout();
 try{
  r.render('Checkout');await r.settle();addressEdit(r).onClick();r.render();
  addressEditor(r).onChange({...addressEditor(r).value,address:'Riêng tư'});r.render();
  r.auth.session={subject:CONTINUATION_OTHER};r.auth.lastConfirmedSubject=CONTINUATION_OTHER;r.context.accountSessionKey=CONTINUATION_OTHER;
  r.render();await r.settle();assert.ok(addressEdit(r));assert.equal(addressEditor(r),undefined);
 }finally{r.dispose()}
});
test('an unresolved submitted order keeps priority over the address form',async()=>{
 const late=deferred(),r=memberCheckout({services:{createStoreCheckout:()=>late.promise}});
 try{
  r.render('Checkout');await r.settle();const submission=confirm(r).props.onClick();r.render();r.flush();
  r.context.data.shippingAddress=null;late.reject(Error('lost order response'));await submission;await r.settle();
  assert.equal(addressEditor(r),undefined);assert.match(text(r.tree),/Kiểm tra đơn đã gửi/);
 }finally{late.reject(Error('lost order response'));r.dispose()}
});

for(const event of ['same-owner refresh','binding change','retired cookie','new route'])test(`the account trip rejects a captured press after ${event}`,async()=>{
 const storage=new Map(),navigations=[],auth=continuationAuth(CONTINUATION_OWNER);
 auth.session.binding=CONTINUATION_OWNER;
 const r=withoutPhone(memberCheckout({auth,storage,onNavigate:href=>navigations.push(href)}));
 try{
  const session=r.sessionContext;
  assert.equal(session.verifyPageSession(auth.session.binding,session.browserSessionEpoch()),true);
  r.render('Checkout');await r.settle();const press=addPhone(r).onClick;
  if(event==='binding change'){auth.session={...auth.session,binding:CONTINUATION_OTHER};r.render();r.flush();}
  else if(event==='retired cookie')r.document.cookie=`nfv_public_context_revoked_${auth.session.binding}=1`;
  else if(event==='new route')r.setHref('/store/checkout/vi?source=buy-again');
  else{auth.status='checking';r.render();r.flush();}
  press();assert.equal(navigations.length,0);assert.equal(storage.has(CONTINUATION_KEY),false);
 }finally{r.dispose()}
});

test('a newly saved order goes before the account trip',async()=>{
 const storage=new Map(),{r,orders,navigations}=watchedCheckout({},{storage});withoutPhone(r);
 const pendingKey='nfv_store_checkout_intent_v1:'+CONTINUATION_OWNER;
 const pending=JSON.stringify({owner:CONTINUATION_OWNER,payload:{delivery_date:DELIVERY_DATE,locale:'vi',idempotency_key:CONTINUATION_ID,lines:[{product_id:PRODUCT_ID,quantity:1,use_quota:false,expected_unit_price_vnd:40000,expected_available_quantity:10,expected_quota_quantity:0}],expected_shipping_fee_vnd:30000,expected_total_vnd:70000,shipping_address_updated_at:'2026-11-01T00:00:00Z',shipping_address_version:ADDRESS_VERSION}});
 try{
  r.render('Checkout');await r.settle();const press=addPhone(r).onClick;storage.set(pendingKey,pending);
  press();press();await r.settle();
  assert.equal(navigations.length,0);assert.equal(storage.has(CONTINUATION_KEY),false);
  assert.equal(storage.get(pendingKey),pending);assert.match(text(r.tree),/Kiểm tra đơn đã gửi/);assert.equal(orders.length,0);
 }finally{r.dispose()}
});

test('new Store guest checkout blocks contact-only numbers and sends the approved domestic mobile canonically',async()=>{
 const sent=[],quotes=[],r=checkout({services:{getStoreQuote:async input=>{quotes.push(input);return authoritativeQuote(input,{fee:30000})},createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>'/done'}});
 try{
  r.render('Checkout');await r.settle();
  for(const phone of ['02412345678','0612345678','090123456','09012345678']){
   fillGuest(r,{...guestValue(r),phone,phoneEntry:'ready'});await r.settle();
   assert.equal(confirm(r).props.disabled,false);await confirm(r).props.onClick();
   assert.equal(quotes.length,0);assert.equal(sent.length,0);
  }
  fillGuest(r,{...guestValue(r),phone:'0312345678',phoneEntry:'ready'});await r.settle();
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
 try{
  r.render('Checkout');await r.settle();assert.equal(guestValue(r).phoneEntry,'rejected');assert.equal(confirm(r).props.disabled,false);
  await confirm(r).props.onClick();assert.equal(sent.length,0);
  fillGuest(r,{...guestValue(r),phone:'0912345678',phoneEntry:'ready'});await r.settle();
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
 const fishRow=nodes(first.tree).find(node=>node.type==="ProductRow"&&node.props.name==="Cá");
 assert.match(fishRow.props.quantityText,/0,535 kg × 180500\/kg/);
 assert.equal(fishRow.props.amountText,"96568");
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
 r.context.setCartWeight(OTHER_PRODUCT_ID,1500);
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

test("closing the cart with an invalid weight edit cannot submit the old quantity from checkout",async()=>{
 let quotes=0;
 const r=checkout({services:{getStoreQuote:async()=>{quotes++;throw Error("must validate draft first");}}});
 r.context.data.storeProducts={[OTHER_PRODUCT_ID]:weightedFish};
 r.context.ui.cart={[OTHER_PRODUCT_ID]:{saleMode:"weight",quantity:535,saleConfigurationFingerprint:SALE_FINGERPRINT}};
 r.context.ui.cartProductState={[OTHER_PRODUCT_ID]:"ready"};
 r.context.ui.cartWeightDrafts={[OTHER_PRODUCT_ID]:{value:"0,5359",locale:"vi"}};
 r.render("Checkout");await r.settle();
 assert.equal(confirm(r).props.disabled,true);
 const row=nodes(r.tree).find(node=>node.type==="ProductRow");
 assert.equal(row.props.amountText,"—");
 assert.doesNotMatch(row.props.quantityText,/0,535/);
 const edit=issueAction(r,/./,"Giỏ đi chợ");
 assert.ok(edit);
 edit.onClick();
 assert.equal(r.context.ui.cartOpen,true);
 await confirm(r).props.onClick();
 assert.equal(quotes,0);
 r.context.ui.cartWeightDrafts={};
 r.render();await r.settle();
 assert.equal(confirm(r).props.disabled,false);
 r.dispose();
});

test("checkout allows a safe cash subtotal when CSA covers the amount above the safe integer limit",async()=>{
 const writes=[];
 const r=memberCheckout({services:{getStoreQuota:async()=>({active:true,products:[{productId:QUOTA_GROUP_ID,availableUnits:2}]}),
  createStoreCheckout:async body=>{writes.push(body);return order();},storeOrderHref:()=>"/done"}});
 const products=[{...product,retail_price_vnd:999999999,csa_quota_group:{id:QUOTA_GROUP_ID,name:"Rau",cost:1}}];
 const quantities={[PRODUCT_ID]:unitCartLine(1)};
 for(const [index,grams] of [2147483647,2147483647,2147483647,2147483647,417264412].entries()){
  const id=`22222222-2222-4222-8222-${String(index+1).padStart(12,"0")}`;
  products.push({...weightedFish,id,available_quantity:grams,max_order_quantity:grams,retail_price_vnd:1_000_000_000});
  quantities[id]={saleMode:"weight",quantity:grams,saleConfigurationFingerprint:SALE_FINGERPRINT};
 }
 r.context.data.storeProducts=Object.fromEntries(products.map(item=>[item.id,item]));
 Object.assign(r.context.ui,{cart:quantities,cartProductState:Object.fromEntries(products.map(item=>[item.id,"ready"]))});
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

for(const origin of ["quote","checkout"])for(const kind of ["sale_mode_changed","sale_configuration_changed"])test(`${origin} persists ${kind} before failed Product refresh`,async()=>{
 const storage=new Map();let fetches=0,orders=0;
 const r=checkout({storage,fetcher:async()=>{fetches++;throw Error("offline")},services:{
  getStoreQuote:async input=>{if(origin!=="checkout")throw new ApiError(409,{reason:kind,product_id:PRODUCT_ID});return authoritativeQuote(input,{fee:30000})},
  createStoreCheckout:async()=>{orders++;throw new ApiError(409,{reason:kind,product_id:PRODUCT_ID})},
 }});
 r.render("Checkout");await r.settle();
 await confirm(r).props.onClick();await r.settle();
 const line=JSON.parse(storage.get("nfv-cart-v2"))[PRODUCT_ID];
 assert.equal(line.saleConfigurationReview.kind,kind);assert.equal(line.saleConfigurationReview.fingerprint,undefined);
 assert.equal(confirm(r).props.disabled,true);assert.ok(fetches>0);assert.equal(orders,origin==="checkout"?1:0);
 r.dispose();
});

test("Buy Again without an accepted baseline asks for acknowledgement instead of accepting fresh configuration",async()=>{
 const storage=new Map([["nfv_store_buy_again_v1",JSON.stringify({owner:"A",orderId:SOURCE_ORDER,sessionId:SOURCE_SESSION})]]);
 const r=buyAgainCheckout({storage});r.render("Checkout");await r.settle();
 assert.equal(confirm(r).props.disabled,true);assert.match(text(r.tree),/Cấu hình bán đã thay đổi/);r.dispose();
});

test("Share Detail renders a Store parent, coalesces focus/poll and uses the generic retired state",async()=>{
 let elapsed=0,reads=0;
 const credential="b".repeat(64),next=deferred();
 const snapshot=order("A",{referenceCode:"CHECK-1",csa:{round:{id:"round",name:"CSA round",deliveryDate:"2026-12-05"},selection:{state:"reselecting"}}});
 const auth={status:"checking"};
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{clock:{now:()=>elapsed},auth,services:{
  lookupSharedStoreOrder:token=>{assert.equal(token,credential);return ++reads===1?Promise.resolve(snapshot):next.promise},
 }});
 try{
  const props={access:{mode:"share",entryId:1,token:credential,isCurrent:()=>true},locale:"en"};
  r.render("StoreOrderDetail",props);
  assert.ok(nodes(r.tree).some(node=>node.type==="DataState"&&node.props.state==="loading"));
  assert.equal(nodes(r.tree).find(node=>node.type==="OrderPage")?.props.back.href,"/store/en");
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
  assert.match(text(r.tree),/Order unavailable|This share link is invalid or no longer available/);
  assert.equal(nodes(r.tree).find(node=>node.type==="OrderPage")?.props.back.href,"/store/en");
  elapsed=70000;r.focus();r.fireInterval(30000);await r.settle();
  assert.equal(reads,2);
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
   assert.equal(feedback.props.actionLabel,"Try again");
   assert.equal(reads,i+1);
   feedback.props.onAction();
  }
  await r.settle();assert.match(text(r.tree),/SHARED-1/);
  elapsed=29999;r.focus();await r.settle();assert.equal(reads,5);
  elapsed=30000;r.fireInterval(30000);await r.settle();assert.equal(reads,6);
  assert.match(text(r.tree),/Order unavailable/);
  assert.doesNotMatch(text(r.tree),/SHARED-1/);
 }finally{r.dispose()}
});

for(const [status,hasPolling] of [["completed",false],["cancelled",false],["delivered",true]]){
 test(`Share ${status} preserves terminal polling and cleanup policy`,async()=>{
  const snapshot=order("A",{status,isHistorical:status==="completed"});
  let now=0,reads=0;
  const r=runtime("src/screens/store/StoreOrderDetail.tsx",{clock:{now:()=>now},services:{lookupSharedStoreOrder:async()=>{reads++;return snapshot}}});
  try{
   r.render("StoreOrderDetail",{access:{mode:"share",entryId:1,token:"d".repeat(64),isCurrent:()=>true},locale:"vi"});
   await r.settle();assert.equal(reads,1);
   assert.ok(!nodes(r.tree).some(node=>node.type==="Button"));
   now=30_000;r.fireInterval(30000);await r.settle();assert.equal(reads,hasPolling?2:1);
   r.dispose();now=60_000;r.fireInterval(30000);r.focus();r.pageShow();await tick();
   assert.equal(reads,hasPolling?2:1);
  }finally{r.dispose()}
 });
}

test("Share keeps address and order-code clipboard ownership across A → B → A while resolutions are pending",async()=>{
 const a="a".repeat(64),b="b".repeat(64),reads=[],addresses=[],toasts=[];
 const pendingAddress=()=>{const request=deferred();addresses.push(request);return request.promise};
 const snapshot=order("A",{paymentStatus:"unconfirmed",totalVnd:40000});
 let current=1;
 const r=runtime("src/screens/store/StoreOrderDetail.tsx",{context:{
  toast:(...args)=>toasts.push(args),
 },services:{
  lookupSharedStoreOrder:async token=>{reads.push(token);return token===a?snapshot:order("B")},
  resolveAdministrativeAddressNames:pendingAddress,
 }});
 const render=(token,entryId)=>r.render("StoreOrderDetail",{access:{mode:"share",token,entryId,isCurrent:()=>current===entryId},locale:"vi"});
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
  assert.equal(heading(r.tree),"Đơn hàng");
  addresses[2].resolve({provinceName:"CURRENT-PROVINCE",wardName:"CURRENT-WARD"});await r.settle();
  assert.match(text(r.tree),/CURRENT-WARD, CURRENT-PROVINCE/);
  assert.equal(heading(r.tree),"Đơn A");
  const copy=nodes(r.tree).find(node=>node.type==="CopyActionIcon").props;
  assert.equal(copy.value,"A");
  copy.onCopyError();
  assert.equal(toasts.length,1);
  current=4;
  copy.onCopyError();
  assert.equal(toasts.length,1);
  assert.deepEqual(reads,[a,b,a]);
 }finally{r.dispose()}
});


// Store discount codes. The quote below mirrors Core: 10% off the 40.000đ of goods.
const discountQuote=input=>{
 const discountVnd=input.coupon_code?4000:0;
 return {couponCode:input.coupon_code??null,discountVnd,deliveryDate:input.delivery_date,shippingDiscountReason:null,subtotalVnd:40000,shippingFeeVnd:30000,totalVnd:70000-discountVnd,shippingAddressUpdatedAt:input.guest?null:"2026-11-01T00:00:00Z",shippingAddressVersion:input.guest?undefined:ADDRESS_VERSION,
  lines:input.lines.map(line=>({product_id:line.product_id,quantity:line.quantity,use_quota:line.use_quota,expected_unit_price_vnd:40000,expected_available_quantity:10,expected_quota_quantity:0}))};
};
function codeCheckout(options={}){
 const asked=[],sent=[];
 const r=addressCheckout({...options,services:{getStoreQuota:async()=>({active:false,products:[]}),
  getStoreQuote:async input=>{asked.push(input);return (options.quote??discountQuote)(input)},
  createStoreCheckout:async payload=>{sent.push(payload);if(options.create)return options.create(payload,sent.length);return order()},storeOrderHref:()=>"/done"}});
 return {r,asked,sent};
}
const codeField=r=>nodes(r.tree).find(n=>n.type==="VoucherField").props;
const money=(r,label)=>checkoutRow(r,label)?.value;
const alerts=r=>[codeField(r).error,...issues(r).map(n=>n.props.message),...nodes(r.tree).filter(n=>n.type==="ErrorText").map(n=>n.props.children)].filter(Boolean);
async function applyCode(r,code="SALE10"){
 codeField(r).onChange(code);r.render();
 codeField(r).onApply();
 r.render();await r.settle();
}

test("applying a code quotes it, shows the discount and orders with it",async()=>{
 const {r,asked,sent}=codeCheckout();
 try{
  r.render("Checkout");await r.settle();
  assert.equal(money(r,"Giảm giá"),undefined);
  await applyCode(r);
  assert.equal(asked.at(-1).coupon_code,"SALE10");
  assert.equal(money(r,"Giảm giá"),"−4000");
  assert.equal(money(r,"Tổng đơn hàng"),"66000");
  await confirm(r).props.onClick();await r.settle();
  assert.equal(sent.length,1);
  assert.equal(sent[0].coupon_code,"SALE10");
  assert.equal(sent[0].expected_total_vnd,66000);
 }finally{r.dispose()}
});

test("the total stays unknown until the discounted quote arrives",async()=>{
 const pending=deferred();
 const {r}=codeCheckout({quote:input=>input.coupon_code?pending.promise:discountQuote(input)});
 try{
  r.render("Checkout");await r.settle();
  await applyCode(r);
  assert.equal(money(r,"Tổng đơn hàng"),"—");
  assert.equal(confirm(r).props.disabled,true);
  pending.resolve(discountQuote({coupon_code:"SALE10",delivery_date:DELIVERY_DATE,lines:[{product_id:PRODUCT_ID,quantity:1,use_quota:false}]}));
  await r.settle();
  assert.equal(money(r,"Tổng đơn hàng"),"66000");
 }finally{r.dispose()}
});

for(const [status,code,message] of [[400,"coupon_expired",/Mã đã hết hạn/],[429,"request_failed",/thử mã quá nhiều lần/]]){
 test(`a quote refused with ${code} explains under the field and lets the order go without the code`,async()=>{
  const {r,asked,sent}=codeCheckout({quote:input=>{if(input.coupon_code)throw new ApiError(code,status);return discountQuote(input)}});
  try{
   r.render("Checkout");await r.settle();
   await applyCode(r);
   assert.match(alerts(r).join(" "),message);
   assert.equal(codeField(r).value,"SALE10");
   assert.equal(money(r,"Giảm giá"),undefined);
   await confirm(r).props.onClick();await r.settle();
   assert.equal(asked.at(-1).coupon_code,undefined);
   assert.equal(sent.length,1);
   assert.equal("coupon_code" in sent[0],false);
  }finally{r.dispose()}
 });
}

for(const [status,code,message] of [[400,"coupon_usage_exhausted",/Mã đã hết lượt/],[429,"request_failed",/thử mã quá nhiều lần/]]){
 test(`a first checkout refused with ${code} is not an unknown result`,async()=>{
  const {r,sent}=codeCheckout({create:(payload,count)=>{if(count===1)throw new ApiError(code,status);return order()}});
  try{
   r.render("Checkout");await r.settle();
   await applyCode(r);
   await confirm(r).props.onClick();await r.settle();
   assert.match(alerts(r).join(" "),message);
   assert.ok(!text(r.tree).includes("Chưa xác định được kết quả"));
   await confirm(r).props.onClick();await r.settle();
   assert.equal(sent.length,2);
   assert.equal("coupon_code" in sent[1],false);
   assert.notEqual(sent[1].idempotency_key,sent[0].idempotency_key);
  }finally{r.dispose()}
 });
}

test("a throttled replay of an unknown checkout keeps the same request",async()=>{
 const {r,sent}=codeCheckout({create:(payload,count)=>{if(count===1)throw Error("offline");throw new ApiError("request_failed",429)}});
 try{
  r.render("Checkout");await r.settle();
  await applyCode(r);
  await confirm(r).props.onClick();await r.settle();
  await confirm(r).props.onClick();await r.settle();
  assert.equal(sent.length,2);
  assert.equal(JSON.stringify(sent[1]),JSON.stringify(sent[0]));
  assert.ok(text(r.tree).includes("Chưa xác định được kết quả"));
 }finally{r.dispose()}
});

test("guests see a sign-in link instead of a usable code field",async()=>{
 const r=checkout();
 try{
  r.render("Checkout");await r.settle();
  assert.equal(codeField(r).disabled,true);
  assert.match(codeField(r).signIn.href,/^\/api\/auth\/login/);assert.equal(codeField(r).signIn.label,"Đăng nhập để dùng mã giảm giá.");
 }finally{r.dispose()}
});

test("another account does not inherit the typed code",async()=>{
 const {r}=codeCheckout();
 try{
  r.render("Checkout");await r.settle();
  await applyCode(r);
  r.auth.session={subject:"B"};r.context.accountSessionKey="B";r.render();await r.settle();
  assert.equal(codeField(r).value,"");
  assert.equal(money(r,"Giảm giá"),undefined);
 }finally{r.dispose()}
});

async function orderDetail(overrides){
 const detail=runtime("src/screens/store/StoreOrderDetail.tsx");
 detail.render("StoreOrderDetail",{access:{mode:"owner",orderId:"A"},locale:"en",initialOrder:order("A",overrides)});
 await detail.settle();
 return detail;
}
const summaryLine=(r,start)=>nodes(r.tree).filter(n=>n.type==="OrderRows").flatMap(n=>n.props.rows).find(row=>row.label.startsWith(start));
const adjustment=r=>nodes(r.tree).find(n=>n.type==="OrderNotice");
const discounted={couponCode:"SALE10",couponTerms:{type:"percent",percent:10},discountVnd:4000,orderedDiscountVnd:4000,subtotalVnd:40000,orderedSubtotalVnd:40000,totalVnd:36000,orderedTotalVnd:36000};

test("order detail has a discount line only for an order with a code",async()=>{
 const without=await orderDetail({couponCode:null,discountVnd:0,orderedDiscountVnd:0}),withCode=await orderDetail(discounted);
 try{
  assert.equal(summaryLine(without,"Discount"),undefined);
  assert.equal(summaryLine(withCode,"Discount SALE10 (10%)").value,"−4.000đ");
 }finally{without.dispose();withCode.dispose()}
});

test("the preparation notice compares order totals without repeating the voucher",async()=>{
 const changed={...discounted,discountVnd:3000,subtotalVnd:30000,totalVnd:27000};
 const r=await orderDetail(changed);
 try{
  assert.equal(summaryLine(r,"Discount").value,"−3.000đ");
  assert.match(text(adjustment(r)),/36000 → 27000/);
  assert.doesNotMatch(text(adjustment(r)),/SALE10|Discount/);
 }finally{r.dispose()}
});

test("a discount that absorbs a shortage adjusts the goods without claiming the total changed",async()=>{
 const r=await orderDetail({couponCode:"ALL",couponTerms:{type:"fixed",amountVnd:"40000"},discountVnd:30000,orderedDiscountVnd:40000,subtotalVnd:30000,orderedSubtotalVnd:40000,totalVnd:0,orderedTotalVnd:0});
 try{
  assert.equal(adjustment(r),undefined);
  assert.equal(summaryLine(r,"Discount ALL (40.000đ)").value,"−30.000đ");
 }finally{r.dispose()}
});

for(const [code,status] of [["store_stock_changed",409],["store_quota_unavailable",400]]){
 test(`a persistent ${code} stops automatic voucher quotes until the buyer reviews`,async()=>{
  let refreshes=0;
  const {r,asked,sent}=codeCheckout({
   fetcher:async()=>{refreshes++;await tick();await tick();return detailResponse(product)},
   quote:()=>{throw new ApiError(code,status)},
  });
  try{
   r.render("Checkout");await r.settle();
   await applyCode(r);await r.settle();await r.settle();
   assert.equal(asked.length,1);
   assert.equal(refreshes,1);
   assert.equal(confirm(r).props.disabled,true);
   const accept=nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới"));
   assert.equal(accept.props.disabled,false);
   accept.props.onClick();await r.settle();await r.settle();
   assert.equal(asked.length,2);
   assert.equal(sent.length,0);
  }finally{r.dispose()}
 });
}

test("applying the same code retries a failed quote once without placing an order",async()=>{
 const {r,asked,sent}=codeCheckout({quote:input=>{
  if(asked.length===1)throw new ApiError("upstream_timeout",504);
  return discountQuote(input);
 }});
 try{
  r.render("Checkout");await r.settle();
  await applyCode(r);
  assert.equal(asked.length,1);
  assert.equal(codeField(r).disabled,false);assert.equal(codeField(r).loading,false);assert.equal(codeField(r).canApply,true);
  codeField(r).onApply();r.render();await r.settle();
  assert.equal(asked.length,2);
  assert.deepEqual(asked[0],asked[1]);
  assert.equal(money(r,"Tổng đơn hàng"),"66000");
  assert.equal(sent.length,0);
 }finally{r.dispose()}
});

test("a restored checkout keeps the discount through a stock requote",async()=>{
 const options={storage:new Map(),fetcher:async()=>detailResponse(product)};
 const first=codeCheckout({...options,create:async()=>{throw Error("offline")}});
 try{
  first.r.render("Checkout");await first.r.settle();await applyCode(first.r);
  await confirm(first.r).props.onClick();await first.r.settle();
 }finally{first.r.dispose()}
 const {r,asked,sent}=codeCheckout({...options,create:async(_,count)=>{
  if(count===1)throw new ApiError("store_requote_required",409,{reason:"stock_changed"});
  return order();
 }});
 try{
  r.render("Checkout");await r.settle();
  await confirm(r).props.onClick();await r.settle();
  assert.equal(JSON.stringify(sent[0]),JSON.stringify(first.sent[0]));
  const accept=nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới"));
  accept.props.onClick();r.render();await r.settle();
  assert.equal(asked.at(-1)?.coupon_code,"SALE10");
  await confirm(r).props.onClick();await r.settle();
  assert.equal(sent[1].coupon_code,"SALE10");
  assert.equal(sent[1].expected_total_vnd,66000);
  assert.notEqual(sent[1].idempotency_key,sent[0].idempotency_key);
 }finally{r.dispose()}
});

// Loading state and the number of reads. The window comes back after more than a minute.
const calendarOf=(first=1,free=false)=>({serverTime:`2026-11-0${first}T00:00:00Z`,dates:Array.from({length:8},(_,i)=>({date:`2026-11-${String(first+i).padStart(2,"0")}`,freeShipping:free}))});
/** A checkout whose first calendar read answers at once and whose later ones answer with `next`. */
function returningCheckout(create,next,services={}){
 let now=0,reads=0;
 const r=create({clock:{now:()=>now},services:{getStoreDeliveryDates:async()=>++reads===1?calendarOf():next(),...services}});
 return {r,get reads(){return reads},comeBackAfter(elapsed){now+=elapsed;r.dispatch("focus",{});r.render();r.flush()}};
}

test("an order pressed while the delivery days are read again is still sent",async()=>{
 const later=deferred(),quoted=deferred(),sent=[];
 const page=returningCheckout(checkout,()=>later.promise,{
  getStoreQuote:async input=>{await quoted.promise;return authoritativeQuote(input,{fee:30000})},
  createStoreCheckout:async payload=>{sent.push(payload);return order()},storeOrderHref:()=>"/done"}),{r}=page;
 try{
  r.render("Checkout");await r.settle();page.comeBackAfter(60_000);assert.equal(page.reads,2);
  const pressed=confirm(r).props.onClick();r.render();r.flush();
  // The server time always moves on.
  later.resolve({...calendarOf(),serverTime:"2026-11-01T00:01:00Z"});await tick();r.render();r.flush();
  quoted.resolve();await pressed;
  assert.equal(sent.length,1);
 }finally{r.dispose()}
});

test("an order stopped because its delivery day changed says so",async()=>{
 const later=deferred(),quoted=deferred(),sent=[];
 const page=returningCheckout(checkout,()=>later.promise,{
  getStoreQuote:async input=>{await quoted.promise;return authoritativeQuote(input,{fee:30000})},
  createStoreCheckout:async payload=>{sent.push(payload);return order()}}),{r}=page;
 try{
  r.render("Checkout");await r.settle();page.comeBackAfter(60_000);
  const pressed=confirm(r).props.onClick();r.render();r.flush();
  later.resolve(calendarOf(1,true));await tick();r.render();r.flush();
  quoted.resolve();await pressed;r.render();await r.settle();
  assert.equal(sent.length,0);
  assert.ok(alerts(r).some(message=>/vừa thay đổi/.test(message)));
  assert.equal(confirm(r).props.disabled,false);
 }finally{r.dispose()}
});

test("a placed order keeps the checkout loading instead of showing an empty cart",async()=>{
 const r=checkout({services:{createStoreCheckout:async()=>order(),storeOrderHref:()=>"/done"}});
 try{
  r.render("Checkout");await r.settle();await confirm(r).props.onClick();r.render();await r.settle();
  assert.equal(r.context.ui.cart[PRODUCT_ID],undefined);
  assert.doesNotMatch(text(r.tree),/Chiếc giỏ đang trống/);
  assert.equal(nodes(r.tree).find(n=>n.type==="DataState")?.props.state,"loading");
 }finally{r.dispose()}
});

test("coming back keeps a discounted total on screen and asks for no new quote",async()=>{
 const later=deferred(),asked=[];
 const page=returningCheckout(addressCheckout,()=>later.promise,{
  getStoreQuote:async input=>{asked.push(input);return discountQuote(input)}}),{r}=page;
 try{
  r.render("Checkout");await r.settle();await applyCode(r);assert.equal(asked.length,1);
  const steady=()=>{assert.equal(money(r,"Tổng đơn hàng"),"66000");assert.equal(confirm(r).props.disabled,false)};
  steady();page.comeBackAfter(60_000);r.render();steady();
  later.resolve({...calendarOf(),serverTime:"2026-11-01T00:01:00Z"});await r.settle();steady();
  assert.equal(asked.length,1);
 }finally{r.dispose()}
});

test("a failed read behind the page keeps the delivery days and the next return tries again",async()=>{
 const page=returningCheckout(checkout,async()=>{throw Error("offline")}),{r}=page;
 try{
  r.render("Checkout");await r.settle();page.comeBackAfter(60_000);await r.settle();
  assert.equal(page.reads,2);assert.equal(dateInputs(r).length,8);
  assert.equal(issues(r,/Chưa thể tải ngày giao/).length,0);
  assert.equal(confirm(r).props.disabled,false);
  page.comeBackAfter(1);await r.settle();assert.equal(page.reads,3);
 }finally{r.dispose()}
});

test("every state of the checkout leads back: to the store, or to the orders when buying again",async()=>{
 const back=r=>nodes(r.tree).find(n=>["CheckoutLayout","CheckoutPage"].includes(n.type)).props.back;
 const store={label:"Cửa hàng",href:"/store/vi"},orders={label:"Đơn hàng của tôi",href:"/account/vi?tab=orders"};
 const cart=checkout(),again=buyAgainCheckout();
 try{
  for(const [r,expected] of [[cart,store],[again,orders]]){
   r.render("Checkout");assert.equal(confirm(r),undefined);assert.deepEqual({...back(r)},expected);
   await r.settle();assert.ok(confirm(r));assert.deepEqual({...back(r)},expected);
  }
  cart.context.ui.cart={};cart.render();assert.match(text(cart.tree),/Chiếc giỏ đang trống/);assert.deepEqual({...back(cart)},store);
 }finally{cart.dispose();again.dispose()}
});

test("the delivery days are read again only after a minute",async()=>{
 const page=returningCheckout(checkout,async()=>calendarOf()),{r}=page;
 try{
  r.render("Checkout");await r.settle();
  page.comeBackAfter(59_999);await r.settle();assert.equal(page.reads,1);
  page.comeBackAfter(1);await r.settle();assert.equal(page.reads,2);
  page.comeBackAfter(1);await r.settle();assert.equal(page.reads,2);
 }finally{r.dispose()}
});

test("each buyer reads only its own data: the areas for a guest, the quota for a member",async()=>{
 for(const [create,expected] of [[checkout,["areas"]],[addressCheckout,["quota"]]]){
  const read=[];
  const r=create({services:{
   getSupportedShippingAreas:async()=>{read.push("areas");return [{code:"66",wards:[{code:"1"}]}]},
   getStoreQuota:async()=>{read.push("quota");return {active:false,products:[]}}}});
  try{r.render("Checkout");await r.settle();assert.deepEqual(read,expected);assert.equal(confirm(r).props.disabled,false)}finally{r.dispose()}
 }
});

// One product and its delivery: 40.000 + 30.000.
const coinsText=r=>nodes(r.tree).filter(n=>n.type==="OrderRows").flatMap(n=>n.props.rows).map(row=>`${row.label} ${row.value}`).join(" | ");
const coinsChanged=()=>new ApiError(409,{reason:"coins_changed"});

test("the xu shown are the ones sent, and a changed balance has to be accepted first",async()=>{
 const payloads=[];let balance=50000;
 const r=memberCheckout({fetcher:async()=>detailResponse(),services:{getCoinBalance:async()=>balance,storeOrderHref:()=>"/done",createStoreCheckout:async payload=>{
  payloads.push(payload);
  if(payloads.length===1){balance=20000;throw coinsChanged()}
  return order();
 }}});
 try{
  r.render("Checkout");await r.settle();
  assert.match(coinsText(r),/Trừ xu −50000 xu \| Cần trả khi nhận hàng 20000/);
  await confirm(r).props.onClick();await r.settle();
  assert.equal(payloads[0].expected_coins_used,50000);
  assert.match(text(r.tree),/Số xu của bạn vừa thay đổi/);
  assert.match(coinsText(r),/Trừ xu −20000 xu \| Cần trả khi nhận hàng 50000/);
  assert.equal(confirm(r).props.disabled,true);
  await confirm(r).props.onClick();assert.equal(payloads.length,1);
  nodes(r.tree).find(n=>n.type==="Button"&&text(n).includes("Xác nhận thông tin mới")).props.onClick();await r.settle();
  await confirm(r).props.onClick();
  assert.equal(payloads[1].expected_coins_used,20000);
  assert.notEqual(payloads[1].idempotency_key,payloads[0].idempotency_key);
 }finally{r.dispose()}
});

test("xu the buyer keeps are not sent, and the saved request is replayed as it was",async()=>{
 const payloads=[],storage=new Map();
 const services={getCoinBalance:async()=>50000,storeOrderHref:()=>"/done",createStoreCheckout:async payload=>{payloads.push(payload);throw Error("offline")}};
 const kept=memberCheckout({storage:new Map(),services});
 kept.render("Checkout");await kept.settle();
 csaChoice(kept).onChange(false);kept.render();
 assert.doesNotMatch(coinsText(kept),/Trừ xu/);
 await confirm(kept).props.onClick();kept.dispose();
 assert.equal("expected_coins_used" in payloads[0],false);

 const first=memberCheckout({storage,services});
 first.render("Checkout");await first.settle();await confirm(first).props.onClick();first.dispose();
 // The lost answer had spent them.
 const next=memberCheckout({storage,services:{...services,getCoinBalance:async()=>0}});
 next.render("Checkout");await next.settle();
 // Sending it again is what spends them when the first one never arrived.
 assert.match(coinsText(next),/70000 \| Trừ xu −50000 xu \| Cần trả khi nhận hàng 20000/);
 await confirm(next).props.onClick();next.dispose();
 assert.equal(payloads[2].expected_coins_used,50000);
 assert.equal(JSON.stringify(payloads[2]),JSON.stringify(payloads[1]));
});

test("a balance that cannot be read stops the order and can be asked for again",async()=>{
 let reads=0;
 const r=memberCheckout({services:{getCoinBalance:async()=>{if(++reads===1)throw Error("offline");return 50000}}});
 try{
  r.render("Checkout");await r.settle();
  assert.equal(confirm(r).props.disabled,true);
  assert.doesNotMatch(coinsText(r),/Trừ xu/);
  issueAction(r,/Chưa thể tải dữ liệu/).onClick();await r.settle();
  assert.match(coinsText(r),/Trừ xu −50000 xu/);
  assert.equal(confirm(r).props.disabled,false);
 }finally{r.dispose()}
});
