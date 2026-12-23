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
const line=(overrides={})=>({id:"l1",productId:"p1",sku:"P1",name:"Rau",unitSize:"1.000",unitLabel:"kg",unitPriceVnd:40000,quantity:3,quotaGroupId:null,quotaCost:0,quotaQuantity:0,quotaUnits:0,cashQuantity:3,cashSubtotalVnd:120000,orderedQuantity:3,orderedQuotaQuantity:0,orderedCashQuantity:3,orderedCashSubtotalVnd:120000,...overrides});
const order=(overrides={})=>({discountVnd:0,id:"11111111-1111-4111-8111-111111111111",referenceCode:"SO-1",status:"pending_review",paymentStatus:"unconfirmed",locale:"vi",lines:[line()],shippingAddress:{recipientName:"An",phoneNumber:"+84901234567",provinceCode:"66",wardCode:"22015",address:"Số 12"},subtotalVnd:120000,shippingFeeVnd:30000,shippingDiscountReason:null,totalVnd:150000,serverTime:"2026-11-01T01:00:00Z",source:"customer",allowedActions:["cancel"],orderedSubtotalVnd:120000,orderedTotalVnd:150000,confirmedAt:null,preparedAt:null,shippingAt:null,deliveredAt:null,cancelledAt:null,cancellationReason:null,reconciliationNote:"",createdAt:"2026-11-01T01:00:00Z",placedAt:"2026-11-01T01:00:00Z",paymentMethod:null,updatedAt:"2026-11-01T01:00:00Z",...overrides});

function presentation(){const exports={};vm.runInNewContext(compile("src/store/store-order-presentation.ts"),{exports,URL,URLSearchParams,require:name=>loadStoreDependency(name)??{}});return exports}

