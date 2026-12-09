import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";

const require=createRequire(import.meta.url);
const ts=require("typescript");
const React=require("react");
const jsxRuntime=require("react/jsx-runtime");
const {renderToStaticMarkup}=require("react-dom/server");

function load(path,require=()=>({}),globals={}){
  const exports={};
  const source=readFileSync(new URL(`../src/${path}`,import.meta.url),"utf8");
  const {outputText}=ts.transpileModule(source,{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,
  }});
  vm.runInNewContext(outputText,{exports,require,URLSearchParams,...globals});
  return exports;
}

const qr={acqId:"970436",accountNo:"001234",accountName:"Nông & Việt",amount:150000,addInfo:" SO & 12 + "};
const snapshot=(candidate=qr)=>({
  bankBin:candidate.acqId,bankName:"Vietcombank",accountNumber:candidate.accountNo,
  accountName:candidate.accountName,transferContent:candidate.addInfo,amount:candidate.amount,qr:candidate,
});

test("VietQR encodes the authoritative transfer fields without coercing or trimming them",()=>{
  const {matchesBankTransferQr,vietQrImageUrl}=load("lib/payment-presentation.ts");
  assert.equal(matchesBankTransferQr(qr,snapshot()),true);
  const url=new URL(vietQrImageUrl(snapshot()));
  assert.equal(url.origin,"https://img.vietqr.io");
  assert.equal(url.pathname,"/image/970436-001234-qr_only.png");
  assert.deepEqual(Object.fromEntries(url.searchParams),{
    amount:"150000",addInfo:" SO & 12 + ",accountName:"Nông & Việt",
  });
  const csa={...qr,amount:"90071992547409931234"};
  assert.equal(new URL(vietQrImageUrl(snapshot(csa))).searchParams.get("amount"),csa.amount);
  for(const amount of ["150000","000150000"]){
    const payment={...qr,amount};
    assert.equal(matchesBankTransferQr(payment,snapshot(payment)),true);
    assert.equal(new URL(vietQrImageUrl(snapshot(payment))).searchParams.get("amount"),amount);
  }
  assert.equal(matchesBankTransferQr(csa,{...snapshot(csa),amount:150000}),false);
});

test("VietQR rejects invalid syntax and a mismatched snapshot",()=>{
  const {matchesBankTransferQr,vietQrImageUrl}=load("lib/payment-presentation.ts");
  for(const update of [
    {acqId:"970436\n"},{accountNo:"../wrong"},{accountNo:"12\n"},{accountName:" "},{addInfo:""},
    {amount:NaN},{amount:Infinity},{amount:9007199254740992},{amount:0},{amount:-1},
    {amount:"0"},{amount:"0000"},{amount:"12.50"},{amount:"3e5"},{amount:"150000\n"},
  ]){
    const malformed={...qr,...update};
    assert.equal(matchesBankTransferQr(malformed,snapshot(malformed)),false);
    assert.equal(vietQrImageUrl(snapshot(malformed)),"");
  }
  for(const update of [{bankBin:"970422"},{accountNumber:"001235"},{accountName:"NFV"},{amount:1},{transferContent:"other"}]){
    assert.equal(matchesBankTransferQr(qr,{...snapshot(),...update}),false);
  }
  assert.equal(vietQrImageUrl({...snapshot(),qr:null}),"");
});

const presentation=load("lib/payment-presentation.ts");

function loadPanel(react=React,copyToClipboard=async()=>true){
  return load("components/BankTransferPanel.tsx",name=>{
    if(name==="react")return react;
    if(name==="react/jsx-runtime")return jsxRuntime;
    if(name==="@/state/NFVContext")return {useNFV:()=>({copyToClipboard})};
    if(name==="@/components/UI")return {Icon:()=>null};
    if(name==="@/lib/payment-presentation")return presentation;
    throw Error(`Unexpected dependency: ${name}`);
  }).BankTransferPanel;
}

