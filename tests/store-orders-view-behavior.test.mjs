import {loadStoreModule,loadStoreDependency} from "./helpers/load-store-module.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";

const require=createRequire(import.meta.url),ts=require("typescript");
const source=readFileSync(new URL("../src/screens/AccountOrders.tsx",import.meta.url),"utf8");
const element=(type,props,key)=>typeof type==="function"?type(props):({type,props,key});
const jsx={jsx:element,jsxs:element};
const all=tree=>!tree||typeof tree!=="object"?[]:[tree,...[tree.props?.children].flat(Infinity).flatMap(all)];
const label=node=>[node.props?.children].flat(Infinity).filter(value=>typeof value==="string").join("");
const order=(id,status="pending_review")=>({id,referenceCode:id,status,paymentStatus:"unconfirmed",source:"customer",placedAt:"2026-10-31T00:00:00Z",createdAt:"2026-10-31T00:00:00Z",totalVnd:100000,lines:[{id:"line-1",name:id,quantity:1,unitSize:"1.000",unitLabel:"kg",imageUrl:"https://example.com/produce.webp"}]});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const {AccountApiError}=loadStoreModule(new URL("../src/account/account-api.ts",import.meta.url));

function hookHarness(){
  let cursor=0,states=[],dependencies=[],effects=[],cleanups=[];
  const react={
    useState(initial){const index=cursor++;if(!(index in states))states[index]=typeof initial==="function"?initial():initial;return [states[index],value=>{states[index]=typeof value==="function"?value(states[index]):value}]},
    useRef(initial){const index=cursor++;if(!(index in states))states[index]={current:initial};return states[index]},
    useEffect(effect,next){const index=cursor++;const changed=!dependencies[index]||next.some((value,i)=>value!==dependencies[index][i]);if(changed){dependencies[index]=next;effects.push({index,effect})}},
  };
  return {react,render(component){cursor=0;return component()},flush(){const pending=effects;effects=[];for(const {index,effect} of pending){cleanups[index]?.();cleanups[index]=effect()}},dispose(){cleanups.forEach(cleanup=>cleanup?.())}};
}

function viewHarness({services={},locale="vi",props}={}){
  const hooks=hookHarness(),exports={};
  vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,console,AbortController,require:name=>{
    if(name==="react")return hooks.react;
    if(name==="react/jsx-runtime")return jsx;
    if(name==="@/components/store/StorePrimitives")return {StoreSection:"StoreSection"};
    if(name==="@/state/NFVContext")return {useNFV:()=>({ui:{locale}})};
    if(name==="@/store/store-order-service")return {currentLookupStoreOrder:async()=>{throw Error()},lookupStoreOrder:async()=>{throw Error()},...services};
    if(name==="@/screens/store/StoreOrderDetail")return {StoreOrderDetail:"StoreOrderDetail"};
    if(name==="@/components/UI")return {Button:"Button",DataState:"DataState",FormInput:"FormInput"};
    if(name==="@/account/account-api")return {AccountApiError};
    if(name==="@/components/PhoneInput")return {PhoneInput:"PhoneInput"};
    if(name==="@/lib/phone-number")return loadStoreModule(new URL("../src/lib/phone-number.ts",import.meta.url));
    if(name==="@/data/order-copy"||name==="@/lib/account-navigation")return loadStoreModule(new URL(`../src/${name.slice(2)}.ts`,import.meta.url));
    return loadStoreDependency(name)??{};
  }});
  let tree;
  const render=()=>tree=hooks.render(()=>exports.GuestOrderLookup(props));
  const settle=async()=>{hooks.flush();await tick();render()};
  const button=text=>all(tree).find(node=>(node.type==="button"||node.type==="Button")&&label(node)===text);
  return {render,settle,button,get tree(){return tree},dispose:hooks.dispose};
}

