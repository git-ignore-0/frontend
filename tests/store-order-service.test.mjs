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
const orderId='11111111-1111-4111-8111-111111111111';
const line={product_id:'22222222-2222-4222-8222-222222222222',quantity:2,use_quota:false,expected_unit_price_vnd:45000,expected_available_quantity:10,expected_quota_quantity:0};
const preview=()=>({delivery_date:'2026-11-14',shipping_discount_reason:null,subtotal_vnd:'90000',shipping_fee_vnd:'30000',total_vnd:'120000',shipping_address_updated_at:'2026-11-03T00:00:00Z',shipping_address_version:'b'.repeat(64),lines:[{...line}]});
const order=(total='120000')=>({id:orderId,source:'customer',allowed_actions:['cancel'],ordered_subtotal_vnd:'90000',ordered_total_vnd:total,confirmed_at:null,prepared_at:null,shipping_at:null,payment_received_at:null,payment_received_by:null,cancelled_by:null,delivered_by:null,reference_code:'S1',status:'pending_review',payment_status:'not_required',locale:'vi',lines:[{id:orderId,ordered_quantity:2,ordered_quota_quantity:0,ordered_cash_quantity:2,ordered_cash_subtotal_vnd:'90000',product_id:line.product_id,sku:'SKU',name:'Product',unit_size:'1.000',unit_label:'kg',unit_price_vnd:'45000',quantity:2,quota_group_id:null,quota_cost:0,quota_quantity:0,quota_units:0,cash_quantity:2,cash_subtotal_vnd:'90000'}],shipping_address:{recipient_name:'A',phone_number:'1',province_code:'66',ward_code:'1',address:'Street'},subtotal_vnd:'90000',shipping_fee_vnd:'30000',shipping_discount_reason:null,total_vnd:total,payment:null,server_time:'2026-11-01T01:00:00Z',placed_at:'2026-11-01T01:00:00Z',payment_method:null,delivered_at:null,cancelled_at:null,cancellation_reason:null,reconciliation_note:'',created_at:'2026-11-01T01:00:00Z',updated_at:'2026-11-01T01:00:00Z'});
const orderV2=()=>{
 const value=order();
 return {...value,lines:value.lines.map(line=>({...line,sale_mode:"unit",price_basis_quantity:1}))};
};
test('quote posts through existing same-origin API and parses BE snapshot and expected lines',async()=>{
 let request;const service=loadStoreService(async(path,init)=>{request={path,init};return Response.json({data:preview()});});
 const input={delivery_date:'2026-11-14',locale:'vi',lines:[{product_id:'22222222-2222-4222-8222-222222222222',quantity:2,use_quota:false}]};
 const result=await service.getStoreQuote(input);
 assert.equal(request.path,'/api/store-orders/quote');assert.equal(request.init.method,'POST');assert.equal(request.init.credentials,'same-origin');assert.equal(new Headers(request.init.headers).get('X-NFV-Public-Request'),'1');assert.deepEqual(JSON.parse(request.init.body),input);
 assert.equal(result.subtotalVnd,90000);assert.equal(result.totalVnd,120000);assert.equal('coupon' in result,false);assert.equal(result.shippingAddressUpdatedAt,'2026-11-03T00:00:00Z');assert.deepEqual(plain(result.lines),[{...line,cash_subtotal_vnd:90000}]);
 assert.equal(result.shippingAddressVersion,'b'.repeat(64));
 const {checkoutPayload}=loadStoreModule(new URL('../src/store/store-quote.ts',import.meta.url));
 const checkout=checkoutPayload({quote:result,locale:'vi',idempotencyKey:orderId});
 assert.deepEqual(plain(checkout.lines),[line]);
});

test('quote service rejects a guest quote carrying a saved account address',async()=>{
 const data=preview();
 const service=loadStoreService(async()=>Response.json({data}));
 const guest={recipient_name:'An',phone_number:'+84901234567',province_code:'66',ward_code:'22015',address:'Nhà 12'};
 await assert.rejects(()=>service.getStoreQuote({delivery_date:data.delivery_date,locale:'vi',guest,lines:[line]}),
  error=>error.code==='invalid_response'&&error.status===502);
});

