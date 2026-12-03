import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import test from "node:test";

const serviceUrl=new URL("../src/account/csa-service.ts",import.meta.url).href;
function run(script){const result=spawnSync(process.execPath,["--experimental-strip-types","--input-type=module","--eval",script],{encoding:"utf8"});assert.equal(result.status,0,result.stderr||result.stdout);}

test("CSA service maps active membership and every upcoming item from the overview",()=>run(`
  import assert from 'node:assert/strict';
  const service=await import(${JSON.stringify(serviceUrl)});const id='11111111-1111-4111-8111-111111111111';
  const payloads={
    '/api/account/csa-overview?locale=vi':{data:{active_membership:{id,package_name:'Gói Rau',package_description:'Mô tả',status:'active',start_date:'2026-10-01',end_date:'2027-03-31',duration_months:6,monthly_price_vnd:'500000',total_price_vnd:'3000000'},upcoming:[{kind:'membership',id:'scheduled-1',package_name:'Gói Rau 3 tháng',status:'scheduled',start_date:'2027-03-31',end_date:'2027-06-30',duration_months:3,total_price_vnd:'1500000'},{kind:'purchase_request',id:'request-1',request_code:'CSA-001',package_name:'Gói Rau 6 tháng',status:'payment_confirmed',duration_months:6,amount:'3000000',currency:'VND',created_at:'2026-10-29T00:00:00Z',expires_at:null}]}},
    '/api/account/csa-quota?locale=vi':{data:{membership_id:id,products:[{product_name:'Rau',quota_units_per_cycle:4,remaining_units:3,available_units:2,reserved_units:1,used_units:1,unit_label_vi:'kg',unit_label_en:'kg'}]}},
    '/api/account/csa-usage?locale=vi&page=1':{data:[{id:'usage-old',status:'confirmed',created_at:'2026-10-20T00:00:00Z',lines:[{product_name:'Rau',units:1,unit_label_vi:'kg',unit_label_en:'kg'}]},{id:'usage-new',order_id:'12345678-1234-4123-8123-123456789012',status:'confirmed',created_at:'2026-10-21T00:00:00Z',lines:[{product_name:'Củ',units:2,unit_label_vi:'phần',unit_label_en:'portion'}]}],meta:{page:1,page_size:30,total:31}},
    ['/api/account/memberships/'+id+'/contract']:{data:{membership_id:id,reference_code:'CSA-2026-1',issued_at:'2026-10-01T00:00:00Z',status:'active',available_locales:['vi','en']}},
  };
  globalThis.fetch=async path=>new Response(JSON.stringify(payloads[path]),{status:200,headers:{'Content-Type':'application/json'}});
  const result=await service.getCSA('vi');assert.equal(result.active.planName,'Gói Rau');assert.equal(result.active.quotas[0].remaining,2);assert.equal(result.active.quotas[0].reserved,1);assert.equal(result.active.quotas[0].used,1);assert.equal(result.active.usage[0].quantity,1);assert.equal(result.active.usage[0].orderId,undefined);assert.equal(result.active.usage[1].orderId,'12345678-1234-4123-8123-123456789012');assert.equal(result.active.pagination.usage.nextCursor,'2');assert.equal(result.active.contract.downloadUrl,'/api/account/memberships/'+id+'/contract/pdf?locale=vi');assert.deepEqual(result.upcoming,[{kind:'membership',id:'scheduled-1',planName:'Gói Rau 3 tháng',status:'scheduled',durationMonths:3,amount:'1500000',currency:'VND',startDate:'2027-03-31',endDate:'2027-06-30'},{kind:'purchase_request',id:'request-1',requestCode:'CSA-001',planName:'Gói Rau 6 tháng',status:'payment_confirmed',durationMonths:6,amount:'3000000',currency:'VND',createdAt:'2026-10-29T00:00:00Z'}]);
`));