const panelProps={
  payment:snapshot(),
  formatAmount:amount=>`${amount.toLocaleString("vi-VN")}đ`,
  labels:{
    bank:"Bank",account:"Number",name:"Owner",content:"Transfer reference",amount:"Amount",
    copyAccount:"Copy account number",copyContent:"Copy transfer reference",copied:"Copied",
    qrAlt:"Payment QR",qrFailed:"Scan unavailable. Use the bank details.",
  },
};
const BankTransferPanel=loadPanel();
const renderPanel=props=>renderToStaticMarkup(React.createElement(BankTransferPanel,{...panelProps,...props}));
const treeNodes=tree=>Array.isArray(tree)?tree.flatMap(treeNodes):
  !React.isValidElement(tree)?[]:[tree,...treeNodes(tree.props.children)];
const find=(tree,match)=>treeNodes(tree).find(match);
const child=(props,name,panel=BankTransferPanel)=>find(panel(props),node=>node.type.name===name);
const image=tree=>find(tree,node=>node.type==="img"&&node.props.alt==="Payment QR");
const button=(tree,label)=>find(tree,node=>node.type==="button"&&node.props["aria-label"]===label);
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test("a Store panel leaves the amount to the order total shown above it, other panels keep it",()=>{
  assert.match(renderPanel(),/csa-payment-primary/);
  assert.doesNotMatch(renderPanel({appearance:"store"}),/csa-payment-primary/);
  assert.match(renderPanel({appearance:"store"}),/csa-transfer-row/);
});

test("a matching snapshot renders a square lazy QR and the same manual details",()=>{
  const html=renderPanel();
  assert.match(html,/aria-busy="true"/);
  assert.match(html,/<img[^>]*img\.vietqr\.io[^>]*width="220"[^>]*height="220"[^>]*loading="lazy"[^>]*referrerPolicy="no-referrer"/);
  assert.match(html,/Vietcombank.*001234.*Nông &amp; Việt.* SO &amp; 12 \+ /);
  assert.match(html,/150\.000đ/);

  const amount="90071992547409931234";
  const large=renderPanel({payment:snapshot({...qr,amount}),formatAmount:value=>`Amount due ${value}`});
  assert.match(large,new RegExp(`amount=${amount}`));
  assert.match(large,new RegExp(`Amount due ${amount}`));
});

test("missing or invalid QR displays manual instructions and disables empty copy fields",()=>{
  for(const candidate of [null,{...qr,accountNo:"invalid"}]){
    const html=renderPanel({payment:{...snapshot(),qr:candidate,transferContent:" "}});
    assert.doesNotMatch(html,/img\.vietqr\.io/);
    assert.match(html,/role="status".*Scan unavailable/);
    assert.match(html,/>001234</);
    assert.match(html,/<button[^>]*aria-label="Copy transfer reference"[^>]*disabled=""/);
  }
});

for(const [field,value] of [["amount",1],["accountNo","001235"],["addInfo","SO-2"]]){
  test(`a QR with a mismatched ${field} leaves only the authoritative manual details`,()=>{
    const html=renderPanel({payment:{...snapshot(),qr:{...qr,[field]:value}}});
    assert.doesNotMatch(html,/img\.vietqr\.io/);
    assert.match(html,/role="status".*Scan unavailable/);
    assert.match(html,/150\.000đ.*001234.* SO &amp; 12 \+ /);
  });
}

// Exercise the image handlers with one state slot per explicitly chosen child.
// Keys are assertions on the actual JSX elements. No reconciliation runs here.
function qrHandlers(props){
  let status="loading";
  const panel=loadPanel({
    useState:()=>[status,update=>{status=update(status);}],
    useCallback:callback=>callback,
  });
  const element=child(props,"PaymentQrImage",panel);
  return ()=>element.type(element.props);
}

test("QR handlers account for cached images and settle only once",()=>{
  for(const [naturalWidth,ready] of [[220,true],[0,false]]){
    const render=qrHandlers(panelProps);
    const {ref,onLoad,onError}=image(render()).props;
    ref({complete:false,naturalWidth:0});
    assert.equal(render().props["aria-busy"],true);
    ref({complete:true,naturalWidth});
    if(ready){
      onError();
      assert.equal(render().props["aria-busy"],false);
    }else{
      onLoad();
      assert.equal(render().props.message,panelProps.labels.qrFailed);
    }
  }
});

