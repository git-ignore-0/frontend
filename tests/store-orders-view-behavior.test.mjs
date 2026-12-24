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
const statuses=["pending_review","preparing","pending_delivery","shipping","delivered","completed","cancelled"];
const all=tree=>!tree||typeof tree!=="object"?[]:[tree,...[tree.props?.children].flat(Infinity).flatMap(all)];
const label=node=>[node.props?.children].flat(Infinity).filter(value=>typeof value==="string").join("");
const order=(id,status="pending_review")=>({id,referenceCode:id,status,paymentStatus:"unconfirmed",source:"customer",placedAt:"2026-10-31T00:00:00Z",createdAt:"2026-10-31T00:00:00Z",totalVnd:100000,lines:[{id:"line-1",name:id,quantity:1,unitSize:"1.000",unitLabel:"kg",imageUrl:"https://example.com/produce.webp"}]});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const {AccountApiError,isPublicAccessDenied}=loadStoreModule(new URL("../src/account/account-api.ts",import.meta.url));

function hookHarness(){
  let cursor=0,states=[],dependencies=[],effects=[],cleanups=[];
  const react={
    useState(initial){const index=cursor++;if(!(index in states))states[index]=typeof initial==="function"?initial():initial;return [states[index],value=>{states[index]=typeof value==="function"?value(states[index]):value}]},
    useRef(initial){const index=cursor++;if(!(index in states))states[index]={current:initial};return states[index]},
    useEffect(effect,next){const index=cursor++;const changed=!dependencies[index]||next.some((value,i)=>value!==dependencies[index][i]);if(changed){dependencies[index]=next;effects.push({index,effect})}},
  };
  return {react,render(component){cursor=0;return component()},flush(){const pending=effects;effects=[];for(const {index,effect} of pending){cleanups[index]?.();cleanups[index]=effect()}},dispose(){cleanups.forEach(cleanup=>cleanup?.())}};
}