test("CSA service preserves upcoming items when there is no active membership",()=>run(`
  import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});
  globalThis.fetch=async path=>new Response(JSON.stringify({data:{active_membership:null,upcoming:[{kind:'purchase_request',id:'request-1',request_code:'CSA-001',package_name:'Gói Rau',status:'pending',duration_months:6,amount:'3000000',currency:'VND',created_at:'2026-10-29T00:00:00Z',expires_at:'2026-11-01T00:00:00Z'}]}}),{status:200,headers:{'Content-Type':'application/json'}});
  const result=await service.getCSA('vi');assert.equal(result.active,null);assert.equal(result.upcoming.length,1);assert.equal(result.upcoming[0].status,'pending');
`));

test("CSA purchase service binds the payment quote to the terms the buyer accepted",()=>run(`
  import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});const calls=[];
  globalThis.fetch=async (path,options)=>{calls.push({path,body:JSON.parse(options.body)});const data=path.endsWith('csa-payment-quotes')?{quote_token:'signed',expires_at:'2026-10-25T01:00:00Z',request_code:'CSA-1',shipping_address_updated_at:'2026-10-24T01:00:00.123456+00:00',shipping_address_version:'a'.repeat(64),payment:{amount:'500000',bank_code:'970436',bank_name:'VCB',account_number:'123',account_name:'NFV',transfer_content:'CSA-1'},payment_summary:{payment_type:'installment',total_amount:'3000000',initial_payment_amount:'500000',installment_count:2,installments:[{sequence:1,amount:'500000',cycle_count:1},{sequence:2,amount:'2500000',cycle_count:5}]},terms:{version:'v1',locale:'vi',hash:'abc'},qr_payload:{acqId:'970436',accountNo:'123',accountName:'NFV',amount:'500000',addInfo:'CSA-1',format:'text',template:'compact2'}}:{id:'purchase-1',request_code:'CSA-1',status:'payment_confirmed',package_snapshot:{name:'Gói Rau'},price_option_snapshot:{duration_months:6},amount:'3000000',initial_payment_amount:'500000',expires_at:'2026-11-01T00:00:00Z'};return new Response(JSON.stringify({data}),{status:200,headers:{'Content-Type':'application/json'}})};
  const quote=await service.createCsaPaymentQuote({packageId:'p',priceOptionId:'o',paymentPlanId:'plan',locale:'vi',termsVersion:'CSA_TERMS_V3',termsHash:'${"a".repeat(64)}'});assert.equal(quote.payment.amount,'500000');assert.deepEqual(quote.summary.installments,[{sequence:1,amount:'500000',cycleCount:1},{sequence:2,amount:'2500000',cycleCount:5}]);assert.deepEqual(calls[0].body,{package_id:'p',price_option_id:'o',payment_plan_id:'plan',terms_accepted:true,terms_locale:'vi',terms_version:'CSA_TERMS_V3',terms_hash:'${"a".repeat(64)}'});
  assert.equal(quote.shippingAddressUpdatedAt,'2026-10-24T01:00:00.123456+00:00');
  assert.equal(quote.shippingAddressVersion,'a'.repeat(64));
  const confirmed=await service.confirmCsaTransfer(quote.quoteToken);assert.equal(confirmed.status,'payment_confirmed');assert.equal(confirmed.expiresAt,'2026-11-01T00:00:00Z');assert.deepEqual(calls[1].body,{quote_token:'signed'});
`));

test("CSA confirmation ignores unused recipient phone and supports responses without it",()=>run(`
  import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});
  const confirmed={id:'purchase-1',request_code:'CSA-1',status:'payment_confirmed',package_snapshot:{name:'Gói Rau'},price_option_snapshot:{duration_months:1},amount:'500000',initial_payment_amount:'500000',expires_at:'2026-11-01T00:00:00Z'};
  for(const recipient_phone of ['+84922222222',undefined]){
    globalThis.fetch=async()=>Response.json({data:{...confirmed,recipient_phone}});
    const result=await service.confirmCsaTransfer('signed');
    assert.equal(result.status,'payment_confirmed');
    assert.equal("recipientPhone" in result,false);
  }
`));

