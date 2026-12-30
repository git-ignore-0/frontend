import {loadStoreDependency,unitCartLine} from "./helpers/load-store-module.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";
import {stubResizeObserver} from "./helpers/resize-observer.mjs";
import {loadAppModule,loadUiModule,mountUi,renderUi} from "./helpers/load-ui-module.mjs";
import {parseHtml} from "./helpers/dom.mjs";
import {compactSource} from "./helpers/compact-source.mjs";
const require=createRequire(import.meta.url),React=require("react"),jsx=require("react/jsx-runtime"),ts=require("typescript");
const root=new URL("../",import.meta.url);
const read=path=>readFileSync(new URL(path,root),"utf8");
const product={id:"p",name:"Rau cải",unit_size:"1.000",unit_label:"kg",retail_price_vnd:40000,available_quantity:10,primary_image:null,csa_quota_group:{id:"g",cost:1,name:"Rau"}};

export function renderStoreFixture({authenticated=false,active=false,useQuota=false,quotaCost=1,pending=null,presented=false,failed=false,delivery={},ui:uiState={},product:productState={},address:addressState={},seeds:seedState={}}={}){
 const hooks={};
 const session=authenticated?{subject:"test-user"}:null;
 // Render the settled checkout, after quote, shipping and pending-intent ownership hydrate.
 const buyer=authenticated?"test-user":"guest";
 // By the order of the states in each file.
 const seeds={
  "src/store/use-checkout.ts":{0:seedState.areas??[],1:{active,products:[{productId:"g",availableUnits:2}]},2:pending==="quote",7:{key:`${buyer}:vi:0`,session},12:buyer,20:{owner:"test-user",balance:seedState.coins??0},21:seedState.coinsDeclined?buyer:""},
  "src/store/use-checkout-guest.ts":{0:{name:"Khách thử",phone:"0901234567",provinceCode:"66",wardCode:"1",address:"12 Đường thử",...seedState.guest},2:30000,3:seedState.supported??true,5:pending==="shipping"?"":`${buyer}:66:1:0`},
  "src/store/use-buy-again-source.ts":{1:true},
 };
 const data={authenticated,profile:{name:"",phone:"",email:null},storeProducts:{p:{...product,csa_quota_group:{...product.csa_quota_group,cost:quotaCost},...productState}},shippingAddress:authenticated?{name:"Khách thử",phone:"0901234567",detail:"12 Đường thử",ward:"Phường thử",city:"Tỉnh thử",provinceCode:"66",wardCode:"1",updatedAt:"2026-11-01",shippingAddressVersion:"a".repeat(64),isSupported:true,shippingFeeVnd:"30000",...addressState}:null};
 const ui={locale:"vi",cartOpen:true,cart:{p:unitCartLine(3)},applyCSA:{p:useQuota},cartProductState:{p:pending==="product"?"loading":"ready"},cartProductNotice:{},busyKeys:[],accountFetchState:{address:pending==="address"?"loading":failed?"error":"ready"},...uiState};
 const cache=new Map();
 function load(path){
  if(cache.has(path))return cache.get(path);
  const exports={};cache.set(path,exports);
  vm.runInNewContext(ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,URL,URLSearchParams,require:name=>{
   if(name==="@/lib/phone-number"||name.endsWith("/phone-number.ts"))return load("src/lib/phone-number.ts");
   if(name==="@/account/account-api")return load("src/account/account-api.ts");
   if(name==="@mantine/core")return require(name);
   if(name.endsWith(".module.css"))return {default:new Proxy({},{get:(_target,key)=>String(key)})};
   if(name.startsWith("@/ui/"))return loadUiModule(`src/${name.slice(2)}`);
   if(name.startsWith("@/screens/store/checkout/"))return load(`src/${name.slice(2)}.tsx`);
   if(name==="@/data/address-copy")return load("src/data/address-copy.ts");
   if(name.startsWith("@/screens/account/"))return load(`src/${name.slice(2)}.tsx`);
   if(name==="@/hooks/useTitleFocus")return load("src/hooks/useTitleFocus.ts");
   if(name==="@/hooks/useSupportedShippingAreas")return {useSupportedShippingAreas:()=>({areas:AREAS,loading:false,error:false,retry(){}})};
   if(name==="@/store/use-checkout")return load("src/store/use-checkout.ts");
   if(/^@\/store\/(checkout-quote|use-buy-again-source|use-checkout-(address|continuation|guest))$/.test(name))return load(`src/${name.slice(2)}.ts`);
   if(name==="@/data/checkout-copy")return load("src/data/checkout-copy.ts");
   if(name==="@/store/use-checkout-delivery")return {useCheckoutDelivery:()=>({date:"2026-11-14",calendar:null,calendarLoading:pending==="calendar",calendarError:failed?Error("calendar_failed"):null,invalidDate:false,quote:null,error:null,quoteLoading:false,select(){},refresh(){},retryQuote(){},...delivery})};
   if(name==="@/store/store-delivery"||name==="../store/store-delivery.ts")return load("src/store/store-delivery.ts");
   if(name==="@/account/checkout-continuation")return load("src/account/checkout-continuation.ts");
   if(name==="../lib/csa-navigation.ts")return load("src/lib/csa-navigation.ts");
   if(name==="@/data/checkout-continuation-copy")return load("src/data/checkout-continuation-copy.ts");
   if(name==="@/auth/public-session-context")return load("src/auth/public-session-context.ts");
   if(name==="react")return {...React,useState:initial=>{
    const i=hooks[path]=(hooks[path]??-1)+1,seed=seeds[path];
    const shown=path==="src/store/use-checkout.ts"&&presented&&initial&&typeof initial==="object"&&"shown" in initial;
    return React.useState(shown?{...initial,shown:true}:seed&&i in seed?seed[i]:initial);
   }};
   if(name==="react/jsx-runtime")return jsx;
   if(name==="@/store/use-store-session")return {useStoreSession:()=>task=>task()};
    if(name==="@/auth/AuthProvider")return {useAuth:()=>({status:authenticated?"authenticated":"guest",session})};
   if(name==="next/navigation")return {useRouter:()=>({push(){}}),useSearchParams:()=>new URLSearchParams()};
   if(name==="@/state/NFVContext")return {useNFV:()=>({data,ui,storeAvailability:{},cartHydrated:true,accountSessionKey:authenticated?"test-user":"guest",patch(){},updateCart(){},acknowledgeCartProduct(){},retryCartProduct(){},beginCheckout(){}})};
   if(name==="@/data/phone-copy")return load("src/data/phone-copy.ts");
   if(name==="@/data/account-copy")return load("src/data/account-copy.ts");
   if(name==="@/data/store-copy")return load("src/data/store-copy.ts");
   if(name==="@/data/order-copy")return load("src/data/order-copy.ts");
   if(name==="@/store/store-order-presentation")return load("src/store/store-order-presentation.ts");
   if(name==="@/store/store-limits"||name==="../store/store-limits.ts")return load("src/store/store-limits.ts");
   if(name==="@/store/use-store-voucher")return load("src/store/use-store-voucher.ts");
   if(name==="@/lib/voucher-copy")return load("src/lib/voucher-copy.ts");
   if(name==="@/store/store-format")return load("src/store/store-format.ts");
   if(/\/csa-units(\.ts)?$/.test(name))return load("src/lib/csa-units.ts");
   if(name==="@/store/store-quote")return load("src/store/store-quote.ts");
   if(name==="@/lib/account-navigation")return load("src/lib/account-navigation.ts");
   if(name==="../data/account-navigation.ts")return load("src/data/account-navigation.ts");
   if(name==="@/store/cart-checkout")return load("src/store/cart-checkout.ts");
   if(name==="@/auth/site-auth")return load("src/auth/site-auth.ts");
   if(name==="@/lib/format")return {money:value=>`${Number(value).toLocaleString("vi-VN")}đ`,formatXu:value=>`${Number(value).toLocaleString("vi-VN")} xu`};
   if(name==="@/account/shipping-address-model")return load("src/account/shipping-address-model.ts");
   return loadStoreDependency(name)??{};
  }});return exports;
 }
 const screens=load("src/screens/Checkout.tsx");
 return parseHtml(renderUi(React.createElement(screens.Checkout)));
}

