import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";

const require=createRequire(import.meta.url);
const ts=require("typescript");
require("next/server");
const {unstable_getResponseFromNextConfig:resolve}=require("next/experimental/testing/server");
const config=readFileSync(new URL("../next.config.ts",import.meta.url),"utf8");
const exports={};
vm.runInNewContext(ts.transpileModule(config,{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,{exports});
const origin="https://site.test";
const request=path=>resolve({url:origin+path,nextConfig:exports.default});

test("calendar keeps its directory URL so the relative farm list loads",async()=>{
  const redirect=await request("/lich-gieo-trong?lang=vi");
  assert.equal(redirect.status,308);
  assert.equal(redirect.headers.get("location"),origin+"/lich-gieo-trong/?lang=vi");
  const page=await request("/lich-gieo-trong/");
  assert.equal(page.headers.get("x-middleware-rewrite"),origin+"/lich-gieo-trong/index.html");
  const farms=await request("/lich-gieo-trong/farms.js?t=123");
  assert.equal(farms.status,200);
  assert.equal(farms.headers.has("x-middleware-rewrite"),false);
});

test("ordinary routes still remove the trailing slash",async()=>{
  for(const path of ["/vi","/about/en","/lich-gieo-trong-khac"]){
    const response=await request(path+"/");
    assert.equal(response.status,308);
    assert.equal(response.headers.get("location"),origin+path);
    assert.equal((await request(path)).status,200);
  }
});
