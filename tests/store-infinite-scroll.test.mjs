import {loadStoreDependency} from "./helpers/load-store-module.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import vm from "node:vm";
import test from "node:test";

const ts=createRequire(import.meta.url)("typescript");
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function harness(href="/store/vi"){
 const slots=[],pending=[],calls=[],historyWrites=[];
 let location=new URL(href,"https://nfv.test"),params=location.searchParams;
 let cursor=0,effects=[],dirty=false,value;
 const state=initial=>{const i=cursor++;if(!(i in slots))slots[i]={value:initial};return [slots[i].value,next=>{slots[i].value=typeof next==="function"?next(slots[i].value):next;dirty=true;}];};
 const memo=(fn,deps)=>{const i=cursor++,before=slots[i];if(!before||deps.some((v,j)=>v!==before.deps[j]))slots[i]={deps,value:fn()};return slots[i].value;};
 const react={useState:state,useRef:initial=>state({current:initial})[0],useMemo:memo,useCallback:(fn,deps)=>memo(()=>fn,deps),useEffect:(fn,deps)=>{const i=cursor++,before=slots[i];if(!before||deps.some((v,j)=>v!==before.deps[j]))effects.push(()=>{before?.cleanup?.();slots[i]={deps,cleanup:fn()};});}};
 const move=url=>{location=new URL(url,location);params=location.searchParams;};
 const writeHistory=(method)=>(_state,_title,url)=>{move(url);historyWrites.push({method,url:location.pathname+location.search+location.hash});};
 const window={get location(){return location;},history:{pushState:writeHistory("push"),replaceState:writeHistory("replace")}};
 const router={replace:()=>assert.fail("Catalog filters should update history without navigation"),push:()=>assert.fail("Catalog filters should update history without navigation")};
 function load(path){const exports={};vm.runInNewContext(ts.transpileModule(readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,URL,URLSearchParams,AbortController,queueMicrotask,window,fetch:(url,init)=>{calls.push({url,init});if(url.includes("categories"))return Promise.resolve({ok:true,json:async()=>[]});return new Promise(resolve=>pending.push(resolve));},require:id=>id==="react"?react:id==="next/navigation"?{useRouter:()=>router,usePathname:()=>location.pathname,useSearchParams:()=>params}:id==="./store-model"?{parseStoreCategories:v=>v,parseStorePage:v=>v}:id==="./store-request"?load("src/store/store-request.ts"):loadStoreDependency(id)??{} });return exports;}
 const hook=load("src/store/useStoreCatalog.ts").useStoreCatalog;
 function render(){let turns=0;do{dirty=false;cursor=0;value=hook("vi");const queue=effects;effects=[];queue.forEach(fn=>fn());if(++turns>20)throw Error("loop");}while(dirty);}
 render();
 return {render,calls,pending,historyWrites,get value(){return value;},query(text){move(location.pathname+(text?"?"+text:"")+location.hash);render();},async respond(page,ids,total){pending.shift()({ok:true,json:async()=>({data:ids.map(id=>({id})),meta:{page,page_size:24,total}})});await tick();render();},dispose(){slots.forEach(slot=>slot?.cleanup?.());}};
}

test("category selection updates the same page and only requests new product results",async()=>{
 const h=harness("/store/vi?search=rau#catalog"),id="e55e4778-0528-4594-a4bf-cab97007c50f";
 await h.respond(1,["initial"],1);
 const count=h.calls.length;
 h.value.setQuery({categoryId:id,page:1});
 h.render();
 assert.deepEqual(h.historyWrites,[{method:"push",url:`/store/vi?search=rau&category_id=${id}#catalog`}]);
 assert.equal(h.calls.length,count+1);
 const request=new URL(h.calls.at(-1).url,"https://nfv.test");
 assert.equal(request.pathname,"/api/store/products");
 assert.equal(request.searchParams.get("category_id"),id);
 assert.equal(request.searchParams.get("page"),"1");
 h.value.setQuery({categoryId:id,page:1});
 h.render();
 assert.equal(h.historyWrites.length,1);
 assert.equal(h.calls.length,count+1);
 await h.respond(1,["filtered"],1);
 h.query("search=rau");
 assert.equal(h.value.query.categoryId,undefined);
 await h.respond(1,["restored"],1);
 h.dispose();
});

test("catalog URL cleanup replaces the current entry without navigation",async()=>{
 const h=harness("/store/en?search=red%20rice&page=4&extra=1#catalog");
 const count=h.calls.length;
 await tick();
 h.render();
 assert.deepEqual(h.historyWrites,[{method:"replace",url:"/store/en?search=red+rice#catalog"}]);
 assert.equal(h.calls.length,count);
 h.dispose();
});