test("QR state is keyed by URL and late handlers belong to the previous image",()=>{
  const previous=child(panelProps,"PaymentQrImage");
  assert.equal(child({...panelProps,busy:true},"PaymentQrImage").key,previous.key);
  const next={...panelProps,payment:snapshot({...qr,addInfo:"SO-2"})};
  assert.notEqual(child(next,"PaymentQrImage").key,previous.key);
  const renderPrevious=qrHandlers(panelProps);
  const renderNext=qrHandlers(next);

  const {onLoad,onError}=image(renderPrevious()).props;
  onError();
  assert.equal(renderPrevious().props.message,panelProps.labels.qrFailed);
  onLoad();
  assert.equal(renderPrevious().props.message,panelProps.labels.qrFailed);
  assert.equal(renderNext().props["aria-busy"],true);
  image(renderNext()).props.onLoad();
  assert.equal(renderNext().props["aria-busy"],false);
});

// Invoke the details event handlers and their registered cleanup explicitly.
function detailsHandlers(props,copyToClipboard){
  let copiedField=null,cleanup;
  const sequence={current:0};
  const panel=loadPanel({
    useState:()=>[copiedField,value=>{copiedField=value;}],
    useRef:()=>sequence,
    useLayoutEffect:effect=>{cleanup??=effect();},
  },copyToClipboard);
  const element=child(props,"BankTransferDetails",panel);
  return {render:()=>element.type(element.props),cleanup:()=>cleanup()};
}

test("copy feedback is scoped to the canonical payment and latest pending click",async()=>{
  const writes=[];
  const details=detailsHandlers(panelProps,(value,isCurrent)=>new Promise(resolve=>writes.push({value,isCurrent,resolve})));
  const tree=details.render();
  button(tree,"Copy account number").props.onClick();
  button(tree,"Copy transfer reference").props.onClick();
  assert.deepEqual(writes.map(write=>write.value),["001234"," SO & 12 + "]);
  assert.equal(writes[0].isCurrent(),false);
  assert.equal(writes[1].isCurrent(),true);

  writes[1].resolve(true);
  await flush();
  writes[0].resolve(true);
  await flush();
  assert.equal(button(details.render(),"Copy account number").props.title,"Copy account number");
  assert.equal(button(details.render(),"Copy transfer reference").props.title,"Copied");

  const next={...panelProps,payment:snapshot({...qr,addInfo:"NEW"})};
  const key=child(panelProps,"BankTransferDetails").key;
  assert.equal(child({...panelProps,payment:{...snapshot(),qr:null}},"BankTransferDetails").key,key);
  assert.notEqual(child(next,"BankTransferDetails").key,key);

  button(details.render(),"Copy account number").props.onClick();
  details.cleanup();
  assert.equal(writes[2].isCurrent(),false);
  writes[2].resolve(true);
  await flush();
  assert.equal(button(details.render(),"Copy account number").props.title,"Copy account number");
});

test("clipboard failure never marks a field as copied",async()=>{
  const details=detailsHandlers(panelProps,async()=>false);
  button(details.render(),"Copy account number").props.onClick();
  await flush();
  assert.equal(button(details.render(),"Copy account number").props.title,"Copy account number");
});

test("bank copy completion follows Detail ownership even when the original URL has returned",async()=>{
  for(const failure of [false,true]){
    let href="A",entryId=1;
    const startedEntry=entryId,writes=[],feedback=[];
    const {copyWithFeedback}=load("lib/copy-feedback.ts",()=>({copyTextToClipboard:value=>new Promise((resolve,reject)=>writes.push({value,resolve,reject}))}));
    const details=detailsHandlers({...panelProps,isViewCurrent:()=>entryId===startedEntry&&href==="A"},(value,isCurrent)=>{
      const startedHref=href;
      return copyWithFeedback(value,"en",(...message)=>feedback.push(message),()=>href===startedHref&&isCurrent());
    });
    const label=failure?"Copy transfer reference":"Copy account number";
    button(details.render(),label).props.onClick();
    assert.deepEqual(writes.map(write=>write.value),[failure?" SO & 12 + ":"001234"]);
    href="B";
    href="A";
    entryId=2; // The hash event retired the entry, but the old panel has not cleaned up.
    if(failure)writes[0].reject(Error("denied"));else writes[0].resolve();
    await flush();
    assert.deepEqual(feedback,[]);
    assert.equal(button(details.render(),label).props.title,label);
    button(details.render(),label).props.onClick();
    assert.equal(writes.length,1,"a stale control cannot dispatch another write");
    details.cleanup();
  }
});
