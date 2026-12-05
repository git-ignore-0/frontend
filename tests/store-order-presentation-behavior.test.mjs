import {loadStoreDependency,loadStoreModule} from "./helpers/load-store-module.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";

const require=createRequire(import.meta.url),ts=require("typescript"),root=new URL("../",import.meta.url);
const compile=path=>ts.transpileModule(readFileSync(new URL(path,root),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const jsx={jsx:(type,props)=>typeof type==="function"?type(props):({type,props}),jsxs:(type,props)=>typeof type==="function"?type(props):({type,props})};
const all=tree=>!tree||typeof tree!=="object"?[]:[tree,...[tree.props?.children].flat(Infinity).flatMap(all)];
const text=tree=>all(tree).flatMap(node=>[node.props?.children].flat(Infinity)).filter(value=>typeof value==="string").join(" ");
const line=(overrides={})=>({id:"l1",productId:"p1",sku:"P1",name:"Rau",unitSize:"1.000",unitLabel:"kg",unitPriceVnd:40000,quantity:3,quotaGroupId:null,quotaCost:0,quotaQuantity:0,quotaUnits:0,cashQuantity:3,cashSubtotalVnd:120000,...overrides});
const order=(overrides={})=>({id:"11111111-1111-4111-8111-111111111111",referenceCode:"SO-1",workflowVersion:1,refundStatus:null,status:"payment_pending",paymentStatus:"unconfirmed",locale:"vi",lines:[line()],shippingAddress:{recipientName:"An",phoneNumber:"+84901234567",provinceCode:"66",wardCode:"22015",address:"Số 12"},subtotalVnd:120000,shippingFeeVnd:30000,shippingDiscountReason:null,totalVnd:150000,payment:{status:"unconfirmed",bankBin:"970436",bankName:"Vietcombank",accountNumber:"998877",accountName:"NFV",transferContent:"SO-1",qrPayload:{acqId:"970436",accountNo:"998877",accountName:"NFV",amount:150000,addInfo:"SO-1"},receivedAt:null,refundedAt:null,refundAmountVnd:null,refundNote:""},expiresAt:"2026-11-01T01:05:00Z",serverTime:"2026-11-01T01:00:00Z",transferReportedAt:null,approvedAt:null,deliveredAt:null,cancelledAt:null,cancellationReason:null,reconciliationNote:"",createdAt:"2026-11-01T01:00:00Z",placedAt:"2026-11-01T01:00:00Z",paymentMethod:"bank_transfer",createdByAdmin:false,updatedAt:"2026-11-01T01:00:00Z",...overrides});

function presentation(){const exports={};vm.runInNewContext(compile("src/store/store-order-presentation.ts"),{exports,URL,URLSearchParams,require:name=>loadStoreDependency(name)??{}});return exports}

test("order totals separate goods value, CSA benefit, cash subtotal, shipping and transfer total from snapshots",()=>{
  const {storeOrderTotals}=presentation();
  const fixtures=[
    {value:order(),want:{goodsValueVnd:120000n,quotaValueVnd:0,cashSubtotalVnd:120000,shippingFeeVnd:30000,totalVnd:150000}},
    {value:order({lines:[line({quotaQuantity:2,quotaUnits:2,cashQuantity:1,cashSubtotalVnd:40000})],subtotalVnd:40000,totalVnd:70000}),want:{goodsValueVnd:120000n,quotaValueVnd:80000,cashSubtotalVnd:40000,shippingFeeVnd:30000,totalVnd:70000}},
    {value:order({lines:[line({quantity:2,quotaQuantity:2,quotaUnits:2,cashQuantity:0,cashSubtotalVnd:0})],subtotalVnd:0,shippingFeeVnd:0,shippingDiscountReason:"active_csa_with_csa_product",totalVnd:0,payment:null,paymentStatus:"not_required"}),want:{goodsValueVnd:80000n,quotaValueVnd:80000,cashSubtotalVnd:0,shippingFeeVnd:0,totalVnd:0}},
  ];
  for(const fixture of fixtures)assert.deepEqual({...storeOrderTotals(fixture.value)},fixture.want);
});

test("order totals display exact goods value above the safe integer limit",()=>{
  const {storeOrderTotals}=presentation();
  const totals=storeOrderTotals(order({
    lines:[line({unitPriceVnd:999999999,quantity:1,quotaQuantity:1,cashQuantity:0,cashSubtotalVnd:0})],
    subtotalVnd:9007199000000000,totalVnd:9007199000030000,
  }));
  assert.equal(totals.goodsValueVnd,9007199999999999n);
  assert.equal(totals.quotaValueVnd,999999999);
  assert.equal(totals.totalVnd,9007199000030000);
});

test("known cancellation codes are localized while admin and unknown reasons remain truthful",()=>{
  const {storeCancellationReason}=presentation();
  assert.equal(storeCancellationReason("expired","vi"),"Hết thời hạn thanh toán");
  assert.equal(storeCancellationReason("expired","en"),"Payment deadline expired");
  assert.equal(storeCancellationReason("buyer_cancelled","vi"),"Khách hàng đã hủy đơn");
  assert.equal(storeCancellationReason("buyer_cancelled","en"),"Cancelled by buyer");
  assert.equal(storeCancellationReason("Admin: không đủ hàng","vi"),"Admin: không đủ hàng");
  assert.equal(storeCancellationReason("future_code","en"),"future_code");
});

test("address presentation uses resolved locale names and falls back to snapshot codes",()=>{
  const {storeOrderAddressLine}=presentation(),address=order().shippingAddress;
  assert.equal(storeOrderAddressLine(address,{provinceName:"Đắk Lắk",wardName:"Phường Tuy Hoà"}),"Số 12, Phường Tuy Hoà, Đắk Lắk");
  assert.equal(storeOrderAddressLine(address,null),"Số 12, 22015, 66");
});

test("administrative resolver requests the active locale and falls back when a code is unknown",async()=>{
  const calls=[],exports={};
  vm.runInNewContext(compile("src/account/administrative-units-service.ts"),{exports,encodeURIComponent,require:name=>name==="./account-api.ts"?{AccountApiError:class extends Error{},accountApi:async(path,init)=>{calls.push({path,locale:init.headers["Accept-Language"]});return {data:path==="administrative-provinces"?[{code:"66",name:"Dak Lak"}]:[{code:"22015",name:"Tuy Hoa Ward"}]}}}:{}});
  assert.deepEqual(JSON.parse(JSON.stringify(await exports.resolveAdministrativeAddressNames("66","22015","en"))),{provinceName:"Dak Lak",wardName:"Tuy Hoa Ward"});
  assert.deepEqual(calls,[{path:"administrative-provinces",locale:"en"},{path:"administrative-wards?province=66",locale:"en"}]);
  assert.deepEqual(JSON.parse(JSON.stringify(await exports.resolveAdministrativeAddressNames("99","99999","vi"))),{provinceName:"99",wardName:"99999"});
});

function hooks(){let cursor=0,states=[];return {react:{useSyncExternalStore(_subscribe,getSnapshot){return getSnapshot()},useState(initial){const index=cursor++;if(!(index in states))states[index]=typeof initial==="function"?initial():initial;return [states[index],value=>{states[index]=typeof value==="function"?value(states[index]):value}]},useRef(initial){const index=cursor++;return states[index]??={current:initial}},useEffect(){cursor++},useLayoutEffect(){cursor++},useCallback(callback){cursor++;return callback}},render(component,props){cursor=0;return component(props)}}}

const owner=orderId=>({mode:"owner",orderId});
const lookup=orderId=>({mode:"lookup",orderId,entryId:1});

function detailModule(settings=null,authStatus="authenticated"){
  const h=hooks(),presentationExports=(()=>{const value={};vm.runInNewContext(compile("src/store/store-order-presentation.ts"),{exports:value,URL,URLSearchParams,require:name=>loadStoreDependency(name)??{}});return value})(),exports={};
  const shared={},format={},primitives={},phoneNumber={},contact={};
  vm.runInNewContext(compile("src/lib/phone-number.ts"),{exports:phoneNumber});
  vm.runInNewContext(compile("src/lib/contact-settings.ts"),{exports:contact,require:()=>phoneNumber});
  vm.runInNewContext(compile("src/components/store/StorePrimitives.tsx"),{exports:primitives,require:name=>name==="react/jsx-runtime"?jsx:name==="@/lib/phone-number"?phoneNumber:{Icon:"Icon",MoneyLine:"MoneyLine"}});
  vm.runInNewContext(compile("src/store/store-format.ts"),{exports:format,require:name=>loadStoreDependency(name)??{}});
  vm.runInNewContext(compile("src/components/BankTransferPanel.tsx"),{exports:shared,require:name=>name==="@/state/NFVContext"?{useNFV:()=>({copyToClipboard:async()=>true})}:name==="react"?h.react:name==="react/jsx-runtime"?jsx:name==="@/components/UI"?{Icon:"Icon"}:loadStoreDependency(name)??{}});
  const modules=new Map();
  const auth={status:authStatus,session:authStatus==="authenticated"?{subject:"test-user"}:null};
  const orderClock={now:()=>0};
  function load(file,output={}){
    if(modules.has(file))return modules.get(file);
    modules.set(file,output);
    vm.runInNewContext(compile(file),{exports:output,URL,URLSearchParams,Date,crypto,performance:orderClock,require:dependency});
    return output;
  }
  function dependency(name){
    if(name==="@/store/use-order-detail")return load("src/store/use-order-detail.ts");
    if(name==="./order-detail-controller")return load("src/store/order-detail-controller.ts");
    if(name==="@/store/store-order-access"||name==="./store-order-access")return load("src/store/store-order-access.ts");
    if(name==="./store-order-deadline"||name==="@/store/store-order-deadline")return load("src/store/store-order-deadline.ts");
    if(name==="@/components/store/StoreOrderCountdown")return load("src/components/store/StoreOrderCountdown.tsx");
    if(name==="../account/csa-rounds-model")return loadStoreModule(new URL("src/account/csa-rounds-model.ts",root));
    if(name==="@/account/account-api")return {AccountApiError:Error};
    if(name==="@/auth/auth-service")return {isUnauthorized:()=>false};
    if(name==="@/auth/public-session-context")return {capturePageSession:()=>null};
    if(name==="@/lib/date-format"){const value={};vm.runInNewContext(compile("src/lib/date-format.ts"),{exports:value,Date,Intl});return value;}
    if(name==="@/store/store-delivery"||name==="./store-delivery"){const value={};vm.runInNewContext(compile("src/store/store-delivery.ts"),{exports:value,Date,Intl});return value;}
    if(name==="@/state/NFVContext")return {useNFV:()=>({copyToClipboard:async()=>true})};
    if(name==="@/components/store/StorePrimitives")return primitives;
    if(name==="@/components/BankTransferPanel")return shared;
    if(name==="@/store/store-format")return format;
    if(name==="@/store/use-buy-again")return {useBuyAgain:()=>({start(){},busy:null,error:""})};
    if(name==="react")return h.react;
    if(name==="react/jsx-runtime")return jsx;
    if(name==="@/store/use-store-session")return {useStoreSession:()=>task=>task()};
    if(name==="@/auth/AuthProvider")return {useAuth:()=>auth};
    if(name==="@/components/UI")return Object.fromEntries(["Button","DataState","Icon","MoneyLine","Photo","Status"].map(value=>[value,value]));
    if(name==="@/lib/format")return {money:value=>`${value}đ`};
    if(name==="@/store/store-order-service")return {getStoreOrder:async()=>{throw Error()},cancelStoreOrder:async()=>{throw Error()},reportStoreTransfer:async()=>{throw Error()}};
    if(name==="@/store/store-order-presentation"||name==="./store-order-presentation")return presentationExports;
    if(name==="@/account/administrative-units-service")return {resolveAdministrativeAddressNames:async()=>({provinceName:"Đắk Lắk",wardName:"Phường Tuy Hoà"})};
    if(name==="@/hooks/useSiteSettings")return {useSiteSettings:()=>settings};
    if(name==="@/lib/contact-settings")return contact;
    return loadStoreDependency(name)??{};
  }
  load("src/screens/store/StoreOrderDetail.tsx",exports);
  return {h,exports,primitives};
}

test("QR image failure has an explicit fallback while manual snapshot instructions remain available",()=>{
  const {h,exports}=detailModule(),initialOrder=order();
  const render=()=>h.render(exports.StoreOrderDetail,{access:owner(initialOrder.id),locale:"vi",initialOrder});
  const image=all(render()).find(node=>node.type==="img"&&node.props.className==="csa-qr-code");
  assert.ok(image);
  image.props.onError();
  const detail=render();
  assert.match(text(detail),/Không thể tải mã QR/);
  assert.match(text(detail),/998877/);
  assert.match(text(detail),/150000đ/);
  assert.match(text(detail),/SO-1/);
});

test("invalid backend payment payload is explained and not rendered as transfer instructions",()=>{
  const invalid=order({payment:{...order().payment,qrPayload:{...order().payment.qrPayload,amount:1}}}),{h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(invalid.id),locale:"vi",initialOrder:invalid});
  assert.match(text(tree),/Thông tin thanh toán không hợp lệ/);
  assert.doesNotMatch(text(tree),/998877/);
});

test("cancelled paid orders show reconciliation guidance and only configured contact links",()=>{
  const cancelled=order({status:"cancelled",cancelledAt:"2026-11-01T01:05:00Z",cancellationReason:"expired",expiresAt:null});
  for(const settings of [null,{is_phone_enabled:true,phone_display:"(+84) 901 234 567",is_email_enabled:true,email:"hello@example.com",links:[]}]){
    const {h,exports}=detailModule(settings),tree=h.render(exports.StoreOrderDetail,{access:owner(cancelled.id),locale:"vi",initialOrder:cancelled}),links=all(tree).filter(node=>node.type==="a");
    assert.match(text(tree),/Hết thời hạn thanh toán/);
    assert.match(text(tree),/đối soát/);
    assert.match(text(tree),/0901234567/);
    assert.doesNotMatch(text(tree),/\+84901234567/);
    assert.deepEqual(links.map(node=>node.props.href).filter(href=>String(href).startsWith("tel:")),settings?["tel:+84901234567"]:[]);
    assert.equal(links.some(node=>String(node.props.href).startsWith("mailto:")),!!settings);
  }
});

 test("cash-only order hides unused CSA and formats the product selling unit",()=>{
 const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(order().id),locale:"vi",initialOrder:order()});
 assert.doesNotMatch(text(tree),/Quyền lợi CSA|1\.000/);
 assert.ok(text(tree).includes("kg"));
 });