test('quote service normalizes product IDs and rejects a different sale mode',async()=>{
 const productId='abcdefab-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 const data=preview();
 data.lines=[{...line,product_id:productId.toUpperCase(),sale_mode:'unit',price_basis_quantity:1,cash_subtotal_vnd:'90000'}];
 const input={delivery_date:data.delivery_date,locale:'vi',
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
 const legacy={owner:orderId,payload};
 saveCheckoutIntent(storage,{...legacy,contractVersion:1});
 saveCheckoutIntent(storage,{...legacy,contractVersion:1});
 saveCheckoutIntent(storage,legacy);
 assert.deepEqual(plain(readCheckoutIntent(storage,legacy.owner)),plain(legacy));
});
test('quote rejects malformed money, snapshots and line expected fields as contract errors',async()=>{
 const malformed=[null,[],{...preview(),subtotal_vnd:'1.5'},{...preview(),total_vnd:'9007199254740992'},{...preview(),total_vnd:'1'},{...preview(),lines:[]},{...preview(),lines:[{...line,use_quota:'false'}]},{...preview(),lines:[{...line,expected_unit_price_vnd:'45000'}]},{...preview(),lines:[{...line,quantity:0}]},{...preview(),lines:[{...line,expected_quota_quantity:3}]}];
 for(const data of malformed){const service=loadStoreService(async()=>Response.json({data}));await assert.rejects(()=>service.getStoreQuote({locale:'vi',lines:[]}),e=>e.code==='invalid_response'&&e.status===502);}
});
test('quote preserves business error context, auth errors, and network uncertainty',async()=>{
 for(const [code,status] of [['store_stock_changed',409],['store_delivery_date_invalid',400],['unauthorized',401]]){
 const service=loadStoreService(async()=>Response.json({errors:[{code,context:{reason:'test'}}]},{status}));await assert.rejects(()=>service.getStoreQuote({}),e=>e.code===code&&e.status===status&&e.context.reason==='test');}
 const service=loadStoreService(async()=>{throw Error('offline');});await assert.rejects(()=>service.getStoreQuote({}),e=>e.code==='network_error'&&e.status===0);
});
test('order parser keeps the ordered figures next to the finalized ones, raised or lowered',()=>{
 const {parseStoreOrder}=load('src/store/store-order-model.ts');
 const parsed=parseStoreOrder(order());
 assert.equal(parsed.source,'customer');assert.deepEqual(plain(parsed.allowedActions),['cancel']);assert.equal(parsed.orderedTotalVnd,120000);assert.equal(parsed.lines[0].orderedQuantity,2);
 const finalized=order();finalized.lines=[{...finalized.lines[0],quantity:1,cash_quantity:1,cash_subtotal_vnd:'45000'}];
 finalized.subtotal_vnd='45000';finalized.total_vnd='75000';
 const result=parseStoreOrder(finalized);assert.equal(result.lines[0].quantity,1);assert.equal(result.lines[0].orderedQuantity,2);assert.equal(result.totalVnd,75000);assert.equal(result.orderedTotalVnd,120000);
 const raised=parseStoreOrder({...finalized,lines:[{...finalized.lines[0],quantity:3,cash_quantity:3,cash_subtotal_vnd:'135000'}],subtotal_vnd:'135000',total_vnd:'165000'});
 assert.equal(raised.lines[0].quantity,3);assert.equal(raised.lines[0].orderedQuantity,2);assert.equal(raised.totalVnd,165000);
 for(const source of [undefined,'web']){assert.throws(()=>parseStoreOrder({...order(),source}))}
 assert.throws(()=>parseStoreOrder({...order(),allowed_actions:[1]}));
 for(const key of ['expires_at','approved_at'])assert.equal(key in parseStoreOrder({...order(),[key]:'x'}),false);
});
test('quote BFF only allows POST, rejects query or extra path',()=>{
 const {storeOrderTarget,storeOrderQueryAllowed}=load('src/store/order-bff.ts');assert.deepEqual(plain(storeOrderTarget(['quote'],'POST')),{path:'/api/v1/public/store-quotes',commerce:true,saleConfiguration:true,session:'optional',query:'none'});assert.equal(storeOrderTarget(['quote'],'GET'),null);assert.equal(storeOrderTarget(['quote','extra'],'POST'),null);assert.equal(storeOrderTarget(['voucher-preview'],'POST'),null);assert.equal(storeOrderQueryAllowed(new URL('https://nfv.test/api/store-orders/quote?locale=vi'),'none'),false);
});

test('quote rejects invalid address timestamps, UUIDs, duplicate lines and out-of-contract stock bounds',()=>{
 const {parseStoreCheckoutQuote}=load('src/store/store-order-model.ts');
 const malformed=[
  ...[null,'today','2026-99-03T00:00:00Z'].map(shipping_address_updated_at=>({...preview(),shipping_address_updated_at})),
  ...['opaque','B'.repeat(64),'b'.repeat(63)].map(shipping_address_version=>({...preview(),shipping_address_version})),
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
 for(const request of [()=>service.getUserStoreOrder(other),()=>service.getStoreOrder(other),()=>service.cancelStoreOrder(other,orderId)]){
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
 const productId=line.product_id;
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
 const historical={...old,status:"delivered",delivery_date:"2026-12-02",subtotal_vnd:"9025",ordered_subtotal_vnd:"9025",
  total_vnd:"39025",ordered_total_vnd:"39025",lines:[{...old.lines[0],sale_mode:"weight",price_basis_quantity:1000,quantity:50,cash_quantity:50,
   ordered_quantity:50,ordered_cash_quantity:50,ordered_cash_subtotal_vnd:"9025",
   unit_price_vnd:"180500",cash_subtotal_vnd:"9025"}]};
 const service=loadStoreService(async()=>Response.json({data:[old,historical],meta:{page:1,page_size:20,total:2}}));
 historical.id="33333333-3333-4333-8333-333333333333";
 const {items}=await service.getStoreOrders({page:1});
 assert.equal(items[0].lines[0].saleMode,"unit");
 assert.equal(items[1].lines[0].saleMode,"weight");
 assert.equal(items[1].lines[0].quantity,50);
 assert.equal(items[1].lines[0].cashSubtotalVnd,9025);
});


test("guarded quote requires the exact sale configuration from the reviewed line",async()=>{
 const fingerprint="a".repeat(64);
 const expectedLine={product_id:line.product_id,sale_mode:"unit",quantity:2,use_quota:false,expected_sale_configuration_fingerprint:fingerprint};
 {
  const request={delivery_date:"2026-11-14",locale:"vi",lines:[expectedLine]};
  const data={...preview(),
   lines:[{...line,sale_mode:"unit",price_basis_quantity:1,cash_subtotal_vnd:"90000",expected_sale_configuration_fingerprint:fingerprint}]};
  const service=loadStoreService(async(path,init)=>{
   assert.equal(path,"/api/store-orders/quote");
   const headers=new Headers(init.headers);
   assert.equal(headers.get("X-NFV-Commerce-Contract"),"2");
   assert.equal(headers.get("X-NFV-Store-Sale-Configuration"),"1");
   assert.deepEqual(JSON.parse(init.body),request);
   return Response.json({data});
  });
  const quote=await service.getStoreQuote(request,2,1);
  assert.equal(quote.lines[0].expected_sale_configuration_fingerprint,fingerprint);
  const {checkoutPayload,matchesCheckoutEstimate}=loadStoreModule(new URL("../src/store/store-quote.ts",import.meta.url));
  const checkout=checkoutPayload({quote,locale:"vi",idempotencyKey:orderId});
  assert.equal(checkout.lines[0].expected_sale_configuration_fingerprint,fingerprint);
  const review={quote:{cashSubtotalVnd:90000,lines:[{product:{id:line.product_id,sale_mode:"unit",retail_price_vnd:45000,available_quantity:10,sale_configuration_fingerprint:fingerprint},quantity:2,useQuota:false,quotaQuantity:0,cashSubtotalVnd:90000}]},deliveryDate:quote.deliveryDate,shippingFeeVnd:quote.shippingFeeVnd,discountVnd:0,totalVnd:quote.totalVnd};
  assert.equal(matchesCheckoutEstimate(quote,review),true);
  assert.equal(matchesCheckoutEstimate(quote,{...review,discountVnd:9000}),false);
  review.quote.lines[0].product.sale_configuration_fingerprint="b".repeat(64);
  assert.equal(matchesCheckoutEstimate(quote,review),false);
  for(const invalid of [undefined,"b".repeat(64),"A".repeat(64),fingerprint+"\n","short"]){
   data.lines[0].expected_sale_configuration_fingerprint=invalid;
   await assert.rejects(()=>service.getStoreQuote(request,2,1),error=>error.code==="invalid_response");
  }
 }
});

test("a replayed checkout still matches after Admin trimmed the quantity and moved the date",async()=>{
 const payload={idempotency_key:orderId,delivery_date:"2026-11-14",locale:"vi",
  shipping_address_updated_at:"2026-11-03T00:00:00Z",shipping_address_version:"a".repeat(64),
  expected_shipping_fee_vnd:30000,expected_total_vnd:120000,lines:[{...line,sale_mode:"unit"}]};
 const base=orderV2();
 const trimmed={...base,delivery_date:"2026-11-20",total_vnd:"75000",subtotal_vnd:"45000",
  lines:base.lines.map(row=>({...row,quantity:1,cash_quantity:1,cash_subtotal_vnd:'45000'}))};
 const service=loadStoreService(async()=>Response.json({data:trimmed}));
 const result=await service.createStoreCheckout(payload,2);
 assert.equal(result.totalVnd,75000);
 assert.equal(result.orderedTotalVnd,120000);
 const other=loadStoreService(async()=>Response.json({data:{...trimmed,ordered_total_vnd:"99000"}}));
 await assert.rejects(()=>other.createStoreCheckout(payload,2),error=>error.code==="invalid_response");
});

test("uncertain guarded and legacy attempts replay the same checkout body and original opt-in",async()=>{
 const {readCheckoutIntent,saveCheckoutIntent}=loadStoreModule(new URL("../src/store/checkout-intent.ts",import.meta.url));
 for(const guarded of [false,true]){
  const payload={idempotency_key:orderId,delivery_date:"2026-11-14",locale:"vi",
   shipping_address_updated_at:"2026-11-03T00:00:00Z",shipping_address_version:"a".repeat(64),
   expected_shipping_fee_vnd:30000,expected_total_vnd:120000,
   lines:[{...line,sale_mode:"unit",...(guarded?{expected_sale_configuration_fingerprint:"b".repeat(64)}:{})}]};
  const entries=new Map();
  const storage={getItem:key=>entries.get(key)??null,setItem:(key,value)=>entries.set(key,value)};
  const attempt={owner:orderId,payload,contractVersion:2,...(guarded?{saleConfigurationVersion:1}:{})};
  saveCheckoutIntent(storage,attempt);
  const sent=[];
  const service=loadStoreService(async(path,init)=>{
   sent.push([path,new Headers(init.headers).get("X-NFV-Commerce-Contract"),new Headers(init.headers).get("X-NFV-Store-Sale-Configuration"),init.body]);
   if(sent.length===1)throw new Error("response lost");
   return Response.json({data:{...orderV2(),delivery_date:payload.delivery_date}});
  });
  const send=value=>service.createStoreCheckout(value.payload,value.contractVersion,value.saleConfigurationVersion);
  await assert.rejects(()=>send(attempt),error=>error.code==="network_error");
  assert.equal((await send(readCheckoutIntent(storage,attempt.owner))).id,orderId);
  assert.deepEqual(sent,Array(2).fill(["/api/store-orders/checkout","2",guarded?"1":null,JSON.stringify(payload)]));
 }
});

const coupon={code:'SALE10',discount_type:'percent',discount_value:'10.00',maximum_discount_amount:null};
const discountedPreview=()=>({...preview(),coupon,discount_amount_vnd:'9000',total_vnd:'111000'});
const discountedOrder=()=>({...order('111000'),coupon,discount_amount_vnd:'9000',ordered_discount_amount_vnd:'9000'});

test('a discounted quote and order parse, and totals that ignore the discount are rejected',()=>{
 const {parseStoreCheckoutQuote,parseStoreOrder}=load('src/store/store-order-model.ts');
 const quote=parseStoreCheckoutQuote(discountedPreview());
 assert.equal(`${quote.couponCode},${quote.discountVnd},${quote.totalVnd}`,'SALE10,9000,111000');
 const plainQuote=parseStoreCheckoutQuote(preview());
 assert.equal(plainQuote.couponCode,null);assert.equal(plainQuote.discountVnd,0);
 const parsed=parseStoreOrder(discountedOrder());
 assert.equal(parsed.couponTerms.percent,10);
 const terms=fields=>parseStoreOrder({...discountedOrder(),coupon:{code:"SALE10",...fields}}).couponTerms;
 assert.equal(terms({discount_type:"fixed",discount_value:"9000.00"}).amountVnd,"9000");
 assert.equal(terms({discount_type:"percent",discount_value:"12.50"}).percent,12.5);
 assert.equal(terms({}),null);
 assert.equal(terms({discount_type:"percent",discount_value:"101.00"}),null);
 assert.equal(terms({discount_type:"fixed",discount_value:"9000.50"}),null);
 assert.equal(`${parsed.couponCode},${parsed.discountVnd},${parsed.orderedDiscountVnd}`,'SALE10,9000,9000');
 const plainOrder=parseStoreOrder(order());
 assert.equal(`${plainOrder.couponCode},${plainOrder.discountVnd},${plainOrder.orderedDiscountVnd}`,'null,0,0');
 for(const bad of [{total_vnd:'120000'},{discount_amount_vnd:'90001',total_vnd:'29999'},{coupon:null},{coupon:{code:''}},{discount_amount_vnd:9000}])
  assert.throws(()=>parseStoreCheckoutQuote({...discountedPreview(),...bad}),/invalid_response/);
 for(const bad of [{total_vnd:'120000'},{ordered_discount_amount_vnd:'0'},{discount_amount_vnd:undefined}])
  assert.throws(()=>parseStoreOrder({...discountedOrder(),...bad}),/invalid_response/);
});

test('a quote must answer with the code that was sent',async()=>{
 const input={delivery_date:'2026-11-14',locale:'vi',coupon_code:'SALE10',lines:[{product_id:line.product_id,quantity:2,use_quota:false}]};
 const quoteFor=(data,request=input)=>loadStoreService(async()=>Response.json({data})).getStoreQuote(request);
 assert.equal((await quoteFor(discountedPreview())).discountVnd,9000);
 await assert.rejects(quoteFor(preview()),/invalid_response/);
 await assert.rejects(quoteFor({...discountedPreview(),coupon:{...coupon,code:'OTHER'}}),/invalid_response/);
 await assert.rejects(quoteFor(discountedPreview(),{...input,coupon_code:undefined}),/invalid_response/);
});

test('a checkout answer must carry the code that was sent, on the first try and on a replay',async()=>{
 const body={delivery_date:'2026-11-14',idempotency_key:orderId,locale:'vi',coupon_code:'SALE10',expected_shipping_fee_vnd:30000,expected_total_vnd:111000,
  lines:[{...line,quantity:2}]};
 let data=discountedOrder();
 const service=loadStoreService(async()=>Response.json({data}));
 for(let attempt=0;attempt<2;attempt++)assert.equal((await service.createStoreCheckout(body)).couponCode,'SALE10');
 data={...discountedOrder(),coupon:{...coupon,code:'OTHER'}};
 for(let attempt=0;attempt<2;attempt++)await assert.rejects(service.createStoreCheckout(body),/invalid_response/);
 data=discountedOrder();
 await assert.rejects(service.createStoreCheckout({...body,coupon_code:undefined}),/invalid_response/);
});

test("xu may pay for part of an order; amounts that do not add up are rejected",()=>{
 const {parseStoreOrder}=load('src/store/store-order-model.ts');
 const base=order(),paid={...base,coins_used:'100000',amount_due_vnd:'20000'};
 const amounts=value=>{const parsed=parseStoreOrder(value);return `${parsed.totalVnd},${parsed.coinsUsed},${parsed.amountDueVnd}`};
 assert.equal(amounts(base),'120000,0,120000');
 assert.equal(amounts(paid),'120000,100000,20000');
 assert.equal(parseStoreOrder({...paid,payment_method:'coins'}).paymentMethod,'coins');
 for(const bad of [{amount_due_vnd:'20001'},{coins_used:'-1'},{coins_used:undefined},{amount_due_vnd:undefined},{coins_used:null}])
  assert.throws(()=>parseStoreOrder({...paid,...bad}),/invalid_response/);
 const qr=amount=>({bank_bin:'970436',bank_name:'VCB',account_number:'1',account_name:'NFV',amount_vnd:amount,transfer_content:'A',qr_payload:{acqId:'970436',accountNo:'1',accountName:'NFV',amount,addInfo:'A'}});
 const due=amount=>parseStoreOrder({...paid,payment_status:'unconfirmed',payment_qr:qr(amount)}).paymentQr.amountVnd;
 assert.equal(due(20000),20000);assert.throws(()=>due(120000),/invalid_response/);
});

test("a checkout answer never spends more xu than were sent, but may have given some back",async()=>{
 const body={delivery_date:'2026-11-14',idempotency_key:orderId,locale:'vi',expected_shipping_fee_vnd:30000,expected_total_vnd:120000,expected_coins_used:100000,
  lines:[{...line,quantity:2}]};
 const answer=(coins,sent=body)=>loadStoreService(async()=>Response.json({data:{...order(),coins_used:String(coins),amount_due_vnd:String(120000-coins)}})).createStoreCheckout(sent);
 for(const coins of [100000,40000,0])assert.equal((await answer(coins)).coinsUsed,coins);
 await assert.rejects(answer(100001),/invalid_response/);
 await assert.rejects(answer(1,{...body,expected_coins_used:undefined}),/invalid_response/);
});
