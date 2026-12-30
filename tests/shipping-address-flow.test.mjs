import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import test from "node:test";

const modelUrl=new URL("../src/account/shipping-address-model.ts",import.meta.url).href;
const serviceUrl=new URL("../src/account/shipping-service.ts",import.meta.url).href;
const source=path=>readFileSync(new URL(`../${path}`,import.meta.url),"utf8");

function run(script){
  const result=spawnSync(process.execPath,["--experimental-strip-types","--input-type=module","--eval",script],{encoding:"utf8"});
  assert.equal(result.status,0,result.stderr||result.stdout);
}

test("shared shipping address validation accepts only an active configured ward",()=>run(`
  import assert from 'node:assert/strict';const model=await import(${JSON.stringify(modelUrl)});
  const areas=[{code:'66',name:'Đắk Lắk',wards:[{code:'22015',name:'Phường Tuy Hoà',shippingFeeVnd:'30000'}]}];
  const draft={name:' Nguyễn Văn An ',phone:'0901234567',provinceCode:'66',wardCode:'22015',address:' Số 12, ngõ 5 '};
  assert.deepEqual(model.reviewShippingAddress(draft,areas),{complete:true,missing:[],value:{name:'Nguyễn Văn An',phone:'+84901234567',provinceCode:'66',wardCode:'22015',address:'Số 12, ngõ 5'}});
  assert.deepEqual(model.reviewShippingAddress({...draft,wardCode:'22045'},areas).missing,['wardCode']);
  assert.deepEqual(model.reviewShippingAddress({...draft,phone:'123'},areas).missing,['phone']);
  assert.deepEqual(model.reviewShippingAddress({...draft,phone:'090 123 4567'},areas).missing,['phone']);
  assert.deepEqual(model.reviewShippingAddress({...draft,phone:'+84901234567'},areas).missing,['phone']);
  assert.equal(model.reviewShippingAddress({...draft,phone:'+84901234567'},areas,{requireContact:false}).value.phone,'+84901234567');
  assert.equal(model.reviewShippingAddress({...draft,phone:''},areas,{requireContact:false}).complete,true);
`));

test("supported provinces and wards are sorted A-Z using the active locale",()=>run(`
  import assert from 'node:assert/strict';const model=await import(${JSON.stringify(modelUrl)});
  const areas=[
    {code:'79',name:'Thành phố Hồ Chí Minh',wards:[{code:'2',name:'Phường Bình Minh',shippingFeeVnd:'0'},{code:'1',name:'Xã An Phú',shippingFeeVnd:'0'}]},
    {code:'01',name:'Thành phố Hà Nội',wards:[]},
    {code:'48',name:'Thành phố Đà Nẵng',wards:[]},
  ];
  const sorted=model.sortShippingAreas(areas,'vi');
  assert.deepEqual(sorted.map(item=>item.code),['48','01','79']);
  assert.deepEqual(sorted[2].wards.map(item=>item.code),['2','1']);
  assert.deepEqual(areas.map(item=>item.code),['79','01','48']);
`));

test("shipping service reads only supported areas and preserves Backend fees without using them in CSA totals",()=>run(`
  import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});const calls=[];
  globalThis.fetch=async (path,options)=>{calls.push({path,options});return new Response(JSON.stringify({data:[{province_code:'66',province_name:'Đắk Lắk',wards:[{ward_code:'22015',ward_name:'Phường Tuy Hoà',shipping_fee_vnd:'30000'}]}]}),{status:200,headers:{'Content-Type':'application/json'}})};
  assert.deepEqual(await service.getSupportedShippingAreas('vi'),[{code:'66',name:'Đắk Lắk',wards:[{code:'22015',name:'Phường Tuy Hoà',shippingFeeVnd:'30000'}]}]);
  assert.equal(calls[0].path,'/api/account/shipping-areas?locale=vi');
  globalThis.fetch=async()=>new Response(JSON.stringify({data:[{province_code:'66',province_name:'Đắk Lắk',wards:[{ward_code:'',ward_name:'Bad',shipping_fee_vnd:'0'}]}]}),{status:200,headers:{'Content-Type':'application/json'}});
  await assert.rejects(()=>service.getSupportedShippingAreas('vi'),error=>error.code==='invalid_response');
  globalThis.fetch=async()=>new Response(JSON.stringify({data:[{province_code:'66',province_name:'Đắk Lắk',wards:[{ward_code:'22015',ward_name:'Phường Tuy Hoà',shipping_fee_vnd:null}]}]}),{status:200,headers:{'Content-Type':'application/json'}});
  await assert.rejects(()=>service.getSupportedShippingAreas('vi'),error=>error.code==='invalid_response');
`));

