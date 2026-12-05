import {loadStoreDependency,loadStoreModule} from "./helpers/load-store-module.mjs";
import {loadStoreService} from "./helpers/load-store-service.mjs";
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),ts=require('typescript');
class AccountApiError extends Error{constructor(code,status,context){super(code);this.code=code;this.status=status;this.context=context;}}
function load(path,globals={}){const exports={};vm.runInNewContext(ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,URL,URLSearchParams,...globals,require:id=>id==='@/account/account-api'?{AccountApiError}:id==='./store-order-model'?load('src/store/store-order-model.ts'):id==='./store-delivery.ts'?load('src/store/store-delivery.ts'):id.endsWith('/csa-units.ts')?load('src/lib/csa-units.ts'):loadStoreDependency(id)??{}});return exports;}
const plain=value=>JSON.parse(JSON.stringify(value));
const coupon={id:'11111111-1111-4111-8111-111111111111',code:'STORE30',discount_type:'fixed',discount_value:'30000.00',maximum_discount_amount:null,subtotal_vnd:90000,eligible_subtotal_vnd:90000,discount_amount_vnd:30000,total_vnd:90000};
const line={product_id:'22222222-2222-4222-8222-222222222222',quantity:2,use_quota:false,expected_unit_price_vnd:45000,expected_available_quantity:10,expected_quota_quantity:0};
const preview=()=>({delivery_date:'2026-11-14',shipping_discount_reason:null,subtotal_vnd:'90000',eligible_subtotal_vnd:'90000',discount_amount_vnd:'30000',shipping_fee_vnd:'30000',total_vnd:'90000',coupon:{...coupon},voucher_quote:'a'.repeat(40),shipping_address_updated_at:'2026-11-03T00:00:00Z',shipping_address_version:'b'.repeat(64),lines:[{...line}]});
const order=(total='120000')=>({id:coupon.id,workflow_version:1,refund_status:null,transfer_reported_by:null,approved_by:null,payment_received_at:null,payment_received_by:null,refund_requested_at:null,refund_requested_by:null,refund_request_closed_at:null,refund_request_closed_by:null,refund_request_closed_reason:null,refunded_at:null,refunded_by:null,refund_amount_vnd:null,refund_note:"",cancelled_by:null,delivered_by:null,reference_code:'S1',status:'pending_review',payment_status:'not_required',locale:'vi',lines:[{id:coupon.id,product_id:line.product_id,sku:'SKU',name:'Product',unit_size:'1.000',unit_label:'kg',unit_price_vnd:'45000',quantity:2,quota_group_id:null,quota_cost:0,quota_quantity:0,quota_units:0,cash_quantity:2,cash_subtotal_vnd:'90000'}],shipping_address:{recipient_name:'A',phone_number:'1',province_code:'66',ward_code:'1',address:'Street'},subtotal_vnd:'90000',shipping_fee_vnd:'30000',shipping_discount_reason:null,total_vnd:total,payment:null,expires_at:null,server_time:'2026-11-01T01:00:00Z',placed_at:'2026-11-01T01:00:00Z',payment_method:"bank_transfer",created_by_admin:false,transfer_reported_at:null,approved_at:null,delivered_at:null,cancelled_at:null,cancellation_reason:null,reconciliation_note:'',created_at:'2026-11-01T01:00:00Z',updated_at:'2026-11-01T01:00:00Z'});
const orderV2=()=>{
 const value=order();
 return {...value,lines:value.lines.map(line=>({...line,sale_mode:"unit",price_basis_quantity:1}))};
};
test('voucher preview posts through existing same-origin API and parses BE snapshot and expected lines',async()=>{
 let request;const service=loadStoreService(async(path,init)=>{request={path,init};return Response.json({data:preview()});});
 const input={delivery_date:'2026-11-14',locale:'vi',coupon_code:'STORE30',lines:[{product_id:'22222222-2222-4222-8222-222222222222',quantity:2,use_quota:false}]};
 const result=await service.getStoreQuote(input);
 assert.equal(request.path,'/api/store-orders/quote');assert.equal(request.init.method,'POST');assert.equal(request.init.credentials,'same-origin');assert.equal(new Headers(request.init.headers).get('X-NFV-Public-Request'),'1');assert.deepEqual(JSON.parse(request.init.body),input);
 assert.equal(result.discountAmountVnd,30000);assert.equal(result.totalVnd,90000);assert.equal(result.coupon.code,'STORE30');assert.equal(result.coupon.discountValue,'30000.00');assert.equal(result.shippingAddressUpdatedAt,'2026-11-03T00:00:00Z');assert.deepEqual(plain(result.lines),[{...line,cash_subtotal_vnd:90000}]);
 assert.equal(result.shippingAddressVersion,'b'.repeat(64));
 const {checkoutPayload}=loadStoreModule(new URL('../src/store/store-quote.ts',import.meta.url));
 const checkout=checkoutPayload({quote:result,locale:'vi',idempotencyKey:coupon.id});
 assert.deepEqual(plain(checkout.lines),[line]);
});