test("order totals separate goods value, CSA benefit, discount, shipping and transfer total from snapshots",()=>{
  const {storeOrderTotals}=presentation();
  const fixtures=[
    {value:order(),want:{goodsValueVnd:120000n,quotaValueVnd:0n,discountVnd:0,shippingFeeVnd:30000,totalVnd:150000}},
    {value:order({lines:[line({quotaQuantity:2,quotaUnits:2,cashQuantity:1,cashSubtotalVnd:40000})],subtotalVnd:40000,totalVnd:70000}),want:{goodsValueVnd:120000n,quotaValueVnd:80000n,discountVnd:0,shippingFeeVnd:30000,totalVnd:70000}},
    {value:order({lines:[line({quantity:2,quotaQuantity:2,quotaUnits:2,cashQuantity:0,cashSubtotalVnd:0})],subtotalVnd:0,shippingFeeVnd:0,shippingDiscountReason:"active_csa_with_csa_product",totalVnd:0,paymentStatus:"not_required"}),want:{goodsValueVnd:80000n,quotaValueVnd:80000n,discountVnd:0,shippingFeeVnd:0,totalVnd:0}},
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
  assert.equal(totals.quotaValueVnd,999999999n);
  assert.equal(totals.totalVnd,9007199000030000);
});

test("CSA deductions keep their exact value for large line totals",()=>{
 const {storeOrderTotals}=presentation();
 const totals=storeOrderTotals(order({
  lines:[line({unitPriceVnd:3002399751580331,quantity:3,quotaQuantity:3,cashQuantity:0,cashSubtotalVnd:0})],
  subtotalVnd:0,totalVnd:30000,
 }));
 assert.equal(totals.quotaValueVnd,9007199254740993n);
 assert.equal(totals.goodsValueVnd,totals.quotaValueVnd);
});

test("known cancellation codes are localized while admin and unknown reasons remain truthful",()=>{
  const {storeCancellationReason}=presentation();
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
  const format={},primitives={},phoneNumber={},contact={};
  vm.runInNewContext(compile("src/lib/phone-number.ts"),{exports:phoneNumber});
  vm.runInNewContext(compile("src/lib/contact-settings.ts"),{exports:contact,require:()=>phoneNumber});
  vm.runInNewContext(compile("src/components/store/StorePrimitives.tsx"),{exports:primitives,require:name=>name==="react/jsx-runtime"?jsx:name==="@/lib/phone-number"?phoneNumber:{Icon:"Icon",MoneyLine:"MoneyLine"}});
  vm.runInNewContext(compile("src/store/store-format.ts"),{exports:format,require:name=>loadStoreDependency(name)??{}});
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
    if(name==="../account/csa-rounds-model")return loadStoreModule(new URL("src/account/csa-rounds-model.ts",root));
    if(name==="@/account/account-api")return {AccountApiError:Error};
    if(name==="@/auth/auth-service")return {isUnauthorized:()=>false};
    if(name==="@/auth/public-session-context")return {capturePageSession:()=>null};
    if(name==="@/lib/date-format"){const value={};vm.runInNewContext(compile("src/lib/date-format.ts"),{exports:value,Date,Intl});return value;}
    if(name==="@/store/store-delivery"||name==="./store-delivery"){const value={};vm.runInNewContext(compile("src/store/store-delivery.ts"),{exports:value,Date,Intl});return value;}
    if(name==="@/state/NFVContext")return {useNFV:()=>({copyToClipboard:async()=>true})};
    if(name==="@/components/store/StorePrimitives")return primitives;
    if(name==="@/components/store/StoreOrderStatusCard")return {StoreOrderStatusCard:"StoreOrderStatusCard"};
    if(name==="@/store/store-format")return format;
    if(name==="@/components/store/StoreReturnRequest")return {StoreReturnRequest:"StoreReturnRequest"};
    if(name==="@/store/use-buy-again")return {useBuyAgain:()=>({start(){},busy:null,error:""})};
    if(name==="react")return h.react;
    if(name==="react/jsx-runtime")return jsx;
    if(name==="@/store/use-store-session")return {useStoreSession:()=>task=>task()};
    if(name==="@/auth/AuthProvider")return {useAuth:()=>auth};
    if(name==="@/components/UI")return Object.fromEntries(["Button","DataState","Icon","MoneyLine","Photo","Status"].map(value=>[value,value]));
    if(name==="@/lib/format")return {money:value=>`${value}đ`};
    if(name==="@/store/store-order-service")return {getStoreOrder:async()=>{throw Error()},cancelStoreOrder:async()=>{throw Error()}};
    if(name==="@/store/store-order-presentation"||name==="./store-order-presentation")return presentationExports;
    if(name==="@/account/administrative-units-service")return {resolveAdministrativeAddressNames:async()=>({provinceName:"Đắk Lắk",wardName:"Phường Tuy Hoà"})};
    if(name==="@/hooks/useSiteSettings")return {useSiteSettings:()=>settings};
    if(name==="@/lib/contact-settings")return contact;
    return loadStoreDependency(name)??{};
  }
  load("src/screens/store/StoreOrderDetail.tsx",exports);
  return {h,exports,primitives};
}

test("orders awaiting review show only configured contact links",()=>{
  const cancelled=order();
  for(const settings of [null,{is_phone_enabled:true,phone_display:"(+84) 901 234 567",is_email_enabled:true,email:"hello@example.com",links:[]}]){
    const {h,exports}=detailModule(settings),tree=h.render(exports.StoreOrderDetail,{access:owner(cancelled.id),locale:"vi",initialOrder:cancelled}),links=all(tree).filter(node=>node.type==="a");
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

test("order sections follow status with the status card, address, products, payment",()=>{
 const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(order().id),locale:"vi",initialOrder:order()});
 const headings=all(tree).filter(node=>node.type==="h2").map(node=>node.props.children);
 assert.deepEqual(headings,["Trạng thái đơn hàng","Giao đến","Sản phẩm","Đơn hàng của bạn"]);
 const card=all(tree).find(node=>node.type==="StoreOrderStatusCard");
 assert.equal(card.props.view.headline,"Chờ cửa hàng xác nhận");
 assert.equal(card.props.view.stages.map(stage=>`${stage.label}:${stage.state}`).join(),"Đã đặt:current,Chuẩn bị:upcoming,Đang giao:upcoming,Đã giao:upcoming");
 assert.equal(all(card).some(node=>node.type==="MoneyLine"&&node.props.label==="Thanh toán"),true);
 assert.equal(all(tree).some(node=>node.type==="details"||node.type==="Status"),false);
});

test("a return is requested among the order actions, and a declined one is boxed like a cancel reason",()=>{
 const value=order({allowedActions:["request_return"],returnRequest:{status:"rejected",rejectionReason:"Quá hạn"}});
 const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale:"vi",initialOrder:value});
 const summary=all(tree).find(node=>String(node.props?.className).includes("store-order-payment"));
 assert.ok(all(summary).some(node=>node.type==="StoreReturnRequest"));
 assert.equal(text(all(tree).find(node=>node.props?.className==="store-order-status-reason")),"Từ chối trả hàng: Quá hạn");
});

