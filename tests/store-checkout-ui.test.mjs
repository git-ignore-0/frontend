import {loadStoreDependency,unitCartLine} from "./helpers/load-store-module.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";
const require=createRequire(import.meta.url),React=require("react"),jsx=require("react/jsx-runtime"),{renderToStaticMarkup}=require("react-dom/server"),ts=require("typescript");
const root=new URL("../",import.meta.url);
const read=path=>readFileSync(new URL(path,root),"utf8");
const product={id:"p",name:"Rau cải",unit_size:"1.000",unit_label:"kg",retail_price_vnd:40000,available_quantity:10,primary_image:null,csa_quota_group:{id:"g",cost:1,name:"Rau"}};

export function renderStoreFixture({authenticated=false,active=false,useQuota=false,quotaCost=1,pending=null,presented=false,failed=false}={}){
 let hook=0;
 const session=authenticated?{subject:"test-user"}:null;
 // Render the settled checkout, after quote, shipping and pending-intent ownership hydrate.
 const seeds=[[],{name:"Khách thử",phone:"0901234567",provinceCode:"66",wardCode:"1",address:"12 Đường thử"},{active,products:[{productId:"g",availableUnits:2}]},30000,true,pending==="quote"];
 const data={authenticated,storeProducts:{p:{...product,csa_quota_group:{...product.csa_quota_group,cost:quotaCost}}},shippingAddress:authenticated?{name:"Khách thử",phone:"0901234567",detail:"12 Đường thử",ward:"Phường thử",city:"Tỉnh thử",provinceCode:"66",wardCode:"1",updatedAt:"2026-11-01",shippingAddressVersion:"a".repeat(64)}:null};
 const ui={locale:"vi",cartOpen:true,cart:{p:unitCartLine(3)},applyCSA:{p:useQuota},cartProductState:{p:pending==="product"?"loading":"ready"},cartProductNotice:{},accountFetchState:{address:pending==="address"?"loading":failed?"error":"ready"}};
 const cache=new Map();
 function load(path){
  if(cache.has(path))return cache.get(path);
  const exports={};cache.set(path,exports);
  vm.runInNewContext(ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,URL,URLSearchParams,require:name=>{
   if(name==="@/lib/phone-number"||name.endsWith("/phone-number.ts"))return load("src/lib/phone-number.ts");
   if(name==="@/account/account-api")return load("src/account/account-api.ts");
   if(name==="@/store/use-checkout-delivery")return {useCheckoutDelivery:()=>({date:"2026-11-14",calendar:null,calendarLoading:pending==="calendar",calendarError:failed?Error("calendar_failed"):null,invalidDate:false,quote:null,error:null,quoteLoading:false,select(){},refresh(){},retryQuote(){}})};
   if(name==="@/components/store/StoreDeliveryDates")return load("src/components/store/StoreDeliveryDates.tsx");
   if(name==="@/store/store-delivery"||name==="../store/store-delivery.ts")return load("src/store/store-delivery.ts");
   if(name==="@/account/checkout-continuation")return load("src/account/checkout-continuation.ts");
   if(name==="../lib/csa-navigation.ts")return load("src/lib/csa-navigation.ts");
   if(name==="@/data/checkout-continuation-copy")return load("src/data/checkout-continuation-copy.ts");
   if(name==="@/auth/public-session-context")return load("src/auth/public-session-context.ts");
   if(name==="react")return {...React,useState:initial=>{const i=hook++;const value=i<seeds.length?seeds[i]:i===11?{key:`${authenticated?"test-user":"guest"}:vi:0`,session}:i===12?(pending==="shipping"?"":`${authenticated?"test-user":"guest"}:66:1:0`):i===20?(authenticated?"test-user":"guest"):i===29?true:initial;return React.useState(path==="src/screens/Checkout.tsx"?(presented&&initial&&typeof initial==="object"&&"shown" in initial?{...initial,shown:true}:value):initial)}};
   if(name==="react/jsx-runtime")return jsx;
   if(name==="@/store/use-store-session")return {useStoreSession:()=>task=>task()};
    if(name==="@/auth/AuthProvider")return {useAuth:()=>({status:authenticated?"authenticated":"guest",session})};
   if(name==="next/navigation")return {useRouter:()=>({push(){}}),useSearchParams:()=>new URLSearchParams()};
   if(name==="@/state/NFVContext")return {useNFV:()=>({data,ui,storeAvailability:{},cartHydrated:true,accountSessionKey:authenticated?"test-user":"guest",patch(){},updateCart(){},acknowledgeCartProduct(){},retryCartProduct(){},beginCheckout(){}})};
   if(name==="@/components/store/StorePrimitives")return load("src/components/store/StorePrimitives.tsx");
   if(name==="@/components/store/StoreOrderNoteField")return load("src/components/store/StoreOrderNoteField.tsx");
   if(name==="@/components/account/GuestBuyerFields")return load("src/components/account/GuestBuyerFields.tsx");
   if(name==="@/components/account/ShippingAddressFields")return load("src/components/account/ShippingAddressFields.tsx");
   if(name==="@/ui/shared/usePhoneEntry")return load("src/ui/shared/usePhoneEntry.ts");
   if(name==="@/components/PhoneInput")return load("src/components/PhoneInput.tsx");
   if(name==="@/data/phone-copy")return load("src/data/phone-copy.ts");
   if(name==="@/data/account-copy")return load("src/data/account-copy.ts");
   if(name==="@/data/store-copy")return load("src/data/store-copy.ts");
   if(name==="@/store/store-limits"||name==="../store/store-limits.ts")return load("src/store/store-limits.ts");
   if(name==="@/components/UI")return load("src/components/UI.tsx");
   if(name==="@/components/DiscountCodeField")return load("src/components/DiscountCodeField.tsx");
   if(name==="@/store/use-store-voucher")return load("src/store/use-store-voucher.ts");
   if(name==="@/lib/voucher-copy")return load("src/lib/voucher-copy.ts");
   if(name==="@/store/store-format")return load("src/store/store-format.ts");
   if(name.endsWith("/csa-units.ts"))return load("src/lib/csa-units.ts");
   if(name==="@/store/store-quote")return load("src/store/store-quote.ts");
   if(name==="@/store/cart-checkout")return load("src/store/cart-checkout.ts");
   if(name==="@/auth/site-auth")return load("src/auth/site-auth.ts");
   if(name==="@/lib/format")return {money:value=>`${Number(value).toLocaleString("vi-VN")}đ`};
   if(name==="@/account/shipping-address-model")return load("src/account/shipping-address-model.ts");
   return loadStoreDependency(name)??{};
  }});return exports;
 }
 const screens=load("src/screens/Checkout.tsx");
 return renderToStaticMarkup(React.createElement(screens.Checkout));
}