test("order sections follow status with integrated history, address, products, payment",()=>{
 const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(order().id),locale:"vi",initialOrder:order()});
 const headings=all(tree).filter(node=>node.type==="h2").map(node=>node.props.children);
 assert.deepEqual(headings,["Trạng thái đơn hàng","Giao đến","Sản phẩm","Thông tin chuyển khoản","Đơn hàng của bạn"]);
 const history=all(tree).find(node=>node.type==="ol"&&node.props["aria-label"]==="Lịch sử");
 assert.ok(history);
 const times=all(history).filter(node=>node.type==="time");
 assert.equal(times.length,1);
 assert.equal(times[0].props.dateTime,order().placedAt);
});

test("order history is collapsed by default with a native keyboard-accessible toggle",()=>{
 const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(order().id),locale:"vi",initialOrder:order()});
 const toggle=all(tree).find(node=>node.type==="details");
 assert.ok(toggle);
 assert.equal(toggle.props.open,undefined);
 assert.ok(all(toggle).some(node=>node.type==="summary"));
 assert.ok(all(toggle).some(node=>node.type==="ol"));
 assert.match(text(toggle),/Xem lịch sử/);
 assert.match(text(toggle),/Thu gọn/);
});


test("order shares the checkout recipient and totals layout and renders the API product image",()=>{
 const value=order({lines:[line({imageUrl:"https://example.com/rau.webp",quotaQuantity:2,quotaUnits:4,cashQuantity:1,cashSubtotalVnd:40000})],subtotalVnd:40000,totalVnd:70000});
 const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale:"vi",initialOrder:value});
 assert.ok(all(tree).some(n=>n.props?.className==="store-recipient-summary"));
 assert.ok(all(tree).some(n=>n.type==="Photo"&&n.props.src==="https://example.com/rau.webp"));
 const labels=all(tree).filter(n=>n.type==="MoneyLine").map(n=>n.props.label);
 assert.deepEqual(labels.slice(0,4),["Tiền hàng","Phí giao","CSA thanh toán","Tổng đơn hàng"]);
 assert.ok(text(tree).includes("Dùng 4 điểm CSA"));
});