const cardOf=(body,title)=>[...body.querySelectorAll("section")].find(card=>card.querySelector("h2")?.textContent===title);
const rowsOf=body=>Object.fromEntries([...cardOf(body,"Đơn hàng của bạn").querySelectorAll("dl > div")].map(row=>[row.querySelector("dt").textContent,[...row.querySelectorAll("dd")].map(value=>value.textContent)]));
const buttonOf=(body,label)=>[...body.querySelectorAll("button")].find(button=>button.textContent.trim()===label);
const alertsOf=body=>[...body.querySelectorAll("[role=alert]")].map(alert=>alert.textContent);
const AREAS=[{code:"66",name:"Tỉnh thử",wards:[{code:"1",name:"Phường thử",shippingFeeVnd:"30000"}]}];
const CALENDAR={serverTime:"2026-11-10T00:00:00Z",dates:Array.from({length:8},(_,index)=>({date:`2026-11-${11+index}`,freeShipping:index===3}))};

test("a guest fills the form and sees no CSA, even with stale membership and quota",()=>{
 const body=renderStoreFixture({active:true,useQuota:true,seeds:{areas:AREAS}});
 assert.doesNotMatch(body.textContent,/CSA/);
 assert.ok(cardOf(body,"Giao đến").querySelector("input[name=name]"));
 assert.equal(cardOf(body,"Giao đến").querySelector("input[name=name]").value,"Khách thử");
 assert.equal(buttonOf(body,"Sửa địa chỉ"),undefined);
 assert.match(body.textContent,/3 × 1 kg/);
 assert.equal(rowsOf(body)["Tổng đơn hàng"][0],"—"); // No payable total before a delivery date.
 assert.ok([...body.querySelectorAll("a")].some(link=>link.textContent==="Đăng nhập để dùng mã giảm giá."));
});

