import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";

const ts=createRequire(import.meta.url)("typescript");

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

test("VietQR encodes the authoritative transfer fields without coercing or trimming them",()=>{
  const {matchesBankTransferQr,vietQrImageUrl}=load("lib/payment-presentation.ts");
  assert.equal(matchesBankTransferQr(qr,{...qr}),true);
  const url=new URL(vietQrImageUrl(qr));
  assert.equal(url.origin,"https://img.vietqr.io");
  assert.equal(url.pathname,"/image/970436-001234-qr_only.png");
  assert.deepEqual(Object.fromEntries(url.searchParams),{
    amount:"150000",addInfo:" SO & 12 + ",accountName:"Nông & Việt",
  });
  const csa={...qr,amount:"90071992547409931234"};
  assert.equal(new URL(vietQrImageUrl(csa)).searchParams.get("amount"),csa.amount);
  assert.equal(matchesBankTransferQr(csa,{...csa,amount:150000}),false);
});

test("VietQR rejects invalid syntax and a mismatched snapshot",()=>{
  const {matchesBankTransferQr,vietQrImageUrl}=load("lib/payment-presentation.ts");
  for(const update of [
    {acqId:"970436\n"},{accountNo:"../wrong"},{accountNo:"12\n"},{accountName:" "},{addInfo:""},
    {amount:NaN},{amount:Infinity},{amount:9007199254740992},{amount:0},{amount:-1},
    {amount:"12.50"},{amount:"3e5"},{amount:"150000\n"},
  ]){
    const malformed={...qr,...update};
    assert.equal(matchesBankTransferQr(malformed,malformed),false);
    assert.equal(vietQrImageUrl(malformed),"");
  }
  for(const update of [{acqId:"970422"},{accountNo:"001235"},{accountName:"NFV"},{amount:1},{addInfo:"other"}]){
    assert.equal(matchesBankTransferQr(qr,{...qr,...update}),false);
  }
  assert.equal(vietQrImageUrl(null),"");
});

const jsx=(type,props,key)=>({type,props,key});
const treeNodes=tree=>Array.isArray(tree)?tree.flatMap(treeNodes):
  !tree||typeof tree!=="object"?[]:[tree,...treeNodes(tree.props.children)];
const treeText=tree=>treeNodes(tree).flatMap(node=>[node.props.children].flat(Infinity))
  .filter(value=>typeof value==="string").join(" ");
const find=(tree,match)=>treeNodes(tree).find(match);

function panelRuntime(copyToClipboard=async()=>true){
  // Give each mounted component its own state and honor React's child keys.
  const instances=new Map();
  let current,visited;
  const react={
    useState(initial){
      const instance=current,index=instance.cursor++;
      if(!(index in instance.hooks))instance.hooks[index]=typeof initial==="function"?initial():initial;
      return [instance.hooks[index],value=>{instance.hooks[index]=typeof value==="function"?value(instance.hooks[index]):value;}];
    },
    useRef(initial){
      const index=current.cursor++;
      return current.hooks[index]??={current:initial};
    },
    useCallback(callback){
      const index=current.cursor++;
      if(!(index in current.hooks))current.hooks[index]=[callback];
      return current.hooks[index][0];
    },
    useLayoutEffect(effect){
      const instance=current,index=instance.cursor++;
      if(!(index in instance.hooks))instance.hooks[index]=effect();
    },
  };
  const panel=load("components/BankTransferPanel.tsx",name=>{
    if(name==="react")return react;
    if(name==="react/jsx-runtime")return {jsx,jsxs:jsx};
    if(name==="@/state/NFVContext")return {useNFV:()=>({copyToClipboard})};
    if(name==="@/components/UI")return {Icon:"Icon"};
    if(name==="@/lib/payment-presentation")return load("lib/payment-presentation.ts");
    throw Error(`Unexpected dependency: ${name}`);
  });
  function renderNode(node,path){
    if(Array.isArray(node))return node.map((child,index)=>renderNode(child,`${path}/${index}`));
    if(!node||typeof node!=="object")return node;
    const next=`${path}/${node.key??""}`;
    if(typeof node.type==="function"){
      const key=`${next}/${node.type.name}`;
      visited.add(key);
      const instance=instances.get(key)??{cursor:0,hooks:[]};
      instances.set(key,instance);
      instance.cursor=0;
      current=instance;
      return renderNode(node.type(node.props),key);
    }
    return {...node,props:{...node.props,children:renderNode(node.props.children,next)}};
  }
  function retain(keys){
    for(const [key,instance] of instances){
      if(keys.has(key))continue;
      for(const hook of instance.hooks)if(typeof hook==="function")hook();
      instances.delete(key);
    }
  }
  return {
    render(props){
      visited=new Set();
      const tree=renderNode(jsx(panel.BankTransferPanel,props),"root");
      retain(visited);
      return tree;
    },
    unmount(){retain(new Set());},
  };
}

