import {loadStoreDependency} from "./helpers/load-store-module.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";

const require=createRequire(import.meta.url),ts=require("typescript"),root=new URL("../",import.meta.url);
const compile=path=>ts.transpileModule(readFileSync(new URL(path,root),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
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

test("address presentation uses resolved locale names and leaves out unknown units",()=>{
  const {storeOrderAddressLine}=presentation(),address=order().shippingAddress;
  assert.equal(storeOrderAddressLine(address,{provinceName:"Đắk Lắk",wardName:"Phường Tuy Hoà"}),"Số 12, Phường Tuy Hoà, Đắk Lắk");
  assert.equal(storeOrderAddressLine(address,null),"Số 12");
  assert.equal(storeOrderAddressLine(address,{provinceName:"Đắk Lắk",wardName:null}),"Số 12, Đắk Lắk");
});

test("administrative resolver requests the active locale and gives no name to an unknown code",async()=>{
  const calls=[],exports={};
  vm.runInNewContext(compile("src/account/administrative-units-service.ts"),{exports,encodeURIComponent,require:name=>name==="./account-api.ts"?{AccountApiError:class extends Error{},accountApi:async(path,init)=>{calls.push({path,locale:init.headers["Accept-Language"]});return {data:path==="administrative-provinces"?[{code:"66",name:"Dak Lak"}]:[{code:"22015",name:"Tuy Hoa Ward"}]}}}:{}});
  assert.deepEqual(JSON.parse(JSON.stringify(await exports.resolveAdministrativeAddressNames("66","22015","en"))),{provinceName:"Dak Lak",wardName:"Tuy Hoa Ward"});
  assert.deepEqual(calls,[{path:"administrative-provinces",locale:"en"},{path:"administrative-wards?province=66",locale:"en"}]);
  assert.deepEqual(JSON.parse(JSON.stringify(await exports.resolveAdministrativeAddressNames("99","99999","vi"))),{provinceName:null,wardName:null});
  // An incomplete answer is asked for again.
  await exports.resolveAdministrativeAddressNames("99","99999","vi");
  assert.equal(calls.length,6);
});

test("every status has one wording, and a cancelled order gives its reason",()=>{
 const {storeOrderStatusView}=presentation(),view=(overrides,locale="vi")=>storeOrderStatusView(order(overrides),locale);
 assert.equal(view({status:"pending_delivery"}).headline,"Đã chốt hàng");
 const headlines=["pending_review","preparing","pending_delivery","shipping","delivered","completed","cancelled","returned"].map(status=>view({status}).headline);
 assert.equal(new Set(headlines).size,headlines.length);
 assert.ok(headlines.every(Boolean));
 const cancelled=view({status:"cancelled",cancellationReason:"buyer_cancelled"});
 assert.equal(cancelled.cancelled,true);
 assert.match(cancelled.reason,/Khách hàng đã hủy đơn/);
 assert.match(view({status:"cancelled",cancellationReason:"buyer_cancelled"},"en").reason,/Cancelled by buyer/);
 for(const [locale,reason] of [["vi","Đã hết hạn chọn lại sản phẩm"],["en","Reselection deadline expired"]]){
  const expired=view({status:"cancelled",cancellationReason:"reselection_expired"},locale).reason;
  assert.ok(expired.includes(reason));assert.ok(!expired.includes("reselection_expired"));
 }
 assert.equal(view({}).cancelled,false);
});

test("the timeline lists what happened, latest first; payment may come before delivery",()=>{
 const {storeOrderTimeline}=presentation(),placedAt="2026-11-02T00:00:00Z";
 const keys=value=>storeOrderTimeline(value,"vi").map(entry=>entry.key).join();
 assert.equal(keys(order({placedAt})),"placed");
 assert.equal(keys(order({placedAt,confirmedAt:"2026-11-02T01:00:00Z",preparedAt:"2026-11-02T02:00:00Z",shippingAt:"2026-11-02T03:00:00Z",deliveredAt:"2026-11-02T05:00:00Z",paymentReceivedAt:"2026-11-02T04:00:00Z",status:"completed"})),"delivered,paymentReceived,shipping,prepared,confirmed,placed");
 const [latest]=storeOrderTimeline(order({placedAt,status:"cancelled",cancelledAt:"2026-11-03T00:00:00Z"}),"vi");
 assert.equal(`${latest.label}:${latest.cancelled}`,"Đã hủy:true");
 assert.equal(storeOrderTimeline(order({source:"admin",placedAt}),"vi")[0].label,"Admin tạo đơn");
 assert.equal(storeOrderTimeline(order({source:"admin",placedAt}),"en")[0].label,"Created by admin");
});

test("the rows of the summary add up to the total",()=>{
 const {storeOrderSummaryLines}=presentation();
 const amount=value=>/Miễn phí/.test(value)?0:Number(value.replace(/[^\d]/g,""))*(value.startsWith("−")?-1:1);
 const orders={
  plain:order(),
  csa:order({lines:[line({quotaQuantity:2,quotaUnits:2,cashQuantity:1,cashSubtotalVnd:40000})],subtotalVnd:40000,totalVnd:70000}),
  less:order({lines:[line({quantity:2,cashQuantity:2,cashSubtotalVnd:80000})],subtotalVnd:80000,totalVnd:110000}),
  more:order({lines:[line({quantity:4,cashQuantity:4,cashSubtotalVnd:160000})],subtotalVnd:160000,totalVnd:190000}),
  code:order({couponCode:"SALE10",couponTerms:{type:"percent",percent:10},discountVnd:12000,totalVnd:138000}),
  free:order({shippingFeeVnd:0,totalVnd:120000}),
 };
 for(const [name,value] of Object.entries(orders)){
  const rows=storeOrderSummaryLines(value,"vi");
  assert.equal(rows.reduce((sum,row)=>sum+amount(row.value),0),value.totalVnd,name);
  assert.equal(rows.some(row=>row.label==="Điều chỉnh"),name==="less"||name==="more",name);
 }
});

test("the cancel button follows allowed_actions only",()=>{
 const {storeOrderActions}=presentation();
 assert.equal(storeOrderActions(order()).cancel,true);
 for(const status of ["pending_review","preparing","pending_delivery","shipping","delivered","completed","cancelled"])assert.equal(storeOrderActions(order({status,allowedActions:[]})).cancel,false);
});

test("admin-entered prototype property names remain literal cancellation reasons",()=>{
 const {storeCancellationReason}=presentation();
 for(const locale of ["vi","en"])for(const reason of ["__proto__","constructor","toString","hasOwnProperty"])assert.equal(storeCancellationReason(reason,locale),reason);
});

test('known CSA shipping reasons are localized without exposing implementation codes',()=>{
 const {storeShippingDiscountReason}=presentation();
 for(const reason of ['csa_companion_delivery','csa_round','active_csa_with_csa_product'])for(const locale of ['vi','en']){const label=storeShippingDiscountReason(reason,locale);assert.ok(label.length);assert.notEqual(label,reason);}
 assert.equal(storeShippingDiscountReason('csa_round','vi'),'Giao hàng trong gói CSA');assert.equal(storeShippingDiscountReason('csa_companion_delivery','en'),'Free delivery with CSA');
});