test("CSA authenticated purchase ignores injected guest identity and sends only approved fields",()=>run(`
  import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});const calls=[];
  globalThis.fetch=async (path,options)=>{calls.push({path,body:JSON.parse(options.body)});const data=path.endsWith('csa-payment-quotes')?{quote_token:'signed',expires_at:'2026-10-25T01:00:00Z',request_code:'CSA-1',payment:{amount:'500000',bank_code:'970436',bank_name:'VCB',account_number:'123',account_name:'NFV',transfer_content:'CSA-1'},payment_summary:{payment_type:'full',total_amount:'500000',initial_payment_amount:'500000',installment_count:1,installments:[{sequence:1,amount:'500000',cycle_count:1}]},terms:{version:'v1',locale:'vi',hash:'abc'},qr_payload:{acqId:'970436',accountNo:'123',accountName:'NFV',amount:'500000',addInfo:'CSA-1',format:'text',template:'compact2'}}:{id:'purchase-1',request_code:'CSA-1',status:'payment_confirmed',package_snapshot:{name:'Gói Rau'},price_option_snapshot:{duration_months:1},amount:'500000',initial_payment_amount:'500000',expires_at:'2026-11-01T00:00:00Z'};return new Response(JSON.stringify({data}),{status:200,headers:{'Content-Type':'application/json'}})};
  const guestIdentity={name:'Nguyễn Văn An',phone:'+84901234567',province_code:'66',ward_code:'22015',address:'Số 12, ngõ 5'};
  const quote=await service.createCsaPaymentQuote({packageId:'p',priceOptionId:'o',paymentPlanId:null,locale:'vi',termsVersion:'CSA_TERMS_V3',termsHash:'${"b".repeat(64)}',guestIdentity});
  assert.equal(quote.shippingAddressUpdatedAt,undefined);
  assert.equal(quote.shippingAddressVersion,undefined);
  await service.confirmCsaTransfer(quote.quoteToken,guestIdentity);
  assert.equal(calls[0].body.guest_identity,undefined);
  assert.deepEqual(calls[0].body,{package_id:'p',price_option_id:'o',terms_accepted:true,terms_locale:'vi',terms_version:'CSA_TERMS_V3',terms_hash:'${"b".repeat(64)}'});
  assert.deepEqual(calls[1].body,{quote_token:'signed'});
`));

test("CSA purchase status is read only from the authenticated owner endpoint",()=>run(`
  import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});const calls=[];
  globalThis.fetch=async (path,options)=>{calls.push({path,options});return new Response(JSON.stringify({data:{reference_code:'CSA-001',status:'rejected',package_snapshot:{name:'Gói Rau'},duration_months:6,amount:'3000000',initial_payment_amount:'500000',expires_at:'2026-11-01T00:00:00Z',rejection_reason:'Không tìm thấy giao dịch'}}),{status:200,headers:{'Content-Type':'application/json'}})};
  const result=await service.getOwnedCsaPurchaseStatus('CSA-001');
  assert.deepEqual(result,{requestCode:'CSA-001',status:'rejected',packageName:'Gói Rau',durationMonths:6,amount:'3000000',initialPaymentAmount:'500000',expiresAt:'2026-11-01T00:00:00Z',rejectionReason:'Không tìm thấy giao dịch'});
  assert.equal(calls[0].path,'/api/account/csa-purchase-requests/CSA-001');
  assert.equal(calls[0].options.body,undefined);
  assert.equal(service.getCsaPurchaseStatus,undefined);
`));

test("approved CSA purchase status preserves the scheduled membership dates",()=>run(`
  import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});
  globalThis.fetch=async ()=>new Response(JSON.stringify({data:{reference_code:'CSA-002',status:'approved',package_snapshot:{name:'Gói Rau'},duration_months:6,amount:'3000000',initial_payment_amount:'3000000',expires_at:'2026-11-01T00:00:00Z',membership_start_date:'2026-12-01',membership_end_date:'2027-06-01'}}),{status:200,headers:{'Content-Type':'application/json'}});
  const result=await service.getOwnedCsaPurchaseStatus('CSA-002');
  assert.equal(result.status,'approved');
  assert.equal(result.membershipStartDate,'2026-12-01');
  assert.equal(result.membershipEndDate,'2027-06-01');
`));