test("a member sees who receives the order and can edit the address",()=>{
 const card=cardOf(renderStoreFixture({authenticated:true}),"Giao đến");
 assert.match(card.textContent,/Khách thử · 0901234567/);
 assert.match(card.textContent,/12 Đường thử, Phường thử, Tỉnh thử/);
 assert.ok(buttonOf(card,"Sửa địa chỉ"));
 assert.equal(card.querySelector("input"),null);
});

test("a member without a usable address fills in the guest's address fields inside the card",()=>{
 const body=renderStoreFixture({authenticated:true,address:{isSupported:false}}),card=cardOf(body,"Giao đến");
 assert.match(card.textContent,/Khách thử · 0901234567/);
 assert.deepEqual([...card.querySelectorAll("label")].map(label=>label.textContent),["Tỉnh / thành phố *","Xã / phường *","Địa chỉ cụ thể *"]);
 assert.equal(card.querySelector('input[name="address"]').value,"12 Đường thử");
 assert.ok(buttonOf(card,"Lưu địa chỉ"));assert.equal(buttonOf(card,"Hủy"),undefined);assert.equal(buttonOf(card,"Sửa địa chỉ"),undefined);
 assert.ok(buttonOf(body,"Đặt hàng").disabled);assert.match(cardOf(body,"Đơn hàng của bạn").textContent,/Lưu địa chỉ giao hàng trước khi đặt hàng/);
});

test("a CSA member may pay part of a product with points",()=>{
 const member=renderStoreFixture({authenticated:true,active:true,useQuota:true});
 const choice=cardOf(member,"Sản phẩm").querySelector("input[type=checkbox]");
 assert.equal(choice.checked,true);
 assert.match(member.textContent,/Dùng 2 điểm CSA · còn trả 40\.000đ/);
 assert.deepEqual(rowsOf(member)["CSA thanh toán"],["−80.000đ"]);
 const unused=renderStoreFixture({authenticated:true,active:true});
 assert.equal(cardOf(unused,"Sản phẩm").querySelector("input[type=checkbox]").checked,false);
 assert.match(unused.textContent,/Dùng quyền lợi CSA/);
 assert.equal(rowsOf(unused)["CSA thanh toán"],undefined);
 const none=renderStoreFixture({authenticated:true,active:true,useQuota:true,quotaCost:9});
 assert.match(none.textContent,/Chưa đủ quyền lợi CSA, thanh toán bằng tiền/);
 assert.doesNotMatch(renderStoreFixture({authenticated:true}).textContent,/CSA/);
});

