import assert from 'node:assert/strict';import test from 'node:test';import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';import vm from 'node:vm';
const require=createRequire(import.meta.url),ts=require('typescript');
function load(url){const exports={};vm.runInNewContext(ts.transpileModule(readFileSync(url,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,Date,URL,URLSearchParams,require:name=>load(new URL(name.endsWith('.ts')?name:name+'.ts',url))});return exports;}
const {parseStoreOrder}=load(new URL('../src/store/store-order-model.ts',import.meta.url));
const id='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',time='2026-11-11T00:00:00Z';
const round={id,sequence:1,name:'Round 1',status:'closed',opens_at:'2026-11-01T00:00:00Z',closes_at:'2026-11-10T00:00:00Z',delivery_date:'2026-11-20',server_time:time,cancellation_reason:null};
const selection={id:other,round_id:id,membership_id:other,state:'locked',revision:2,order_id:other,reopen_until:null,server_time:time,lines:[]};
const raw={id:other,source:'csa_round',allowed_actions:[],ordered_subtotal_vnd:0,ordered_total_vnd:0,confirmed_at:null,prepared_at:null,shipping_at:null,payment_received_at:null,payment_received_by:null,cancelled_by:null,delivered_by:null,reference_code:'CSA-1',status:'pending_delivery',payment_status:'not_required',locale:'en',lines:[],shipping_address:{recipient_name:'An',phone_number:'0901234567',province_code:'66',ward_code:'1',address:'12 Street'},subtotal_vnd:0,shipping_fee_vnd:0,shipping_discount_reason:null,total_vnd:0,payment:null,server_time:time,placed_at:time,payment_method:null,delivered_at:null,cancelled_at:null,cancellation_reason:null,reconciliation_note:'',created_at:time,updated_at:time};
test('Store order preserves optional CSA round and selection with no buy again',()=>{
 const result=parseStoreOrder({...raw,can_buy_again:true,csa:{round,selection}});assert.equal(result.csa.round.id,id);assert.equal(result.csa.selection.revision,2);assert.equal(result.canBuyAgain,false);
 assert.equal(parseStoreOrder(raw).csa,undefined);assert.equal(parseStoreOrder({...raw,csa:null}).csa,undefined);
});
test('malformed or mismatched CSA snapshots cannot silently become retail orders',()=>{
 for(const csa of [{round,selection:{...selection,revision:-1}},{round,selection:{...selection,round_id:other}},{round:{...round,delivery_date:'bad'},selection},{}])assert.throws(()=>parseStoreOrder({...raw,csa}));
});
test('Store orders always carry placement date, payment method, source and allowed actions',()=>{
 const base=raw;
 const parsed=parseStoreOrder({...base,source:'admin',payment_method:'cash'});
 assert.deepEqual([parsed.source,parsed.paymentMethod,parsed.placedAt],['admin','cash',base.placed_at]);
 for(const key of ['placed_at','payment_method','source','allowed_actions','ordered_total_vnd','shipping_at'])assert.throws(()=>parseStoreOrder({...base,[key]:undefined}));
 assert.equal(parseStoreOrder({...base,payment_method:null}).paymentMethod,null);
 for(const bad of ['','card'])assert.throws(()=>parseStoreOrder({...base,payment_method:bad}));
 for(const bad of ['web',true,'Admin'])assert.throws(()=>parseStoreOrder({...base,source:bad}));
 assert.throws(()=>parseStoreOrder({...base,placed_at:'yesterday'}));
});

test('order and payment statuses are strict',()=>{
 for(const status of ['pending_review','preparing','pending_delivery','shipping','delivered','completed','cancelled'])assert.equal(parseStoreOrder({...raw,status}).status,status);
 for(const status of ['payment_pending','payment_review',undefined])assert.throws(()=>parseStoreOrder({...raw,status}));
 for(const payment_status of ['not_required','unconfirmed','received','refunded'])assert.equal(parseStoreOrder({...raw,payment_status}).paymentStatus,payment_status);
 for(const payment_status of ['refund_required',undefined])assert.throws(()=>parseStoreOrder({...raw,payment_status}));
});
test('payment QR is accepted only while the payment is unconfirmed and matches the total',()=>{
 const qr={bank_bin:'970436',bank_name:'Vietcombank',account_number:'123456789',account_name:'NFV',amount_vnd:Number(raw.total_vnd),transfer_content:'SO261209AB12CD34',qr_payload:{acqId:'970436',accountNo:'123456789',accountName:'NFV',amount:Number(raw.total_vnd),addInfo:'SO261209AB12CD34'}};
 assert.equal(parseStoreOrder({...raw,payment_status:'unconfirmed',payment_qr:qr}).paymentQr.transferContent,'SO261209AB12CD34');
 assert.equal(parseStoreOrder({...raw,payment_status:'unconfirmed',payment_qr:null}).paymentQr,null);
 assert.equal(parseStoreOrder({...raw,payment_status:'unconfirmed'}).paymentQr,null);
 for(const bad of [{...raw,payment_status:'received',payment_qr:qr},{...raw,payment_status:'unconfirmed',payment_qr:{...qr,amount_vnd:1}},{...raw,payment_status:'unconfirmed',payment_qr:{...qr,qr_payload:{...qr.qr_payload,addInfo:''}}}])assert.throws(()=>parseStoreOrder(bad));
});
test('locale actor UUID and timestamps are validated at order boundary',()=>{for(const [field,value] of [['locale','fr'],['payment_received_by','admin'],['server_time','now'],['server_time','2027-02-30T01:00:00Z'],['confirmed_at','2027-01-01'],['prepared_at',9],['payment_received_at','2027-01-01T10:00:00']])assert.throws(()=>parseStoreOrder({...raw,[field]:value}));assert.equal(parseStoreOrder({...raw,payment_received_by:id,payment_received_at:time}).paymentReceivedBy,id)});

test('Store order identity and line quantities must match the wire contract',()=>{
 const line={id,product_id:id,sku:'NFV-1',name:'Greens',unit_size:'0.250',unit_label:'pack',unit_price_vnd:'10000',quantity:2,quota_group_id:id,quota_cost:.25,quota_quantity:1,quota_units:.25,cash_quantity:1,cash_subtotal_vnd:'10000',ordered_quantity:2,ordered_quota_quantity:1,ordered_cash_quantity:1,ordered_cash_subtotal_vnd:'10000'};
 const order={...raw,can_buy_again:false,lines:[line],subtotal_vnd:'10000',ordered_subtotal_vnd:'10000',shipping_fee_vnd:'0',total_vnd:'10000',ordered_total_vnd:'10000'};
 assert.equal(parseStoreOrder(order).lines[0].quotaUnits,.25);
 for(const invalid of [{...order,id:'arbitrary'},{...order,lines:[{...line,product_id:'arbitrary'}]},{...order,lines:[{...line,quota_group_id:'arbitrary'}]},{...order,lines:[{...line,quantity:'2'}]},{...order,lines:[{...line,quota_quantity:2}]},{...order,lines:[line,line]}])assert.throws(()=>parseStoreOrder(invalid));
 assert.throws(()=>parseStoreOrder({...raw,csa:{round,selection:{...selection,order_id:id}}}));
});

test("the buyer's order note is read as text and is empty when Core sends none",()=>{
 assert.equal(parseStoreOrder(raw).customerNote,"");
 assert.equal(parseStoreOrder({...raw,customer_note:"Giao sau 17h.\nChia 2 túi."}).customerNote,"Giao sau 17h.\nChia 2 túi.");
 assert.throws(()=>parseStoreOrder({...raw,customer_note:5}));
});
test("the return time is read, and absent from an older Core",()=>{
 assert.equal(parseStoreOrder(raw).returnedAt,null);
 assert.equal(parseStoreOrder({...raw,status:'returned',returned_at:time}).returnedAt,time);
 assert.throws(()=>parseStoreOrder({...raw,returned_at:'yesterday'}));
});
test('a return carries its products and xu, and an older Core without them still reads',()=>{
 const request={status:'approved',reason:'Dập',created_at:time,rejection_reason:null,decided_at:time,refund_vnd:'115000',images:[]};
 const old=parseStoreOrder({...raw,return_request:request});
 assert.deepEqual([old.returnRequest.refundCoins,old.returnRequest.lines.length,old.partiallyReturned],[0,0,false]);
 const row={line_id:other,requested_quantity:2,approved_quantity:1,refund_vnd:'115000'};
 const now=parseStoreOrder({...raw,partially_returned:true,return_request:{...request,refund_coins:'115000',lines:[row]}});
 assert.equal(now.partiallyReturned,true);
 assert.equal(now.returnRequest.refundCoins,115000);
 assert.deepEqual({...now.returnRequest.lines[0]},{lineId:other,requestedQuantity:2,approvedQuantity:1,refundVnd:115000});
 const pending=parseStoreOrder({...raw,return_request:{...request,status:'pending',refund_coins:'0',lines:[{...row,approved_quantity:null,refund_vnd:null}]}});
 assert.deepEqual({...pending.returnRequest.lines[0]},{lineId:other,requestedQuantity:2,approvedQuantity:null,refundVnd:null});
 assert.deepEqual([now.returnRequest.reason,now.returnRequest.createdAt],['Dập',time]);
 for(const bad of [{created_at:null},{lines:[{...row,requested_quantity:null}]},{refund_coins:'-1'},{lines:[{...row,approved_quantity:-1}]},{lines:[{...row,refund_vnd:'-5'}]},{lines:{}}])
  assert.throws(()=>parseStoreOrder({...raw,return_request:{...request,...bad}}));
});