test("order breadcrumbs return to the entry source instead of the Store catalogue",()=>{
 for(const [returnTo,href,label] of [["csa","/account/vi?tab=csa#csa-points-history","Lịch sử điểm"],["orders","/account/vi?tab=orders","Đơn hàng của tôi"]]){
  const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(order().id),locale:"vi",initialOrder:order(),returnTo});
  const breadcrumb=all(tree).find(node=>node.type==="nav");
  const link=all(breadcrumb).find(node=>node.type==="a"&&node.props.href===href);
  assert.ok(link);assert.equal(text(link).trim(),label);
 }
});

test("order route restores the points origin after reload and only accepts known origins",async()=>{
 const exports={};vm.runInNewContext(compile("app/store/orders/[id]/[locale]/page.tsx"),{exports,require:name=>{
  if(name==="react/jsx-runtime")return jsx;
  if(name==="next/navigation")return {notFound:()=>{throw Error("404")}};
  if(name==="../../../../NFVApp")return {NFVApp:"NFVApp"};
  return {StoreOrderDetail:"StoreOrderDetail"};
 }});
 for(const [from,want] of [["csa","csa"],[undefined,"orders"],["https://example.com","orders"],[["csa"],"orders"]]){
  const tree=await exports.default({params:Promise.resolve({id:order().id,locale:"vi"}),searchParams:Promise.resolve({from})});
  assert.equal(all(tree).find(node=>node.type==="StoreOrderDetail").props.returnTo,want);
 }
});


