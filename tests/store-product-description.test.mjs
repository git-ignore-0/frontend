import {loadStoreDependency} from "./helpers/load-store-module.mjs";
import {detailProduct,renderProductDetail} from "./helpers/product-screen.mjs";
import {loadAppModule} from "./helpers/load-ui-module.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import vm from "node:vm";
import test from "node:test";

const require=createRequire(import.meta.url),ts=require("typescript");
const cache=new Map();
function load(path){
 if(cache.has(path))return cache.get(path);
 const exports={};cache.set(path,exports);
 vm.runInNewContext(ts.transpileModule(readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,URL,require:id=>{
  if(id==="react/jsx-runtime")return require(id);
  if(id==="../lib/csa-units.ts")return load("src/lib/csa-units.ts");
  if(id==="@/config/site-brand")return {SITE_ORIGIN:"https://naturalfarmingvietnam.com"};
  const dependency=loadStoreDependency(id);if(dependency)return dependency;
  throw Error(id);
 }});return exports;
}
const React=require("react"),{renderToStaticMarkup}=require("react-dom/server");
// The description section of the product page, or "" when the page shows none.
const render=({description,document})=>{
 const html=renderProductDetail(detailProduct({description,description_document:document??null}));
 return /<section class="description">[\s\S]*<\/section>/.exec(html)?.[0]??"";
};
const doc=content=>({type:"doc",content});
const text=value=>({type:"text",text:value});
const p=value=>({type:"paragraph",content:[text(value)]});
const product={id:"11111111-1111-4111-8111-111111111111",slug:"rau",sku:"RAU",name:"Rau",alternate_name:null,short_description:"",retail_price_vnd:35000,available_quantity:10,unit_size:"1.000",unit_label:"kg",category:{id:"22222222-2222-4222-8222-222222222222",slug:"rau",name:"Rau"},primary_image:null,csa_quota_group:null,suppliers:[],requested_locale:"en",content_locale:"vi",available_locales:["vi"],is_fallback:true,description:"Old"};

test("detail parser keeps rich content and supports old responses",()=>{
 const model=load("src/store/store-model.ts");
 assert.equal(model.parseStoreProductDetail({data:product}).description_document,null);
 const document=doc([p("Tiếng Việt")]);
 const result=model.parseStoreProductDetail({data:{...product,description_document:document}});
 assert.deepEqual(JSON.parse(JSON.stringify(result.description_document)),document);
 assert.equal(result.content_locale,"vi");assert.equal(result.requested_locale,"en");
 for(const value of ["bad",[],{},doc({}),doc([{type:"image"}]),doc([{type:"paragraph",content:[{type:"text",text:22}]}])])assert.throws(()=>model.parseStoreProductDetail({data:{...product,description_document:value}}));
});

test("legacy paragraphs preserve literal text and line breaks",()=>{
 const html=render({description:"<script>alert(1)</script>\nSecond\n\nLast"});
 assert.match(html,/<h2 class="descriptionTitle">Thông tin sản phẩm<\/h2>/);
 assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);assert.match(html,/<div class="root"><p>&lt;script&gt;[^<]*Second\n\nLast<\/p><\/div>/);
});

test("saved rich content replaces fallback and renders all supported formatting",()=>{
 const document=doc([{type:"heading",attrs:{level:3},content:[text("Bảo quản")]},{type:"paragraph",content:[{...text("Mát"),marks:[{type:"bold"},{type:"italic"}]},{type:"hardBreak"},text("Khô")]},{type:"orderedList",attrs:{start:3,type:null},content:[{type:"listItem",content:[p("Một")]}]},{type:"bulletList",content:[{type:"listItem",content:[p("Hai")]}]}]);
 const parsed=load("src/store/store-model.ts").parseStoreProductDetail({data:{...product,description_document:document}});
 assert.equal(parsed.description_document.content[2].attrs.type,null);
 const html=render({description:"OLD MUST NOT APPEAR",document:parsed.description_document});
 assert.match(html,/<h3><span>Bảo quản<\/span><\/h3>/);assert.match(html,/<em><strong>Mát<\/strong><\/em>/);assert.match(html,/<br\/>/);assert.match(html,/<ol start="3">/);assert.match(html,/<ul>/);assert.doesNotMatch(html,/OLD MUST/);
});

test("empty documents do not revive old text or an empty heading",()=>{
 for(const document of [doc([]),doc([{type:"paragraph"}]),{type:"doc"}])assert.equal(render({description:"Old",document}),"");
 assert.equal(render({description:"",document:null}),"");
});

test("product renderer rejects unsafe links and unsupported media while Workshop stays compatible",()=>{
 const rich=loadAppModule("src/components/workshops/WorkshopRichText.tsx",{stubs:{"next/image":{__esModule:true,default:props=>React.createElement("img",{src:props.src,alt:props.alt,className:props.className})}}});
 const unsafe=doc([{type:"paragraph",content:[{...text("Bad"),marks:[{type:"link",attrs:{href:"javascript:alert(1)"}}]},{...text("Safe"),marks:[{type:"link",attrs:{href:"https://example.com/path"}}]}]},{type:"image",attrs:{src:"https://example.com/image.webp"}},{type:"blockquote",content:[p("Quote")]}]);
 const html=render({description:"",document:unsafe});
 assert.doesNotMatch(html,/javascript:|<img|<blockquote|Quote/);assert.match(html,/href="https:\/\/example.com\/path"/);
 const workshop=renderToStaticMarkup(React.createElement(rich.WorkshopRichText,{document:unsafe}));
 assert.match(workshop,/class="wk-prose"/);assert.match(workshop,/<blockquote>/);assert.match(workshop,/<img/);
});


test("detail parsing bounds product content before recursive rendering",()=>{
 const model=load("src/store/store-model.ts");
 const nested=depth=>depth?{type:"bulletList",content:[{type:"listItem",content:[nested(depth-1)]}]}:p("End");
 for(const invalid of [doc([p("x".repeat(10001))]),doc(Array.from({length:2001},()=>p(""))),doc([nested(20)])])assert.throws(()=>model.parseStoreProductDetail({data:{...product,description_document:invalid}}));
});

test("numbered lists beginning at zero keep their start in public output",()=>{
 const document=doc([{type:"orderedList",attrs:{start:0,type:null},content:[{type:"listItem",content:[p("Zero")]}]}]);
 const parsed=load("src/store/store-model.ts").parseStoreProductDetail({data:{...product,description_document:document}});
 assert.match(render({description:"",document:parsed.description_document}),/<ol start="0">/);
});