test("lines removed or added while preparing say so, and a removed line shows what was ordered",()=>{
 const removed=line({id:"l2",productId:"p2",name:"Cải",quantity:0,cashQuantity:0,cashSubtotalVnd:0});
 const added=line({id:"l3",productId:"p3",name:"Mồng tơi",quantity:2,cashQuantity:2,cashSubtotalVnd:80000,orderedQuantity:0,orderedCashQuantity:0,orderedCashSubtotalVnd:0});
 const value=order({status:"preparing",lines:[line(),removed,added],subtotalVnd:200000,totalVnd:230000,orderedSubtotalVnd:240000,orderedTotalVnd:270000});
 const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale:"vi",initialOrder:value});
 const row=name=>all(tree).find(node=>node.props?.className==="store-product-row"&&text(node).includes(name));
 assert.match(text(row("Cải")),/Đã bỏ khi chuẩn bị/);
 assert.ok(all(row("Cải")).some(node=>node.type==="del"&&text(node).includes("3 ×")));
 assert.match(text(row("Mồng tơi")),/Thêm khi chuẩn bị/);
 assert.doesNotMatch(text(row("Mồng tơi")),/Lúc đặt/);
 assert.equal(all(row("Mồng tơi")).some(node=>node.type==="del"),false);
 assert.doesNotMatch(text(row("Rau")),/khi chuẩn bị/);
});

test("status view maps every status to one wording and a stage, and a cancelled order stops where it was",()=>{
 const {storeOrderStatusView}=presentation(),at="2026-11-02T01:00:00Z";
 const bar=value=>storeOrderStatusView(value,"vi").stages.map(stage=>stage.state).join();
 assert.equal(bar(order({status:"preparing"})),"done,current,upcoming,upcoming");
 assert.equal(bar(order({status:"pending_delivery"})),"done,current,upcoming,upcoming");
 assert.equal(bar(order({status:"shipping"})),"done,done,current,upcoming");
 assert.equal(bar(order({status:"completed"})),"done,done,done,current");
 assert.equal(bar(order({status:"cancelled",confirmedAt:at,shippingAt:at})),"done,done,stopped,upcoming");
 const cancelled=storeOrderStatusView(order({status:"cancelled",cancelledAt:at,cancellationReason:"buyer_cancelled"}),"vi");
 assert.equal(`${cancelled.tone}|${cancelled.reason}|${cancelled.time}`,`cancelled|Lý do: Khách hàng đã hủy đơn|${at}`);
 assert.equal(storeOrderStatusView(order({status:"cancelled",cancellationReason:"buyer_cancelled"}),"en").reason,"Reason: Cancelled by buyer");
 assert.equal(storeOrderStatusView(order(),"en").headline,"Awaiting store confirmation");
});

