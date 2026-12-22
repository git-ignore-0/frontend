import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";

const require=createRequire(import.meta.url),ts=require("typescript");
const code=ts.transpileModule(readFileSync(new URL("../src/lib/shrink-photo.ts",import.meta.url),"utf8"),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText;

/** A browser that decodes to the given size and encodes whatever the canvas holds. */
function browser(size){
 const exports={},drawn=[];
 const canvas={getContext:()=>({fillRect(){},drawImage:(...args)=>drawn.push(args.slice(1))}),
  toBlob:(done,type)=>done({type,width:canvas.width,height:canvas.height})};
 vm.runInNewContext(code,{exports,document:{createElement:()=>canvas},
  createImageBitmap:async()=>{if(!size)throw Error("undecodable");return {...size,close(){}}}});
 return {shrink:exports.shrinkPhoto,drawn};
}
const MB=1024*1024;

test("a large phone photo is scaled to 2048 pixels on its longest side",async()=>{
 const view=browser({width:4284,height:5712}),result=await view.shrink({size:3*MB});
 assert.deepEqual({...result},{type:"image/jpeg",width:1536,height:2048});
 assert.deepEqual([...view.drawn[0]],[0,0,1536,2048]);
});

test("a small photo is sent as it is",async()=>{
 const file={size:MB};
 assert.equal(await browser({width:1200,height:900}).shrink(file),file);
});

test("a small but heavy picture is encoded again",async()=>{
 const result=await browser({width:2000,height:1000}).shrink({size:9*MB});
 assert.deepEqual({...result},{type:"image/jpeg",width:2000,height:1000});
});

test("a file the browser cannot read is left for Core to judge",async()=>{
 const file={size:MB};
 assert.equal(await browser(null).shrink(file),file);
});
