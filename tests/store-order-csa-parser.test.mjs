import assert from 'node:assert/strict';import test from 'node:test';import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';import vm from 'node:vm';
const require=createRequire(import.meta.url),ts=require('typescript');
function load(url){const exports={};vm.runInNewContext(ts.transpileModule(readFileSync(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,Date,URL,URLSearchParams,require:name=>load(new URL(name.endsWith('.ts')?name:name+'.ts',url))});return exports;}
const {parseStoreOrder}=load(new URL('../src/store/store-order-model.ts',import.meta.url));
const id='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',time='2026-11-11T00:00:00Z';
const round={id,sequence:1,name:'Round 1',status:'closed',opens_at:'2026-11-01T00:00:00Z',closes_at:'2026-11-10T00:00:00Z',delivery_date:'2026-11-20',server_time:time,cancellation_reason:null};
const selection={id:other,round_id:id,membership_id:other,state:'locked',revision:2,order_id:other,reopen_until:null,server_time:time,lines:[]};
const raw={id:other,approved_by:null,payment_received_at:null,payment_received_by:null,cancelled_by:null,delivered_by:null,reference_code:'CSA-1',status:'pending_delivery',payment_status:'not_required',locale:'en',lines:[],shipping_address:{recipient_name:'An',phone_number:'0901234567',province_code:'66',ward_code:'1',address:'12 Street'},subtotal_vnd:0,shipping_fee_vnd:0,shipping_discount_reason:null,total_vnd:0,payment:null,expires_at:null,server_time:time,placed_at:time,payment_method:"bank_transfer",created_by_admin:false,approved_at:null,delivered_at:null,cancelled_at:null,cancellation_reason:null,reconciliation_note:'',created_at:time,updated_at:time};
test('Store order preserves optional CSA round and selection with no buy again',()=>{
 const result=parseStoreOrder({...raw,can_buy_again:true,csa:{round,selection}});assert.equal(result.csa.round.id,id);assert.equal(result.csa.selection.revision,2);assert.equal(result.canBuyAgain,false);
 assert.equal(parseStoreOrder(raw).csa,undefined);assert.equal(parseStoreOrder({...raw,csa:null}).csa,undefined);
});
test('malformed or mismatched CSA snapshots cannot silently become retail orders',()=>{
 for(const csa of [{round,selection:{...selection,revision:-1}},{round,selection:{...selection,round_id:other}},{round:{...round,delivery_date:'bad'},selection},{}])assert.throws(()=>parseStoreOrder({...raw,csa}));
});
test('Store orders always carry placement date, payment method and creator flag',()=>{
 const base=raw;
 const parsed=parseStoreOrder({...base,created_by_admin:true,payment_method:'cash'});
 assert.deepEqual([parsed.createdByAdmin,parsed.paymentMethod,parsed.placedAt],[true,'cash',base.placed_at]);
 for(const key of ['placed_at','payment_method','created_by_admin'])assert.throws(()=>parseStoreOrder({...base,[key]:undefined}));
 assert.equal(parseStoreOrder({...base,payment_method:null}).paymentMethod,null);
 for(const bad of ['','card'])assert.throws(()=>parseStoreOrder({...base,payment_method:bad}));
 assert.throws(()=>parseStoreOrder({...base,created_by_admin:'true'}));
 assert.throws(()=>parseStoreOrder({...base,placed_at:'yesterday'}));
});

test('historical Store orders require an explicit boolean and a delivered retail snapshot',()=>{
 const delivered={...raw,status:'delivered',delivery_date:'2026-11-01'};
 assert.equal(parseStoreOrder(delivered).isHistorical,false);
 assert.equal(parseStoreOrder({...delivered,is_historical:false}).isHistorical,false);
 assert.equal(parseStoreOrder({...delivered,is_historical:true}).isHistorical,true);
 assert.equal(parseStoreOrder({...delivered,status:'completed',payment_status:'received',payment_method:'cash',is_historical:true}).isHistorical,true);
 for(const is_historical of [null,1,'true','false'])assert.throws(()=>parseStoreOrder({...delivered,is_historical}));
 for(const invalid of [{delivery_date:null},{status:'pending_delivery'},{csa:{round,selection}}]){
  assert.throws(()=>parseStoreOrder({...delivered,is_historical:true,...invalid}));
 }
});
test('order and payment statuses are strict',()=>{
 for(const status of ['pending_review','pending_delivery','delivered','completed','cancelled'])assert.equal(parseStoreOrder({...raw,status}).status,status);
 for(const status of ['payment_pending','payment_review',undefined])assert.throws(()=>parseStoreOrder({...raw,status}));
 for(const payment_status of ['not_required','unconfirmed','received'])assert.equal(parseStoreOrder({...raw,payment_status}).paymentStatus,payment_status);
 for(const payment_status of ['refund_required','refunded',undefined])assert.throws(()=>parseStoreOrder({...raw,payment_status}));
});
test('locale actor UUID and timestamps are validated at order boundary',()=>{for(const [field,value] of [['locale','fr'],['payment_received_by','admin'],['server_time','now'],['server_time','2027-02-30T01:00:00Z'],['expires_at','2027-01-01'],['approved_at',9],['payment_received_at','2027-01-01T10:00:00']])assert.throws(()=>parseStoreOrder({...raw,[field]:value}));assert.equal(parseStoreOrder({...raw,payment_received_by:id,payment_received_at:time}).paymentReceivedBy,id)});

test('Store order identity and line quantities must match the wire contract',()=>{
 const line={id,product_id:id,sku:'NFV-1',name:'Greens',unit_size:'0.250',unit_label:'pack',unit_price_vnd:'10000',quantity:2,quota_group_id:id,quota_cost:.25,quota_quantity:1,quota_units:.25,cash_quantity:1,cash_subtotal_vnd:'10000'};
 const order={...raw,can_buy_again:false,lines:[line],subtotal_vnd:'10000',shipping_fee_vnd:'0',total_vnd:'10000'};
 assert.equal(parseStoreOrder(order).lines[0].quotaUnits,.25);
 for(const invalid of [{...order,id:'arbitrary'},{...order,lines:[{...line,product_id:'arbitrary'}]},{...order,lines:[{...line,quota_group_id:'arbitrary'}]},{...order,lines:[{...line,quantity:'2'}]},{...order,lines:[{...line,quota_quantity:2}]},{...order,lines:[line,line]}])assert.throws(()=>parseStoreOrder(invalid));
 assert.throws(()=>parseStoreOrder({...raw,csa:{round,selection:{...selection,order_id:id}}}));
});
