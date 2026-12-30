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
 assert.equal(new Set(statuses.map(status=>p.storeOrderStatusLabel(status,'en'))).size,7);
 assert.deepEqual(statuses.map(status=>p.storeOrderStatusLabel(status,'vi')),['Chờ xác nhận','Đang chuẩn bị','Đã sẵn sàng','Đang giao','Chờ thanh toán','Hoàn thành','Đã hủy']);
 assert.deepEqual([...statuses,'returned'].map(p.storeOrderBadgeTone),['warning','success','success','success','warning','success','neutral','neutral']);
});
test('finalized lines retain their ordered quantity and amount',()=>{
 const line={saleMode:'unit',unitPriceVnd:45000,quantity:2,orderedQuantity:3,cashSubtotalVnd:90000,orderedCashSubtotalVnd:135000,unitSize:'1.000',unitLabel:'kg'};
 assert.equal(p.storeOrderLineChanged(line),true);assert.equal(p.storeOrderLineChanged({...line,quantity:3}),false);
 assert.equal(p.storeOrderLineAmount(line),90000);assert.equal(p.storeOrderLineAmount(line,true),135000);
 const weight={...line,saleMode:'weight',quantity:535,orderedQuantity:600,cashSubtotalVnd:96568,orderedCashSubtotalVnd:108300};
 assert.equal(p.storeOrderLineAmount(weight),96568);assert.equal(p.storeOrderLineAmount(weight,true),108300);
});
test('lines removed or added while preparing are told apart',()=>{
 const line={saleMode:'unit',unitPriceVnd:45000,quantity:0,orderedQuantity:3,cashSubtotalVnd:0,orderedCashSubtotalVnd:135000,unitSize:'1.000',unitLabel:'kg'};
 assert.equal(p.storeOrderLineRemoved(line),true);assert.equal(p.storeOrderLineAdded(line),false);
 assert.equal(p.storeOrderLineNote(line,'vi'),'Đã bỏ khi chuẩn bị');assert.equal(p.storeOrderLineNote(line,'en'),'Removed while preparing');
 const added={...line,quantity:2,orderedQuantity:0,cashSubtotalVnd:90000,orderedCashSubtotalVnd:0};
 assert.equal(p.storeOrderLineAdded(added),true);assert.equal(p.storeOrderLineRemoved(added),false);
 assert.equal(p.storeOrderLineNote(added,'vi'),'Thêm khi chuẩn bị');assert.equal(p.storeOrderLineNote(added,'en'),'Added while preparing');
 assert.equal(p.storeOrderLineNote({...line,quantity:2},'vi'),null);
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

test("the payment status stands beside the summary, except on a cancelled order nobody paid",()=>{
 const label=(status,paymentStatus)=>p.storePaymentStatusView({status,paymentStatus},"vi")?.label;
 assert.equal(label("preparing","unconfirmed"),"Chưa thanh toán");
 assert.equal(label("completed","received"),"Đã thanh toán");
 assert.equal(label("pending_review","not_required"),"Không cần thanh toán");
 assert.equal(label("cancelled","refunded"),"Đã hoàn tiền");
 assert.equal(label("cancelled","unconfirmed"),undefined);
 assert.equal(label("cancelled","not_required"),undefined);
});
test("a refund given only in xu is not called money",()=>{
 const label=(order,locale="vi")=>p.storePaymentStatusView({status:"returned",paymentStatus:"refunded",paymentMethod:"cash",returnRequest:null,...order},locale).label;
 assert.equal(label({returnRequest:{refundCoins:90_000}}),"Đã hoàn xu");
 assert.equal(label({returnRequest:{refundCoins:90_000}},"en"),"Refunded in xu");
 assert.equal(label({returnRequest:{refundCoins:0}}),"Đã hoàn tiền");
 assert.equal(label({status:"cancelled",paymentMethod:"coins"}),"Đã hoàn xu");
 assert.equal(label({status:"cancelled",coinsUsed:50_000}),"Đã hoàn tiền");
});
test('the total is named by whether the order is cancelled, estimated or finalized',()=>{
 const base={status:'preparing',preparedAt:null},final={status:'completed',preparedAt:'2026-11-02T02:00:00Z'};
 for(const [order,vi,en] of [[base,'Tạm tính tổng','Estimated total'],[final,'Tổng đơn hàng','Order total'],[{...final,status:'returned'},'Tổng đơn hàng','Order total'],[{...base,status:'cancelled'},'Giá trị đơn đã hủy','Cancelled order value'],[{...final,status:'cancelled'},'Giá trị đơn đã hủy','Cancelled order value']]){
  assert.equal(p.storeOrderTotalLabel(order,'vi'),vi);assert.equal(p.storeOrderTotalLabel(order,'en'),en);
 }
});
test('a returned order has its own wording, filter and refund note',()=>{
 assert.equal(p.storeOrderStatusLabel('returned','vi'),'Trả hàng');
 assert.equal(p.storeOrderStatusLabel('returned','en'),'Returned');
 assert.equal(b.storeOrderQueryAllowed(new URL('https://site.test?status=returned'),'orders'),true);
 assert.equal(p.storeReturnNote({returnRequest:null},'vi'),null);
 assert.equal(p.storeReturnNote({returnRequest:{status:'pending'}},'vi'),'Chờ xác nhận trả hàng');
 // A card in the list leaves the reason, up to 1000 characters, to the order's own page.
 assert.equal(p.storeReturnNote({returnRequest:{status:'rejected',rejectionReason:'Quá hạn'}},'vi'),'Shop từ chối trả hàng');
 assert.match(p.storeReturnNote({returnRequest:{status:'approved',refundVnd:200000}},'vi'),/^Đã hoàn 200\.000/);
 assert.equal(p.storeReturnNote({returnRequest:{status:'approved',refundVnd:0}},'vi'),null);
 const coins={status:'approved',refundVnd:115000,refundCoins:115000};
 assert.equal(p.storeReturnNote({partiallyReturned:true,returnRequest:coins},'vi'),'Đã trả một phần · Đã hoàn 115.000 xu');
 assert.equal(p.storeReturnNote({partiallyReturned:true,returnRequest:coins},'en'),'Partly returned · Refunded 115,000 xu');
 assert.equal(p.storeReturnNote({partiallyReturned:false,returnRequest:coins},'vi'),'Đã hoàn 115.000 xu');
 assert.equal(p.storeReturnNote({partiallyReturned:true,returnRequest:{status:'approved',refundVnd:0,refundCoins:0}},'vi'),'Đã trả một phần');
});
test('the timeline holds the request of a buyer and its refusal, but no request for a return the shop records',()=>{
 const createdAt='2026-12-19T10:00:00+07:00',decidedAt='2026-12-19T11:00:00+07:00';
 const labels=(returnRequest,locale='vi')=>Array.from(p.storeOrderTimeline({placedAt:'2026-12-17T08:00:00+07:00',returnRequest:{createdAt,decidedAt:null,lines:[],...returnRequest}},locale),item=>[item.label,item.cancelled]);
 const sent=['Đã gửi yêu cầu trả hàng',false],placed=['Đã đặt',false];
 assert.deepEqual(labels({status:'pending'}),[sent,placed]);
 assert.deepEqual(labels({status:'rejected',decidedAt}),[['Shop từ chối trả hàng',true],sent,placed]);
 assert.deepEqual(labels({status:'approved',decidedAt,lines:[{requestedQuantity:1}]}),[sent,placed]);
 assert.deepEqual(labels({status:'approved',decidedAt,lines:[{requestedQuantity:0}]}),[placed]);
});
test('the BFF forwards a return request only for a signed-in buyer',()=>{
 const id='11111111-1111-4111-8111-111111111111';
 assert.deepEqual(JSON.parse(JSON.stringify(b.storeOrderTarget(['user-orders',id,'return-request'],'POST'))),{path:`/api/v1/store-orders/${id}/return-request`,commerce:true,session:'required',query:'none',multipart:true});
 assert.equal(b.storeOrderTarget(['user-orders',id,'return-request'],'GET'),null);
 assert.equal(b.storeOrderTarget(['orders',id,'return-request'],'POST'),null);
});
test('a return request is sent as multipart with its pictures',async()=>{
 const id='11111111-1111-4111-8111-111111111111',calls=[];
 const service=loadStoreService(async(path,init)=>{calls.push({path,...init});return Response.json({data:{id}})},{'./store-order-model':{parseStoreOrder:value=>value}},{FormData});
 const image=new Blob(['x'],{type:'image/png'});
 await service.requestStoreReturn(id,{idempotencyKey:'key',lines:[{lineId:'l1',quantity:300}],reason:'Dập',images:[image]});
 const sent=calls.at(-1);
 assert.equal(sent.path,`/api/store-orders/user-orders/${id}/return-request`);
 assert.equal(sent.headers.get('Content-Type'),null);
 assert.deepEqual(JSON.parse(sent.body.get('lines')),[{line_id:'l1',quantity:300}]);
 assert.deepEqual([sent.body.get('idempotency_key'),sent.body.get('reason'),sent.body.getAll('images').length],['key','Dập',1]);
});
test('the timeline shows a return to viewers who never receive the request',()=>{
 const order={status:'returned',returnRequest:null,returnedAt:'2026-12-19T08:00:00+07:00',placedAt:'2026-12-17T08:00:00+07:00'};
 const entry=p.storeOrderTimeline(order,'vi').find(item=>item.key==='returned');
 assert.equal(entry.time,order.returnedAt);
 assert.equal(entry.label,'Trả hàng');
 const partly=p.storeOrderTimeline({...order,status:'completed',partiallyReturned:true},'vi').find(item=>item.key==='returned');
 assert.equal(partly.label,'Đã trả một phần');
});
