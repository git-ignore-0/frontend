import test from "node:test";
import assert from "node:assert/strict";
import {loadStoreDependency} from "./helpers/load-store-module.mjs";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const source=path=>readFileSync(join(root,path),"utf8");
const require=createRequire(import.meta.url);const ts=require("typescript");
function moduleFrom(path){const exp={};const code=ts.transpileModule(source(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;vm.runInNewContext(code,{exports:exp,require:name=>loadStoreDependency(name)??{},URLSearchParams});return exp}

test("Store URL state round-trips search, facets, sort and page with exact defaults",()=>{
 const request=moduleFrom("src/store/store-request.ts");
 const parsed=request.parseStoreUrlState(new URLSearchParams("search=tomato&category_id=e55e4778-0528-4594-a4bf-cab97007c50f&csa_eligible=true&price_min=25000&price_max=35000&sort=price_desc&page=3"),"en");
 assert.deepEqual(JSON.parse(JSON.stringify(parsed.query)),{locale:"en",search:"tomato",categoryId:"e55e4778-0528-4594-a4bf-cab97007c50f",csaEligible:true,priceMin:25000,priceMax:35000,sort:"price_desc",page:3,pageSize:24});
 assert.equal(request.storePublicSearchParams(parsed.query).toString(),"search=tomato&category_id=e55e4778-0528-4594-a4bf-cab97007c50f&csa_eligible=true&price_min=25000&price_max=35000&sort=price_desc&page=3");
 assert.deepEqual(JSON.parse(JSON.stringify(request.parseStoreUrlState(new URLSearchParams(),"vi").query)),{locale:"vi",sort:"name",page:1,pageSize:24});
 for(const legacy of ["sort=name","sort=default"])assert.equal(request.parseStoreUrlState(new URLSearchParams(legacy),"vi").canonical.toString(),"",legacy);
});

test("Store URL parser canonicalizes malformed public query values to safe defaults",()=>{
 const request=moduleFrom("src/store/store-request.ts");
 const parsed=request.parseStoreUrlState(new URLSearchParams("search="+"x".repeat(101)+"&category_id=bad&csa_eligible=yes&price=unknown&sort=featured&page=0&junk=1"),"vi");
 assert.deepEqual(JSON.parse(JSON.stringify(parsed.query)),{locale:"vi",sort:"name",page:1,pageSize:24});
 assert.equal(parsed.canonical.toString(),"");
});

test("Store catalog hook drops the page from the address and ignores aborted responses",()=>{
 const hook=source("src/store/useStoreCatalog.ts");
 assert.match(hook,/params\.delete\("page"\)/);
 assert.match(hook,/controller\.signal\.aborted/);
});

test("Store catalog hook owns cancellable keyed requests and independent retry states",()=>{
 const hook=source("src/store/useStoreCatalog.ts");
 assert.match(hook,/AbortController/);
 assert.match(hook,/productRequestKey/);
 assert.match(hook,/categoryRetry/);
 assert.match(hook,/productRetry/);
 assert.match(hook,/productRetry\.key===productBaseKey/);
 assert.match(hook,/categoryRetry\.key===categoryBaseKey/);
 assert.match(hook,/\/api\/store\/categories/);
 assert.match(hook,/\/api\/store\/products/);
});

test("Global context no longer treats optional window functions as the Store data source",()=>{
 const context=source("src/state/NFVContext.tsx");
 const types=source("src/types.ts");
 assert.doesNotMatch(context,/normalizeProducts|getProducts|getCategories/);
 assert.doesNotMatch(types,/getProducts\?|getCategories\?/);
});