function viewHarness(getStoreOrders,storage,{screen="OrdersView",services={},locale="vi",props}={}){
  const hooks=hookHarness(),exports={};
  vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,console,Date,AbortController,...(storage?{window:{sessionStorage:storage,addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false})},document:{visibilityState:"visible"}}:{}),require:name=>{
    if(name==="@/store/store-delivery"){const exp={};vm.runInNewContext(ts.transpileModule(readFileSync("src/store/store-delivery.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:exp,Intl,Date});return exp;}
    if(name==="@/lib/date-format"){const exp={};vm.runInNewContext(ts.transpileModule(readFileSync("src/lib/date-format.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:exp,Intl,Date});return exp;}
    if(name==="@/store/store-order-presentation")return loadStoreModule(new URL("../src/store/store-order-presentation.ts",import.meta.url));
    if(name==="@/store/use-buy-again")return {useBuyAgain:()=>({start(){},busy:null,error:""})};
    if(name==="@/account/orders-view-state"){
      const view={};vm.runInNewContext(ts.transpileModule(readFileSync(new URL("../src/account/orders-view-state.ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:view,window:storage?{sessionStorage:storage}:undefined});return view;
    }
    if(name==="react")return hooks.react;
    if(name==="react/jsx-runtime")return jsx;
    if(name==="@/store/use-store-session")return {useStoreSession:()=>task=>task()};
    if(name==="@/auth/AuthProvider")return {useAuth:()=>({status:"authenticated",session:{subject:"test-user"}})};
    if(name==="@/components/account/ListPaginationFooter"){
      const footer={};vm.runInNewContext(ts.transpileModule(readFileSync(new URL("../src/components/account/ListPaginationFooter.tsx",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports:footer,require:id=>id==="react/jsx-runtime"?jsx:{Button:"Button"}});return footer;
    }
    if(name==="@/components/store/StorePrimitives")return {StoreSection:"StoreSection"};
    if(name==="@/state/NFVContext")return {useNFV:()=>({ui:{locale},navigate(){}})};
    if(name==="@/store/store-order-service")return {getStoreOrders,currentLookupStoreOrder:async()=>{throw Error()},lookupStoreOrder:async()=>{throw Error()},...services};
    if(name==="@/screens/store/StoreOrderDetail")return {StoreOrderDetail:"StoreOrderDetail",STORE_STATUS:Object.fromEntries(statuses.map(value=>[value,{vi:value,en:value}])),PAYMENT_STATUS:{unconfirmed:{vi:"Chưa xác nhận",en:"Unconfirmed"}}};
    if(name==="@/components/UI")return {Button:"Button",DataState:"DataState",FormInput:"FormInput",Status:"Status",Photo:"Photo",Tabs:({items,value,onChange})=>jsx.jsxs("div",{children:items.map(item=>jsx.jsx("button",{children:item.label,onClick:()=>onChange(item.value),"aria-pressed":value===item.value}))})};
    if(name==="@/store/store-format")return {formatUnitSize:value=>String(Number(value))};
    if(name==="@/lib/format")return {money:value=>String(value)};
    if(name==="@/account/account-api")return {AccountApiError,isPublicAccessDenied};
    if(name==="@/components/PhoneInput")return {PhoneInput:"PhoneInput"};
    if(name==="@/lib/phone-number")return loadStoreModule(new URL("../src/lib/phone-number.ts",import.meta.url));
    return loadStoreDependency(name)??{};
  }});
  let tree;
  const render=()=>tree=hooks.render(()=>exports[screen](props));
  const settle=async()=>{hooks.flush();await tick();render()};
  const button=text=>all(tree).find(node=>(node.type==="button"||node.type==="Button")&&label(node)===text);
  const dataState=()=>all(tree).find(node=>node.type==="DataState");
  return {render,settle,button,dataState,get tree(){return tree},dispose:hooks.dispose};
}

test("the lookup switches between the guest shell and standalone detail, with focus following explicit actions",async()=>{
  for(const [locale,returnLabel,submitLabel] of [["vi","Tra cứu đơn hàng khác","Tra cứu"],["en","Look up another order","Look up"]]){
    const calls=[],focus=[];
    const welcome=jsx.jsx("section",{children:[jsx.jsx("h1",{children:"Account"}),jsx.jsx("a",{href:"/api/auth/login",children:"Sign in"})]});
    const h=viewHarness(undefined,undefined,{screen:"GuestOrderLookup",locale,props:{children:welcome},services:{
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
      assert.equal(h.tree.props.returnTo.label,returnLabel);
      assert.ok(all(h.tree).every(node=>node!==welcome&&node.type!=="form"));
      h.tree.props.headingRef({focus:({preventScroll})=>focus.push(["heading",preventScroll]),scrollIntoView:({block})=>focus.push(["heading-scroll",block])});
      h.tree.props.returnTo.onClick();h.render();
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
  const h=viewHarness(undefined,undefined,{screen:"GuestOrderLookup",props:{children:welcome},services:{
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

    first.props.returnTo.onClick();h.render();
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
    const h=viewHarness(undefined,undefined,{screen:"GuestOrderLookup",props:{children:welcome},services:{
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
    const h=viewHarness(undefined,undefined,{screen:"GuestOrderLookup",services:{
      currentLookupStoreOrder:()=>new Promise(resolve=>{restore=resolve}),
    }});
    try{
      const entry=h.render();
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
  const h=viewHarness(undefined,undefined,{screen:"GuestOrderLookup",services:{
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
    const h=viewHarness(undefined,undefined,{screen:"GuestOrderLookup",services:{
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
  const h=viewHarness(undefined,undefined,{screen:"GuestOrderLookup",services:{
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
  const h=viewHarness(undefined,undefined,{screen:"GuestOrderLookup",services:{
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

test("clicking All again on page one preserves ready data and does not start a phantom request",async()=>{
  const calls=[],h=viewHarness(async input=>{calls.push(input);return {items:[],meta:{total:0}}});
  h.render();await h.settle();
  assert.equal(h.dataState().props.title,"Chưa có đơn hàng");
  h.button("Tất cả").props.onClick();
  h.render();h.hooks?.flush?.();await tick();h.render();
  assert.equal(h.dataState().props.title,"Chưa có đơn hàng");
  assert.equal(calls.length,1);
  h.dispose();
});

test("account order cards show the placed date, an admin marker and the delivery date",async()=>{
  const admin={...order("admin-order","delivered"),source:"admin",deliveryDate:"2026-10-04"};
  const regular={...order("regular","delivered"),deliveryDate:"2026-10-04"};
  const h=viewHarness(async()=>({items:[admin,regular],meta:{total:2}}));
  h.render();await h.settle();
  const cards=all(h.tree).filter(node=>node.type==="article");
  const dates=card=>all(card).filter(node=>node.props?.className==="store-order-date").map(label);
  assert.deepEqual(dates(cards[0]),["Đặt ngày  · Admin tạo","Ngày giao hàng: 04/10/2026"]);
  assert.deepEqual(dates(cards[1]),["Đặt ngày ","Ngày giao hàng: 04/10/2026"]);
  assert.equal(all(cards[0]).find(node=>node.type==="time").props.dateTime,admin.placedAt);
  h.dispose();
});

test("clicking the selected status again preserves the ready list without another request",async()=>{
  const calls=[],h=viewHarness(async input=>{calls.push({...input});return {items:[order(`page-${input.page}`,input.status)],meta:{total:60}}});
  h.render();await h.settle();
  h.button('Chờ xác nhận').props.onClick();h.render();await h.settle();
  const afterSelect=calls.length;
  h.button('Chờ xác nhận').props.onClick();h.render();await tick();h.render();
  assert.equal(calls.length,afterSelect);
  assert.equal(h.dataState(),undefined);
  assert.ok(all(h.tree).some(n=>n.props?.className==="store-order-id"&&label(n)==="page-1"));
  h.dispose();
});

test("changing status from page two resets the server query to page one",async()=>{
  const calls=[],h=viewHarness(async input=>{calls.push({...input});return {items:[order(`page-${input.page}`,input.status)],meta:{total:60}}});
  h.render();await h.settle();
  h.button('Chờ xác nhận').props.onClick();h.render();await h.settle();
  h.button("Xem thêm 20 mục").props.onClick();h.render();await h.settle();
  assert.deepEqual(calls.at(-1),{page:2,status:"pending_review"});
  h.button("Đã sẵn sàng").props.onClick();h.render();await h.settle();
  assert.deepEqual(calls.at(-1),{page:1,status:"pending_delivery"});
  h.dispose();
});

test("failed order request exposes a retry that performs a new request",async()=>{
  let calls=0;
  const h=viewHarness(async()=>{calls++;if(calls===1)throw Error("offline");return {items:[],meta:{total:0}}});
  h.render();await h.settle();
  assert.equal(h.dataState().props.title,"Không thể tải đơn hàng");
  h.dataState().props.action.onClick();h.render();await tick();h.render();
  assert.equal(calls,2);
  assert.equal(h.dataState().props.title,"Chưa có đơn hàng");
  h.dispose();
});

test("an older page response cannot overwrite the newer filter response",async()=>{
  const pending=[];
  const h=viewHarness(input=>new Promise(resolve=>pending.push({input:{...input},resolve})));
  h.render();const initialSettling=h.settle();
  pending.shift().resolve({items:[order("initial")],meta:{total:60}});await initialSettling;
  h.button("Xem thêm 20 mục").props.onClick();h.render();const oldSettling=h.settle();
  const old=pending.shift();
  h.button('Chờ xác nhận').props.onClick();h.render();const freshSettling=h.settle();
  const fresh=pending.shift();
  fresh.resolve({items:[order("fresh","pending_review")],meta:{total:1}});await freshSettling;
  old.resolve({items:[order("stale")],meta:{total:60}});await oldSettling;h.render();
  assert.ok(all(h.tree).some(n=>n.props?.className==="store-order-id"&&label(n)==="fresh"));
  assert.ok(!all(h.tree).some(n=>n.props?.className==="store-order-id"&&label(n)==="stale"));
  h.dispose();
});


test("order cards preview the first two products and count remaining lines regardless of quantity",async()=>{
 for(const [locale,count,label] of [["vi",2,undefined],["vi",3,"+1 sản phẩm khác"],["vi",10,"+8 sản phẩm khác"],["en",3,"+1 more product"],["en",10,"+8 more products"]]){
  const item=order("SO-1");
  item.lines=Array.from({length:count},(_,i)=>({...item.lines[0],id:String(i),name:`Product ${i+1}`,quantity:4}));
  const h=viewHarness(async()=>({items:[item],meta:{total:1}}),undefined,{locale});
  try{
   h.render();await h.settle();
   const card=all(h.tree).find(n=>n.type==="article");
   assert.deepEqual(all(card).filter(n=>n.type==="Photo").map(n=>n.props.alt),["Product 1","Product 2"]);
   assert.equal(all(card).find(n=>n.props.className==="store-order-more")?.props.children,label);
  }finally{h.dispose()}
 }
});

test("order cards leave out lines removed while preparing",async()=>{
 const item=order("SO-1");
 item.lines=[{...item.lines[0],id:"0",name:"Removed",quantity:0},...[1,2,3].map(i=>({...item.lines[0],id:String(i),name:`Product ${i}`}))];
 const h=viewHarness(async()=>({items:[item],meta:{total:1}}));
 try{
  h.render();await h.settle();
  const card=all(h.tree).find(n=>n.type==="article");
  assert.deepEqual(all(card).filter(n=>n.type==="Photo").map(n=>n.props.alt),["Product 1","Product 2"]);
  assert.equal(all(card).find(n=>n.props.className==="store-order-more")?.props.children,"+1 sản phẩm khác");
 }finally{h.dispose()}
});

test("order cards link to detail with identity, product preview and payment, without action buttons",async()=>{
 const h=viewHarness(async()=>({items:[order("SO-1","pending_review")],meta:{total:1}}));
 h.render();await h.settle();
 const card=all(h.tree).find(n=>n.type==="article");
 const link=all(card).find(n=>n.type==="a");
 assert.equal(link.props.href,"/store/orders/SO-1/vi");
 const sections=link.props.children;
 assert.deepEqual(Array.from(sections,n=>n.props.className),["store-order-top","store-order-body","store-order-footer"]);
 assert.equal(all(card).find(n=>n.type==="Photo").props.src,"https://example.com/produce.webp");
 assert.ok(all(card).some(n=>n.type==="span"&&[n.props.children].flat().join("")==="1 × 1 kg"));
 assert.equal(all(card).filter(n=>n.type==="Button").length,0);
 assert.equal(link.props["aria-label"],"Xem chi tiết SO-1");
 h.dispose();
});


test("load more appends orders, keeps the list visible and retries the failed page",async()=>{
 const calls=[];let fail=true;
 const h=viewHarness(async input=>{calls.push(input.page);if(input.page===2&&fail)throw Error("offline");return {items:[order(`page-${input.page}`)],meta:{total:60}}});
 h.render();await h.settle();
 h.button("Xem thêm 20 mục").props.onClick();h.render();await h.settle();
 assert.ok(all(h.tree).some(n=>n.type==="article"));
 assert.ok(h.button("Thử lại"));
 fail=false;h.button("Thử lại").props.onClick();h.render();await h.settle();
 assert.deepEqual(calls,[1,2,2]);
 assert.equal(all(h.tree).filter(n=>n.type==="article").length,2);
 h.dispose();
});

test("complete All data filters immediately without requests or a loading state",async()=>{
 const calls=[],h=viewHarness(async input=>{calls.push({...input});return {items:[order("pending","pending_review"),order("done","delivered")],meta:{total:2}}});
 h.render();await h.settle();
 h.button('Chờ xác nhận').props.onClick();h.render();
 assert.equal(h.dataState(),undefined);
 assert.deepEqual(all(h.tree).filter(n=>n.props?.className==="store-order-id").map(label),["pending"]);
 await h.settle();assert.equal(calls.length,1);
 h.button("Đã hủy").props.onClick();h.render();await h.settle();
 assert.equal(h.dataState().props.title,"Chưa có đơn hàng");assert.equal(calls.length,1);
 h.button("Tất cả").props.onClick();h.render();await h.settle();
 assert.equal(all(h.tree).filter(n=>n.type==="article").length,2);assert.equal(calls.length,1);
 h.dispose();
});

test("partial All data fetches a new filter once and reuses both cached lists",async()=>{
 const calls=[],h=viewHarness(async input=>{calls.push({...input});return {items:[order(input.status??"all",input.status??"delivered")],meta:{total:60}}});
 h.render();await h.settle();
 h.button('Chờ xác nhận').props.onClick();h.render();await h.settle();
 assert.equal(calls.length,2);
 h.button("Tất cả").props.onClick();h.render();assert.equal(h.dataState(),undefined);await h.settle();
 h.button('Chờ xác nhận').props.onClick();h.render();assert.equal(h.dataState(),undefined);await h.settle();
 assert.equal(calls.length,2);
 h.dispose();
});

test('returning from detail restores the selected filter and reloads every previously loaded page',async()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 const calls=[],get=async input=>{calls.push({...input});return {items:[order(`page-${input.page}`,input.status??'pending_review')],meta:{total:60}}};
 let h=viewHarness(get,storage);h.render();await h.settle();h.button('Chờ xác nhận').props.onClick();h.render();await h.settle();
 h.button('Xem thêm 20 mục').props.onClick();h.render();await h.settle();await h.settle();h.dispose();calls.length=0;
 h=viewHarness(get,storage);h.render();for(let i=0;i<5;i++)await h.settle();
 assert.deepEqual(calls,[{page:1,status:'pending_review'},{page:2,status:'pending_review'}]);
 assert.deepEqual(all(h.tree).filter(n=>n.props?.className==='store-order-id').map(label),['page-1','page-2']);h.dispose();
});

test('completed is a server filter and each card shows one status badge',async()=>{
 const calls=[],h=viewHarness(async input=>{calls.push(input);return {items:[order('done','completed'),order('paid','delivered'),order('stopped','cancelled')],meta:{page:1,pageSize:20,total:40}}});
 h.render();await h.settle();
 assert.deepEqual(all(h.tree).filter(n=>n.type==='Status').map(n=>[n.props.label,n.props.status]),[['Đã giao và thanh toán xong','confirmed'],['Đã giao, chờ xác nhận thanh toán','confirmed'],['Đơn đã hủy','cancelled']]);
 h.button('Hoàn thành').props.onClick();h.render();await h.settle();assert.deepEqual({...calls.at(-1)},{page:1,status:'completed'});h.dispose();
});
