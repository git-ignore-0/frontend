import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {dirname,resolve} from "node:path";
import test from "node:test";
import vm from "node:vm";
const require=createRequire(import.meta.url),ts=require("typescript");
function load(path){const exports={};vm.runInNewContext(ts.transpileModule(readFileSync(new URL(`../${path}`,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,Date,Intl,require:name=>load(resolve(dirname(path),name).replace(`${process.cwd()}/`,"").replace(/\.ts$/,"")+".ts")});return exports}
const {checkoutPayload}=load("src/store/store-quote.ts");
const intent=load("src/store/checkout-intent.ts");
const plain=value=>JSON.parse(JSON.stringify(value));
const productId="11111111-1111-1111-1111-111111111111",idempotencyKey="22222222-2222-2222-2222-222222222222";
const address="2026-11-03T08:00:00Z";
const addressVersion="a".repeat(64);
const live=()=>({deliveryDate:"2026-11-14",shippingAddressUpdatedAt:address,lines:[{product_id:productId,quantity:3,use_quota:false,expected_unit_price_vnd:50000,expected_available_quantity:20,expected_quota_quantity:0}],shippingFeeVnd:15000,totalVnd:165000});
const legacy=()=>({delivery_date:"2026-11-14",idempotency_key:idempotencyKey,locale:"vi",lines:[{product_id:productId,quantity:3,use_quota:false,expected_unit_price_vnd:50000,expected_available_quantity:20,expected_quota_quantity:0}],expected_shipping_fee_vnd:15000,expected_total_vnd:165000,shipping_address_updated_at:address});
const guest={recipient_name:"An",phone_number:"+84901234567",province_code:"66",ward_code:"22015",address:"12 Nguyen Hue"};
function storage(){const data=new Map();return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key),key:index=>[...data.keys()][index],get length(){return data.size}}}

test("payloads without a code carry no voucher fields",()=>{
 const result=legacy();
 assert.equal(intent.isCheckoutPayload(result,false),true);
 assert.throws(()=>checkoutPayload({quote:live(),locale:"vi",idempotencyKey}),/invalid_checkout/);
 const guestResult=checkoutPayload({quote:{...live(),shippingAddressUpdatedAt:null},locale:"vi",idempotencyKey,guest});
 assert.equal(intent.isCheckoutPayload(guestResult,true),true);assert.equal("coupon_code" in guestResult,false);
 for(const old of [{expected_voucher_quote:"a".repeat(40)}])assert.equal(intent.isCheckoutPayload({...result,...old},false),false);
 const store=storage();intent.saveCheckoutIntent(store,{owner:"A",payload:result});assert.deepEqual(plain(intent.readCheckoutIntent(store,"A").payload),legacy());
});

test("a saved address version is retained when replaying the exact member request",()=>{
 const version="a".repeat(64);
 const payload=checkoutPayload({quote:{...live(),shippingAddressVersion:version},locale:"vi",idempotencyKey});
 assert.equal(payload.shipping_address_version,version);
 const store=storage();intent.saveCheckoutIntent(store,{owner:"A",payload});
 assert.deepEqual(plain(intent.readCheckoutIntent(store,"A").payload),{...legacy(),shipping_address_version:version});
 const guestPayload=checkoutPayload({quote:{...live(),shippingAddressUpdatedAt:null},locale:"vi",idempotencyKey,guest});
 assert.equal(intent.isCheckoutPayload({...guestPayload,shipping_address_version:version},true),false);
});

test("guest and member intents preserve authoritative safe-integer stock and reject invalid values",()=>{
 for(const recipient of [undefined,guest]){
  for(const stock of [2147483647,2147483648,3000000000,Number.MAX_SAFE_INTEGER]){
   const quote=live(),store=storage(),owner=recipient?"guest":"A";
   quote.lines[0].expected_available_quantity=stock;
   quote.shippingAddressUpdatedAt=recipient?null:address;
   quote.shippingAddressVersion=recipient?undefined:addressVersion;
   const payload=checkoutPayload({quote,locale:"vi",idempotencyKey,guest:recipient});
   intent.saveCheckoutIntent(store,{owner,payload});
   assert.equal(JSON.stringify(intent.readCheckoutIntent(store,owner).payload),JSON.stringify(payload));
   assert.equal(payload.lines[0].expected_available_quantity,stock);
   assert.equal(payload.idempotency_key,idempotencyKey);
   for(const invalid of [-1,3.5,"3000000000",Number.MAX_SAFE_INTEGER+1]){
    const bad={...payload,lines:[{...payload.lines[0],expected_available_quantity:invalid}]};
    assert.equal(intent.isCheckoutPayload(bad,!!recipient),false);
   }
  }
 }
});