test("a legacy price band link is rewritten in place and requests its range once",async()=>{
 const h=harness("/store/vi?price=low#catalog");
 const count=h.calls.length;
 assert.equal(new URL(h.calls.at(-1).url,"https://nfv.test").searchParams.get("price_max"),"24999");
 await tick();
 h.render();
 assert.deepEqual(h.historyWrites,[{method:"replace",url:"/store/vi?price_max=24999#catalog"}]);
 assert.equal(h.calls.length,count);
 h.dispose();
});

test("setting and clearing price bounds pushes price_min and price_max",()=>{
 const h=harness("/store/vi");
 h.value.setQuery({priceMin:0,priceMax:50000});
 h.render();
 h.value.setQuery({priceMin:undefined,priceMax:undefined});
 h.render();
 assert.deepEqual(h.historyWrites,[{method:"push",url:"/store/vi?price_max=50000"},{method:"push",url:"/store/vi"}]);
 h.dispose();
});

test("Store loads batches of 24, appends once, deduplicates and stops at the last page",async()=>{
 const h=harness();assert.match(h.calls[1].url,/page=1&page_size=24/);
 await h.respond(1,["a","b"],30);assert.equal(h.value.hasMore,true);assert.deepEqual(Array.from(h.value.batch,p=>p.id),["a","b"]);const original=h.value.products[0];
 const load=h.value.loadMore;const first=load();load();h.render();assert.equal(new URL(h.calls.at(-1).url,"http://localhost").searchParams.has("retry"),false);assert.equal(h.pending.length,1);assert.equal(h.value.loadingMore,true);
 await h.respond(2,["b","c"],30);await first;h.render();
 assert.deepEqual(Array.from(h.value.products,p=>p.id),["a","b","c"]);assert.deepEqual(Array.from(h.value.batch,p=>p.id),["c"]);assert.equal(h.value.products[0],original);assert.equal(h.value.hasMore,false);assert.equal(h.value.loadingMore,false);h.dispose();
});

test("Store keeps loaded products on failure and retries the same next page",async()=>{
 const h=harness();await h.respond(1,["a"],50);
 const failed=h.value.loadMore();assert.equal(new URL(h.calls.at(-1).url,"http://localhost").searchParams.has("retry"),false);h.pending.shift()({ok:false});await failed;h.render();
 assert.equal(h.value.moreError,true);assert.equal(h.value.products.length,1);
 const retry=h.value.loadMore();assert.match(h.calls.at(-1).url,/page=2&page_size=24/);assert.equal(new URL(h.calls.at(-1).url,"http://localhost").searchParams.get("retry"),"1");
 await h.respond(2,["b"],48);await retry;h.render();assert.equal(h.value.moreError,false);assert.equal(h.value.products.length,2);h.dispose();
});

test("changing a filter aborts pending append and starts at page one",async()=>{
 const h=harness();await h.respond(1,["a"],50);const late=h.value.loadMore();
 h.query("search=tomato&page=4");assert.equal(h.calls.at(-2).init.signal.aborted,true);assert.equal(h.value.state,"loading");assert.match(h.calls.at(-1).url,/page=1&page_size=24/);
 await h.respond(2,["old"],50);await late;await h.respond(1,["new"],1);
 assert.deepEqual(Array.from(h.value.products,p=>p.id),["new"]);h.dispose();
});

for(const field of ["category_id","search"]){
 test(`returning A to B to A with ${field} waits for fresh page one before appending`,async()=>{
  const h=harness();await h.respond(1,["a1"],60);
  const second=h.value.loadMore();await h.respond(2,["a2"],60);await second;h.render();
  h.query(`${field}=${field==="category_id"?"e55e4778-0528-4594-a4bf-cab97007c50f":"other"}`);
  h.query("");
  assert.equal(h.value.state,"loading");assert.equal(h.value.hasMore,false);
  const count=h.calls.length;await h.value.loadMore();assert.equal(h.calls.length,count);
  // Resolve the current A first, then return an obsolete B response.
  const obsolete=h.pending.shift(),fresh=h.pending.shift();
  fresh({ok:true,json:async()=>({data:[{id:"fresh-a1"}],meta:{page:1,page_size:24,total:60}})});
  await tick();h.render();
  obsolete({ok:true,json:async()=>({data:[{id:"obsolete-b"}],meta:{page:1,page_size:24,total:1}})});
  await tick();h.render();
  const next=h.value.loadMore();assert.match(h.calls.at(-1).url,/page=2&page_size=24/);
  await h.respond(2,["fresh-a2"],60);await next;h.render();
  assert.deepEqual(Array.from(h.value.products,p=>p.id),["fresh-a1","fresh-a2"]);h.dispose();
 });
}