test("admin-entered prototype property names remain literal cancellation reasons",()=>{
 const {storeCancellationReason}=presentation();
 for(const locale of ["vi","en"])for(const reason of ["__proto__","constructor","toString","hasOwnProperty"])assert.equal(storeCancellationReason(reason,locale),reason);
});

// Catch using live coupon economics, double deductions, or pre-discount QR amounts.
test("voucher detail shows one snapshot discount and backend cash subtotal and total in both locales",()=>{
 for(const locale of ["vi","en"]){
  const value=order({coupon:{id:"coupon-old",code:"HARVEST30",discountType:"percent",discountValue:"25.00",maximumDiscountAmount:null,subtotalVnd:120000,eligibleSubtotalVnd:120000,discountAmountVnd:30000,totalVnd:120000},discountAmountVnd:30000,totalVnd:120000,payment:{...order().payment,qrPayload:{...order().payment.qrPayload,amount:120000}}});
  const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale,initialOrder:value});
  const lines=all(tree).filter(node=>node.type==="MoneyLine"),voucher=lines.filter(node=>node.props.label.includes("HARVEST30"));
  assert.equal(voucher.length,1);
  assert.equal(voucher[0].props.value,"−30000đ");
  assert.equal(lines.find(node=>node.props.label===(locale==="vi"?"Tiền hàng cần trả":"Cash goods subtotal")).props.value,"120000đ");
  assert.equal(lines.find(node=>node.props.label===(locale==="vi"?"Tổng đơn hàng":"Order total")).props.value,"120000đ");
  assert.ok(all(tree).some(node=>node.type==="img"&&node.props.src.includes("amount=120000")));
  assert.match(text(tree),/120000đ/);
 }
});