test("CSA history keeps its cursor in transaction units without reporting transaction totals as group-row totals",()=>run(`
 import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});
 const entry=i=>({id:'usage-'+i,created_at:'2026-11-01',status:'applied',lines:['Rau','Củ quả','Gia vị'].map(product_name=>({product_name,units:1,unit_label_vi:'Túi'}))});
 globalThis.fetch=async()=>new Response(JSON.stringify({data:Array.from({length:30},(_,i)=>entry(i)),meta:{page:1,page_size:30,total:31}}),{status:200});
 const first=await service.getCsaUsagePage({locale:'vi'});assert.equal(first.items.length,90);assert.equal(first.nextCursor,'2');assert.equal(first.total,null);
 globalThis.fetch=async()=>new Response(JSON.stringify({data:[entry(30)],meta:{page:2,page_size:30,total:31}}),{status:200});
 const last=await service.getCsaUsagePage({locale:'vi',cursor:'2'});assert.equal(last.items.length,3);assert.equal(last.nextCursor,null);assert.equal(last.total,null);
`));

test("CSA service preserves fractional balances and usage with integer package grants",()=>run(`
  import assert from 'node:assert/strict';
  const service=await import(${JSON.stringify(serviceUrl)});const id='11111111-1111-4111-8111-111111111111';
  const payloads={
    '/api/account/csa-overview?locale=vi':{data:{active_membership:{id,package_name:'Gói Rau',package_description:'Mô tả',status:'active',start_date:'2026-10-01',end_date:'2027-03-31',duration_months:6,monthly_price_vnd:'500000',total_price_vnd:'3000000'},upcoming:[{kind:'membership',id:'scheduled-1',package_name:'Gói Rau 3 tháng',status:'scheduled',start_date:'2027-03-31',end_date:'2027-06-30',duration_months:3,total_price_vnd:'1500000'},{kind:'purchase_request',id:'request-1',request_code:'CSA-001',package_name:'Gói Rau 6 tháng',status:'payment_confirmed',duration_months:6,amount:'3000000',currency:'VND',created_at:'2026-10-29T00:00:00Z',expires_at:null}]}},
    '/api/account/csa-quota?locale=vi':{data:{membership_id:id,products:[{product_name:'Rau',quota_units_per_cycle:4,remaining_units:3.75,available_units:3.5,reserved_units:.25,used_units:.25,unit_label_vi:'kg',unit_label_en:'kg'}]}},
    '/api/account/csa-usage?locale=vi&page=1':{data:[{id:'usage-old',status:'confirmed',created_at:'2026-10-20T00:00:00Z',lines:[{product_name:'Rau',units:.25,unit_label_vi:'kg',unit_label_en:'kg'}]},{id:'usage-new',order_id:'12345678-1234-4123-8123-123456789012',status:'confirmed',created_at:'2026-10-21T00:00:00Z',lines:[{product_name:'Củ',units:2,unit_label_vi:'phần',unit_label_en:'portion'}]}],meta:{page:1,page_size:30,total:31}},
    ['/api/account/memberships/'+id+'/contract']:{data:{membership_id:id,reference_code:'CSA-2026-1',issued_at:'2026-10-01T00:00:00Z',status:'active',available_locales:['vi','en']}},
  };
  globalThis.fetch=async path=>new Response(JSON.stringify(payloads[path]),{status:200,headers:{'Content-Type':'application/json'}});
  const result=await service.getCSA('vi');assert.equal(result.active.planName,'Gói Rau');assert.equal(result.active.quotas[0].remaining,3.5);assert.equal(result.active.quotas[0].reserved,.25);assert.equal(result.active.quotas[0].used,.25);assert.equal(result.active.usage[0].quantity,.25);assert.equal(result.active.usage[0].orderId,undefined);assert.equal(result.active.usage[1].orderId,'12345678-1234-4123-8123-123456789012');assert.equal(result.active.pagination.usage.nextCursor,'2');assert.equal(result.active.contract.downloadUrl,'/api/account/memberships/'+id+'/contract/pdf?locale=vi');assert.deepEqual(result.upcoming,[{kind:'membership',id:'scheduled-1',planName:'Gói Rau 3 tháng',status:'scheduled',durationMonths:3,amount:'1500000',currency:'VND',startDate:'2027-03-31',endDate:'2027-06-30'},{kind:'purchase_request',id:'request-1',requestCode:'CSA-001',planName:'Gói Rau 6 tháng',status:'payment_confirmed',durationMonths:6,amount:'3000000',currency:'VND',createdAt:'2026-10-29T00:00:00Z'}]);
`));

