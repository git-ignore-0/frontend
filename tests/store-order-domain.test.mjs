import {loadStoreDependency} from "./helpers/load-store-module.mjs";
import {loadStoreService} from "./helpers/load-store-service.mjs";
import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const ts=createRequire(import.meta.url)('typescript');function load(path){const exports={};vm.runInNewContext(ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,URL,URLSearchParams,Date,require:name=>loadStoreDependency(name)??load(new URL(name.endsWith('.ts')?name:name+'.ts',new URL(path,`file://${process.cwd()}/`)))});return exports;}
const p=load('src/store/store-order-presentation.ts'),b=load('src/store/order-bff.ts');
const statuses=['pending_review','preparing','pending_delivery','shipping','delivered','completed','cancelled'];
test('the buyer may cancel a retail order only when Core allows it',()=>{
 const o={allowedActions:['cancel'],canBuyAgain:true};
 assert.deepEqual({...p.storeOrderActions(o)},{cancel:true,buyAgain:true});
 assert.equal(p.storeOrderActions({...o,allowedActions:[]}).cancel,false);
 assert.deepEqual({...p.storeOrderActions({...o,csa:{}})},{cancel:false,buyAgain:false});
});
test('every order status has one label and tone',()=>{
 assert.deepEqual(statuses.map(status=>p.storeOrderStatusLabel(status,'vi')),['Đã gửi đơn, chờ NFV xác nhận','NFV đã xác nhận và đang chuẩn bị hàng','Số lượng và tổng tiền đã chốt','Hàng đang được giao','Đã giao, chờ xác nhận thanh toán','Đã giao và thanh toán xong','Đơn đã hủy']);
 assert.equal(new Set(statuses.map(status=>p.storeOrderStatusLabel(status,'en'))).size,7);
 assert.deepEqual(statuses.map(status=>p.storeOrderStatusTabLabel(status,'vi')),['Chờ xác nhận','Đang chuẩn bị','Đã sẵn sàng','Đang giao','Chờ thanh toán','Hoàn thành','Đã hủy']);
 assert.deepEqual(statuses.map(p.storeOrderStatusTone),['pending','confirmed','confirmed','confirmed','confirmed','confirmed','cancelled']);
});
test('finalized lines retain their ordered quantity and amount',()=>{
 const line={saleMode:'unit',unitPriceVnd:45000,quantity:2,orderedQuantity:3,cashSubtotalVnd:90000,orderedCashSubtotalVnd:135000,unitSize:'1.000',unitLabel:'kg'};
 assert.equal(p.storeOrderLineChanged(line),true);assert.equal(p.storeOrderLineChanged({...line,quantity:3}),false);
 assert.equal(p.storeOrderLineAmount(line),90000);assert.equal(p.storeOrderLineAmount(line,true),135000);
 const weight={...line,saleMode:'weight',quantity:535,orderedQuantity:600,cashSubtotalVnd:96568,orderedCashSubtotalVnd:108300};
 assert.equal(p.storeOrderLineAmount(weight),96568);assert.equal(p.storeOrderLineAmount(weight,true),108300);
});
test('order BFF forwards only cancellation and the new status filters',()=>{
 const id='11111111-1111-4111-8111-111111111111';
 assert.equal(b.storeOrderTarget(['orders',id,'cancel'],'POST').path,`/api/v1/public/store-orders/${id}/cancel`);
 for(const action of ['report-transfer','request-refund','approve','refund','record-payment','close-refund-request','deliver','restock'])assert.equal(b.storeOrderTarget(['orders',id,action],'POST'),null);
 assert.equal(b.storeOrderTarget(['share','report-transfer'],'POST'),null);
 assert.deepEqual(JSON.parse(JSON.stringify(b.storeOrderTarget(['lookup','cancel'],'POST'))),{path:'/api/v1/public/store-order-lookups/cancel',commerce:true,session:'none',query:'none',lookupCookie:true});
 assert.equal(b.storeOrderTarget(['lookup','cancel'],'GET'),null);
 for(const status of statuses)assert.equal(b.storeOrderQueryAllowed(new URL(`https://site.test?status=${status}`),'orders'),true);
 for(const status of ['payment_pending','payment_review'])assert.equal(b.storeOrderQueryAllowed(new URL(`https://site.test?status=${status}`),'orders'),false);
});
test('cancellation sends only the idempotency key',async()=>{
 const id='11111111-1111-4111-8111-111111111111',calls=[];
 const service=loadStoreService(async(path,init)=>{calls.push({path,...init});return Response.json({data:{id}})},{'./store-order-model':{parseStoreOrder:value=>value}});
 await service.cancelStoreOrder(id,'same-key');
 assert.equal(calls.at(-1).path,`/api/store-orders/orders/${id}/cancel`);
 assert.deepEqual(JSON.parse(calls.at(-1).body),{idempotency_key:'same-key'});
 for(const name of ['reportStoreTransfer','requestStoreRefund','reportSharedStoreTransfer'])assert.equal(service[name],undefined);
});

test("payment summary distinguishes estimates, final amounts, zero, paid and cancelled orders",()=>{
 const base={status:"preparing",paymentStatus:"unconfirmed",totalVnd:30000,preparedAt:null};
 const final={...base,status:"pending_delivery",preparedAt:"2026-11-02T02:00:00Z"};
 assert.equal(p.storeOrderTotalLabel(base,"vi"),"Tạm tính");
 assert.equal(p.storeOrderTotalLabel(final,"vi"),"Tổng thanh toán");
 assert.equal(p.storeOrderTotalLabel({...final,totalVnd:0},"vi"),"Không cần thanh toán");
 assert.equal(p.storeOrderTotalLabel({...final,paymentStatus:"received"},"vi"),"Tổng đơn hàng · Đã thanh toán");
 assert.equal(p.storeOrderTotalLabel({...base,status:"cancelled",totalVnd:0},"vi"),"Tổng đơn hàng · Đã hủy");
});
