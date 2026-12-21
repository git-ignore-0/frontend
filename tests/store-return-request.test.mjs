import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";

const require=createRequire(import.meta.url),ts=require("typescript");
const code=ts.transpileModule(readFileSync(new URL("../src/components/store/StoreReturnRequest.tsx",import.meta.url),"utf8"),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},
}).outputText;

class AccountApiError extends Error{constructor(code){super(code);this.code=code}}
const Button=()=>null,FormTextarea=()=>null,StorePhotoPicker=()=>null;

/** The open, filled form, with state that survives between renders. */
function form(failure){
 const state=[true,"Rau dập",["photo"]],refs=[],exports={},changes=[],sent=[];let hook=0,ref=0;
 const react={
  useState:initial=>{const i=hook++;if(!(i in state))state[i]=initial;return [state[i],value=>{state[i]=value}]},
  useRef:initial=>refs[ref++]??={current:initial},
 };
 const imports={
  react,"react/jsx-runtime":require("react/jsx-runtime"),
  "@/account/account-api":{AccountApiError},
  "@/components/UI":{Button,FormTextarea},
  "@/components/store/StorePhotoPicker":{StorePhotoPicker},
  "@/store/store-order-service":{requestStoreReturn:async(id,input)=>{sent.push(input);if(failure)throw failure}},
  "@/lib/shrink-photo":{shrinkPhoto:async file=>`small ${file}`},
  "@/store/use-store-session":{useStoreSession:()=>task=>task()},
 };
 vm.runInNewContext(code,{exports,crypto,require:name=>imports[name]});
 const render=()=>{hook=0;ref=0;return exports.StoreReturnRequest({locale:"vi",orderId:"o",isCurrent:()=>true,onChanged:()=>changes.push(1)})};
 return {render,changes,sent,submit:async()=>{render().props.onSubmit({preventDefault(){}});await new Promise(resolve=>setImmediate(resolve))}};
}
const find=(node,match)=>Array.isArray(node)?node.map(child=>find(child,match)).find(Boolean):!node||typeof node!=="object"?null:match(node)?node:find(node.props?.children,match);
const alertText=view=>find(view.render(),node=>node.props?.role==="alert")?.props.children;

test("a closed return window stays explained instead of reloading the order",async()=>{
 const view=form(new AccountApiError("store_return_window_closed"));
 await view.submit();
 assert.equal(alertText(view),"Đã quá 48 giờ kể từ khi giao hàng.");
 assert.equal(view.changes.length,0);
});

test("a changed order is read again",async()=>{
 const view=form(new AccountApiError("store_return_exists"));
 await view.submit();
 assert.equal(view.changes.length,1);
});

test("photos are chosen in the store photo picker, up to three",()=>{
 assert.equal(find(form().render(),node=>node.type===StorePhotoPicker)?.props.max,3);
});

test("an upload that is too large is explained as a picture problem",async()=>{
 const view=form(new AccountApiError("payload_too_large"));
 await view.submit();
 assert.match(alertText(view),/8 MB/);
});

test("photos are made smaller before they are sent",async()=>{
 const view=form();
 await view.submit();
 assert.deepEqual([...view.sent[0].images],["small photo"]);
});
