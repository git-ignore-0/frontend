import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import test from "node:test";

const raw=readFileSync(new URL("../src/lib/csa-navigation.ts",import.meta.url),"utf8");
const compiled=stripTypeScriptTypes(raw.replace('import type {Locale} from "@/types";',''));
const navigation=await import(`data:text/javascript,${encodeURIComponent(compiled)}`);

test("CSA public URLs keep purchase and tracking outside Account",()=>{
  assert.equal(navigation.csaLandingHref("vi"),"/csa/vi");
  assert.equal(navigation.csaLandingHref("en","packages"),"/csa/en#csa-packages");
  assert.equal(navigation.csaPurchaseHref("vi"),"/csa/purchase/vi");
  assert.equal(navigation.csaPurchaseHref("vi",packageId,3),`/csa/purchase/vi?package=${packageId}&page=3`);
  assert.throws(()=>navigation.csaPurchaseHref("vi","package/id"));
  assert.throws(()=>navigation.csaPurchaseHref("vi",packageId,0));
  assert.equal(navigation.csaPurchaseHref("en","   "),"/csa/purchase/en");
  assert.equal(navigation.csaTrackerHref("en"),"/csa/track/en");
});

const packageId="11111111-1111-4111-8111-111111111111",optionId="22222222-2222-4222-8222-222222222222",planId="33333333-3333-4333-8333-333333333333";
const selection={packageId,priceOptionId:optionId,paymentPlanId:planId};

test("one public selection codec round-trips exact option, plan, page and explicit null plan",()=>{
 for(const paymentPlanId of [planId,null])for(const locale of ["vi","en"]){
  const exact={...selection,paymentPlanId},href=navigation.csaPurchaseHref(locale,packageId,3,exact),url=new URL(href,"https://site.test");
  assert.equal(url.pathname,`/csa/purchase/${locale}`);
  assert.equal(url.searchParams.get("plan"),paymentPlanId??"none");
  assert.deepEqual(navigation.parseCsaPurchaseQuery(url.searchParams),{packageId,page:3,selection:exact,invalid:false,resumeId:null,proceed:false});
 }
 assert.deepEqual(navigation.parseCsaPurchaseQuery(`?package=${packageId}&page=3`),{packageId,page:3,selection:null,invalid:false,resumeId:null,proceed:false});
 assert.deepEqual(navigation.parseCsaPurchaseQuery(""),{packageId:null,page:1,selection:null,invalid:false,resumeId:null,proceed:false});
 assert.deepEqual(navigation.parseCsaPurchaseQuery({package:packageId,page:"3",option:optionId,plan:"none"}).selection,{...selection,paymentPlanId:null});
});

test("public continuation rejects malformed, duplicate, partial and contradictory selection values",()=>{
 const exact=`package=${packageId}&option=${optionId}&plan=${planId}`;
 for(const query of ["package=bad",`package=${packageId}&package=${packageId}`,`%70ackage=${packageId}&package=${packageId}`,`${exact}&option=${optionId}`,`${exact}&plan=none`,`${exact}&page=3&page=3`,`${exact}&page=0`,`${exact}&page=03`,`${exact}&page=1e2`,`${exact}&page=10001`,`${exact}&page=`,`${exact}&resume=bad`,`${exact}&resume=${planId}&resume=${planId}`,`${exact}&quote=secret`,`${exact}&returnTo=/account/vi`,`option=${optionId}&plan=none`,`package=${packageId}&plan=none`,`package=${packageId}&option=${optionId}`,`${exact}&%`,`${exact}&page=%ZZ`,`${exact}&plan=`,`${exact}&plan=null`,`${exact}&plan=%20${planId}`]){
  const parsed=navigation.parseCsaPurchaseQuery(query);
  assert.equal(parsed.invalid,true,query);assert.equal(parsed.selection,null,query);
 }
 assert.equal(navigation.parseCsaPurchaseQuery({package:[packageId,packageId]}).invalid,true);
 assert.throws(()=>navigation.csaPurchaseHref("vi",packageId,3,{...selection,packageId:planId}));
 assert.throws(()=>navigation.csaPurchaseHref("vi",packageId,3,{...selection,priceOptionId:"bad"}));
});

test("review intent is explicit and requires exact public choices without an owner resume",()=>{
 const href=navigation.csaPurchaseAuthHref("vi",selection,3),query=new URL(href,"https://site.test").search;
 assert.equal(navigation.parseCsaPurchaseQuery(query).proceed,true);
 assert.equal(navigation.parseCsaPurchaseQuery(query.replace("&continue=1","")).proceed,false);
 for(const value of [`${query}&continue=1`,`${query}&resume=${planId}`,query.replace("continue=1","continue=0"),query.replace("continue=1","continue=true"),`?package=${packageId}&page=3&continue=1`,`?continue=1`]){
  assert.equal(navigation.parseCsaPurchaseQuery(value).invalid,true,value);
 }
});

test("auth actions and locale document navigation preserve the exact public selection without private data",async()=>{
 const compile=path=>stripTypeScriptTypes(readFileSync(new URL(path,import.meta.url),"utf8"));
 const auth=await import(`data:text/javascript,${encodeURIComponent(compile("../src/auth/site-auth.ts"))}`);
 const routes=await import(`data:text/javascript,${encodeURIComponent(compile("../src/lib/browser-navigation.ts"))}`);
 const href=navigation.csaPurchaseAuthHref("vi",selection,4);
 for(const action of ["login","register"]){
  const entry=new URL(auth.siteAuthHref(action,"vi",href),"https://site.test");
  assert.equal(entry.searchParams.get("returnTo"),href);
 }
 let target;
 const url=new URL(href,"https://site.test");
 routes.syncLocaleRoute({location:{pathname:url.pathname,search:url.search,replace(value){target=value},assign(){assert.fail("replace required")}}},"en");
 assert.equal(target,href.replace("/vi?","/en?"));
 assert.deepEqual(navigation.parseCsaPurchaseQuery(new URL(target,"https://site.test").search).selection,selection);
 assert.deepEqual([...url.searchParams.keys()],["package","page","option","plan","continue"]);
});

test('CSA navigation normalizes public UUID casing and respects the catalog page limit',()=>{
 const pkg='ABCDEF00-0000-4000-8000-000000000001',option='ABCDEF00-0000-4000-8000-000000000002';
 const result=navigation.parseCsaPurchaseQuery(`package=${pkg}&option=${option}&plan=none&page=1000`);
 assert.equal(result.invalid,false);assert.equal(result.selection.packageId,pkg.toLowerCase());assert.equal(result.selection.priceOptionId,option.toLowerCase());
 assert.equal(navigation.parseCsaPurchaseQuery(`package=${pkg}&page=1001`).invalid,true);
});
