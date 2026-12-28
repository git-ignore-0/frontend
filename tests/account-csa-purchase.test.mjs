import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";
import test from "node:test";
import {compactSource} from "./helpers/compact-source.mjs";

const buyerUrl=new URL("../src/account/shipping-address-model.ts",import.meta.url).href;
const unitsUrl=new URL("../src/account/administrative-units-service.ts",import.meta.url).href;
const source=path=>readFileSync(new URL(`../${path}`,import.meta.url),"utf8");

function run(script){
  const result=spawnSync(process.execPath,["--experimental-strip-types","--input-type=module","--eval",script],{encoding:"utf8"});
  assert.equal(result.status,0,result.stderr||result.stdout);
}

test("Store guest buyer retains validated contact and supported delivery-area fields",()=>run(`
  import assert from 'node:assert/strict';const buyer=await import(${JSON.stringify(buyerUrl)});
  const areas=[{code:'66',name:'Đắk Lắk',wards:[{code:'22015',name:'Phường Tuy Hoà',shippingFeeVnd:'30000'}]}];
  const draft={name:' Nguyễn Văn An ',phone:'0901234567',provinceCode:'66',wardCode:'22015',address:' Số 12, ngõ 5 '};
  const complete=buyer.reviewGuestBuyer(draft,areas);
  assert.deepEqual(complete,{complete:true,missing:[],value:{name:'Nguyễn Văn An',phone:'+84901234567',provinceCode:'66',wardCode:'22015',address:'Số 12, ngõ 5'}});
  const missing=buyer.reviewGuestBuyer({name:'',phone:'123',provinceCode:'',wardCode:'',address:''},areas);
  assert.equal(missing.complete,false);assert.deepEqual(missing.missing,['name','phone','provinceCode','wardCode','address']);assert.equal(missing.value,null);
  const mismatched=buyer.reviewGuestBuyer({...draft,wardCode:'99999'},areas);
  assert.equal(mismatched.complete,false);assert.deepEqual(mismatched.missing,['wardCode']);assert.equal(mismatched.value,null);
`));

test("administrative unit service uses public BFF data and rejects malformed rows",()=>run(`
  import assert from 'node:assert/strict';const units=await import(${JSON.stringify(unitsUrl)});const calls=[];
  globalThis.fetch=async path=>{calls.push(path);return new Response(JSON.stringify({data:[{code:'66',name:'Đồng Tháp'}]}),{status:200,headers:{'Content-Type':'application/json'}})};
  assert.deepEqual(await units.getAdministrativeProvinces('vi'),[{code:'66',name:'Đồng Tháp'}]);
  assert.deepEqual(await units.getAdministrativeWards('66','vi'),[{code:'66',name:'Đồng Tháp'}]);
  assert.deepEqual(calls,['/api/account/administrative-provinces','/api/account/administrative-wards?province=66']);
  globalThis.fetch=async()=>new Response(JSON.stringify({data:[{code:'',name:'Invalid'}]}),{status:200,headers:{'Content-Type':'application/json'}});
  await assert.rejects(()=>units.getAdministrativeProvinces('vi'),error=>error.code==='invalid_response');
`));

test("CSA purchase retires guest identity while Store keeps shared guest checkout",()=>{
  const component=source("src/screens/account-csa/AccountCsaPackageSelection.tsx");
  assert.match(component,/useAuth\(\)/);
  assert.doesNotMatch(component,/AccountCsaGuestStep|guestIdentity|csaGuestBuyerReview|GuestBuyerFields|useSupportedShippingAreas/);
  assert.doesNotMatch(source("src/account/csa-service.ts"),/guest_identity|CsaGuestIdentity/);
  assert.match(source("src/screens/store/checkout/CheckoutDelivery.tsx"),/<GuestBuyerForm/);
  assert.match(compactSource("src/store/use-checkout-guest.ts"),/reviewGuestBuyer/);
  assert.match(source("src/ui/commerce/checkout/GuestBuyerForm.tsx"),/<AddressFields/);
});