test("CSA voucher quote preserves discounted totals, installment amounts and signed confirmation",()=>run(`
 import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)}),calls=[];
 const base={quote_token:'signed-voucher',expires_at:'2099-01-01T00:00:00Z',request_code:'CSA-SAVE',payment:{amount:'400000',bank_code:'970422',bank_name:'MB',account_number:'123',account_name:'NFV',transfer_content:'CSA-SAVE'},payment_summary:{payment_type:'installment',total_amount:'3000000',initial_payment_amount:'400000',installment_count:2,installments:[{sequence:1,amount:'400000',cycle_count:1},{sequence:2,amount:'2500000',cycle_count:5}],contract_total_before_discount:'3000000',payment_plan_total_before_discount:'3000000',initial_payment_before_discount:'500000',discount_amount:'100000',customer_payable_total:'2900000'},coupon:{code:'SAVE',discount_type:'fixed',discount_value:'100000',maximum_discount_amount:null,discount_amount:'100000'},terms:{version:'v1',locale:'vi',hash:'${"a".repeat(64)}'},qr_payload:{acqId:'970422',accountNo:'123',accountName:'NFV',amount:'400000',addInfo:'CSA-SAVE',format:'text',template:'compact2'}};
 let response=base;
 globalThis.fetch=async(path,options)=>{calls.push({path,body:JSON.parse(options.body)});return new Response(JSON.stringify({data:response}),{status:200,headers:{'Content-Type':'application/json'}})};
 const input={packageId:'p',priceOptionId:'o',paymentPlanId:'plan',locale:'vi',termsVersion:'v1',termsHash:'${"a".repeat(64)}',couponCode:' save '};
 const preview=await service.previewCsaVoucher({packageId:'p',priceOptionId:'o',paymentPlanId:'plan',couponCode:' save '});assert.equal(calls[0].path,'/api/account/csa-voucher-preview');assert.deepEqual(calls[0].body,{package_id:'p',price_option_id:'o',payment_plan_id:'plan',coupon_code:'SAVE'});assert.equal(preview.summary.initialPaymentAmount,'400000');assert.equal(preview.coupon.customerPayableTotal,'2900000');assert.equal(preview.quoteToken,undefined);calls.length=0;
 const quote=await service.createCsaPaymentQuote(input);assert.equal(calls[0].body.coupon_code,'SAVE');assert.equal(quote.quoteToken,'signed-voucher');assert.equal(quote.coupon.customerPayableTotal,'2900000');assert.equal(quote.payment.amount,'400000');assert.equal(quote.qr.amount,'400000');assert.deepEqual(quote.summary.installments.map(row=>row.amount),['400000','2500000']);
 for(const bad of [
  {...base,coupon:undefined},
  {...base,coupon:{...base.coupon,code:'OTHER'}},
  {...base,payment_summary:{...base.payment_summary,customer_payable_total:'3000000'}},
  {...base,payment_summary:{...base.payment_summary,discount_amount:'200000'}},
  {...base,qr_payload:{...base.qr_payload,amount:'500000'}},
  {...base,payment_summary:{...base.payment_summary,installments:[{sequence:1,amount:'500000',cycle_count:1},{sequence:2,amount:'2500000',cycle_count:5}]}},
 ]){response=bad;await assert.rejects(()=>service.createCsaPaymentQuote(input),error=>error.code==='invalid_response');}
 response=base;await assert.rejects(()=>service.createCsaPaymentQuote({...input,couponCode:undefined}),error=>error.code==='invalid_response');
 response={...base,payment:{...base.payment,amount:'900000'},qr_payload:{...base.qr_payload,amount:'900000'},payment_summary:{...base.payment_summary,payment_type:'full',total_amount:'1000000',initial_payment_amount:'900000',installment_count:1,installments:[{sequence:1,amount:'900000',cycle_count:1}],contract_total_before_discount:'1000000',payment_plan_total_before_discount:'1000000',initial_payment_before_discount:'1000000',customer_payable_total:'900000'}};
 const full=await service.createCsaPaymentQuote(input);assert.equal(full.coupon.customerPayableTotal,'900000');assert.equal(full.summary.initialPaymentAmount,'900000');
`));