test('quote service rejects a guest quote carrying a saved account address',async()=>{
 const data={...preview(),coupon:null,voucher_quote:null,discount_amount_vnd:'0',total_vnd:'120000'};
 const service=loadStoreService(async()=>Response.json({data}));
 const guest={recipient_name:'An',phone_number:'+84901234567',province_code:'66',ward_code:'22015',address:'Nhà 12'};
 await assert.rejects(()=>service.getStoreQuote({delivery_date:data.delivery_date,locale:'vi',guest,lines:[line]}),
  error=>error.code==='invalid_response'&&error.status===502);
});

test('quote service normalizes product IDs and rejects a different sale mode',async()=>{
 const productId='abcdefab-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 const data=preview();
 data.lines=[{...line,product_id:productId.toUpperCase(),sale_mode:'unit',price_basis_quantity:1,cash_subtotal_vnd:'90000'}];
 const input={delivery_date:data.delivery_date,locale:'vi',coupon_code:' store30 ',
  lines:[{product_id:productId,sale_mode:'unit',quantity:2,use_quota:false}]};
 const service=loadStoreService(async()=>Response.json({data}));
 assert.equal((await service.getStoreQuote(input,2)).lines[0].product_id,productId);
 data.lines[0]={...data.lines[0],sale_mode:'weight',price_basis_quantity:1000,expected_unit_price_vnd:45000000};
 await assert.rejects(()=>service.getStoreQuote(input,2),error=>error.code==='invalid_response'&&error.status===502);
});

test('saving an old checkout is idempotent with either V1 intent representation',()=>{
 const {checkoutPayload}=loadStoreModule(new URL('../src/store/store-quote.ts',import.meta.url));
 const {readCheckoutIntent,saveCheckoutIntent}=loadStoreModule(new URL('../src/store/checkout-intent.ts',import.meta.url));
 const {parseStoreCheckoutQuote}=load('src/store/store-order-model.ts');
 const entries=new Map();
 const storage={getItem:key=>entries.get(key)??null,setItem:(key,value)=>entries.set(key,value)};
 const payload=checkoutPayload({quote:parseStoreCheckoutQuote(preview()),locale:'vi',idempotencyKey:line.product_id});
 const legacy={owner:coupon.id,payload};
 saveCheckoutIntent(storage,{...legacy,contractVersion:1});
 saveCheckoutIntent(storage,{...legacy,contractVersion:1});
 saveCheckoutIntent(storage,legacy);
 assert.deepEqual(plain(readCheckoutIntent(storage,legacy.owner)),plain(legacy));
});
test('preview rejects malformed money, snapshots, quote, and line expected fields as contract errors',async()=>{
 const malformed=[null,[],{...preview(),discount_amount_vnd:'1.5'},{...preview(),total_vnd:'9007199254740992'},{...preview(),voucher_quote:''},{...preview(),coupon:null},{...preview(),coupon:{...coupon,discount_type:'other'}},{...preview(),coupon:{...coupon,discount_value:30000}},{...preview(),coupon:{...coupon,discount_amount_vnd:'30000'}},{...preview(),lines:[]},{...preview(),lines:[{...line,use_quota:'false'}]},{...preview(),lines:[{...line,expected_unit_price_vnd:'45000'}]},{...preview(),lines:[{...line,quantity:0}]},{...preview(),lines:[{...line,expected_quota_quantity:3}]}];
 for(const data of malformed){const service=loadStoreService(async()=>Response.json({data}));await assert.rejects(()=>service.getStoreQuote({locale:'vi',coupon_code:'X',lines:[]}),e=>e.code==='invalid_response'&&e.status===502);}
});
test('preview preserves business error context, auth errors, and network uncertainty',async()=>{
 for(const [code,status] of [['coupon_invalid',400],['coupon_expired',400],['coupon_usage_exhausted',400],['coupon_scope_mismatch',400],['coupon_minimum_amount_not_met',400],['unauthorized',401]]){
 const service=loadStoreService(async()=>Response.json({errors:[{code,context:{reason:'test'}}]},{status}));await assert.rejects(()=>service.getStoreQuote({}),e=>e.code===code&&e.status===status&&e.context.reason==='test');}
 const service=loadStoreService(async()=>{throw Error('offline');});await assert.rejects(()=>service.getStoreQuote({}),e=>e.code==='network_error'&&e.status===0);
});
test('order parser defaults legacy orders and preserves coupon snapshot without consulting live voucher',()=>{
 const {parseStoreOrder}=load('src/store/store-order-model.ts');assert.equal(parseStoreOrder(order()).discountAmountVnd,0);assert.equal(parseStoreOrder(order()).coupon,null);
 const result=parseStoreOrder({...order('90000'),discount_amount_vnd:'30000',coupon});assert.equal(result.discountAmountVnd,30000);assert.equal(result.coupon.code,'STORE30');assert.equal(result.coupon.discountType,'fixed');
 for(const value of [null,-1,'1.5',Number.MAX_SAFE_INTEGER+1])assert.throws(()=>parseStoreOrder({...order(),discount_amount_vnd:value}));
 for(const value of [false,{}, {...coupon,discount_amount_vnd:'30000'}])assert.throws(()=>parseStoreOrder({...order(),coupon:value}));
});
test('voucher BFF only allows POST, requires session, rejects query or extra path',()=>{
 const {storeOrderTarget,storeOrderQueryAllowed}=load('src/store/order-bff.ts');assert.deepEqual(plain(storeOrderTarget(['quote'],'POST')),{path:'/api/v1/public/store-quotes',commerce:true,saleConfiguration:true,session:'optional',query:'none'});assert.equal(storeOrderTarget(['quote'],'GET'),null);assert.equal(storeOrderTarget(['quote','extra'],'POST'),null);assert.equal(storeOrderQueryAllowed(new URL('https://nfv.test/api/store-orders/quote?locale=vi'),'none'),false);
});