test("shipping service maps the owner's saved address and keeps a disabled area readable",()=>run(`
  import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});const calls=[];
  globalThis.fetch=async path=>{calls.push(path);const data=path==='/api/account/shipping-address'?{id:'address-1',recipient_name:'Nguyễn Văn An',phone_number:'+84901234567',province_code:'66',ward_code:'22015',address:'Số 12',is_supported:false,shipping_fee_vnd:null,created_at:'2026-10-28T00:00:00Z',updated_at:'2026-10-28T00:00:00Z',shipping_address_version:'b'.repeat(64)}:path==='/api/account/administrative-provinces'?[{code:'66',name:'Đắk Lắk'}]:[{code:'22015',name:'Phường Tuy Hoà'}];return new Response(JSON.stringify({data}),{status:200,headers:{'Content-Type':'application/json'}})};
  assert.deepEqual(await service.getShippingAddress('vi'),{id:'address-1',name:'Nguyễn Văn An',phone:'+84901234567',city:'Đắk Lắk',ward:'Phường Tuy Hoà',detail:'Số 12',provinceCode:'66',wardCode:'22015',isSupported:false,shippingFeeVnd:null,updatedAt:'2026-10-28T00:00:00Z',shippingAddressVersion:'b'.repeat(64),isDefault:true});
  assert.deepEqual(calls,['/api/account/shipping-address','/api/account/administrative-provinces','/api/account/administrative-wards?province=66']);
`));

test("the names of a saved address are read together, and known names are not read again",()=>run(`
  import assert from 'node:assert/strict';const {getShippingAddress}=await import(${JSON.stringify(serviceUrl)});const calls=[],waiting=[];
  const address={id:'address-1',recipient_name:'An',phone_number:'+84901234567',province_code:'66',ward_code:'22015',address:'Số 12',is_supported:true,shipping_fee_vnd:'30000',updated_at:'2026-10-28T00:00:00Z'};
  globalThis.fetch=async path=>{calls.push(path);if(path.endsWith('/shipping-address'))return Response.json({data:address});
    await new Promise(resolve=>{waiting.push(resolve)});return Response.json({data:path.includes('provinces')?[{code:'66',name:'Đắk Lắk'}]:[{code:'22015',name:'Phường Tuy Hoà'}]})};
  const first=getShippingAddress('vi');await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(waiting.length,2);waiting.forEach(resolve=>resolve());
  assert.equal((await first).ward,'Phường Tuy Hoà');assert.equal(calls.length,3);
  assert.equal((await getShippingAddress('vi')).city,'Đắk Lắk');assert.equal(calls.length,4);
`));

test("shipping service saves one address with codes and never sends a client shipping fee",()=>run(`
  import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});let submitted;
  globalThis.fetch=async (path,options)=>{submitted={path,method:options.method,body:JSON.parse(options.body)};return new Response(JSON.stringify({data:{id:'address-1',recipient_name:'Nguyễn Văn An',phone_number:'+84901234567',province_code:'66',ward_code:'22015',address:'Số 12',is_supported:true,shipping_fee_vnd:'30000',created_at:'2026-10-28T00:00:00Z',updated_at:'2026-10-28T00:00:00Z',shipping_address_version:'b'.repeat(64)}}),{status:200,headers:{'Content-Type':'application/json'}})};
  const draft={name:'Nguyễn Văn An',phone:'+84901234567',provinceCode:'66',provinceName:'Đắk Lắk',wardCode:'22015',wardName:'Phường Tuy Hoà',address:'Số 12'};
  assert.deepEqual(await service.saveShippingAddress(draft),{id:'address-1',name:'Nguyễn Văn An',phone:'+84901234567',city:'Đắk Lắk',ward:'Phường Tuy Hoà',detail:'Số 12',provinceCode:'66',wardCode:'22015',isSupported:true,shippingFeeVnd:'30000',updatedAt:'2026-10-28T00:00:00Z',shippingAddressVersion:'b'.repeat(64),isDefault:true});
  assert.deepEqual(submitted,{path:'/api/account/shipping-address',method:'PUT',body:{province_code:'66',ward_code:'22015',address:'Số 12'}});
`));

