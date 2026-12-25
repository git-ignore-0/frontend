import assert from "node:assert/strict";
import test from "node:test";
import {cssRules,declares,rule} from "./helpers/css-rules.mjs";
import {parseHtml} from "./helpers/dom.mjs";
import {loadStoreModule,unitProductV2} from "./helpers/load-store-module.mjs";
import {detailProduct,renderProductDetail} from "./helpers/product-screen.mjs";

const root=new URL("../",import.meta.url);
const model=loadStoreModule(new URL("src/store/store-model.ts",root));
const product={id:"11111111-1111-4111-8111-111111111111",slug:"rau",sku:"RAU",name:"Rau",alternate_name:null,short_description:"Mô tả ngắn riêng",description:"Chi tiết",retail_price_vnd:35000,available_quantity:10,unit_size:"1.000",unit_label:"kg",category:{id:"22222222-2222-4222-8222-222222222222",slug:"rau",name:"Rau"},primary_image:null,csa_quota_group:null,suppliers:[],requested_locale:"vi",content_locale:"vi",available_locales:["vi","en"],is_fallback:false};

test("subtitle parses across contracts, detail and stored legacy products",()=>{
 for(const version of [1,2]){
  const base=version===1?product:unitProductV2(product);
  for(const subtitle of [undefined,"","á".repeat(150),"😀".repeat(150)]){
   const input={...base,...(subtitle===undefined?{}:{subtitle})};
   assert.equal(model.parseStoreProductDetail({data:input},undefined,version).subtitle,subtitle??"");
   assert.equal(model.parseStorePage({data:[input],meta:{page:1,page_size:12,total:1}},undefined,version).data[0].subtitle,subtitle??"");
   const stored=model.parseStoredStoreProduct({...input,catalogSlug:"new-slug"});
   assert.equal(stored.subtitle,subtitle??"");
   assert.equal(stored.catalogSlug,"new-slug");
   assert.equal(stored.available_quantity,base.available_quantity);
   assert.equal(stored.sale_configuration_fingerprint,base.sale_configuration_fingerprint);
  }
  for(const subtitle of [null,42,{},[],"á".repeat(151),"😀".repeat(151)]){
   const input={...base,subtitle};
   assert.throws(()=>model.parseStoreProductDetail({data:input},undefined,version));
   assert.throws(()=>model.parseStorePage({data:[input],meta:{page:1,page_size:12,total:1}},undefined,version));
   assert.equal(model.parseStoredStoreProduct(input),null);
  }
 }
});

test("detail places plain subtitle below the current name independently of cart locale",()=>{
 for(const locale of ["vi","en"]){
  const subtitle=locale==="vi"?"<b>Canh tác tự nhiên</b>":"Naturally grown";
  const input={...detailProduct(product),name:locale==="vi"?"Rau":"Greens",subtitle,requested_locale:locale,content_locale:locale};
  const cached={[input.id]:{...input,subtitle:"Wrong cached language",name:"Cached"}};
  const render=value=>renderProductDetail(value,{locale,data:{storeProducts:cached},storeAvailability:{[input.id]:10}});
  const body=parseHtml(render(input));
  const shown=body.querySelector("p.subtitle");
  assert.equal(shown.textContent,subtitle);
  assert.equal(shown.previousElementSibling.textContent,input.name);
  assert.equal(body.querySelector("h1").parentElement.nextElementSibling.className,"price");
  assert.equal(body.querySelector("b"),null);
  assert.doesNotMatch(body.textContent,/Wrong cached language/);
  assert.ok(body.textContent.includes("Mô tả ngắn riêng"));
  for(const empty of [""," "])assert.equal(parseHtml(render({...input,subtitle:empty})).querySelector("p.subtitle"),null);
 }
});

test("detail wraps the full subtitle",()=>{
 const sheet=cssRules("src/ui/commerce/store/ProductPurchase.module.css");
 declares(sheet,".subtitle",{"overflow-wrap":"anywhere"});
 assert.equal(rule(sheet,".subtitle")["-webkit-line-clamp"],undefined);
});