test("status card exposes the current stage and opens the timeline only for a cancelled order",()=>{
 const card={},dates={};
 vm.runInNewContext(compile("src/lib/date-format.ts"),{exports:dates,Date,Intl});
 vm.runInNewContext(compile("src/components/store/StoreOrderStatusCard.tsx"),{exports:card,require:name=>name==="react/jsx-runtime"?jsx:name==="@/lib/date-format"?dates:{Icon:"Icon"}});
 const {storeOrderStatusView,storeOrderTimeline}=presentation(),labels={stages:"s",timeline:"t",show:"Xem",hide:"Ẩn"};
 for(const [value,open] of [[order({status:"shipping"}),undefined],[order({status:"cancelled",cancelledAt:"2026-11-03T00:00:00Z",cancellationReason:"buyer_cancelled"}),true]]){
  const tree=card.StoreOrderStatusCard({view:storeOrderStatusView(value,"vi"),timeline:storeOrderTimeline(value,"vi"),labels});
  assert.equal(all(tree).find(node=>node.type==="details").props.open,open);
  assert.equal(all(tree).filter(node=>node.props?.["aria-current"]==="step").length,open?0:1);
  assert.equal(all(tree).some(node=>node.props?.className==="store-order-status-reason"),!!open);
 }
});

test("timeline lists what happened in order, payment may come before delivery, and labels the admin origin",()=>{
 const {storeOrderTimeline}=presentation(),placedAt="2026-11-02T00:00:00Z";
 const keys=value=>storeOrderTimeline(value,"vi").map(entry=>entry.key).join();
 assert.equal(keys(order({placedAt})),"placed");
 assert.equal(keys(order({placedAt,confirmedAt:"2026-11-02T01:00:00Z",preparedAt:"2026-11-02T02:00:00Z",shippingAt:"2026-11-02T03:00:00Z",deliveredAt:"2026-11-02T05:00:00Z",paymentReceivedAt:"2026-11-02T04:00:00Z",status:"completed"})),"placed,confirmed,prepared,shipping,paymentReceived,delivered");
 const cancelled=storeOrderTimeline(order({placedAt,status:"cancelled",cancelledAt:"2026-11-03T00:00:00Z"}),"vi").at(-1);
 assert.equal(`${cancelled.label}:${cancelled.cancelled}`,"Đã hủy:true");
 assert.equal(storeOrderTimeline(order({source:"admin",placedAt}),"vi")[0].label,"Admin tạo đơn");
 assert.equal(storeOrderTimeline(order({source:"admin",placedAt}),"en")[0].label,"Created by admin");
});

test("order shares the checkout recipient and totals layout and renders the API product image",()=>{
 const value=order({lines:[line({imageUrl:"https://example.com/rau.webp",quotaQuantity:2,quotaUnits:4,cashQuantity:1,cashSubtotalVnd:40000})],subtotalVnd:40000,orderedSubtotalVnd:40000,totalVnd:70000,orderedTotalVnd:70000});
 const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale:"vi",initialOrder:value});
 assert.ok(all(tree).some(n=>n.props?.className==="store-recipient-summary"));
 assert.ok(all(tree).some(n=>n.type==="Photo"&&n.props.src==="https://example.com/rau.webp"));
 const labels=all(tree).filter(n=>n.type==="MoneyLine"&&n.props.label!=="Thanh toán").map(n=>n.props.label);
 assert.deepEqual(labels.slice(0,4),["Tiền hàng","Quyền lợi CSA","Phí giao hàng","Tạm tính"]);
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