test("mixed quota voucher keeps goods, CSA deduction and backend totals without double deductions",()=>{
 const value=order({lines:[line({quotaQuantity:2,quotaUnits:2,cashQuantity:1,cashSubtotalVnd:40000})],subtotalVnd:40000,discountAmountVnd:10000,coupon:{id:"coupon-old",code:"MIXED10",discountType:"fixed",discountValue:"10000.00",maximumDiscountAmount:null,subtotalVnd:40000,eligibleSubtotalVnd:40000,discountAmountVnd:10000,totalVnd:60000},totalVnd:60000,payment:{...order().payment,qrPayload:{...order().payment.qrPayload,amount:60000}}});
 const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale:"vi",initialOrder:value});
 const lines=all(tree).filter(node=>node.type==="MoneyLine"),amount=label=>lines.find(node=>node.props.label===label)?.props.value;
 assert.equal(amount("Tiền hàng"),"120000đ");
 assert.equal(amount("CSA thanh toán"),"−80000đ");
 assert.equal(amount("Tiền hàng cần trả"),"40000đ");
 assert.equal(amount("Voucher · MIXED10"),"−10000đ");
 assert.equal(amount("Phí giao"),"30000đ");
 assert.equal(amount("Tổng đơn hàng"),"60000đ");
});

test("fully discounted order keeps zero payable review workflow without QR or transfer instructions",()=>{
 const value=order({discountAmountVnd:120000,coupon:{id:"coupon-old",code:"FULL",discountType:"fixed",discountValue:"120000.00",maximumDiscountAmount:null,subtotalVnd:120000,eligibleSubtotalVnd:120000,discountAmountVnd:120000,totalVnd:0},shippingFeeVnd:0,totalVnd:0,status:"pending_review",paymentStatus:"not_required",payment:null});
 const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale:"vi",initialOrder:value});
 const lines=all(tree).filter(node=>node.type==="MoneyLine");
 assert.equal(lines.find(node=>node.props.label==="Voucher · FULL")?.props.value,"−120000đ");
 assert.equal(lines.find(node=>node.props.label==="Tổng đơn hàng")?.props.value,"0đ");
 assert.match(text(tree),/đang chờ cửa hàng duyệt/);
 assert.equal(all(tree).some(node=>node.type==="img"&&node.props.src.includes("vietqr")),false);
 assert.doesNotMatch(text(tree),/998877|Tôi đã chuyển khoản/);
});

test("legacy and current no-coupon orders show no artificial voucher or cash subtotal row",()=>{
 for(const value of [order(),order({coupon:null,discountAmountVnd:0})]){
  const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale:"vi",initialOrder:value});
  const lines=all(tree).filter(node=>node.type==="MoneyLine");
  assert.equal(lines.some(node=>/Voucher|Tiền hàng cần trả/.test(node.props.label)),false);
  assert.equal(lines.find(node=>node.props.label==="Tổng đơn hàng")?.props.value,"150000đ");
 }
});