test('preview rejects invalid HMAC, address timestamps, UUIDs, duplicate lines and out-of-contract stock bounds',()=>{
 const {parseStoreCheckoutQuote}=load('src/store/store-order-model.ts');
 const malformed=[
  ...['opaque','A'.repeat(40),'a'.repeat(39)].map(voucher_quote=>({...preview(),voucher_quote})),
  ...[null,'today','2026-99-03T00:00:00Z'].map(shipping_address_updated_at=>({...preview(),shipping_address_updated_at})),
  ...['opaque','B'.repeat(64),'b'.repeat(63)].map(shipping_address_version=>({...preview(),shipping_address_version})),
  {...preview(),coupon:{...coupon,id:'invalid'}},
  ...['x'.repeat(65),'store30','BAD SPACE'].map(code=>({...preview(),coupon:{...coupon,code}})),
  {...preview(),lines:[{...line,product_id:'invalid'}]},
  {...preview(),lines:[{...line},{...line}]},
  ...[-1,0.25,"3000000000",null,Number.MAX_SAFE_INTEGER+1].map(expected_available_quantity=>({...preview(),lines:[{...line,expected_available_quantity}]})),
 ];
 for(const value of malformed)assert.throws(()=>parseStoreCheckoutQuote(value));
 for(const stock of [0,1,999,1000,2147483647,2147483648,3000000000,Number.MAX_SAFE_INTEGER])
  assert.equal(parseStoreCheckoutQuote({...preview(),lines:[{...line,expected_available_quantity:stock}]}).lines[0].expected_available_quantity,stock);
});

test('an internally valid order cannot satisfy a read or mutation for a different order',async()=>{
 const original=orderV2(),other='33333333-3333-4333-8333-333333333333';
 const service=loadStoreService(async()=>Response.json({data:original}));
 assert.equal((await service.getStoreOrder(original.id)).id,original.id);
 for(const request of [()=>service.getUserStoreOrder(other),()=>service.getStoreOrder(other),()=>service.cancelStoreOrder(other,coupon.id),()=>service.reportStoreTransfer(other),()=>service.requestStoreRefund(other,coupon.id)]){
  await assert.rejects(request,error=>error.code==='invalid_response'&&error.status===502);
 }
});