test("finalized order shows the final figure first, the ordered one as a reference, and the adjustment",()=>{
 for(const locale of ["vi","en"]){
  const value=order({status:"pending_delivery",allowedActions:[],confirmedAt:"2026-11-02T01:00:00Z",preparedAt:"2026-11-02T02:00:00Z",lines:[line({quantity:2,orderedQuantity:3,cashQuantity:2,orderedCashQuantity:3,cashSubtotalVnd:80000,orderedCashSubtotalVnd:120000})],subtotalVnd:80000,orderedSubtotalVnd:120000,totalVnd:110000,orderedTotalVnd:150000});
  const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale,initialOrder:value});
  const all_=text(tree);
  assert.doesNotMatch(all_,/→/);
  assert.match(all_,locale==="vi"?/Đã điều chỉnh\s+·\s+Lúc đặt\s+3 × 1 kg/:/Adjusted\s+·\s+As ordered\s+3 × 1 kg/);
  const lines=all(tree).filter(node=>node.type==="MoneyLine"),amount=label=>lines.find(node=>node.props.label===label)?.props.value;
  assert.equal(all(tree).find(node=>node.props?.className==="price store-product-amount").props.children,"80000đ");
  assert.equal(text(all(tree).find(node=>node.type==="del")).includes("120000đ"),true);
  assert.match(all_,locale==="vi"?/giảm từ 150000đ xuống 110000đ/:/decreased from 150000đ to 110000đ/);
  assert.equal(amount(locale==="vi"?"Tiền hàng":"Items subtotal"),"80000đ");
  assert.equal(amount(locale==="vi"?"Điều chỉnh khi chốt":"Adjusted at confirmation"),undefined);
  assert.equal(amount(locale==="vi"?"Tổng thanh toán":"Total due"),"110000đ");
 }
});

test("an unchanged order shows no old-to-new arrows, voucher row or payment instructions",()=>{
 const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(order().id),locale:"vi",initialOrder:order()});
 const lines=all(tree).filter(node=>node.type==="MoneyLine");
 assert.doesNotMatch(text(tree),/→|Voucher|Tôi đã chuyển khoản|998877/);
 assert.equal(lines.some(node=>/Voucher|Tiền hàng cần trả/.test(node.props.label)),false);
 assert.equal(lines.find(node=>node.props.label==="Tạm tính")?.props.value,"150000đ");
 assert.equal(all(tree).some(node=>node.type==="img"&&String(node.props.src).includes("vietqr")),false);
 assert.equal(all(tree).find(node=>node.type==="StoreOrderStatusCard").props.view.tone,"wait");
});

test("CSA round orders show delivery and reselection link without retail countdown or buy again",()=>{
 for(const locale of ['vi','en']){
  const value=order({canBuyAgain:true,status:'pending_review',totalVnd:0,csa:{round:{id:'22222222-2222-4222-8222-222222222222',name:'Harvest round',deliveryDate:'2026-11-20'},selection:{state:'reselecting',reopenUntil:'2026-11-19T03:00:00Z'}}});
  const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale,initialOrder:value});
  assert.match(text(tree),/Harvest round/);assert.ok(all(tree).some(node=>node.type==='a'&&node.props.href===`/account/csa-rounds/22222222-2222-4222-8222-222222222222/${locale}`));
  assert.doesNotMatch(text(tree),/Thời gian còn lại|Time remaining|Mua lại|Buy again|998877/);
  assert.match(text(tree),locale==='vi'?/Chọn lại/:/Choose again/);
 }
});

test("the cancel button follows allowed_actions only",()=>{
 const {storeOrderActions}=presentation();
 assert.equal(storeOrderActions(order()).cancel,true);
 for(const status of ["pending_review","preparing","pending_delivery","shipping","delivered","completed","cancelled"])assert.equal(storeOrderActions(order({status,allowedActions:[]})).cancel,false);
 for(const locale of ["vi","en"])for(const [allowedActions,want] of [[["cancel"],true],[[],false]]){
  const value=order({allowedActions}),{h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale,initialOrder:value});
  assert.equal(all(tree).some(node=>node.type==="Button"&&node.props.onClick&&/Hủy đơn|Cancel order/.test(String(node.props.children))),want);
 }
});

test("Admin-created order starts its timeline from the placed date",()=>{
 const placedAt="2026-10-20T02:00:00Z",value=order({source:"admin",placedAt});
 const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale:"vi",initialOrder:value});
 const first=all(tree).find(node=>node.type==="StoreOrderStatusCard").props.timeline[0];
 assert.equal(first.label,"Admin tạo đơn");
 assert.equal(first.time,placedAt);
});