test("the lookup switches between the guest shell and standalone detail, with focus following explicit actions",async()=>{
  for(const [locale,returnLabel,submitLabel] of [["vi","Tra cứu đơn hàng khác","Tra cứu"],["en","Look up another order","Look up"]]){
    const calls=[],focus=[];
    const welcome=jsx.jsx("section",{children:[jsx.jsx("h1",{children:"Account"}),jsx.jsx("a",{href:"/api/auth/login",children:"Sign in"})]});
    const h=viewHarness({locale,props:{children:welcome},services:{
      currentLookupStoreOrder:async()=>{calls.push("restore");return null},
      lookupStoreOrder:async(reference,phone)=>{calls.push([reference,phone]);return order("SO-2")},
    }});
    const form=()=>all(h.tree).find(node=>node.type==="form");
    const input=id=>all(h.tree).find(node=>node.props?.id===id).props;
    const formNode={querySelector(selector){
      assert.equal(selector,"#guestOrderReference");
      return {focus:({preventScroll})=>focus.push(["reference",preventScroll]),scrollIntoView:({block})=>focus.push(["reference-scroll",block])};
    }};
    try{
      h.render();await h.settle();
      assert.ok(all(h.tree).includes(welcome));
      assert.ok(h.button(submitLabel).props.disabled);
      form().props.ref?.(formNode);
      assert.deepEqual(focus,[]);
      input("guestOrderReference").onChange({target:{value:" so-2 "}});
      input("guestOrderPhone").onChange({value:"0901234567",entry:"ready"});h.render();
      assert.equal(h.button(submitLabel).props.disabled,false);
      await form().props.onSubmit({preventDefault(){}});h.render();
      assert.equal(h.tree.type,"StoreOrderDetail");
      assert.equal(h.tree.props.back.label,returnLabel);
      assert.ok(all(h.tree).every(node=>node!==welcome&&node.type!=="form"));
      h.tree.props.headingRef({focus:({preventScroll})=>focus.push(["heading",preventScroll]),scrollIntoView:({block})=>focus.push(["heading-scroll",block])});
      h.tree.props.back.onClick({preventDefault(){}});h.render();
      assert.ok(all(h.tree).includes(welcome));
      assert.equal(input("guestOrderReference").value," SO-2 ");
      assert.equal(input("guestOrderPhone").state.value,"0901234567");
      form().props.ref(null);
      form().props.ref(formNode);
      assert.deepEqual(focus,[["heading",true],["heading-scroll","nearest"],["reference",true],["reference-scroll","nearest"]]);
      await h.settle();
      assert.deepEqual(calls,["restore",["SO-2","+84901234567"]]);
    }finally{h.dispose()}
  }
});

test("a restored lookup hands off its seed, and reopening the same order creates a new lookup entry",async()=>{
  const restored=order("SO-1","pending_review"),lookedUp={...restored,status:"delivered"};
  const calls=[];
  const welcome=jsx.jsx("h1",{children:"Account"});
  const h=viewHarness({props:{children:welcome},services:{
    currentLookupStoreOrder:async()=>{calls.push("restore");return restored},
    lookupStoreOrder:async()=>{calls.push("lookup");return lookedUp},
  }});
  const detail=()=>all(h.tree).find(node=>node.type==="StoreOrderDetail");
  const input=id=>all(h.tree).find(node=>node.props?.id===id).props;
  try{
    h.render();await h.settle();
    const first=detail();
    assert.equal(h.tree,first);
    assert.ok(!all(h.tree).includes(welcome));
    first.props.headingRef({focus(){assert.fail("restoration should not steal focus")}});
    assert.equal(first.props.access?.mode,"lookup");
    assert.equal(first.props.access.orderId,"SO-1");
    assert.equal(first.props.initialOrder,restored);
    first.props.onInitialOrderConsumed();h.render();
    assert.equal(detail().props.initialOrder,undefined);
    assert.equal(detail().props.access.entryId,first.props.access.entryId);

    first.props.back.onClick({preventDefault(){}});h.render();
    assert.ok(all(h.tree).includes(welcome));
    input("guestOrderReference").onChange({target:{value:"SO-1"}});
    input("guestOrderPhone").onChange({value:"0901234567",entry:"ready"});h.render();
    await all(h.tree).find(node=>node.type==="form").props.onSubmit({preventDefault(){}});h.render();
    const second=detail();
    assert.notEqual(second.props.access.entryId,first.props.access.entryId);
    assert.notEqual(second.key,first.key);
    first.props.onInitialOrderConsumed();first.props.onRetired();h.render();
    assert.equal(detail().props.initialOrder,lookedUp);
    second.props.onRetired(true);h.render();
    assert.equal(detail(),undefined);
    assert.ok(all(h.tree).includes(welcome));
    assert.match(label(all(h.tree).find(node=>node.props?.role==="alert")),/Phiên tra cứu đã hết hạn/);
    const form=all(h.tree).find(node=>node.type==="form");
    let focused=false;
    const body={};
    form.props.ref({ownerDocument:{body,activeElement:body},closest:()=>null,querySelector:()=>({focus:()=>{focused=true},scrollIntoView(){}})});
    assert.equal(focused,true);
    await h.settle();
    assert.deepEqual(calls,["restore","lookup"]);
  }finally{h.dispose()}
});