test("checkout displays exact quarter-point totals and historical decimal costs",()=>{
 const quarter=renderStoreFixture({authenticated:true,active:true,useQuota:true,quotaCost:.75});
 assert.match(quarter.textContent,/Dùng 1.5 điểm CSA/);
 const historical=renderStoreFixture({authenticated:true,active:true,useQuota:true,quotaCost:.1});
 assert.match(historical.textContent,/Dùng 0.3 điểm CSA/);
 assert.doesNotMatch(historical.textContent,/0.30000000000000004/);
});

test("the fee of a delivery that goes with a CSA round says so",()=>{
 const withCalendar=calendar=>rowsOf(renderStoreFixture({authenticated:true,delivery:{calendar}}));
 assert.deepEqual(withCalendar(CALENDAR)["Phí giao hàng"],["Miễn phí","Giao kèm đợt CSA"]);
 const paid={...CALENDAR,dates:CALENDAR.dates.map(day=>({...day,freeShipping:false}))};
 assert.deepEqual(withCalendar(paid)["Phí giao hàng"],["30.000đ"]);
 const free=renderStoreFixture({authenticated:true,delivery:{calendar:paid,quote:{deliveryDate:"2026-11-14",shippingDiscountReason:null,discountVnd:0,couponCode:null,subtotalVnd:120000,shippingFeeVnd:0,totalVnd:120000,shippingAddressUpdatedAt:"2026-11-01T00:00:00Z",shippingAddressVersion:"a".repeat(64),lines:[{product_id:"p",quantity:3,use_quota:false,expected_unit_price_vnd:40000,expected_available_quantity:10,expected_quota_quantity:0,cash_subtotal_vnd:120000}]}},address:{updatedAt:"2026-11-01T00:00:00Z"}});
 assert.deepEqual(rowsOf(free)["Phí giao hàng"],["Miễn phí"]);
});

test("the delivery dates name each day and the chosen one",()=>{
 const card=cardOf(renderStoreFixture({authenticated:true,delivery:{calendar:CALENDAR}}),"Ngày giao dự kiến");
 const days=[...card.querySelectorAll("input[type=radio]")];
 assert.equal(days.length,8);
 assert.deepEqual(days.filter(day=>day.checked).map(day=>day.value),["2026-11-14"]);
 assert.match(days[3].getAttribute("aria-label"),/14\/11, 2026-11-14, Miễn phí/);
});

test("a date that expired is not chosen any more and hides the fee and the total",()=>{
 const body=renderStoreFixture({authenticated:true,delivery:{calendar:CALENDAR,invalidDate:true}});
 assert.equal([...body.querySelectorAll("input[type=radio]")].some(day=>day.checked),false);
 assert.ok(alertsOf(body).includes("Ngày đã chọn không còn hợp lệ. Vui lòng chọn lại."));
 assert.deepEqual(rowsOf(body)["Phí giao hàng"],["—"]);
 assert.deepEqual(rowsOf(body)["Tổng đơn hàng"],["—"]);
 assert.equal(buttonOf(body,"Đặt hàng").disabled,true);
});

for(const pending of ["address","calendar","quote","product","shipping"]){
 test(`checkout has one initial loading while ${pending} is pending`,()=>{
  // Only a guest waits for a delivery fee; a saved address comes with it.
  const body=renderStoreFixture({authenticated:pending!=="shipping",pending});
  assert.equal(body.querySelectorAll("[data-state=loading]").length,1);
  assert.equal(body.querySelector("h1").textContent,"Đặt nông sản");
  assert.equal(body.querySelector("section"),null);
 });
}