test("frozen membership retains its contract and history without requesting active quota",()=>run(`
 import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)}),calls=[];
 const membership={id:'old',package_name:'Old plan',status:'frozen',start_date:'2026-01-01',end_date:'2026-11-01',extension_end_date:'2026-11-20',duration_months:10,monthly_price_vnd:'500000',total_price_vnd:'5000000'};
 globalThis.fetch=async path=>{calls.push(path);const data=path.includes('csa-overview')?{active_membership:null,frozen_membership:membership,upcoming:[]}:path.includes('csa-usage')?[]:{membership_id:'old',reference_code:'OLD',status:'active',available_locales:['en']};return new Response(JSON.stringify({data,meta:{page:1,page_size:30,total:0}}),{status:200})};
 const result=await service.getCSA('en');assert.equal(result.active,null);assert.equal(result.frozen.status,'frozen');assert.equal(result.frozen.extensionEndDate,'2026-11-20');assert.equal(result.frozen.contract.number,'OLD');assert.deepEqual(result.frozen.quotas,[]);assert.deepEqual(result.frozen.usage,[]);assert.equal(calls.some(path=>path.includes('csa-quota')),false);
`));

test("new active membership does not replace the frozen membership snapshot",()=>run(`
 import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});
 const base={package_name:'Plan',status:'active',start_date:'2026-01-01',end_date:'2026-11-01',duration_months:10,monthly_price_vnd:'500000',total_price_vnd:'5000000'};
 globalThis.fetch=async path=>{const data=path.includes('csa-overview')?{active_membership:{...base,id:'new'},frozen_membership:{...base,id:'old',status:'frozen'},upcoming:[]}:path.includes('csa-quota')?{products:[]}:path.includes('csa-usage')?[]:{membership_id:path.includes('/old/')?'old':'new',reference_code:path.includes('/old/')?'OLD':'NEW',status:'active',available_locales:[]};return new Response(JSON.stringify({data,meta:{page:1,page_size:30,total:0}}),{status:200})};
 const result=await service.getCSA('vi');assert.equal(result.active.id,'new');assert.equal(result.frozen.id,'old');assert.equal(result.frozen.contract.number,'OLD');
`));

test("My CSA preserves fractional points granted per cycle",()=>run(`
 import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});
 globalThis.fetch=async path=>{
  const payload=path.includes('csa-overview')?{data:{active_membership:{id:'member',package_name:'Vegetables',status:'active',start_date:'2026-11-01',end_date:'2026-12-01',duration_months:1,monthly_price_vnd:'500000',total_price_vnd:'500000'},upcoming:[]}}:
   path.includes('csa-quota')?{data:{products:[{product_name:'Vegetables',quota_units_per_cycle:4.25,available_units:3.75,reserved_units:.25,used_units:.25}]}}:
   path.includes('csa-usage')?{data:[],meta:{page:1,page_size:30,total:0}}:null;
  return new Response(JSON.stringify(payload),{status:payload?200:404,headers:{'Content-Type':'application/json'}});
 };
 const result=await service.getCSA('en');assert.equal(result.active.quotas[0].total,4.25);assert.equal(result.active.quotas[0].remaining,3.75);
`));


