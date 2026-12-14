import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {dirname,resolve} from "node:path";
import test from "node:test";
import {fileURLToPath} from "node:url";
import vm from "node:vm";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const require=createRequire(import.meta.url);
const React=require("react"),jsxRuntime=require("react/jsx-runtime"),{renderToStaticMarkup}=require("react-dom/server"),ts=require("typescript");
const source=path=>readFileSync(resolve(root,path),"utf8");

function loadModule(path){
  const code=ts.transpileModule(source(path),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  }).outputText;
  const exports={};
  vm.runInNewContext(code,{exports,require:()=>({})});
  return exports;
}

function renderAccount(auth,{locale="vi",accountTab="csa",accountHubOpen=true,lookupHasResult=false}={}){
  const code=ts.transpileModule(source("src/screens/Account.tsx"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},
  }).outputText;
  const exports={};
  vm.runInNewContext(code,{exports,React,console,require:id=>{
    if(id==="react")return React;
    if(id==="react/jsx-runtime")return jsxRuntime;
    if(id==="@/components/UI")return {
      DataState:({kind,title,description,action})=>React.createElement("div",{"data-state":kind},React.createElement("strong",null,title),description&&React.createElement("p",null,description),action&&React.createElement("button",{onClick:action.onClick},action.label)),
      Icon:()=>null,
    };
    if(id==="@/data/account-navigation")return loadModule("src/data/account-navigation.ts");
    if(id==="@/lib/account-navigation")return {};
    if(id==="@/lib/csa-navigation")return loadModule("src/lib/csa-navigation.ts");
    if(id==="@/account/checkout-continuation")return {accountCheckoutReturnTo:()=>null};
    if(id==="@/data/account-copy")return loadModule("src/data/account-copy.ts");
    if(id==="@/state/NFVContext")return {useNFV:()=>({accountSessionKey:auth.status==="authenticated"?auth.session?.subject:"guest",ui:{locale,accountTab,accountHubOpen},patch:()=>{}})};
    if(id==="@/auth/AuthProvider")return {useAuth:()=>auth};
    if(id==="@/screens/AccountOrders")return {OrdersView:()=>null,GuestOrderLookup:({children})=>lookupHasResult
      ?React.createElement("h1",null,"SO-1")
      :React.createElement(React.Fragment,null,children,React.createElement("div",null,"guest-order-lookup"))};
    if(id==="@/screens/AccountProfile")return {AddressView:()=>null,ProfileView:()=>null};
    if(id==="@/screens/AccountBenefits")return {BenefitsView:()=>null};
    if(id==="@/components/auth/LogoutButton")return {LogoutButton:({variant})=>React.createElement("button",{"data-logout":variant})};
    if(id==="@/components/auth/GuestAuthActions")return {GuestAuthActions:({returnTo})=>React.createElement("div",{"data-return-to":returnTo},"guest-actions")};
    throw new Error(`Unexpected import ${id}`);
  }});
  return renderToStaticMarkup(React.createElement(exports.Account));
}

test("signed-in Account navigation includes My CSA and the other member tabs",()=>{
  const {ACCOUNT_NAV}=loadModule("src/data/account-navigation.ts");
  assert.deepEqual(Array.from(ACCOUNT_NAV,item=>item.id),["orders","profile","address","csa","rewards","redeem","referrals"]);
});

test("Account keeps every visited session pane mounted after the user visits another tab",()=>{
  const {ACCOUNT_NAV,accountPersistentTabs}=loadModule("src/data/account-navigation.ts");
  const tabs=Array.from(ACCOUNT_NAV,item=>item.id);
  let mounted=[];
  for(const tab of tabs){
    mounted=Array.from(accountPersistentTabs(mounted,tab));
  }
  assert.deepEqual(mounted,tabs);
  mounted=Array.from(accountPersistentTabs(mounted,"csa"));
  assert.deepEqual(mounted,tabs);
});

test("Account hides every visited pane instead of conditionally unmounting it",()=>{
  const account=source("src/screens/Account.tsx");
  assert.match(account,/accountPersistentTabs/);
  assert.match(account,/const renderedTabs=accountPersistentTabs\(persistentTabs,activeTab\)/);
  assert.match(account,/renderedTabs\.map\(tab=>/);
  assert.match(account,/hidden=\{activeTab!==tab\}/);
  assert.doesNotMatch(account,/activeTab!=="csa"&&activeTab!=="csa-tracker"/);
});

test("an unavailable auth service is not treated as a guest session",()=>{
  const html=renderAccount({status:"error",session:null,error:"Auth service unavailable",refresh:()=>{},expire:()=>{}});
  assert.match(html,/data-state="error"/);
  assert.match(html,/Auth service unavailable/);
  assert.match(html,/Thử lại/);
  assert.doesNotMatch(html,/guest-order-lookup|guest-actions/);
});

test("the Account route is public but private order detail remains behind AuthGate",()=>{
  const app=source("app/NFVClientApp.tsx");
  assert.match(app,/ui\.page==="account"\?<Account\/>/);
  assert.match(app,/ui\.page==="order-detail"\?<AuthGate><OrderDetail\/><\/AuthGate>/);
  assert.doesNotMatch(app,/ui\.page==="account"\?<AuthGate>/);
});

test("signed-in Account keeps the hub and sidebar logout actions",()=>{
  const html=renderAccount({status:"authenticated",session:{subject:"member"}});
  assert.match(html,/data-logout="hub"/);
  assert.match(html,/data-logout="sidebar"/);
  assert.doesNotMatch(html,/guest-actions|guest-order-lookup/);
});

test("the default guest page offers account access and order lookup without a redundant guest notice",()=>{
  for(const [locale,intro] of [["vi","Đăng nhập để theo dõi đơn hàng"],["en","Sign in to track orders"]]){
    const html=renderAccount({status:"guest",session:null},{locale,accountTab:"orders"});
    assert.ok(html.includes(intro));
    assert.equal(html.match(/<h1>/g)?.length,1);
    assert.match(html,/guest-actions.*guest-order-lookup/);
    assert.doesNotMatch(html,/data-return-to|role="status"|guestAccount\./);
  }
});

test("expired sessions still allow guest lookup",()=>{
  const html=renderAccount({status:"expired",session:null},{accountTab:"orders"});
  assert.match(html,/role="status">Phiên đăng nhập đã hết hạn/);
  assert.match(html,/guest-actions.*guest-order-lookup/);
});

test("guest Account explains the CSA sign-in requirement and keeps order lookup available",()=>{
  const guest={status:"guest",session:null};
  for(const [locale,heading,signIn] of [["vi","Tài khoản",/Đăng nhập để mua CSA/],["en","Account",/Sign in to purchase CSA/]]){
    const html=renderAccount(guest,{locale});
    assert.ok(html.includes(`<h1>${heading}</h1>`));
    assert.match(html,signIn);
    assert.match(html,/guest-order-lookup/);
    assert.match(html,new RegExp(`data-return-to="/account/${locale}\\?tab=csa"`));
    assert.doesNotMatch(html,/data-logout|account-mobile-hub/);
  }
});

test("guest Account leaves the result as the only page presentation when lookup already has a result",()=>{
  const html=renderAccount({status:"guest",session:null},{lookupHasResult:true});
  assert.equal(html,'<main class="main-content"><h1>SO-1</h1></main>');
});