test("checkout product refresh retains its rows and says that it is updating",()=>{
 const body=renderStoreFixture({authenticated:true,pending:"product",presented:true});
 assert.match(cardOf(body,"Sản phẩm").textContent,/Rau cải/);
 assert.equal(body.querySelector("[data-state=loading]"),null);
 const updating=[...cardOf(body,"Đơn hàng của bạn").querySelectorAll("[aria-live=polite]")].find(live=>live.textContent==="Đang cập nhật…");
 assert.ok(updating);
 assert.doesNotMatch(updating.className,/hidden|visually/i);
 assert.ok(body.querySelector("[aria-busy=true]"));
});

test("failed initial checkout resources remain visible with retry",()=>{
 const body=renderStoreFixture({authenticated:true,failed:true});
 assert.ok(alertsOf(body).includes("Chưa thể tải địa chỉ giao hàng."));
 assert.ok(alertsOf(body).includes("Chưa thể tải ngày giao."));
 assert.equal([...body.querySelectorAll("button")].filter(button=>button.textContent==="Thử lại").length,2);
 assert.equal(body.querySelector("[data-state=loading]"),null);
});

test("a product's problem stands in its own row with what to do about it",()=>{
 const row=(options)=>cardOf(renderStoreFixture({authenticated:true,...options}),"Sản phẩm").querySelector("li");
 const cases=[
  [{ui:{cartProductState:{p:"error"}}},"Chưa thể làm mới sản phẩm","Thử lại"],
  [{ui:{cartProductState:{p:"unavailable"}}},"Sản phẩm không còn bán","Xóa"],
  [{ui:{cartProductState:{p:"sale_mode_changed"}}},"Phương thức bán đã thay đổi. Vui lòng xóa sản phẩm và chọn lại.","Xóa"],
  [{ui:{cartProductNotice:{p:"price_changed"}}},"Giá vừa được cập nhật.","Dùng thông tin mới"],
  [{ui:{cartProductNotice:{p:"sale_configuration_changed"}}},"Cấu hình bán đã thay đổi. Vui lòng kiểm tra lại quy cách, số lượng và CSA. Rau · 1 điểm CSA mỗi phần.","Dùng thông tin mới"],
  [{product:{available_quantity:2}},"Số lượng có thể mua vừa thay đổi.","Giỏ đi chợ"],
  [{product:{available_quantity:0}},"Hết hàng","Giỏ đi chợ"],
 ];
 for(const [options,message,action] of cases){
  const item=row(options);
  // A change to read is news; what stops the order is an alert.
  const news=Boolean(options.ui?.cartProductNotice);
  assert.deepEqual(alertsOf(item),news?[]:[message]);
  assert.deepEqual([...item.querySelectorAll("[role=status]")].map(status=>status.textContent),news?[message]:[]);
  assert.ok(buttonOf(item,action),`${message}: ${action}`);
 }
});

test("a weight still being edited shows no amount",()=>{
 const body=renderStoreFixture({authenticated:true,product:{sale_mode:"weight",available_quantity:5000,csa_quota_group:null},ui:{cart:{p:{saleMode:"weight",quantity:1500}},cartWeightDrafts:{p:{value:"2",locale:"vi"}}}});
 const card=cardOf(body,"Sản phẩm");
 assert.match(card.textContent,/— × 40\.000đ\/kg/);
 assert.deepEqual(alertsOf(card),["Cần chỉnh khối lượng trong giỏ hàng."]);
 assert.deepEqual(rowsOf(body)["Tiền hàng"],["—"]);
});

test("what concerns the whole order stands above the cards",()=>{
 const many=renderStoreFixture({authenticated:true,ui:{cart:Object.fromEntries(Array.from({length:51},(_,index)=>[`p${index}`,unitCartLine(1)]).concat([["p",unitCartLine(1)]])),cartProductState:{p:"ready"}}});
 assert.ok(alertsOf(many).some(alert=>/^Giỏ hàng tối đa \d+ sản phẩm khác nhau/.test(alert)));
 const large=renderStoreFixture({authenticated:true,product:{retail_price_vnd:Number.MAX_SAFE_INTEGER}});
 assert.ok(alertsOf(large).includes("Đơn vượt giới hạn số tiền. Vui lòng giảm số lượng."));
});