test("passive lookup retirement hands off focus only from the replaced Detail",async(t)=>{
  for(const [name,ownedFocus,externalFocus,inert] of [
    ["Detail owned focus",true,false,false],
    ["focus was outside Detail",false,true,false],
    ["focus moved outside before the form mounted",true,true,false],
    ["an overlay made the form inert before it mounted",true,false,true],
  ])await t.test(name,async()=>{
    const calls=[],focus=[];
    const welcome=jsx.jsx("a",{href:"/api/auth/login",children:"Sign in"});
    const h=viewHarness({props:{children:welcome},services:{
      currentLookupStoreOrder:async()=>{calls.push("restore");return null},
      lookupStoreOrder:async(reference,phone)=>{calls.push([reference,phone]);return order("SO-2")},
    }});
    const form=()=>all(h.tree).find(node=>node.type==="form");
    const input=id=>all(h.tree).find(node=>node.props?.id===id).props;
    try{
      h.render();await h.settle();
      input("guestOrderReference").onChange({target:{value:"SO-2"}});
      input("guestOrderPhone").onChange({value:"0901234567",entry:"ready"});h.render();
      await form().props.onSubmit({preventDefault(){}});h.render();
      h.tree.props.headingRef({focus(){},scrollIntoView(){}});
      h.tree.props.onRetired(ownedFocus);h.render();
      await h.settle();

      assert.ok(all(h.tree).includes(welcome));
      assert.ok(!all(h.tree).some(node=>node.type==="StoreOrderDetail"));
      assert.match(label(all(h.tree).find(node=>node.props?.role==="alert")),/Phiên tra cứu đã hết hạn/);
      assert.equal(input("guestOrderReference").value,"SO-2");
      assert.equal(input("guestOrderPhone").state.value,"0901234567");
      assert.deepEqual(calls,["restore",["SO-2","+84901234567"]]);

      const body={},document={body,activeElement:externalFocus?{}:body};
      const node={ownerDocument:document,closest:selector=>selector==="[inert]"&&inert?{}:null,querySelector:()=>({
        focus:()=>focus.push("reference"),scrollIntoView:()=>focus.push("reveal"),
      })};
      form().props.ref(node);
      assert.deepEqual(focus,ownedFocus&&!externalFocus&&!inert?["reference","reveal"]:[]);
      node.closest=()=>null;
      document.activeElement=body;
      form().props.ref(null);form().props.ref(node);
      assert.deepEqual(focus,ownedFocus&&!externalFocus&&!inert?["reference","reveal"]:[]);
    }finally{h.dispose()}
  });
});

test("cookie restoration hands off focus only when the departing guest entry owns it",async()=>{
  for(const entryOwnsFocus of [true,false]){
    const focus=[];
    let restore;
    const h=viewHarness({services:{
      currentLookupStoreOrder:()=>new Promise(resolve=>{restore=resolve}),
    }});
    try{
      h.render();
      const entry=all(h.tree).find(node=>node.props?.className==="container guest-account");
      const activeElement={};
      entry.props.ref.current={ownerDocument:{activeElement},contains:node=>node===activeElement&&entryOwnsFocus};
      const settling=h.settle();
      restore(order("SO-1"));await settling;
      h.tree.props.headingRef({focus:()=>focus.push("heading"),scrollIntoView:()=>focus.push("reveal")});
      assert.deepEqual(focus,entryOwnsFocus?["heading","reveal"]:[]);
    }finally{h.dispose()}
  }
});