test("CSA round orders show delivery and reselection link without retail countdown or buy again",()=>{
 for(const locale of ['vi','en']){
  const value=order({canBuyAgain:true,status:'pending_review',totalVnd:0,payment:null,csa:{round:{id:'22222222-2222-4222-8222-222222222222',name:'Harvest round',deliveryDate:'2026-11-20'},selection:{state:'reselecting',reopenUntil:'2026-11-19T03:00:00Z'}}});
  const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale,initialOrder:value});
  assert.match(text(tree),/Harvest round/);assert.ok(all(tree).some(node=>node.type==='a'&&node.props.href===`/account/csa-rounds/22222222-2222-4222-8222-222222222222/${locale}`));
  assert.doesNotMatch(text(tree),/Thời gian còn lại|Time remaining|Mua lại|Buy again|998877/);
  assert.match(text(tree),locale==='vi'?/Chọn lại/:/Choose again/);
 }
});

test("CSA order QR presentation stays absent even with inconsistent payment metadata",()=>{
 assert.equal(presentation().storeOrderActions(order({csa:{round:{},selection:{}}})).paymentQr,null);
});

test("customers cannot cancel an Admin-created order but still see its QR and report button",()=>{
 const own=presentation().storeOrderActions(order({status:"payment_pending",workflowVersion:2,approvedAt:"2026-11-01T01:00:00Z",expiresAt:null}));
 const admin=presentation().storeOrderActions(order({status:"payment_pending",workflowVersion:2,approvedAt:"2026-11-01T01:00:00Z",expiresAt:null,createdByAdmin:true}));
 assert.equal(own.cancelRefund,true);
 assert.deepEqual([admin.cancel,admin.cancelRefund,admin.report],[false,false,true]);
 assert.equal(presentation().storeOrderActions(order({status:"pending_review",workflowVersion:2,createdByAdmin:true})).cancel,false);
});

test("Admin-created order history is labelled and dated from the placed date",()=>{
 const placedAt="2026-10-20T02:00:00Z",value=order({createdByAdmin:true,placedAt});
 const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale:"vi",initialOrder:value});
 const history=all(tree).find(node=>node.type==="ol"&&node.props["aria-label"]==="Lịch sử");
 assert.match(text(history),/Admin tạo đơn/);
 assert.equal(all(history).find(node=>node.type==="time").props.dateTime,placedAt);
});

test("order detail shows the payment method only when money is due",()=>{
 for(const [paymentMethod,locale,label] of [["bank_transfer","vi","Chuyển khoản"],["cash","vi","Tiền mặt"],["cash","en","Cash"]]){
  const value=order({status:"delivered",paymentStatus:"received",payment:null,paymentMethod});
  const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale,initialOrder:value});
  const line=all(tree).filter(node=>node.type==="MoneyLine").find(node=>node.props.label===(locale==="vi"?"Hình thức thanh toán":"Payment method"));
  assert.equal(line?.props.value,label);
 }
 const free=order({status:"pending_review",paymentStatus:"not_required",totalVnd:0,subtotalVnd:0,shippingFeeVnd:0,payment:null,lines:[{...order().lines[0],unitPriceVnd:0,cashSubtotalVnd:0}]});
 const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(free.id),locale:"vi",initialOrder:free});
 assert.equal(all(tree).filter(node=>node.type==="MoneyLine").some(node=>node.props.label==="Hình thức thanh toán"),false);
});

test("expired or terminal CSA orders link to round history without inviting reselection",()=>{
 for(const change of [{serverTime:'2026-11-20T00:00:00Z'},{status:'cancelled'},{status:'delivered'}]){
  const value=order({...change,csa:{round:{id:'22222222-2222-4222-8222-222222222222',name:'Harvest round',status:'closed',deliveryDate:'2026-11-20'},selection:{state:'reselecting',reopenUntil:'2026-11-19T03:00:00Z'}}});
  const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale:'en',initialOrder:value});
  assert.ok(all(tree).some(node=>node.type==='a'&&node.props.children==='View CSA round'));assert.equal(all(tree).some(node=>node.type==='a'&&node.props.children==='Choose again'),false);
 }
});


test('automatic CSA cancellation explains the reselection deadline in both locales',()=>{
 for(const [locale,reason] of [['vi','Đã hết hạn chọn lại sản phẩm'],['en','Reselection deadline expired']]){
  const value=order({status:'cancelled',paymentStatus:'not_required',payment:null,totalVnd:0,cancellationReason:'reselection_expired',csa:{round:{id:'22222222-2222-4222-8222-222222222222',name:'Harvest',status:'closed',deliveryDate:'2026-11-20'},selection:{state:'cancelled',reopenUntil:'2026-11-19T03:00:00Z'}}});
  const {h,exports}=detailModule();const tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale,initialOrder:value});
  assert.ok(text(tree).includes(reason));assert.equal(text(tree).includes('reselection_expired'),false);
 }
});