const panelProps={
  qr,
  bankName:"Vietcombank",
  accountNumber:qr.accountNo,
  accountName:qr.accountName,
  transferContent:qr.addInfo,
  amount:"150.000đ",
  labels:{
    bank:"Bank",account:"Number",name:"Owner",content:"Transfer reference",amount:"Amount",
    copyAccount:"Copy account number",copyContent:"Copy transfer reference",copied:"Copied",
    qrAlt:"Payment QR",qrFailed:"Scan unavailable. Use the bank details.",
  },
};
const image=tree=>find(tree,node=>node.type==="img"&&node.props.alt==="Payment QR");
const button=(tree,label)=>find(tree,node=>node.type==="button"&&node.props["aria-label"]===label);
const copied=tree=>find(tree,node=>node.type==="button"&&node.props.title==="Copied");
const frame=tree=>find(tree,node=>node.props.className?.includes("csa-qr-frame"));
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test("QR stays square while loading and preserves the loaded image on unrelated rerenders",()=>{
  const runtime=panelRuntime();
  let tree=runtime.render(panelProps);
  const src=image(tree).props.src;
  assert.equal(frame(tree).props["aria-busy"],true);
  assert.equal(image(tree).props.loading,"lazy");
  assert.equal(image(tree).props.width,image(tree).props.height);
  image(tree).props.onLoad();
  tree=runtime.render({...panelProps,busy:true});
  assert.equal(frame(tree).props["aria-busy"],false);
  assert.equal(image(tree).props.src,src);
  assert.equal(button(tree,"Copy account number").props.disabled,true);
});

test("QR settles a cached completion or failure that happened before the image attached",()=>{
  for(const [naturalWidth,ready] of [[220,true],[0,false]]){
    const runtime=panelRuntime();
    const initial=image(runtime.render(panelProps));
    initial.props.ref({complete:false,naturalWidth:0});
    assert.equal(frame(runtime.render(panelProps)).props["aria-busy"],true);
    assert.equal(image(runtime.render(panelProps)).props.ref,initial.props.ref);
    initial.props.ref({complete:true,naturalWidth});
    const frameAfterAttach=frame(runtime.render(panelProps));
    if(ready)assert.equal(frameAfterAttach.props["aria-busy"],false);
    else assert.equal(frameAfterAttach.props.role,"status");
  }
});

test("QR failure preserves bank details and old events cannot affect a different payment",()=>{
  const runtime=panelRuntime();
  let tree=runtime.render({...panelProps,total:{label:"Total payable",value:"300.000đ"}});
  const previous=image(tree).props;
  previous.onError();
  tree=runtime.render({...panelProps,total:{label:"Total payable",value:"300.000đ"}});
  assert.equal(image(tree),undefined);
  previous.onLoad();
  assert.equal(image(runtime.render(panelProps)),undefined);
  for(const value of ["Scan unavailable","Vietcombank","001234","Nông & Việt"," SO & 12 + ","150.000đ","300.000đ"]){
    assert.ok(treeText(tree).includes(value));
  }
  const next={...panelProps,qr:{...qr,addInfo:"SO-2"},transferContent:"SO-2"};
  tree=runtime.render(next);
  assert.equal(new URL(image(tree).props.src).searchParams.get("addInfo"),"SO-2");
  previous.onLoad();
  previous.onError();
  assert.equal(frame(runtime.render(next)).props["aria-busy"],true);
  image(tree).props.onLoad();
  assert.equal(frame(runtime.render(next)).props["aria-busy"],false);
});

test("missing or invalid QR displays manual instructions without an image",()=>{
  for(const candidate of [null,{...qr,accountNo:"invalid"}]){
    const tree=panelRuntime().render({...panelProps,qr:candidate,transferContent:" "});
    assert.equal(image(tree),undefined);
    assert.equal(frame(tree).props.role,"status");
    assert.ok(treeText(tree).includes("001234"));
    assert.equal(button(tree,"Copy transfer reference").props.disabled,true);
  }
});

test("clipboard keeps canonical values and feedback belongs to the latest click and payment",async()=>{
  const writes=[];
  const runtime=panelRuntime((value,isCurrent)=>new Promise(resolve=>writes.push({value,isCurrent,resolve})));
  let tree=runtime.render(panelProps);
  button(tree,"Copy account number").props.onClick();
  button(tree,"Copy transfer reference").props.onClick();
  assert.deepEqual(writes.map(write=>write.value),["001234"," SO & 12 + "]);
  assert.equal(writes[0].isCurrent(),false);
  assert.equal(writes[1].isCurrent(),true);
  assert.equal(copied(runtime.render(panelProps)),undefined);

  writes[1].resolve(true);
  await flush();
  assert.equal(copied(runtime.render(panelProps)).props.type,"button");
  writes[0].resolve(true);
  await flush();
  tree=runtime.render(panelProps);
  assert.ok(button(tree,"Copy account number"));
  assert.equal(button(tree,"Copy transfer reference").props.title,"Copied");

  button(tree,"Copy account number").props.onClick();
  const next={...panelProps,transferContent:"NEW"};
  runtime.render(next);
  assert.equal(writes[2].isCurrent(),false);
  writes[2].resolve(true);
  await flush();
  assert.equal(copied(runtime.render(next)),undefined);
  button(runtime.render(next),"Copy account number").props.onClick();
  runtime.unmount();
  assert.equal(writes[3].isCurrent(),false);
});

test("clipboard failure never marks a field as copied",async()=>{
  const runtime=panelRuntime(async()=>false);
  button(runtime.render(panelProps),"Copy account number").props.onClick();
  await flush();
  assert.equal(copied(runtime.render(panelProps)),undefined);
});
