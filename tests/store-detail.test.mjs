import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import vm from "node:vm";

const root=resolve(import.meta.dirname,"..");
const read=path=>readFileSync(resolve(root,path),"utf8");
const require=createRequire(import.meta.url);

function loadUi(){
 const ts=require("typescript"),loadedModule={exports:{}};
 const code=ts.transpileModule(read("src/components/UI.tsx"),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 vm.runInNewContext(code,{exports:loadedModule.exports,module:loadedModule,require});
 return loadedModule.exports;
}

test("Store detail is a real localized server route with explicit status handling",()=>{
 const page=read("app/store/[segment]/[locale]/page.tsx");
 assert.match(page,/fetchStoreProduct/);
 assert.match(page,/StoreUpstreamError/);
 assert.match(page,/error\.status===404.*notFound\(\)/s);
 assert.match(page,/validLocale/);
 assert.match(page,/validSlug/);
 assert.match(page,/parseRetryCacheBypass/);
 assert.match(page,/<ProductDetail key=\{product\.id\} product=\{product\} locale=\{locale\}/);
});

test("Store detail metadata provides locale alternates and noindexes fallback content",()=>{
 const metadata=read("src/lib/public-metadata.ts");
 assert.match(metadata,/storeProductMetadata/);
 assert.match(metadata,/product\.available_locales/);
 assert.match(metadata,/product\.is_fallback\?\{index:false,follow:true\}/);
 assert.match(metadata,/`\/store\/\$\{slug\}\/\$\{locale\}`/);
});

test("Store weight fields and quantity selectors share the same dimensions and styling",()=>{
 const postcss=require("postcss");
 const css=postcss.parse(["00-foundation-and-store.css","40-form-controls-and-chips.css","81-store-commerce.css"]
  .map(file=>read(`app/styles/${file}`)).join("\n"));
 const declarations=(selector,prop)=>{
  const values=[];
  css.walkRules(rule=>{
   if(rule.selectors.includes(selector))rule.walkDecls(prop,decl=>values.push(decl.value));
  });
  return values;
 };
 const [selectorWidth]=declarations(".qty","--nfv-quantity-width");
 assert.match(selectorWidth??"",/--nfv-quantity-step.*--nfv-quantity-value/);
 assert.deepEqual(declarations(".store-weight-control","--nfv-quantity-width"),[selectorWidth]);
 for(const selector of [".store-weight-control input",".drawer-row-bottom .qty"]){
  assert.ok(declarations(selector,"inline-size").includes("var(--nfv-quantity-width)"));
 }
 assert.ok(declarations(".store-weight-control","display").includes("inline-flex"));
 assert.deepEqual(declarations(".store-weight-control>span","position"),[]);
 assert.deepEqual(declarations(".store-weight-control input","--nfv-control-height"),["var(--nfv-quantity-height)"]);
 for(const property of ["height","min-height"]){
  assert.ok(declarations(".nfv-control",property).includes("var(--nfv-control-height)"));
 }
 for(const property of ["border-color","border-radius"]){
  const [value]=declarations(".qty",property).filter(value=>value.includes("--nfv-quantity-"));
  assert.ok(value);
  assert.ok(declarations(".store-weight-control input",property).includes(value));
 }
 assert.ok(declarations(".drawer-row-bottom","--nfv-quantity-height").includes("32px"));
 assert.ok(declarations(".drawer-row-bottom","--nfv-quantity-step").includes("29px"));
 assert.ok(declarations(".drawer-row-bottom","--nfv-quantity-value").includes("29px"));
 assert.deepEqual(declarations(".drawer-row-bottom.store-weight-row","align-items"),[]);
});

test("Store weight fields reserve the drawer width for all supported digits",()=>{
 const postcss=require("postcss");
 const css=postcss.parse(read("app/styles/81-store-commerce.css"));
 const inlinePadding=[];
 css.walkDecls("padding-inline",declaration=>{
  if(declaration.parent.selectors.includes(".store-weight-control input"))inlinePadding.push(declaration.value);
 });
 assert.deepEqual(inlinePadding,["1px"]);
});

test("Photo does not cover a valid product image with its empty fallback",()=>{
 const React=require("react"),{renderToStaticMarkup}=require("react-dom/server"),{Photo}=loadUi();
 const markup=renderToStaticMarkup(React.createElement(Photo,{src:"https://example.test/product.webp",alt:"Product"}));
 assert.match(markup,/<img[^>]+src="https:\/\/example\.test\/product\.webp"/);
 assert.doesNotMatch(markup,/photo-fallback|Chưa có ảnh/);
});

test("Photo retries when its source changes after an image error",()=>{
 const ui=read("src/components/UI.tsx");
 assert.match(ui,/const \[failedSrc,setFailedSrc\]=useState<string>\(\)/);
 assert.match(ui,/failedSrc===src/);
 assert.match(ui,/onError=\{\(\)=>setFailedSrc\(src\)\}/);
 assert.doesNotMatch(ui,/const \[broken,setBroken\]=useState\(false\)/);
});