test('Store order pagination, Buy Again identity and shipping quotes reject malformed wire values',async()=>{
 const original=orderV2(),other='33333333-3333-4333-8333-333333333333';
 let payload;
 const service=loadStoreService(async()=>Response.json(payload));
 payload={data:[original],meta:{page:2,page_size:20,total:21}};
 assert.equal((await service.getStoreOrders({page:2})).items.length,1);
 for(const invalid of [{...payload,meta:{...payload.meta,total:'21'}},{...payload,meta:{...payload.meta,page:1}},{...payload,data:[original,original]}]){
  const wrong=loadStoreService(async()=>Response.json(invalid));
  await assert.rejects(()=>wrong.getStoreOrders({page:2}),error=>error.code==='invalid_response');
 }
 payload={data:{order_id:other,lines:[{product_id:line.product_id,name:'Product',quantity:2,sale_mode:'unit',reason:'unavailable',product:null}]}};
 await assert.rejects(()=>service.prepareBuyAgain(original.id,'vi'),error=>error.code==='invalid_response');
 assert.equal((await service.prepareBuyAgain(other,'vi'))[0].reason,'unavailable');
 for(const data of [{supported:'true',shipping_fee_vnd:'0'},{supported:true,shipping_fee_vnd:null},{supported:true,shipping_fee_vnd:0},{supported:false,shipping_fee_vnd:'0'}]){
  payload={data};
  await assert.rejects(()=>service.getShippingQuote('66','1'),error=>error.code==='invalid_response');
 }
 payload={data:{supported:true,shipping_fee_vnd:'0'}};
 assert.equal((await service.getShippingQuote('66','1')).shippingFeeVnd,0);
});

test("v2 buy again validates the current WEIGHT minimum independently of the stored order amount",async()=>{
 const orderId=coupon.id, productId=line.product_id;
 const product={
  id:productId,slug:"fish",sku:"FISH",name:"Cá",alternate_name:null,description:"",short_description:"",
  retail_price_vnd:180500,unit_label:"kg",unit_size:"1.000",available_quantity:1500,sale_mode:"weight",
  min_order_quantity:100,price_basis_quantity:1000,max_order_quantity:1500,csa_quota_group:null,sale_configuration_fingerprint:"a".repeat(64),
  primary_image:null,suppliers:[],requested_locale:"vi",content_locale:"vi",available_locales:["vi"],is_fallback:false,
  category:{id:orderId,slug:"fish",name:"Cá"},
 };
 let row={product_id:productId,quantity:50,sale_mode:"weight",name:"Cá",reason:"quantity_out_of_range",product};
 const service=loadStoreService(async(_path,init)=>{
  assert.equal(new Headers(init.headers).get("X-NFV-Commerce-Contract"),"2");
  return Response.json({data:{order_id:orderId,lines:[row]}});
 });
 assert.equal((await service.prepareBuyAgain(orderId,"vi"))[0].reason,"quantity_out_of_range");
 row={...row,quantity:1250,reason:null};
 assert.equal((await service.prepareBuyAgain(orderId,"vi"))[0].quantity,1250);
 row={...row,sale_mode:"unit"};
 await assert.rejects(()=>service.prepareBuyAgain(orderId,"vi"),error=>error.code==="invalid_response");
});

test("v2 history preserves a recorded 50 g weight line below the retail minimum",async()=>{
 const old=orderV2();
 const historical={...old,status:"delivered",is_historical:true,delivery_date:"2026-12-02",subtotal_vnd:"9025",
  total_vnd:"39025",lines:[{...old.lines[0],sale_mode:"weight",price_basis_quantity:1000,quantity:50,cash_quantity:50,
   unit_price_vnd:"180500",cash_subtotal_vnd:"9025"}]};
 const service=loadStoreService(async()=>Response.json({data:[old,historical],meta:{page:1,page_size:20,total:2}}));
 historical.id="33333333-3333-4333-8333-333333333333";
 const {items}=await service.getStoreOrders({page:1});
 assert.equal(items[0].lines[0].saleMode,"unit");
 assert.equal(items[1].lines[0].saleMode,"weight");
 assert.equal(items[1].lines[0].quantity,50);
 assert.equal(items[1].lines[0].cashSubtotalVnd,9025);
});