test("an obsolete append cannot report an error or load again after A B A",async()=>{
 const h=harness();await h.respond(1,["a"],60);
 const oldLoad=h.value.loadMore,late=oldLoad(),obsolete=h.pending.shift();
 h.query("search=other");h.query("");
 const other=h.pending.shift(),fresh=h.pending.shift();
 fresh({ok:true,json:async()=>({data:[{id:"fresh"}],meta:{page:1,page_size:24,total:60}})});
 await tick();h.render();
 obsolete({ok:false});await late;other({ok:false});await tick();h.render();
 assert.equal(h.value.state,"ready");assert.equal(h.value.moreError,false);
 const count=h.calls.length;await oldLoad();assert.equal(h.calls.length,count);
 const next=h.value.loadMore();assert.match(h.calls.at(-1).url,/page=2&page_size=24/);
 await h.respond(2,["next"],48);await next;h.render();
 assert.deepEqual(Array.from(h.value.products,p=>p.id),["fresh","next"]);h.dispose();
});

test("first-page failure retries before any append is allowed",async()=>{
 const h=harness();h.pending.shift()({ok:false});await tick();h.render();assert.equal(h.value.state,"error");
 h.value.retryProducts();h.render();assert.equal(h.value.state,"loading");
 assert.equal(new URL(h.calls.at(-1).url,"http://localhost").searchParams.get("retry"),"1");
 const count=h.calls.length;await h.value.loadMore();assert.equal(h.calls.length,count);
 await h.respond(1,["recovered"],1);assert.equal(h.value.state,"ready");assert.equal(h.value.hasMore,false);h.dispose();
});

test("sort keeps existing products, blocks append and replaces with sorted page one",async()=>{
 const h=harness();await h.respond(1,["old"],60);h.query("sort=price_asc");
 assert.equal(h.value.keepProducts,true);assert.equal(h.value.state,"loading");assert.equal(h.value.hasMore,false);
 assert.deepEqual(Array.from(h.value.products,p=>p.id),["old"]);
 const count=h.calls.length;await h.value.loadMore();assert.equal(h.calls.length,count);
 await h.respond(1,["sorted"],60);assert.equal(h.value.keepProducts,false);
 const next=h.value.loadMore();assert.match(h.calls.at(-1).url,/sort=price_asc&page=2/);
 await h.respond(2,["sorted-next"],48);await next;h.render();
 assert.deepEqual(Array.from(h.value.products,p=>p.id),["sorted","sorted-next"]);h.dispose();
});

test("sort failure preserves products through repeated retries",async()=>{
 const h=harness();await h.respond(1,["old"],60);h.query("sort=price_asc");
 for(let i=0;i<2;i++){
  h.pending.shift()({ok:false});await tick();h.render();
  assert.equal(h.value.state,"error");assert.equal(h.value.keepProducts,true);assert.equal(h.value.hasMore,false);
  h.value.retryProducts();h.render();assert.equal(h.value.state,"loading");assert.equal(h.value.keepProducts,true);
 }
 await h.respond(1,["sorted"],1);assert.deepEqual(Array.from(h.value.products,p=>p.id),["sorted"]);h.dispose();
});

test("rapid sort changes retain products but discard obsolete responses",async()=>{
 const h=harness();await h.respond(1,["old"],60);h.query("sort=price_asc");const obsolete=h.pending.shift();
 h.query("");assert.equal(h.value.keepProducts,true);assert.equal(h.value.state,"loading");
 await h.respond(1,["fresh"],1);
 obsolete({ok:false});await tick();h.render();assert.equal(h.value.state,"ready");
 assert.deepEqual(Array.from(h.value.products,p=>p.id),["fresh"]);
 h.query("search=other&sort=price_asc");assert.equal(h.value.keepProducts,false);h.dispose();
});


test("sorting an empty result still exposes a failure and retry",async()=>{
 const h=harness();await h.respond(1,[],0);h.query("sort=price_asc");
 assert.equal(h.value.keepProducts,false);h.pending.shift()({ok:false});await tick();h.render();
 assert.equal(h.value.state,"error");assert.equal(h.value.keepProducts,false);
 h.value.retryProducts();h.render();await h.respond(1,[],0);assert.equal(h.value.state,"ready");h.dispose();
});

test("CSA filtering survives category changes and can be removed independently",()=>{
 const h=harness("/store/vi?price=mid"),id="e55e4778-0528-4594-a4bf-cab97007c50f";
 h.value.setQuery({csaEligible:true});
 h.render();
 assert.equal(h.value.query.csaEligible,true);
 h.value.setQuery({categoryId:id,page:1});
 h.render();
 const params=()=>new URL(h.calls.at(-1).url,"https://nfv.test").searchParams;
 assert.equal(params().get("csa_eligible"),"true");
 assert.equal(h.value.query.csaEligible,true);
 h.value.setQuery({csaEligible:undefined});
 h.render();
 assert.equal(params().has("csa_eligible"),false);
 assert.equal(h.value.query.csaEligible,undefined);
 assert.equal(h.value.query.categoryId,id);
 assert.equal(h.value.query.priceMin,25000);
 assert.equal(h.value.query.priceMax,35000);
 h.dispose();
});