test("intent storage rejects drift between sale fingerprints and the immutable opt-in",()=>{
 const body={...legacy(),lines:[{...legacy().lines[0],sale_mode:"unit"}]};
 const fingerprint="a".repeat(64);
 const guarded={...body,lines:[{...body.lines[0],expected_sale_configuration_fingerprint:fingerprint}]};
 const attempt={owner:"A",payload:guarded,contractVersion:2,saleConfigurationVersion:1};
 assert.equal(intent.isCheckoutPayload(guarded,false,2,1),true);
 assert.equal(intent.isCheckoutPayload(guarded,false,2),false);
 assert.equal(intent.isCheckoutPayload(body,false,2,1),false);
 for(const value of [null,"malformed","A".repeat(64),fingerprint+"\n"]){
  assert.equal(intent.isCheckoutPayload({...guarded,lines:[{...guarded.lines[0],expected_sale_configuration_fingerprint:value}]},false,2,1),false);
 }
 const store=storage();
 intent.saveCheckoutIntent(store,attempt);
 assert.deepEqual(plain(intent.readCheckoutIntent(store,"A")),attempt);
 assert.throws(()=>intent.saveCheckoutIntent(store,{...attempt,payload:body,saleConfigurationVersion:undefined}),/conflicting_checkout_intents/);
 assert.throws(()=>intent.saveCheckoutIntent(storage(),{...attempt,saleConfigurationVersion:2}),/invalid_checkout_intent/);
});

test("a member's discount code is sent and replayed; guests never carry one",()=>{
 const version="a".repeat(64);
 const payload=checkoutPayload({quote:{...live(),shippingAddressVersion:version,couponCode:"SALE10",discountVnd:15000,totalVnd:150000},locale:"vi",idempotencyKey});
 assert.equal(payload.coupon_code,"SALE10");assert.equal(payload.expected_total_vnd,150000);
 const store=storage();intent.saveCheckoutIntent(store,{owner:"A",payload});
 assert.equal(intent.readCheckoutIntent(store,"A").payload.coupon_code,"SALE10");
 assert.equal("coupon_code" in checkoutPayload({quote:{...live(),shippingAddressVersion:version,couponCode:null},locale:"vi",idempotencyKey}),false);
 const guestPayload=checkoutPayload({quote:{...live(),shippingAddressUpdatedAt:null},locale:"vi",idempotencyKey,guest});
 assert.equal(intent.isCheckoutPayload({...guestPayload,coupon_code:"SALE10"},true),false);
 for(const bad of [""," ","a".repeat(65),5])assert.equal(intent.isCheckoutPayload({...payload,coupon_code:bad},false),false);
});

test("every voucher refusal from checkout is a definite rejection",()=>{
 for(const code of ["coupon_invalid","coupon_already_used","coupon_usage_exhausted","coupon_expired"])
  assert.equal(intent.checkoutDefinitelyRejected({status:400,code}),true);
 assert.equal(intent.checkoutDefinitelyRejected({status:500,code:"coupon_invalid"}),false);
});

test("the order note travels in the request, trimmed, and only when it has text",()=>{
 const noted=note=>checkoutPayload({quote:{...live(),shippingAddressVersion:addressVersion},locale:"vi",idempotencyKey,customerNote:note});
 assert.equal(noted("  Giao sau 17h.\r\nChia 2 túi.  ").customer_note,"Giao sau 17h.\nChia 2 túi.");
 for(const blank of [undefined,""," \n "])assert.equal("customer_note" in noted(blank),false);
 const guestPayload=checkoutPayload({quote:{...live(),shippingAddressUpdatedAt:null},locale:"vi",idempotencyKey,guest,customerNote:"Gọi trước"});
 assert.equal(guestPayload.customer_note,"Gọi trước");assert.equal(intent.isCheckoutPayload(guestPayload,true),true);
 const store=storage();intent.saveCheckoutIntent(store,{owner:"A",payload:noted("Gọi trước")});
 assert.equal(intent.readCheckoutIntent(store,"A").payload.customer_note,"Gọi trước");
});

test("a stored request with an invalid order note is not replayed",()=>{
 const base=legacy();
 assert.equal(intent.isCheckoutPayload({...base,customer_note:"😀".repeat(120)},false),true);
 for(const bad of ["😀".repeat(121),""," padded ","a\r\nb",5,null,["x"]])assert.equal(intent.isCheckoutPayload({...base,customer_note:bad},false),false);
});

test("xu to use is sent and replayed only when there is some, and never by a guest",()=>{
 const quote={...live(),shippingAddressVersion:addressVersion};
 for(const coinsUsed of [undefined,0])assert.equal("expected_coins_used" in checkoutPayload({quote,locale:"vi",idempotencyKey,coinsUsed}),false);
 const payload=checkoutPayload({quote,locale:"vi",idempotencyKey,coinsUsed:115000});
 assert.equal(payload.expected_coins_used,115000);
 const store=storage();intent.saveCheckoutIntent(store,{owner:"A",payload});
 assert.deepEqual(plain(intent.readCheckoutIntent(store,"A").payload),plain(payload));
 assert.equal(intent.isCheckoutPayload({...payload,expected_coins_used:165000},false),true);
 for(const coins of [0,-1,1.5,"115000",null,165001])assert.equal(intent.isCheckoutPayload({...payload,expected_coins_used:coins},false),false);
 const guestPayload=checkoutPayload({quote:{...live(),shippingAddressUpdatedAt:null},locale:"vi",idempotencyKey,guest});
 assert.equal(intent.isCheckoutPayload({...guestPayload,expected_coins_used:115000},true),false);
});
