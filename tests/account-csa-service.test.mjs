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

const voucherBase="{coupon:{code:'SAVE',discount_type:'fixed',discount_value:'100000',maximum_discount_amount:null,discount_amount:'100000'},payment_summary:{payment_type:'installment',total_amount:'3000000',initial_payment_amount:'400000',installment_count:2,installments:[{sequence:1,amount:'400000',cycle_count:1},{sequence:2,amount:'2500000',cycle_count:5}],contract_total_before_discount:'3000000',payment_plan_total_before_discount:'3000000',initial_payment_before_discount:'500000',discount_amount:'100000',customer_payable_total:'2900000'}}";

test("CSA voucher preview preserves discounted totals and installment amounts and rejects inconsistent ones",()=>run(`
 import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)}),calls=[];
 const base=${voucherBase};
 let response=base;
 globalThis.fetch=async(path,options)=>{calls.push({path,body:JSON.parse(options.body)});return new Response(JSON.stringify({data:response}),{status:200,headers:{'Content-Type':'application/json'}})};
 const input={packageId:'p',priceOptionId:'o',paymentPlanId:'plan',couponCode:' save '};
 const preview=await service.previewCsaVoucher(input);
 assert.equal(calls[0].path,'/api/account/csa-voucher-preview');
 assert.deepEqual(calls[0].body,{package_id:'p',price_option_id:'o',payment_plan_id:'plan',coupon_code:'SAVE'});
 assert.equal(preview.summary.initialPaymentAmount,'400000');assert.equal(preview.coupon.customerPayableTotal,'2900000');
 for(const bad of [
  {...base,coupon:undefined},
  {...base,coupon:{...base.coupon,code:'OTHER'}},
  {...base,payment_summary:{...base.payment_summary,customer_payable_total:'3000000'}},
  {...base,payment_summary:{...base.payment_summary,discount_amount:'200000'}},
  {...base,payment_summary:{...base.payment_summary,installments:[{sequence:1,amount:'500000',cycle_count:1},{sequence:2,amount:'2500000',cycle_count:5}]}},
 ]){response=bad;await assert.rejects(()=>service.previewCsaVoucher(input),error=>error.code==='invalid_response');}
`));

test("creating a purchase request sends only the chosen plan, the accepted terms and an upper-cased voucher",()=>run(`
 import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)}),calls=[];
 globalThis.fetch=async(path,options)=>{calls.push({path,method:options.method,body:JSON.parse(options.body)});return Response.json({data:{id:'11111111-1111-4111-8111-111111111111',request_code:'CSA-1',status:'pending'}},{status:201});};
 const terms={locale:'vi',termsVersion:'CSA_TERMS_V3',termsHash:'${"a".repeat(64)}'};
 const created=await service.createCsaPurchaseRequest({packageId:'p',priceOptionId:'o',paymentPlanId:'plan',couponCode:' save ',guestIdentity:{name:'x'},...terms});
 assert.deepEqual(created,{id:'11111111-1111-4111-8111-111111111111',requestCode:'CSA-1'});
 assert.equal(calls[0].path,'/api/account/csa-purchase-requests');assert.equal(calls[0].method,'POST');
 assert.deepEqual(calls[0].body,{package_id:'p',price_option_id:'o',payment_plan_id:'plan',terms_accepted:true,terms_locale:'vi',terms_version:'CSA_TERMS_V3',terms_hash:'${"a".repeat(64)}',coupon_code:'SAVE'});
 await service.createCsaPurchaseRequest({packageId:'p',priceOptionId:'o',paymentPlanId:null,...terms});
 assert.deepEqual(Object.keys(calls[1].body).sort(),['package_id','price_option_id','terms_accepted','terms_hash','terms_locale','terms_version']);
`));

const requestPayload="{id:'11111111-1111-4111-8111-111111111111',reference_code:'CSA-1',status:'pending',package_snapshot:{name:'Gói Rau'},duration_months:6,amount:'3000000',initial_payment_amount:'500000',currency:'VND',created_at:'2026-12-01T00:00:00Z',expires_at:'2026-12-08T00:00:00Z',allowed_actions:['confirm_payment','cancel'],payment_plan:{payment_type:'installment',installment_count:2},payment:{bank_bin:'970422',bank_name:'MB',account_number:'123',account_name:'NFV',transfer_content:'CSA-1',qr_payload:{acqId:'970422',accountNo:'123',accountName:'NFV',amount:'500000',addInfo:'CSA-1',format:'text',template:'compact2'}}}";