test("guest checkout hides CSA even with stale membership/quota state and uses existing responsive layout",()=>{
 const html=renderStoreFixture({active:true,useQuota:true});
 assert.doesNotMatch(html,/Quyền lợi CSA|Dùng quyền lợi CSA|phần dùng CSA|1\.000|chưa giữ tồn|kiểm tra giá, tồn, quota/);
 assert.match(html,/checkout-flow-layout store-checkout/);
 assert.match(html,/checkout-flow-main/);
 assert.match(html,/checkout-flow-actions store-checkout-actions/);
 assert.match(html,/3 × 1 kg/);
 assert.doesNotMatch(html,/150\.000đ/); // No payable total before an authoritative BE quote.
});

test("CSA member may select partial quota while a cash-only customer sees no unused benefit row",()=>{
 const member=renderStoreFixture({authenticated:true,active:true,useQuota:true});
 assert.doesNotMatch(member,/Dùng quyền lợi CSA/);
 assert.match(member,/Dùng 2 điểm CSA · còn trả 40\.000đ/);
 assert.doesNotMatch(member,/phần dùng CSA|phần trả tiền/);
 assert.match(member,/−80\.000đ/);
 const cash=renderStoreFixture({authenticated:true});
 assert.doesNotMatch(cash,/Quyền lợi CSA|Dùng quyền lợi CSA/);
});

test("CSA summary reserves the same benefit row before and after applying points",()=>{
 const selected=renderStoreFixture({authenticated:true,active:true,useQuota:true});
 const unselected=renderStoreFixture({authenticated:true,active:true,useQuota:false});
 assert.match(selected,/class="store-summary-benefit" data-active="true" aria-hidden="false"/);
 assert.match(unselected,/class="store-summary-benefit" data-active="false" aria-hidden="true"/);
 assert.doesNotMatch(renderStoreFixture(),/class="store-summary-benefit"/);
});