test("an area without delivery is said next to the address",()=>{
 const body=renderStoreFixture({seeds:{supported:false}});
 assert.ok(alertsOf(cardOf(body,"Giao đến")).includes("Khu vực này chưa được hỗ trợ giao hàng."));
});

test("a member without a phone number or a name is sent to the account",()=>{
 const phone=cardOf(renderStoreFixture({authenticated:true,address:{phone:""}}),"Giao đến");
 assert.deepEqual(alertsOf(phone),["Tài khoản chưa có số điện thoại."]);assert.ok(buttonOf(phone,"Thêm số điện thoại"));
 const name=cardOf(renderStoreFixture({authenticated:true,address:{name:""}}),"Giao đến");
 assert.deepEqual(alertsOf(name),["Tài khoản chưa có họ tên."]);assert.ok(buttonOf(name,"Bổ sung họ tên"));
});

test("the checkout order note counts characters and flags an over-long note",()=>{
 const {CheckoutNote}=loadAppModule("src/screens/store/checkout/CheckoutNote.tsx");
 const render=(locale,value,disabled=false)=>parseHtml(renderUi(React.createElement(CheckoutNote,{locale,value,disabled,onChange(){}})));
 const empty=render("vi","");
 assert.equal(empty.querySelector("textarea").getAttribute("aria-label"),"Ghi chú đơn hàng");
 assert.match(empty.textContent,/0\/120/);assert.deepEqual(alertsOf(empty),[]);assert.equal(empty.querySelector("textarea").disabled,false);
 assert.match(render("en"," note ").textContent,/4\/120/);assert.equal(render("en"," note ",true).querySelector("textarea").disabled,true);
 assert.match(render("en","😀".repeat(120)).textContent,/120\/120/);assert.deepEqual(alertsOf(render("en","😀".repeat(120))),[]);
 assert.deepEqual(alertsOf(render("en","😀".repeat(121))),["Order note must be 120 characters or fewer."]);
});

test("checkout keeps the order note out of the quote and sends it with the request",()=>{
 const checkout=compactSource("src/store/use-checkout.ts");
 assert.match(checkout,/customerNote:orderNote/);
 assert.match(checkout,/orderNoteTooLong\(orderNote\)\|\|!\(ready\|\|onlyGuestDetailsMissing\)/);
 const delivery=checkout.slice(checkout.indexOf("useCheckoutDelivery({"));
 assert.doesNotMatch(delivery.slice(0,delivery.indexOf("run:storeRequest")),/orderNote/);
 assert.match(checkout,/noteScope=`\$\{owner\}:\$\{buyAgainMode\?\(buyAgainSession\?\.sessionId\?\?""\):""\}`,orderNote=noteDraft\.scope===noteScope\?noteDraft\.text:""/);
});

test("Store is the active page of the header while ordering",()=>{
 const {activeMainNavId}=loadAppModule("src/data/main-navigation.ts",{stubs:{"@/config/site-brand":{SITE_ORIGIN:""}}});
 assert.equal(activeMainNavId("checkout"),"store");
});

