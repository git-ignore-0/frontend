import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";

const require=createRequire(import.meta.url),ts=require("typescript");
const code=ts.transpileModule(readFileSync(new URL("../src/components/store/StorePhotoPicker.tsx",import.meta.url),"utf8"),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},
}).outputText;

const Icon=()=>null,exports={};
const imports={
 react:{useRef:()=>({current:null}),useCallback:callback=>callback},
 "react/jsx-runtime":require("react/jsx-runtime"),"@/components/UI":{Icon},
};
vm.runInNewContext(code,{exports,require:name=>imports[name]});
const nodes=(node,match)=>Array.isArray(node)?node.flatMap(child=>nodes(child,match)):!node||typeof node!=="object"?[]:[...match(node)?[node]:[],...nodes(node.props?.children,match)];
function picker(files){
 let next;
 const view=exports.StorePhotoPicker({id:"p",locale:"vi",files,max:3,disabled:false,onChange:value=>{next=value}});
 return {view,input:nodes(view,node=>node.type==="input")[0],add:nodes(view,node=>node.props?.className==="store-photo-add"),
  tiles:nodes(view,node=>typeof node.type==="function"&&!!node.props.file),next:()=>next};
}

test("the native file field is hidden behind the add tile",()=>{
 const {input,add}=picker([]);
 assert.equal(input.props.hidden,true);
 assert.equal(add.length,1);
});

test("new photos are added to the ones already chosen",()=>{
 const view=picker(["a"]),target={files:["b","c"],value:"x"};
 view.input.props.onChange({target});
 assert.deepEqual([...view.next()],["a","b","c"]);
 assert.equal(target.value,"","the same file can be chosen again");
});

test("each photo can be removed",()=>{
 const view=picker(["a","b"]);
 view.tiles[0].props.onRemove();
 assert.deepEqual([...view.next()],["b"]);
});

test("the add tile goes away once the limit is reached",()=>{
 assert.equal(picker(["a","b","c"]).add.length,0);
});