test("narrow CSA overview discovers owned requests without contract quota or usage",()=>run(`
  import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)}),calls=[];
  const membership={id:'member',package_name:'Existing',status:'active',start_date:'2026-01-01',end_date:'2026-12-01',duration_months:12,monthly_price_vnd:'500000',total_price_vnd:'6000000'};
  const scheduled={kind:'membership',id:'scheduled',package_name:'Next',status:'scheduled',start_date:'2026-12-01',end_date:'2027-12-01',duration_months:12,total_price_vnd:'6000000'};
  const open={kind:'purchase_request',id:'request',request_code:'CSA-OPEN',package_name:'Next',status:'pending',duration_months:6,amount:'3000000',currency:'VND',created_at:'2026-11-01T00:00:00Z'};
  globalThis.fetch=async path=>{calls.push(path);return Response.json({data:{active_membership:membership,frozen_membership:null,upcoming:[scheduled,open]}})};
  const overview=await service.getCsaOverview('vi');
  assert.equal(overview.active.id,'member');assert.equal(overview.active.usage,undefined);assert.equal(overview.active.contract,undefined);assert.equal(overview.active.quotas,undefined);
  assert.deepEqual(overview.upcoming.filter(item=>item.kind==='purchase_request').map(item=>item.requestCode),['CSA-OPEN']);
  await service.getCSA('en',{overviewOnly:true});
  assert.deepEqual(calls,['/api/account/csa-overview?locale=vi','/api/account/csa-overview?locale=en']);
`));

test("CSA overview shares only in-flight reads within a verified page session",()=>run(`
  import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});
  const session=await import(${JSON.stringify(new URL("../src/auth/public-session-context.ts",import.meta.url).href)});
  globalThis.document={cookie:''};
  assert.equal(session.verifyPageSession('11111111-1111-4111-8111-111111111111',session.browserSessionEpoch()),true);
  let release;const calls=[];
  globalThis.fetch=path=>{calls.push(path);return new Promise(resolve=>{release=()=>resolve(Response.json({data:{active_membership:null,upcoming:[]}}))})};
  const first=service.getCsaOverview('vi'),second=service.getCsaOverview('vi');
  assert.equal(first,second);assert.equal(calls.length,1);
  release();await Promise.all([first,second]);
  const current=service.getCSA('vi',{overviewOnly:true});assert.equal(calls.length,2);release();await current;
  const stale=service.getCsaOverview('vi');session.retirePageSession();release();
  await assert.rejects(()=>stale,error=>error.code==='session_changed');
`));

test("owned purchase 404 means absence only for the exact backend error",()=>run(`
  import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});
  globalThis.fetch=async()=>Response.json({errors:[{code:'csa_purchase_request_not_found'}]},{status:404});
  assert.equal(await service.getOwnedCsaPurchaseStatus('CSA-MISSING'),null);
  globalThis.fetch=async()=>Response.json({errors:[{code:'not_found'}]},{status:404});
  await assert.rejects(()=>service.getOwnedCsaPurchaseStatus('CSA-MISSING'),error=>error.status===404&&error.code==='not_found');
  globalThis.fetch=async()=>{throw Error('offline')};
  await assert.rejects(()=>service.getOwnedCsaPurchaseStatus('CSA-MISSING'),error=>error.code==='network_error');
  globalThis.fetch=async()=>Response.json({errors:[{code:'upstream_unavailable'}]},{status:502});
  await assert.rejects(()=>service.getCsaOverview('vi'),error=>error.code==='upstream_unavailable');
`));

test("owned purchase lookup rejects a valid-shaped response for a different request code",()=>run(`
 import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});
 globalThis.fetch=async()=>Response.json({data:{reference_code:'CSA-OTHER',status:'payment_confirmed',package_snapshot:{name:'Plan'},duration_months:6,amount:'3000000',initial_payment_amount:'500000',expires_at:null}});
 await assert.rejects(()=>service.getOwnedCsaPurchaseStatus('CSA-EXPECTED'),error=>error.code==='invalid_response'&&error.status===502);
`));