test("an owned purchase request carries its bank details, allowed actions and how it ended",()=>run(`
 import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});
 const base=${requestPayload};
 globalThis.fetch=async()=>Response.json({data:base});
 const open=await service.getCsaPurchaseRequest('CSA-1');
 assert.equal(open.id,base.id);assert.equal(open.status,'pending');assert.deepEqual(open.allowedActions,['confirm_payment','cancel']);
 assert.equal(open.paymentType,'installment');assert.equal(open.payment.amount,'500000');assert.equal(open.payment.qr.amount,'500000');assert.equal(open.payment.bankBin,'970422');
 const {payment,...closed}=base;
 globalThis.fetch=async()=>Response.json({data:{...closed,status:'expired',expired_reason:'customer_cancelled',allowed_actions:[]}});
 const cancelled=await service.getCsaPurchaseRequest('CSA-1');
 assert.equal(cancelled.expiredReason,'customer_cancelled');assert.equal(cancelled.payment,undefined);assert.deepEqual(cancelled.allowedActions,[]);
 globalThis.fetch=async()=>Response.json({data:{...closed,status:'rejected',rejection_reason:'Sai số tiền',allowed_actions:[]}});
 assert.equal((await service.getCsaPurchaseRequest('CSA-1')).rejectionReason,'Sai số tiền');
 for(const bad of [{...base,status:'unknown'},{...base,allowed_actions:['delete']},{...base,expired_reason:'other'},{...base,payment:{...base.payment,qr_payload:undefined}}]){
  globalThis.fetch=async()=>Response.json({data:bad});
  await assert.rejects(()=>service.getCsaPurchaseRequest('CSA-1'),error=>error.code==='invalid_response'&&error.status===502);
 }
`));

test("owned purchase 404 means absence only for the exact backend error, and a different request code is refused",()=>run(`
 import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)});
 globalThis.fetch=async()=>Response.json({errors:[{code:'csa_purchase_request_not_found'}]},{status:404});
 assert.equal(await service.getCsaPurchaseRequest('CSA-MISSING'),null);
 globalThis.fetch=async()=>Response.json({errors:[{code:'not_found'}]},{status:404});
 await assert.rejects(()=>service.getCsaPurchaseRequest('CSA-MISSING'),error=>error.status===404&&error.code==='not_found');
 globalThis.fetch=async()=>{throw Error('offline')};
 await assert.rejects(()=>service.getCsaPurchaseRequest('CSA-MISSING'),error=>error.code==='network_error');
 globalThis.fetch=async()=>Response.json({data:${requestPayload}});
 await assert.rejects(()=>service.getCsaPurchaseRequest('CSA-EXPECTED'),error=>error.code==='invalid_response'&&error.status===502);
`));

test("purchase requests are listed page by page, reported and cancelled through their own endpoints",()=>run(`
 import assert from 'node:assert/strict';const service=await import(${JSON.stringify(serviceUrl)}),calls=[];
 const {payment,allowed_actions,...summary}=${requestPayload};
 globalThis.fetch=async(path,options={})=>{calls.push({path,method:options.method??'GET',body:options.body});
  if(path.includes('?page='))return Response.json({data:[{...summary,allowed_actions:[]}],meta:{page:2,page_size:30,total:61}});
  return Response.json({data:{...summary,allowed_actions:[]}});};
 const list=await service.getCsaPurchaseRequests('2');
 assert.equal(calls[0].path,'/api/account/csa-purchase-requests?page=2');
 assert.equal(list.items.length,1);assert.equal(list.items[0].payment,undefined);assert.equal(list.nextCursor,'3');assert.equal(list.total,61);
 await service.reportCsaPayment('11111111-1111-4111-8111-111111111111');
 await service.cancelCsaPurchaseRequest('CSA-1');
 assert.deepEqual(calls.slice(1).map(call=>[call.path,call.method]),[['/api/account/csa-purchase-requests/11111111-1111-4111-8111-111111111111/confirm-payment','POST'],['/api/account/csa-purchase-requests/CSA-1/cancel','POST']]);
 for(const removed of ['createCsaPaymentQuote','confirmCsaTransfer','getOwnedCsaPurchaseStatus','csaConfirmationRejection'])assert.equal(service[removed],undefined);
`));