test("order detail shows the payment method only once payment is recorded",()=>{
 for(const [paymentMethod,locale,label] of [["bank_transfer","vi","Chuyển khoản"],["cash","vi","Tiền mặt"],["cash","en","Cash"]]){
  const value=order({status:"completed",paymentStatus:"received",paymentMethod});
  const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale,initialOrder:value});
  const line=all(tree).filter(node=>node.type==="MoneyLine").find(node=>node.props.label===(locale==="vi"?"Hình thức thanh toán":"Payment method"));
  assert.equal(line?.props.value,label);
 }
 const free=order({status:"pending_review",paymentStatus:"not_required",totalVnd:0,subtotalVnd:0,shippingFeeVnd:0,lines:[{...order().lines[0],unitPriceVnd:0,cashSubtotalVnd:0}]});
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
  const value=order({status:'cancelled',paymentStatus:'not_required',totalVnd:0,cancellationReason:'reselection_expired',csa:{round:{id:'22222222-2222-4222-8222-222222222222',name:'Harvest',status:'closed',deliveryDate:'2026-11-20'},selection:{state:'cancelled',reopenUntil:'2026-11-19T03:00:00Z'}}});
  const {h,exports}=detailModule();const tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale,initialOrder:value});
  const view=all(tree).find(n=>n.type==='StoreOrderStatusCard').props.view;
  assert.ok(view.reason.includes(reason));assert.equal(view.reason.includes('reselection_expired'),false);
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

test("delivered detail shows the delivery date, payment state and no cancel or buy-again workflow",()=>{
 const deliveryDate="2026-10-14";
 for(const [locale,mode,status,paymentLabel] of [["vi",owner,"received","Đã thanh toán"],["en",lookup,"not_required","No payment required"]]){
  const value=order({status:"delivered",deliveryDate,deliveredAt:"2026-10-14T05:00:00Z",allowedActions:[],paymentStatus:status});
  const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:mode(value.id),locale,initialOrder:value});
  assert.ok(all(tree).some(node=>node.type==="time"&&node.props.dateTime===deliveryDate&&node.props.children==="14/10/2026"));
  assert.equal(all(tree).some(node=>node.type==="Status"),false);
  assert.ok(all(tree).some(node=>node.type==="MoneyLine"&&node.props.value===paymentLabel));
  assert.ok(!all(tree).some(node=>node.props?.className==="store-order-actions"));
 }
});

test("order history and CSA reselection use Vietnam time even on an overseas device",()=>{
 const previous=process.env.TZ;process.env.TZ="America/Los_Angeles";
 try{
  const deadline="2026-11-19T03:00:00Z";
  const value=order({status:"pending_review",paymentStatus:"not_required",totalVnd:0,createdAt:deadline,placedAt:deadline,csa:{round:{id:"r",name:"Harvest",status:"closed",deliveryDate:"2026-11-20"},selection:{state:"reselecting",reopenUntil:deadline}}});
  for(const locale of ["vi","en"]){
   const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale,initialOrder:value});
   const times=all(tree).filter(node=>node.type==="time"&&node.props.dateTime===deadline);
   assert.ok(times.length>=1);
   for(const time of times)assert.equal(time.props.children,"19/11/2026 10:00");
  }
 }finally{if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous}
});


test("cancelled order detail shows the cancelled status and its reason in the status card",()=>{
 for(const [locale,headline] of [["vi","Đơn đã hủy"],["en","Order cancelled"]]){
  const value=order({status:"cancelled",allowedActions:[],cancellationReason:"buyer_cancelled"});
  const {h,exports}=detailModule(),tree=h.render(exports.StoreOrderDetail,{access:owner(value.id),locale,initialOrder:value});
  const view=all(tree).find(n=>n.type==="StoreOrderStatusCard").props.view;
  assert.equal(`${view.tone}|${view.headline}`,`cancelled|${headline}`);
  assert.ok(view.reason);
  assert.equal(all(tree).some(n=>n.type==="Status"),false);
 }
});
