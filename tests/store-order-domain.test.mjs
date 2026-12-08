import {loadStoreDependency} from "./helpers/load-store-module.mjs";
import {loadStoreService} from "./helpers/load-store-service.mjs";
import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const ts=createRequire(import.meta.url)('typescript');function load(path){const exports={};vm.runInNewContext(ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,URL,URLSearchParams,Date,require:name=>loadStoreDependency(name)??load(new URL(name.endsWith('.ts')?name:name+'.ts',new URL(path,`file://${process.cwd()}/`)))});return exports;}
const p=load('src/store/store-order-presentation.ts'),b=load('src/store/order-bff.ts');
const statuses=['pending_review','pending_delivery','delivered','completed','cancelled'];
test('only a customer retail order waiting for review can be cancelled by the buyer',()=>{
 const o={status:'pending_review',createdByAdmin:false,canBuyAgain:true};
 assert.deepEqual({...p.storeOrderActions(o)},{cancel:true,buyAgain:true});
 for(const status of statuses.slice(1))assert.equal(p.storeOrderActions({...o,status}).cancel,false);
 assert.equal(p.storeOrderActions({...o,createdByAdmin:true}).cancel,false);
 assert.deepEqual({...p.storeOrderActions({...o,csa:{}})},{cancel:false,buyAgain:false});
});
test('every order status has one label and tone',()=>{
 assert.deepEqual([...statuses.map(status=>p.storeOrderStatusLabel(status,"vi"))],['Chờ xác nhận đơn','Chờ giao','Đã giao','Hoàn thành','Đã hủy']);
 assert.deepEqual(statuses.map(status=>p.storeOrderStatusLabel(status,'en')),['Awaiting order confirmation','Awaiting delivery','Delivered','Completed','Cancelled']);
 assert.deepEqual(statuses.map(p.storeOrderStatusTone),['pending','confirmed','confirmed','confirmed','cancelled']);
 assert.equal(p.storeOrderHasDeadline({status:'pending_review',expiresAt:'x'}),true);
 for(const status of statuses.slice(1))assert.equal(p.storeOrderHasDeadline({status,expiresAt:'x'}),false);
});
test('order BFF forwards only cancellation and the new status filters',()=>{
 const id='11111111-1111-4111-8111-111111111111';
 assert.equal(b.storeOrderTarget(['orders',id,'cancel'],'POST').path,`/api/v1/public/store-orders/${id}/cancel`);
 for(const action of ['report-transfer','request-refund','approve','refund','record-payment','close-refund-request','deliver','restock'])assert.equal(b.storeOrderTarget(['orders',id,action],'POST'),null);
 assert.equal(b.storeOrderTarget(['share','report-transfer'],'POST'),null);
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