test("guarded quote and voucher require the exact sale configuration from the reviewed line",async()=>{
 const fingerprint="a".repeat(64);
 const expectedLine={product_id:line.product_id,sale_mode:"unit",quantity:2,use_quota:false,expected_sale_configuration_fingerprint:fingerprint};
 for(const withVoucher of [false,true]){
  const request={delivery_date:"2026-11-14",locale:"vi",lines:[expectedLine],...(withVoucher?{coupon_code:coupon.code}:{})};
  const data={...preview(),...(withVoucher?{}:{coupon:null,voucher_quote:null,discount_amount_vnd:"0",total_vnd:"120000"}),
   lines:[{...line,sale_mode:"unit",price_basis_quantity:1,cash_subtotal_vnd:"90000",expected_sale_configuration_fingerprint:fingerprint}]};
  const service=loadStoreService(async(path,init)=>{
   assert.equal(path,withVoucher?"/api/store-orders/voucher-preview":"/api/store-orders/quote");
   const headers=new Headers(init.headers);
   assert.equal(headers.get("X-NFV-Commerce-Contract"),"2");
   assert.equal(headers.get("X-NFV-Store-Sale-Configuration"),"1");
   assert.deepEqual(JSON.parse(init.body),request);
   return Response.json({data});
  });
  const quote=await service.getStoreQuote(request,2,1);
  assert.equal(quote.lines[0].expected_sale_configuration_fingerprint,fingerprint);
  const {checkoutPayload,matchesCheckoutEstimate}=loadStoreModule(new URL("../src/store/store-quote.ts",import.meta.url));
  const checkout=checkoutPayload({quote,locale:"vi",idempotencyKey:coupon.id});
  assert.equal(checkout.lines[0].expected_sale_configuration_fingerprint,fingerprint);
  const review={quote:{cashSubtotalVnd:90000,lines:[{product:{id:line.product_id,sale_mode:"unit",retail_price_vnd:45000,available_quantity:10,sale_configuration_fingerprint:fingerprint},quantity:2,useQuota:false,quotaQuantity:0,cashSubtotalVnd:90000}]},deliveryDate:quote.deliveryDate,shippingFeeVnd:quote.shippingFeeVnd,discountAmountVnd:quote.discountAmountVnd,totalVnd:quote.totalVnd,voucherCode:quote.coupon?.code??""};
  assert.equal(matchesCheckoutEstimate(quote,review),true);
  review.quote.lines[0].product.sale_configuration_fingerprint="b".repeat(64);
  assert.equal(matchesCheckoutEstimate(quote,review),false);
  for(const invalid of [undefined,"b".repeat(64),"A".repeat(64),fingerprint+"\n","short"]){
   data.lines[0].expected_sale_configuration_fingerprint=invalid;
   await assert.rejects(()=>service.getStoreQuote(request,2,1),error=>error.code==="invalid_response");
  }
 }
});

test("uncertain guarded and legacy attempts replay the same checkout body and original opt-in",async()=>{
 const {readCheckoutIntent,saveCheckoutIntent}=loadStoreModule(new URL("../src/store/checkout-intent.ts",import.meta.url));
 for(const guarded of [false,true]){
  const payload={idempotency_key:coupon.id,delivery_date:"2026-11-14",locale:"vi",
   shipping_address_updated_at:"2026-11-03T00:00:00Z",shipping_address_version:"a".repeat(64),
   expected_shipping_fee_vnd:30000,expected_total_vnd:120000,
   lines:[{...line,sale_mode:"unit",...(guarded?{expected_sale_configuration_fingerprint:"b".repeat(64)}:{})}]};
  const entries=new Map();
  const storage={getItem:key=>entries.get(key)??null,setItem:(key,value)=>entries.set(key,value)};
  const attempt={owner:coupon.id,payload,contractVersion:2,...(guarded?{saleConfigurationVersion:1}:{})};
  saveCheckoutIntent(storage,attempt);
  const sent=[];
  const service=loadStoreService(async(path,init)=>{
   sent.push([path,new Headers(init.headers).get("X-NFV-Commerce-Contract"),new Headers(init.headers).get("X-NFV-Store-Sale-Configuration"),init.body]);
   if(sent.length===1)throw new Error("response lost");
   return Response.json({data:{...orderV2(),delivery_date:payload.delivery_date}});
  });
  const send=value=>service.createStoreCheckout(value.payload,value.contractVersion,value.saleConfigurationVersion);
  await assert.rejects(()=>send(attempt),error=>error.code==="network_error");
  assert.equal((await send(readCheckoutIntent(storage,attempt.owner))).id,coupon.id);
  assert.deepEqual(sent,Array(2).fill(["/api/store-orders/checkout","2",guarded?"1":null,JSON.stringify(payload)]));
 }
});