test("checkout displays exact quarter-point totals and historical decimal costs",()=>{
 const quarter=renderStoreFixture({authenticated:true,active:true,useQuota:true,quotaCost:.75});
 assert.match(quarter,/Dùng 1.5 điểm CSA/);
 const historical=renderStoreFixture({authenticated:true,active:true,useQuota:true,quotaCost:.1});
 assert.match(historical,/Dùng 0.3 điểm CSA/);
 assert.doesNotMatch(historical,/0.30000000000000004/);
});


for(const pending of ["address","calendar","quote","product","shipping"]){
 test(`checkout has one centered initial loading while ${pending} is pending`,()=>{
  const html=renderStoreFixture({authenticated:true,pending});
  assert.equal((html.match(/nfv-data-state--loading/g)??[]).length,1);
  assert.match(html,/checkout-initial-loading/);
  assert.doesNotMatch(html,/checkout-flow-layout|store-product-row/);
 });
}

test("checkout product refresh retains its rows without inserting row skeletons",()=>{
 const html=renderStoreFixture({authenticated:true,pending:"product",presented:true});
 assert.match(html,/checkout-flow-layout store-checkout/);
 assert.match(html,/store-product-row/);
 assert.doesNotMatch(html,/nfv-data-state--loading/);
 assert.match(html,/checkout-refresh-status/);
});

test("failed initial checkout resources remain visible with retry",()=>{
 const html=renderStoreFixture({authenticated:true,failed:true});
 assert.match(html,/nfv-data-state--error/);
 assert.doesNotMatch(html,/nfv-data-state--loading/);
});

test("the checkout order note counts characters, locks with the form and flags an over-long note",()=>{
 const exports={};
 const source=ts.transpileModule(read("src/components/store/StoreOrderNoteField.tsx"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},
 }).outputText;
 vm.runInNewContext(source,{exports,require:name=>{
  if(name==="react/jsx-runtime")return jsx;
  if(name==="@/components/UI")return {FormTextarea:"textarea"};
  return loadStoreDependency(name)??{};
 }});
 const render=(locale,value,disabled=false)=>renderToStaticMarkup(React.createElement(exports.StoreOrderNoteField,{locale,value,disabled,onChange(){}}));
 const empty=render("vi","");
 assert.match(empty,/<label class="label" for="storeOrderNote">Ghi chú đơn hàng<\/label>/);
 assert.match(empty,/0\/120/);assert.doesNotMatch(empty,/placeholder|không bắt buộc|Gửi yêu cầu này cho cửa hàng/);
 assert.match(render("en",""),/>Order note<\/label>/);
 assert.doesNotMatch(empty,/role="alert"/);assert.doesNotMatch(empty,/disabled/);
 assert.match(render("en","😀".repeat(120)),/120\/120/);
 assert.doesNotMatch(render("en","😀".repeat(120)),/role="alert"/);
 const tooLong=render("en","😀".repeat(121));
 assert.match(tooLong,/Order note must be 120 characters or fewer\./);assert.match(tooLong,/aria-invalid="true"/);
 assert.match(render("en"," note ",true),/disabled/);assert.match(render("en"," note "),/4\/120/);
});

test("checkout keeps the order note out of the quote, locks it with the form and sends it with the request",()=>{
 const checkout=read("src/screens/Checkout.tsx");
 assert.match(checkout,/<StoreOrderNoteField [^\n]*disabled=\{busy\|\|recovering\|\|intentError\}\/><\/StoreSection>/);
 assert.ok(checkout.indexOf("<StoreOrderNoteField")<checkout.indexOf('"Sản phẩm":"Products"'),"the note sits in the delivery section, before the products");
 assert.match(checkout,/customerNote:orderNote/);
 assert.match(checkout,/orderNoteTooLong\(orderNote\)\|\|!ready/);
 assert.doesNotMatch(checkout,/useCheckoutDelivery\(\{[^\n]*orderNote/);
 assert.match(checkout,/noteScope=`\$\{owner\}:\$\{buyAgainMode\?buyAgainSession\?\.sessionId\?\?"":""\}`,orderNote=noteDraft\.scope===noteScope\?noteDraft\.text:""/);
});