test("a press with missing guest details focuses the first of them, each time",async(t)=>{
 stubResizeObserver(t);
 const guest={name:"",phone:"",provinceCode:"66",wardCode:"",address:"12 Đường thử"};
 const useCheckout=()=>{
  const [guestPresses,setPresses]=React.useState(0);
  return {locale:"vi",screen:{kind:"ready"},authenticated:false,guest,setGuest(){},areas:AREAS,
   guestReview:{complete:false,missing:["name","phone","wardCode"]},guestSubmitted:guestPresses>0,guestPresses,
   delivery:{calendar:CALENDAR,date:"2026-11-14"},displayQuote:{lines:[],goodsValueVnd:0,quotaValueVnd:0},
   displayShipping:null,displayDiscount:0,displayTotal:null,products:[],cart:{},cartProductState:{},orderNote:"",code:{draft:""},
   confirmDisabled:false,confirm:()=>setPresses(value=>value+1)};
 };
 const {Checkout}=loadAppModule("src/screens/Checkout.tsx",{stubs:{"@/store/use-checkout":{useCheckout}}});
 await mountUi(React.createElement(Checkout),async({document,act})=>{
  assert.equal(document.querySelector("[aria-invalid=true]"),null);
  const button=buttonOf(document.body,"Đặt hàng"),name=document.querySelector("input[name=name]");
  for(let press=0;press<2;press++){
   button.focus();await act(async()=>button.click());
   assert.equal(document.activeElement,name);
  }
  assert.equal(document.querySelector("input[name=phone]").getAttribute("aria-invalid"),"true");
  assert.equal(document.querySelector("input[name=address]").getAttribute("aria-invalid"),null);
 },{prepare:window=>{window.cancelAnimationFrame=clearTimeout;window.requestAnimationFrame=callback=>setTimeout(callback,0)}});
});

const coinBox=body=>cardOf(body,"Đơn hàng của bạn").querySelector("input[type=checkbox]");
// 3 × 40.000đ and 30.000đ of delivery, with everything verified so that there is a total.
const VERIFIED={product:{sale_configuration_fingerprint:"a".repeat(64)},ui:{cart:{p:{...unitCartLine(3),saleConfigurationFingerprint:"a".repeat(64)}}}};
const payingWith=(coins,{delivery={calendar:PAID_DELIVERY},...seeds}={})=>renderStoreFixture({authenticated:true,...VERIFIED,delivery,seeds:{coins,...seeds}});
const PAID_DELIVERY={...CALENDAR,dates:CALENDAR.dates.map(day=>({...day,freeShipping:false}))};

test("a member's xu pay for part of the order unless they choose otherwise",()=>{
 const body=payingWith(115000);
 assert.equal(coinBox(body).checked,true);
 assert.equal(coinBox(body).labels[0].textContent,"Dùng 115.000 xu");
 assert.deepEqual(rowsOf(body)["Tổng đơn hàng"],["150.000đ"]);
 assert.deepEqual(rowsOf(body)["Trừ xu"],["−115.000 xu"]);
 assert.deepEqual(rowsOf(body)["Cần trả khi nhận hàng"],["35.000đ"]);
 assert.match(body.textContent,/Thanh toán khi nhận hàng/);
 const declined=payingWith(115000,{coinsDeclined:true});
 assert.equal(coinBox(declined).checked,false);
 assert.equal(rowsOf(declined)["Trừ xu"],undefined);
 assert.equal(rowsOf(declined)["Cần trả khi nhận hàng"],undefined);
});

test("xu that cover the order leave nothing to pay on delivery",()=>{
 const body=payingWith(200000);
 assert.equal(coinBox(body).labels[0].textContent,"Dùng 150.000 xu");
 assert.deepEqual(rowsOf(body)["Trừ xu"],["−150.000 xu"]);
 assert.equal(rowsOf(body)["Cần trả khi nhận hàng"],undefined);
 assert.match(body.textContent,/Đã trả đủ bằng xu/);
 assert.doesNotMatch(body.textContent,/Thanh toán khi nhận hàng/);
});

test("without a total the xu are offered but not counted",()=>{
 const body=payingWith(115000,{delivery:{calendar:CALENDAR,invalidDate:true}});
 assert.equal(coinBox(body).checked,true);
 assert.deepEqual(rowsOf(body)["Trừ xu"],["—"]);
 assert.deepEqual(rowsOf(body)["Cần trả khi nhận hàng"],["—"]);
});

test("a guest, or a member without xu, reads nothing about them",()=>{
 for(const body of [payingWith(0),renderStoreFixture({delivery:{calendar:PAID_DELIVERY},seeds:{areas:AREAS,coins:115000}})]){
  assert.equal(coinBox(body),null);
  assert.doesNotMatch(body.textContent,/\bxu\b/i);
 }
});