test("the account can read an address saved by CMS before entering recipient details",()=>run(`
  import assert from 'node:assert/strict';const {getShippingAddress}=await import(${JSON.stringify(serviceUrl)});
  const address={id:'address-1',recipient_name:'',phone_number:'',province_code:'66',ward_code:'22015',address:'Số 12',is_supported:true,shipping_fee_vnd:'30000',updated_at:'2026-10-28T00:00:00Z'};
  globalThis.fetch=async path=>Response.json({data:path==='/api/account/shipping-address'?address:[]});
  assert.deepEqual(await getShippingAddress('vi'),{id:'address-1',name:'',phone:'',city:'66',ward:'22015',detail:'Số 12',provinceCode:'66',wardCode:'22015',isSupported:true,shippingFeeVnd:'30000',updatedAt:'2026-10-28T00:00:00Z',isDefault:true});
`));

test("CSA uses canonical Account address continuation and Store keeps the shared guest fields",()=>{
  const csa=source("src/screens/account-csa/AccountCsaPackageSelection.tsx");
  const context=source("src/state/NFVContext.tsx");
  const types=source("src/types.ts");
  assert.match(csa,/ShippingAddressRequiredDialog/);
  assert.doesNotMatch(csa,/GuestBuyerFields|useSupportedShippingAreas/);
  assert.match(source("src/screens/store/checkout/CheckoutDelivery.tsx"),/<GuestBuyerForm/);
  assert.doesNotMatch(csa,/getAdministrativeProvinces|getAdministrativeWards/);
  assert.doesNotMatch(csa,/shippingFeeVnd/);
  assert.match(csa,/checkoutAddressHref\(saved\)/);
  assert.match(context,/shippingService\.getShippingAddress/);
  assert.match(context,/shippingService\.saveShippingAddress/);
  assert.match(context,/safe<Address\|null>\("getAddress"/);
  assert.doesNotMatch(context,/if\(method==="getAddress"\)return await shippingService/);
  assert.match(types,/shippingAddress: Address \| null/);
  assert.match(csa,/const address=data\.shippingAddress\?\?undefined/);
  assert.match(csa,/AccountCsaAccountStep[^>]+address=\{address\}/);
});

test("service-backed Account resources are loaded without requiring the legacy browser bridge",()=>run(`
  import assert from 'node:assert/strict';
  const state=await import(${JSON.stringify(new URL("../src/state/initial-state.ts",import.meta.url).href)});
  const shown=(page,accountTab="orders",accountSubView=null)=>state.shownBenefit({page,accountTab,accountSubView});
  assert.deepEqual(["orders","coins","profile","address","csa","rewards","redeem","referrals"].map(tab=>shown("account",tab)),[null,"coins",null,null,"csa","rewards","rewards","referrals"]);
  assert.equal(shown("account","csa",{kind:"order",orderId:"a1"}),null);assert.equal(shown("account","redeem",{kind:"history"}),"rewards");
  assert.equal(shown("csa-round-selection"),"csa");assert.equal(shown("checkout","csa"),null);
`));

const continuationUrl=new URL("../src/account/checkout-continuation.ts",import.meta.url).href;
function runContinuation(script){run(`
 import assert from 'node:assert/strict';
 const c=await import(${JSON.stringify(continuationUrl)});
 const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333',nextId='44444444-4444-4444-8444-444444444444';
 const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const draft={kind:'store',mode:'cart',buyAgainSessionId:null,deliveryDate:'2026-12-01',quota:{[other]:true}};
 const input={owner,returnTo:'/store/checkout/vi',draft};
 ${script}
`);}

test('checkout return allowlist rejects unsafe, duplicate and nested destinations',()=>runContinuation(`
 for(const path of ['/store/checkout/vi','/store/checkout/en?source=buy-again','/csa/purchase/en?package='+id+'&page=3'])assert.equal(c.checkoutDestination(path),path);
 for(const path of ['https://evil.test/store/checkout/vi','//evil.test/store/checkout/vi','/store/checkout/vi\\\\evil','/store/checkout/vi?source=buy-again&source=buy-again','/csa/purchase/vi?page=1&page=2','/csa/purchase/vi?package='+id+'&package='+id,'/store/checkout/fr','/account/vi','/api/auth/login','/store/checkout/vi?returnTo=//evil.test','/store/checkout/vi?next=/account/vi','/store/checkout/vi#account','/store/checkout/vi?source=%5cfoo','/store/checkout/vi?source=%0a','/store/checkout/vi/../vi','/csa/purchase/vi?page=10001','/store/checkout/vi?resume='+id+'&resume='+nextId,'/store/checkout/vi?%72esume='+id+'&resume='+nextId,'/store/checkout/vi?%','/store/checkout/vi/'])assert.equal(c.checkoutDestination(path),null,path);
`));

test('owned continuation survives reload/back and cancel with exact choices and no payment snapshot',()=>runContinuation(`
 const saved=c.saveCheckoutContinuation(storage,input,id);
 assert.deepEqual(c.readCheckoutContinuation(storage,owner),saved);
 assert.equal(c.readCheckoutContinuation(storage,other),null);
 assert.equal(c.checkoutContinuationForRoute(storage,owner,saved.returnTo),null);
 assert.deepEqual(c.checkoutContinuationForRoute(storage,owner,c.checkoutResumeHref(saved)),saved);
 const account=c.checkoutAddressHref(saved),query=new URL(account,'https://site.test').search;
 assert.equal(c.accountCheckoutReturnTo('vi',query),account);
 assert.equal(c.accountCheckoutReturnTo('vi',query+'&checkout='+id),null);
 assert.deepEqual(c.accountCheckoutContinuation(storage,owner,'vi',query),saved);
 assert.deepEqual(c.accountCheckoutContinuation(storage,owner,'en',query),{...saved,returnTo:'/store/checkout/en'});
 assert.equal(c.accountCheckoutContinuation(storage,owner,'vi',query+'&checkout='+id),null);
 assert.equal(c.accountCheckoutContinuation(storage,owner,'vi','?tab=address'),null);
 assert.equal(c.accountCheckoutContinuation(storage,owner,'vi',query+'&returnTo=//evil.test'),null);
 assert.equal(c.checkoutContinuationForRoute(storage,owner,'/store/checkout/vi?resume='+nextId),null);
 assert.equal(c.checkoutContinuationForRoute(storage,owner,'/store/checkout/en'),null);
 assert.deepEqual(Object.keys(saved.draft).sort(),['buyAgainSessionId','deliveryDate','kind','mode','quota']);
 assert.equal(c.readCheckoutContinuation(storage,owner).draft.deliveryDate,'2026-12-01');
`));

test('expired, malformed, future and unsupported drafts are discarded',()=>runContinuation(`
 const now=Date.now(),saved=c.saveCheckoutContinuation(storage,input,id,now);
 assert.equal(c.readCheckoutContinuation(storage,owner,now+c.CHECKOUT_CONTINUATION_TTL),null);
 for(const value of [{...saved,createdAt:now+1},{...saved,version:2},{...saved,owner:'guest'},{...saved,draft:{...draft,quoteToken:'secret'}},{...saved,draft:{...draft,address:'private'}},{...saved,draft:{...draft,quota:{[other]:'yes'}}},{...saved,draft:{...draft,deliveryDate:'2026-02-31'}},{...saved,returnTo:'/api/auth/login'},{...saved,returnTo:'/store/checkout/vi?resume='+id}]){
  values.set(c.CHECKOUT_CONTINUATION_KEY,JSON.stringify(value));assert.equal(c.readCheckoutContinuation(storage,owner,now),null);
 }
 for(const raw of ['{','null','[]','x'.repeat(16001)]){values.set(c.CHECKOUT_CONTINUATION_KEY,raw);assert.equal(c.readCheckoutContinuation(storage,owner),null);}
`));

test('stale save/cleanup cannot overwrite a newer intent or another owner',()=>runContinuation(`
 const old=c.saveCheckoutContinuation(storage,input,id);
 const next=c.saveCheckoutContinuation(storage,{...input,draft:{...draft,deliveryDate:'2026-12-02'}},nextId);
 assert.equal(c.updateCheckoutContinuation(storage,old,{...draft,deliveryDate:'2026-12-03'}),false);
 c.clearCheckoutContinuation(storage,old);assert.deepEqual(c.readCheckoutContinuation(storage,owner),next);
 const replacement=c.saveCheckoutContinuation(storage,{...input,owner:other},id);
 c.clearCheckoutContinuation(storage,next);assert.deepEqual(c.readCheckoutContinuation(storage,other),replacement);
 assert.equal(c.updateCheckoutContinuation(storage,old,draft),false);
 assert.equal(c.updateCheckoutContinuation(storage,replacement,{...draft,deliveryDate:'2026-12-04'}),true);
 assert.equal(c.readCheckoutContinuation(storage,other).draft.deliveryDate,'2026-12-04');
 c.clearCheckoutContinuation(storage,replacement);assert.equal(values.size,0);
`));

test('CSA preserves exact IDs and page while Store buy-again remains separate from the cart',()=>runContinuation(`
 const csa={owner,returnTo:'/csa/purchase/en?package='+id+'&page=3',draft:{kind:'csa',selection:{packageId:id,priceOptionId:other,paymentPlanId:nextId},voucher:'CSA',stage:'account'}};
 const saved=c.saveCheckoutContinuation(storage,csa,id);
 assert.deepEqual(c.checkoutContinuationForRoute(storage,owner,c.checkoutResumeHref(saved)).draft,csa.draft);
 assert.equal(c.checkoutContinuationForRoute(storage,owner,'/store/checkout/en'),null);
 assert.throws(()=>c.saveCheckoutContinuation(storage,{...csa,draft:{...csa.draft,stage:'payment'}},id));
 const buyAgain={...draft,mode:'buy-again',buyAgainSessionId:nextId};
 assert.throws(()=>c.saveCheckoutContinuation(storage,{...input,draft:buyAgain},id));
 c.saveCheckoutContinuation(storage,{...input,returnTo:'/store/checkout/vi?source=buy-again',draft:buyAgain},id);
 assert.equal(values.has('nfv-cart-v1'),false);
 assert.equal(values.has('nfv_store_checkout_intent_v1:'+owner),false);
`));

test('exact public CSA identifiers bind to the owner continuation draft and strict route',()=>runContinuation(`
 const exact='/csa/purchase/en?package='+id+'&page=3&option='+other+'&plan='+nextId;
 const csa={owner,returnTo:exact,draft:{kind:'csa',selection:{packageId:id,priceOptionId:other,paymentPlanId:nextId},voucher:'CSA',stage:'account'}};
 const saved=c.saveCheckoutContinuation(storage,csa,id),href=c.checkoutResumeHref(saved);
 assert.equal(c.checkoutDestination(exact),exact);
 assert.equal(c.checkoutDestination(exact+'&continue=1'),exact+'&continue=1');
 assert.throws(()=>c.saveCheckoutContinuation(storage,{...csa,returnTo:exact+'&continue=1'},id));
 assert.equal(c.checkoutDestination(href+'&continue=1'),null);
 assert.deepEqual(c.checkoutContinuationForRoute(storage,owner,href),saved);
 assert.equal(c.checkoutContinuationForRoute(storage,other,href),null);
 for(const query of ['&option='+other,'&plan=none','&page=4','&resume='+id])assert.equal(c.checkoutDestination(href+query),null);
 for(const [key,value] of [['package',other],['option',nextId],['plan','none'],['page','4']]){
  const tampered=new URL(href,'https://site.test');tampered.searchParams.set(key,value);
  assert.equal(c.checkoutContinuationForRoute(storage,owner,tampered.pathname+tampered.search),null);
 }
 for(const selection of [{...csa.draft.selection,packageId:other},{...csa.draft.selection,priceOptionId:nextId},{...csa.draft.selection,paymentPlanId:null}]){
  assert.throws(()=>c.saveCheckoutContinuation(storage,{...csa,draft:{...csa.draft,selection}},id));
  assert.equal(c.updateCheckoutContinuation(storage,saved,{...csa.draft,selection}),false);
 }
 const absent={...csa,returnTo:exact.replace('plan='+nextId,'plan=none'),draft:{...csa.draft,selection:{...csa.draft.selection,paymentPlanId:null}}};
 const nullSaved=c.saveCheckoutContinuation(storage,absent,nextId);
 assert.deepEqual(c.checkoutContinuationForRoute(storage,owner,c.checkoutResumeHref(nullSaved)),nullSaved);
 for(const route of ['/csa/purchase/vi?plan=none','/csa/purchase/vi?option='+other,'/csa/purchase/vi?package='+id+'&option='+other,'/csa/purchase/vi?package='+id+'&plan=none'])assert.equal(c.checkoutDestination(route),null);
`));

test('storage errors remain explicit so callers can keep the draft and avoid navigation',()=>runContinuation(`
 const fail=()=>{throw Error('storage unavailable')};
 assert.throws(()=>c.saveCheckoutContinuation({...storage,setItem:fail},input,id),/storage unavailable/);
 assert.throws(()=>c.readCheckoutContinuation({...storage,getItem:fail},owner),/storage unavailable/);
 c.saveCheckoutContinuation(storage,input,id);
 assert.throws(()=>c.updateCheckoutContinuation({...storage,setItem:fail},c.readCheckoutContinuation(storage,owner),draft),/storage unavailable/);
 assert.equal(c.readCheckoutContinuation(storage,owner).draft.deliveryDate,'2026-12-01');
`));

test('resume requires the exact owner, nonce and validated destination even after replacement or expiry',()=>runContinuation(`
 const saved=c.saveCheckoutContinuation(storage,input,id),href=c.checkoutResumeHref(saved);
 for(const route of [saved.returnTo,'/store/checkout/vi?resume=invalid','/store/checkout/vi?resume='+nextId,'/store/checkout/vi?resume='+id+'&resume='+id,'/store/checkout/vi?source=buy-again&resume='+id,'/csa/purchase/vi?resume='+id,'/store/checkout/fr?resume='+id,'/store/checkout/vi?resume='+id+'&returnTo=//evil.test']){
  assert.equal(c.checkoutContinuationForRoute(storage,owner,route),null,route);
 }
 assert.equal(c.checkoutContinuationForRoute(storage,other,href),null);
 assert.deepEqual(c.readCheckoutContinuation(storage,owner),saved,'wrong owner/route reads must preserve the valid record');
 const replacement=c.saveCheckoutContinuation(storage,{...input,draft:{...draft,deliveryDate:'2026-12-02'}},nextId);
 assert.equal(c.checkoutContinuationForRoute(storage,owner,href),null);
 assert.deepEqual(c.checkoutContinuationForRoute(storage,owner,c.checkoutResumeHref(replacement)),replacement);
 const now=Date.now();
 c.saveCheckoutContinuation(storage,input,id,now-c.CHECKOUT_CONTINUATION_TTL+1000);
 assert.equal(c.readCheckoutContinuation(storage,owner,now).id,id);
 c.saveCheckoutContinuation(storage,input,id,now-c.CHECKOUT_CONTINUATION_TTL);
 assert.equal(c.checkoutContinuationForRoute(storage,owner,href),null);
 assert.equal(values.has(c.CHECKOUT_CONTINUATION_KEY),false);
`));

test('Store, buy-again and CSA preserve exact choices through locale switches, Account cancel and return',()=>runContinuation(`
 const {syncLocaleRoute}=await import(${JSON.stringify(new URL("../src/lib/browser-navigation.ts",import.meta.url).href)});
 const browserAt=href=>{
  const parsed=new URL(href,'https://site.test'),location={pathname:parsed.pathname,search:parsed.search,hash:'',replace(next){const url=new URL(next,'https://site.test');Object.assign(location,{pathname:url.pathname,search:url.search,hash:url.hash})},assign(){assert.fail('locale switch uses replace')}};
  return {location};
 };
 for(const [from,to] of [['vi','en'],['en','vi']]){
  const cases=[
   {returnTo:'/store/checkout/'+from,draft},
   {returnTo:'/store/checkout/'+from+'?source=buy-again',draft:{...draft,mode:'buy-again',buyAgainSessionId:nextId,buyAgainOrderId:other}},
   {returnTo:'/csa/purchase/'+from+'?package='+id+'&page=3',draft:{kind:'csa',selection:{packageId:id,priceOptionId:other,paymentPlanId:nextId},voucher:'CSA',stage:'account'}},
  ];
  for(const item of cases){
   const saved=c.saveCheckoutContinuation(storage,{owner,...item},id),before=values.get(c.CHECKOUT_CONTINUATION_KEY);
   const checkout=browserAt(c.checkoutResumeHref(saved));
   assert.equal(syncLocaleRoute(checkout,to),true);
   const localized=c.checkoutContinuationForRoute(storage,owner,checkout.location.pathname+checkout.location.search);
   assert.deepEqual(localized,{...saved,returnTo:saved.returnTo.replace('/'+from,'/'+to)});
   assert.deepEqual(localized.draft,saved.draft);assert.equal(localized.id,id);assert.equal(localized.owner,owner);assert.equal(localized.createdAt,saved.createdAt);
   const mismatch=new URL(c.checkoutResumeHref(localized),'https://site.test');
   if(item.draft.kind==='csa')mismatch.searchParams.set('page','4');
   else if(item.draft.mode==='buy-again')mismatch.searchParams.delete('source');
   else mismatch.searchParams.set('source','buy-again');
   assert.equal(c.checkoutContinuationForRoute(storage,owner,mismatch.pathname+mismatch.search),null);
   const reordered=new URL(c.checkoutResumeHref(localized),'https://site.test');
   reordered.search=new URLSearchParams([...reordered.searchParams.entries()].reverse()).toString();
   assert.deepEqual(c.checkoutContinuationForRoute(storage,owner,reordered.pathname+reordered.search),localized);
   const account=browserAt(c.checkoutAddressHref(saved));assert.equal(syncLocaleRoute(account,to),true);
   const returned=c.accountCheckoutContinuation(storage,owner,to,account.location.search);
   assert.deepEqual(returned,localized,'cancel and save must share the validated current-locale return context');
   assert.equal(c.accountCheckoutContinuation(storage,other,to,account.location.search),null);
   assert.equal(c.accountCheckoutContinuation(storage,owner,to,'?tab=profile&checkout='+id),null);
   assert.equal(c.accountCheckoutContinuation(storage,owner,to,'?tab=address&checkout='+nextId),null);
   assert.deepEqual(c.checkoutContinuationForRoute(storage,owner,c.checkoutResumeHref(returned)),localized);
   assert.equal(values.get(c.CHECKOUT_CONTINUATION_KEY),before,'locale adaptation alone cannot rewrite the draft or extend its TTL');
   assert.equal(c.updateCheckoutContinuation(storage,localized,localized.draft,localized.returnTo),true);
   assert.deepEqual(c.readCheckoutContinuation(storage,owner),localized);
  }
 }
`));

test('continuation updates validate destination changes and never renew the original lifetime',()=>runContinuation(`
 const saved=c.saveCheckoutContinuation(storage,input,id),before=values.get(c.CHECKOUT_CONTINUATION_KEY);
 for(const destination of ['/api/auth/login','//evil.test','/store/checkout/fr','/store/checkout/en?resume='+id,'/store/checkout/en?source=buy-again']){
  assert.equal(c.updateCheckoutContinuation(storage,saved,draft,destination),false,destination);
  assert.equal(values.get(c.CHECKOUT_CONTINUATION_KEY),before);
 }
 assert.equal(c.updateCheckoutContinuation(storage,saved,{...draft,deliveryDate:'2026-12-05'},'/store/checkout/en'),true);
 const localized=c.readCheckoutContinuation(storage,owner);
 assert.equal(localized.returnTo,'/store/checkout/en');assert.equal(localized.createdAt,saved.createdAt);assert.equal(localized.id,id);
 const newer=c.saveCheckoutContinuation(storage,input,nextId);
 assert.equal(c.updateCheckoutContinuation(storage,localized,draft,'/store/checkout/vi'),false);
 c.clearCheckoutContinuation(storage,localized);assert.deepEqual(c.readCheckoutContinuation(storage,owner),newer);
`));

test('buy-again recovery retains the exact verified source across anonymous verification and isolates another owner',()=>runContinuation(`
 const {loadStoreModule}=await import(${JSON.stringify(new URL("./helpers/load-store-module.mjs",import.meta.url).href)});
 const buyAgain=loadStoreModule(new URL(${JSON.stringify(new URL("../src/store/buy-again-session.ts",import.meta.url).href)}));
 const source={owner,orderId:other,sessionId:nextId},buyDraft={...draft,mode:'buy-again',buyAgainSessionId:nextId,buyAgainOrderId:other};
 const saved=c.saveCheckoutContinuation(storage,{owner,returnTo:'/store/checkout/vi?source=buy-again',draft:buyDraft},id);
 values.set('nfv-cart-v1','normal-cart');
 buyAgain.saveBuyAgain(storage,source);buyAgain.retainBuyAgainOwner(storage,null);
 assert.deepEqual(JSON.parse(JSON.stringify(buyAgain.readBuyAgain(storage,owner))),source);
 assert.equal(buyAgain.readBuyAgain(storage,"guest"),null);
 assert.equal(buyAgain.readBuyAgain(storage,other),null);
 assert.equal(c.checkoutContinuationForRoute(storage,other,c.checkoutResumeHref(saved)),null);
 assert.equal(c.checkoutContinuationForRoute(storage,owner,'/store/checkout/vi?source=buy-again&resume='+nextId),null);
 const verified=c.checkoutContinuationForRoute(storage,owner,c.checkoutResumeHref(saved));
 assert.deepEqual(c.continuationBuyAgain(verified,null),source);
 assert.deepEqual(c.continuationBuyAgain(verified,source),source);
 for(const existing of [{...source,owner:other},{...source,sessionId:id},{...source,orderId:id}])assert.equal(c.continuationBuyAgain(verified,existing),null);
 buyAgain.saveBuyAgain(storage,c.continuationBuyAgain(verified,null));
 assert.deepEqual(JSON.parse(JSON.stringify(buyAgain.readBuyAgain(storage,owner))),source);
 buyAgain.retainBuyAgainOwner(storage,other);assert.equal(buyAgain.readBuyAgain(storage,owner),null);
 const legacy={...verified,draft:{...buyDraft}};delete legacy.draft.buyAgainOrderId;
 assert.equal(c.continuationBuyAgain(legacy,null),null);assert.deepEqual(c.continuationBuyAgain(legacy,source),source);
 assert.equal(c.continuationBuyAgain({...saved,draft},null),null);
 assert.throws(()=>c.saveCheckoutContinuation(storage,{...input,draft:{...draft,buyAgainOrderId:other}},id));
 assert.throws(()=>c.saveCheckoutContinuation(storage,{...input,returnTo:saved.returnTo,draft:{...buyDraft,buyAgainOrderId:'invalid'}},id));
 assert.equal(values.get('nfv-cart-v1'),'normal-cart');
 assert.equal(values.has('nfv_store_checkout_intent_v1:'+owner),false);
`));

test('member continuation boundaries protect both checkout routes and remove obsolete nonce parameters safely',()=>runContinuation(`
 for(const route of ['/store/checkout/vi','/store/checkout/en?source=buy-again','/csa/purchase/vi?package='+id+'&page=3','/csa/purchase/en']){
  const resume=route+(route.includes('?')?'&':'?')+'resume='+id;
  assert.equal(c.checkoutDestination(resume),resume);
  assert.equal(c.checkoutHasResume(resume),true);assert.equal(c.checkoutHasResume(route),false);
  assert.equal(c.checkoutRequiresMember('guest',resume),true);
  assert.equal(c.checkoutRequiresMember('expired',route),true);
  assert.equal(c.checkoutRequiresMember('guest',route,true),true);
  assert.equal(c.checkoutRequiresMember('guest',route),false);
  for(const status of ['checking','error','authenticated'])assert.equal(c.checkoutRequiresMember(status,resume),false);
  assert.equal(c.checkoutRestartHref(resume),route);
  const parsed=new URL(resume,'https://site.test'),state={page:'checkout'},calls=[];
  const browser={location:{pathname:parsed.pathname,search:parsed.search},history:{state,replaceState(...args){calls.push(args)}}};
  c.clearCheckoutResume(browser);assert.deepEqual(calls,[[state,'',route]]);
 }
 for(const query of ['?resume=invalid','?resume='+id+'&resume='+nextId]){
  const href='/store/checkout/vi'+query;
  assert.equal(c.checkoutDestination(href),null);assert.equal(c.checkoutRequiresMember('guest',href),true);
  assert.equal(c.checkoutRestartHref(href),'/store/checkout/vi');
 }
 for(const href of ['https://evil.test/store/checkout/vi?resume='+id,'//evil.test/store/checkout/vi?resume='+id,'/api/auth/login?resume='+id,'/account/vi?resume='+id,'/store/checkout/fr?resume='+id])assert.equal(c.checkoutRestartHref(href),null);
 assert.equal(c.checkoutRestartHref('/store/checkout/en?resume='+id+'&returnTo=//evil.test'),'/store/checkout/en');
`));

