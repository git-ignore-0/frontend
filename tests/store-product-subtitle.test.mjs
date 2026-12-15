import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";
import {loadStoreModule,unitProductV2} from "./helpers/load-store-module.mjs";

const require=createRequire(import.meta.url),ts=require("typescript"),React=require("react");
const {renderToStaticMarkup}=require("react-dom/server");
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

let context;
const modules=new Map();
const plain=tag=>function Plain({children,...props}){return React.createElement(tag,props,children)};
function load(path){
 if(modules.has(path))return modules.get(path);
 const exports={};modules.set(path,exports);
 const source=readFileSync(new URL(path,root),"utf8");
 const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 vm.runInNewContext(output,{exports,URL,URLSearchParams,Intl,require:name=>{
  if(name==="react"||name==="react/jsx-runtime")return require(name);
  if(name==="@/state/NFVContext")return {useNFV:()=>context};
  if(name==="@/components/UI")return {Button:props=>{const attrs={...props};delete attrs.small;delete attrs.variant;return React.createElement("button",attrs,props.children)},Icon:()=>null,Photo:()=>null,Quantity:()=>null};
  if(name==="@/components/overlays/OverlayPrimitives")return {};
  if(name==="@/components/overlays/useOverlayDialog")return {};
  if(name==="@/store/useStoreCatalog")return {};
  if(name==="@/components/store/StoreWeightInput")return {StoreWeightInput:plain("input")};
  if(name==="@/components/store/StoreProductDescription")return {StoreProductDescription:({description})=>React.createElement("section",null,description)};
  if(name==="@/config/site-brand")return {SITE_ORIGIN:"https://naturalfarmingvietnam.com"};
  if(name.startsWith("@/")||name.startsWith(".")){
   const file=name.startsWith("@/")?`src/${name.slice(2)}`:new URL(name,new URL(path,root)).pathname.slice(root.pathname.length);
   return load(/\.tsx?$/.test(file)?file:existsSync(new URL(`${file}.ts`,root))?`${file}.ts`:`${file}.tsx`);
  }
  throw Error(`Unexpected UI dependency: ${name}`);
 }});
 return exports;
}

test("list and detail place plain subtitle below the current name independently of cart locale",()=>{
 for(const locale of ["vi","en"]){
  const subtitle=locale==="vi"?"<b>Canh tác tự nhiên</b>":"Naturally grown";
  const input={...product,name:locale==="vi"?"Rau":"Greens",subtitle,requested_locale:locale,content_locale:locale};
  context={ui:{cart:{}},data:{storeProducts:{[input.id]:{...input,subtitle:"Wrong cached language",name:"Cached"}}},storeAvailability:{[input.id]:10},cartHydrated:true,addCart(){},recheckStoreProducts(){}};
  for(const [path,key,cssClass] of [["src/screens/Store.tsx","ProductCard","card-subtitle"],["src/screens/store/ProductDetail.tsx","ProductDetail","detail-subtitle"]]){
   const component=load(path)[key];
   const html=renderToStaticMarkup(React.createElement(component,{product:input,locale}));
   const escaped=subtitle.replaceAll("<","&lt;").replaceAll(">","&gt;");
   assert.ok(html.indexOf(input.name)<html.indexOf(escaped));
   assert.ok(html.indexOf(escaped)<html.indexOf(key==="ProductCard"?'class="card-price-line"':'class="detail-price-line"'));
   assert.match(html,new RegExp(`class="${cssClass}"`));
   assert.equal(html.split(escaped).length,2);
   assert.doesNotMatch(html,/<b>|Wrong cached language/);
   if(key==="ProductDetail")assert.match(html,/Mô tả ngắn riêng/);
   for(const empty of [undefined,"","  "]){
    const blank=renderToStaticMarkup(React.createElement(component,{product:{...input,subtitle:empty},locale}));
    assert.doesNotMatch(blank,new RegExp(cssClass));
   }
  }
 }
});

test("list clamps subtitle to two lines while detail wraps the full text",()=>{
 const css=require("postcss").parse(readFileSync(new URL("app/styles/81-store-commerce.css",root),"utf8"));
 const declarations=selector=>{
  const values={};css.walkRules(rule=>{if(rule.selector===selector)rule.walkDecls(decl=>{values[decl.prop]=decl.value})});return values;
 };
 assert.equal(declarations(".card-subtitle")["-webkit-line-clamp"],"2");
 assert.equal(declarations(".detail-subtitle")["overflow-wrap"],"anywhere");
 assert.equal(declarations(".detail-subtitle")["-webkit-line-clamp"],undefined);
});