test("invalid lookup inputs cannot send a request",async()=>{
  let calls=0;
  const h=viewHarness({services:{
    currentLookupStoreOrder:async()=>null,
    lookupStoreOrder:async()=>{calls++;return order("SO-2")},
  }});
  const input=id=>all(h.tree).find(node=>node.props?.id===id).props;
  try{
    h.render();await h.settle();
    for(const [reference,phone] of [["  ","0901234567"],["SO-2","012"]]){
      input("guestOrderReference").onChange({target:{value:reference}});
      input("guestOrderPhone").onChange({value:phone,entry:"ready"});h.render();
      assert.ok(h.button("Tra cứu").props.disabled);
      await all(h.tree).find(node=>node.type==="form").props.onSubmit({preventDefault(){}});
    }
    assert.equal(calls,0);
  }finally{h.dispose()}
});

test("lookup failures leave the form and the appropriate feedback visible",async()=>{
  for(const [error,message] of [
    [new AccountApiError("not_found",404),"Không tìm thấy đơn hàng với thông tin này."],
    [new AccountApiError("rate_limited",429),"Bạn đã thử quá nhiều lần. Vui lòng chờ rồi thử lại."],
    [new AccountApiError("network_error",0),"Không thể tải đơn hàng"],
  ]){
    const h=viewHarness({services:{
      currentLookupStoreOrder:async()=>null,
      lookupStoreOrder:async()=>{throw error},
    }});
    const input=id=>all(h.tree).find(node=>node.props?.id===id).props;
    const form=()=>all(h.tree).find(node=>node.type==="form");
    try{
      h.render();await h.settle();
      input("guestOrderReference").onChange({target:{value:"SO-2"}});
      input("guestOrderPhone").onChange({value:"0901234567",entry:"ready"});h.render();
      const submitting=form().props.onSubmit({preventDefault(){}});h.render();
      assert.ok(h.button("Tra cứu").props.loading);
      await submitting;h.render();
      assert.ok(form());
      assert.equal(h.button("Tra cứu").props.disabled,false);
      assert.equal(label(all(h.tree).find(node=>node.props?.role==="alert")),message);
    }finally{h.dispose()}
  }
});

test("manual lookup aborts a pending restoration and keeps the accepted result if it resolves anyway",async()=>{
  const lookedUp=order("SO-2"),restored=order("SO-1");
  let signal,finishRestore;
  const h=viewHarness({services:{
    currentLookupStoreOrder:pendingSignal=>{signal=pendingSignal;return new Promise(resolve=>{finishRestore=resolve})},
    lookupStoreOrder:async()=>lookedUp,
  }});
  const input=id=>all(h.tree).find(node=>node.props?.id===id).props;
  try{
    h.render();await h.settle();
    assert.equal(signal?.aborted,false);
    input("guestOrderReference").onChange({target:{value:"SO-2"}});
    input("guestOrderPhone").onChange({value:"0901234567",entry:"ready"});h.render();
    await all(h.tree).find(node=>node.type==="form").props.onSubmit({preventDefault(){}});
    assert.equal(signal.aborted,true);
    finishRestore(restored);await h.settle();
    const detail=all(h.tree).find(node=>node.type==="StoreOrderDetail");
    assert.equal(detail.props.initialOrder,lookedUp);
  }finally{h.dispose()}
});

test("a manual submission clears a restoration accepted before the form was replaced",async()=>{
  let finishRestore,finishLookup;
  const h=viewHarness({services:{
    currentLookupStoreOrder:()=>new Promise(resolve=>{finishRestore=resolve}),
    lookupStoreOrder:()=>new Promise(resolve=>{finishLookup=resolve}),
  }});
  const input=id=>all(h.tree).find(node=>node.props?.id===id).props;
  try{
    h.render();await h.settle();
    input("guestOrderReference").onChange({target:{value:"SO-2"}});
    input("guestOrderPhone").onChange({value:"0901234567",entry:"ready"});h.render();
    finishRestore(order("SO-1"));await tick();
    const submitting=all(h.tree).find(node=>node.type==="form").props.onSubmit({preventDefault(){}});
    h.render();
    assert.ok(all(h.tree).find(node=>node.type==="form"));
    finishLookup(order("SO-2"));await submitting;h.render();
    assert.equal(all(h.tree).find(node=>node.type==="StoreOrderDetail").props.access.orderId,"SO-2");
  }finally{h.dispose()}
});