test("authoritative recovery bypasses an overview read begun before confirmation",()=>run(`
 import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});
 const session=await import(${JSON.stringify(new URL("../src/auth/public-session-context.ts",import.meta.url).href)});
 globalThis.document={cookie:''};session.verifyPageSession('11111111-1111-4111-8111-111111111111',session.browserSessionEpoch());
 let release,calls=0;
 const item={kind:'purchase_request',id:'p',request_code:'CSA-COMMITTED',package_name:'Plan',status:'payment_confirmed',duration_months:6,amount:'3000000',currency:'VND',created_at:'2026-11-01'};
 globalThis.fetch=()=>++calls===1?new Promise(resolve=>{release=()=>resolve(Response.json({data:{active_membership:null,upcoming:[]}}))}):Promise.resolve(Response.json({data:{active_membership:null,upcoming:[item]}}));
 const old=service.getCsaOverview('vi'),same=service.getCsaOverview('vi');assert.equal(old,same);
 const fresh=service.getCsaOverview('vi',{fresh:true});assert.notEqual(fresh,old);assert.equal(calls,2);
 assert.equal((await fresh).upcoming[0].requestCode,'CSA-COMMITTED');release();assert.deepEqual((await old).upcoming,[]);
`));

test("C02 confirmation rejection classification uses Backend envelope, expected code/status, and first-dispatch evidence",()=>run(`
 import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});
 const cases=[['csa_payment_quote_identity_mismatch',404,'account'],['csa_purchase_auth_account_incomplete',400,'account'],['coupon_invalid',400,'voucher'],['coupon_usage_exhausted',400,'voucher'],['coupon_scope_mismatch',400,'voucher'],['coupon_already_used',400,'voucher'],['csa_payment_quote_unavailable',404,'quote'],['csa_payment_quote_expired',409,'quote']];
 for(const [code,status,correction] of cases){
  globalThis.fetch=async()=>Response.json({errors:[{code}]},{status});
  let error;try{await service.confirmCsaTransfer('signed')}catch(value){error=value}
  assert.equal(error.source,'backend');assert.deepEqual(service.csaConfirmationRejection(error,false),{code,correction});assert.equal(service.csaConfirmationRejection(error,true),null);
  globalThis.fetch=async()=>Response.json({error:code},{status});
  try{await service.confirmCsaTransfer('signed');assert.fail('expected BFF error')}catch(value){assert.equal(value.source,'bff');assert.equal(service.csaConfirmationRejection(value,false),null)}
 }
 for(const [payload,status] of [[{errors:[{code:'csa_purchase_request_open_exists'}]},409],[{error:'session_changed'},409],[{errors:[{code:'validation_error'}]},400],[{errors:[{code:'csa_payment_quote_expired'}]},400],[{data:{}},200]]){
  globalThis.fetch=async()=>Response.json(payload,{status});
  await assert.rejects(()=>service.confirmCsaTransfer('signed'),value=>{assert.equal(service.csaConfirmationRejection(value,false),null);return true});
 }
 globalThis.fetch=async()=>{throw Error('offline')};
 await assert.rejects(()=>service.confirmCsaTransfer('signed'),value=>{assert.equal(value.code,'network_error');assert.equal(service.csaConfirmationRejection(value,false),null);return true});
`));

test("C02 BFF-shaped 404 cannot establish exact owner absence",()=>run(`
 import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});
 globalThis.fetch=async()=>Response.json({error:'csa_purchase_request_not_found'},{status:404});
 await assert.rejects(()=>service.getOwnedCsaPurchaseStatus('CSA-EXACT'),error=>error.source==='bff'&&error.code==='csa_purchase_request_not_found');
`));

test("C02 retired page session takes precedence over a late deterministic Backend envelope",()=>run(`
 import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});
 const session=await import(${JSON.stringify(new URL("../src/auth/public-session-context.ts",import.meta.url).href)});
 globalThis.document={cookie:''};assert.equal(session.verifyPageSession('11111111-1111-4111-8111-111111111111',session.browserSessionEpoch()),true);
 let release;globalThis.fetch=()=>new Promise(resolve=>{release=()=>resolve(Response.json({errors:[{code:'csa_payment_quote_identity_mismatch'}]},{status:404}))});
 const confirmation=service.confirmCsaTransfer('signed');session.retirePageSession();release();
 await assert.rejects(()=>confirmation,error=>{assert.equal(error.code,'session_changed');assert.equal(service.csaConfirmationRejection(error,false),null);return true});
`));