test("desktop breadcrumb and mobile back share one localized link and one Order Detail heading",()=>{
 const destinations={
  vi:{orders:"Đơn hàng của tôi",csa:"Lịch sử điểm"},
  en:{orders:"My orders",csa:"Points history"},
 };
 for(const locale of ["vi","en"])for(const returnTo of ["orders","csa"]){
  const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(order().id),locale,initialOrder:order(),returnTo});
  const heading=all(tree).filter(node=>node.type==="h1");
  assert.equal(heading.length,1);
  assert.match(heading[0].props.children,/SO-1/);
  const href=returnTo==="csa"?`/account/${locale}?tab=csa#csa-points-history`:`/account/${locale}?tab=orders`;
  const links=all(tree).filter(node=>node.type==="a"&&node.props.href===href);
  assert.equal(links.length,1);
  assert.equal(text(links[0]).trim(),destinations[locale][returnTo]);
  const navigation=all(tree).find(node=>node.type==="nav");
  assert.ok(all(navigation).includes(links[0]));
  assert.ok(all(links[0]).some(node=>node.type==="Icon"&&node.props.name==="back"));
  assert.ok(all(navigation).some(node=>node.props["aria-current"]==="page"));
 }
});

for(const locale of ["vi","en"]){
 test(`lookup uses one native local back button for both viewport presentations in ${locale}`,()=>{
  const {h,exports}=detailModule(null,"guest");
  const headingRef=()=>{},label=locale==="vi"?"Tra cứu đơn hàng khác":"Look up another order";
  let returned=0;
  const initialOrder=order(),props={
   access:lookup(initialOrder.id),locale,headingRef,
   returnTo:{label,onClick:()=>{returned++}},
  };
  const tree=h.render(exports.StoreOrderDetail,{...props,initialOrder});
  const navigation=all(tree).find(node=>node.type==="nav");
  const buttons=all(navigation).filter(node=>node.type==="button");
  assert.equal(buttons.length,1);
  assert.equal(buttons[0].props.type,"button");
  assert.equal(text(buttons[0]).trim(),label);
  assert.equal(all(navigation).some(node=>node.type==="a"),false);
  const headings=all(tree).filter(node=>node.type==="h1");
  assert.equal(headings.length,1);
  assert.equal(headings[0].props.ref,headingRef);
  assert.equal(headings[0].props.tabIndex,-1);
  buttons[0].props.onClick();
  assert.equal(returned,1);
  assert.deepEqual(all(tree).filter(node=>node.type==="h2").map(node=>node.props.children),
   locale==="vi"?["Trạng thái đơn hàng","Giao đến","Sản phẩm","Đơn hàng của bạn"]
    :["Order status","Deliver to","Products","Your order"]);
  assert.ok(all(tree).some(node=>node.type==="button"&&node.props["aria-label"]===
   (locale==="vi"?"Sao chép mã đơn hàng":"Copy order code")));
 });

 test(`lookup keeps its local back action during initial loading in ${locale}`,()=>{
  const {h,exports}=detailModule(null,"guest");
  const label=locale==="vi"?"Tra cứu đơn hàng khác":"Look up another order";
  let returned=0;
  const tree=h.render(exports.StoreOrderDetail,{
   access:lookup(order().id),locale,returnTo:{label,onClick:()=>{returned++}},
  });
  assert.equal(all(tree).filter(node=>node.type==="DataState"&&node.props.kind==="loading").length,1);
  const button=all(tree).find(node=>node.type==="button"&&text(node).trim()===label);
  assert.ok(button);
  assert.doesNotMatch(text(tree),/SO-1/);
  button.props.onClick();
  assert.equal(returned,1);
 });
}

test("Common heading preserves the default Store and existing explicit link contracts",()=>{
 const {h,primitives}=detailModule();
 for(const locale of ["vi","en"]){
  for(const parent of [undefined,{href:`/account/${locale}?tab=csa`,label:"CSA"}]){
   const tree=h.render(primitives.StorePageHeading,{title:"Current page",locale,parent});
   const navigation=all(tree).find(node=>node.type==="nav");
   const links=all(navigation).filter(node=>node.type==="a");
   assert.equal(links.length,1);
   assert.equal(links[0].props.href,parent?.href??`/store/${locale}`);
   assert.equal(text(links[0]).trim(),parent?.label??(locale==="vi"?"Cửa hàng":"Store"));
   assert.equal(all(tree).filter(node=>node.type==="h1").length,1);
  }
 }
});

test('known CSA shipping reasons are localized without exposing implementation codes',()=>{
 const {storeShippingDiscountReason}=presentation();
 for(const reason of ['csa_companion_delivery','csa_round','active_csa_with_csa_product'])for(const locale of ['vi','en']){const label=storeShippingDiscountReason(reason,locale);assert.ok(label.length);assert.notEqual(label,reason);}
 assert.equal(storeShippingDiscountReason('csa_round','vi'),'Giao hàng trong gói CSA');assert.equal(storeShippingDiscountReason('csa_companion_delivery','en'),'Free delivery with CSA');
});
test('member and guest retail detail use saved delivery dates, legacy remains blank',()=>{
 for(const authStatus of ['authenticated','guest'])for(const date of ['2026-12-31',null]){
  const value=order({deliveryDate:date}),d=detailModule(null,authStatus);
  const tree=d.h.render(d.exports.StoreOrderDetail,{access:owner(value.id),locale:'vi',initialOrder:value});
  assert.match(text(tree),/Ngày giao hàng/);assert.ok(text(tree).includes(date?'31/12/2026':'—'));
 }
});

test("historical detail distinguishes delivery and recording without inventing workflow events",()=>{
 const deliveryDate="2026-10-14",createdAt="2026-11-01T18:00:00Z";
 for(const [locale,mode,status,deliveryLabel,recordedLabel,paymentLabel] of [
  ["vi",owner,"received","Ngày giao thực tế","Ngày ghi nhận","Đã nhận tiền"],
  ["en",lookup,"not_required","Actual delivery date","Recorded on","No payment required"],
 ]){
  const value=order({workflowVersion:2,status:"delivered",isHistorical:true,deliveryDate,createdAt,paymentStatus:status,payment:null,expiresAt:null});
  const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:mode(value.id),locale,initialOrder:value});
  const times=all(tree).filter(node=>node.type==="time");
  assert.deepEqual(times.map(node=>[node.props.dateTime,node.props.children]),[[deliveryDate,"14/10/2026"],[createdAt,"02/11/2026 01:00"]]);
  const termLabels=all(tree).filter(node=>node.type==="dt").map(node=>node.props.children);
  assert.deepEqual(termLabels,[deliveryLabel,recordedLabel]);
  assert.equal(all(tree).find(node=>node.type==="Status").props.label,locale==="vi"?"Đã giao":"Delivered");
  assert.ok(all(tree).some(node=>node.type==="MoneyLine"&&node.props.value===paymentLabel));
  assert.ok(!all(tree).some(node=>node.type==="details"||node.props?.className==="store-order-actions"));
 }
});

test("v2 before goods and read-only lookup never disclose bank details",()=>{
 for(const props of [{access:owner(order().id),initialOrder:order({workflowVersion:2,status:"pending_review",payment:null})},{access:lookup(order().id),initialOrder:order({workflowVersion:2,approvedAt:order().createdAt})}]){
 const runtime=detailModule(),tree=runtime.h.render(runtime.exports.StoreOrderDetail,{locale:"vi",...props});
 assert.doesNotMatch(text(tree),/998877/);
 }
});

test("order history and CSA reselection use Vietnam time even on an overseas device",()=>{
 const previous=process.env.TZ;process.env.TZ="America/Los_Angeles";
 try{
  const deadline="2026-11-19T03:00:00Z";
  const value=order({status:"pending_review",paymentStatus:"not_required",totalVnd:0,payment:null,createdAt:deadline,placedAt:deadline,csa:{round:{id:"r",name:"Harvest",status:"closed",deliveryDate:"2026-11-20"},selection:{state:"reselecting",reopenUntil:deadline}}});
  for(const locale of ["vi","en"]){
   const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale,initialOrder:value});
   const times=all(tree).filter(node=>node.type==="time"&&node.props.dateTime===deadline);
   assert.ok(times.length>=3);
   for(const time of times)assert.equal(time.props.children,"19/11/2026 10:00");
  }
 }finally{if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous}
});


test("cancelled order detail combines cancellation and refund into one badge in both locales",()=>{
 for(const locale of ["vi","en"]){
  for(const [refundStatus,paymentStatus,vi,en] of [[null,"unconfirmed","Đã hủy","Cancelled"],["pending","unconfirmed","Đã hủy · Chờ đối soát","Cancelled · Awaiting reconciliation"],["pending","refund_required","Đã hủy · Chờ hoàn","Cancelled · Awaiting refund"],["refunded","refunded","Đã hủy · Đã hoàn","Cancelled · Refunded"]]){
   const value=order({workflowVersion:2,status:"cancelled",refundStatus,paymentStatus,expiresAt:null,payment:null});
   const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale,initialOrder:value});
   const badges=all(tree).filter(n=>n.type==="Status");
   assert.equal(badges.length,1);
   assert.equal(badges[0].props.label,locale==="vi"?vi:en);
   assert.equal(badges[0].props.status,"cancelled");
  }
 }
});
