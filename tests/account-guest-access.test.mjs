import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {dirname,resolve} from "node:path";
import test from "node:test";
import {fileURLToPath} from "node:url";
import vm from "node:vm";
import {parseHtml} from "./helpers/dom.mjs";
import {loadAppModule,React,renderUi} from "./helpers/load-ui-module.mjs";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const require=createRequire(import.meta.url);
const ts=require("typescript");
const source=path=>readFileSync(resolve(root,path),"utf8");

function loadModule(path){
  const code=ts.transpileModule(source(path),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  }).outputText;
  const exports={};
  vm.runInNewContext(code,{exports,require:()=>({})});
  return exports;
}

function renderAccount(auth,{locale="vi",accountTab="csa",accountHubOpen=true,lookupHasResult=false,accountSubView=null}={}){
  const {Account}=loadAppModule("src/screens/Account.tsx",{stubs:{
    "@/state/NFVContext":{useNFV:()=>({accountSessionKey:auth.status==="authenticated"?auth.session?.subject:"guest",ui:{locale,accountTab,accountHubOpen,accountSubView,accountFetchState:{}},patch:()=>{}})},
    "@/auth/AuthProvider":{useAuth:()=>auth},
    "@/screens/AccountOrders":{GuestOrderLookup:({children})=>lookupHasResult
      ?React.createElement("h1",null,"SO-1")
      :React.createElement(React.Fragment,null,children,React.createElement("div",null,"guest-order-lookup"))},
    "@/screens/account/OrdersTab":{OrdersTab:()=>null},"@/screens/account/AddressTab":{AddressTab:()=>null},"@/screens/account/ProfileTab":{ProfileTab:()=>null},
    "@/screens/AccountBenefits":{BenefitsView:()=>null},
    "@/screens/store/StoreOrderDetail":{StoreOrderDetail:({access,back})=>React.createElement("a",{href:back?.href},`order ${access.orderId}`)},
    "@/components/auth/GuestAuthActions":{GuestAuthActions:({returnTo})=>React.createElement("div",{"data-return-to":returnTo},"guest-actions")},
  }});
  return renderUi(React.createElement(Account));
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

test("an unavailable auth service is not treated as a guest session",()=>{
  const html=renderAccount({status:"error",session:null,error:"Auth service unavailable",refresh:()=>{},expire:()=>{}});
  assert.match(html,/data-state="error"/);
  assert.match(html,/Auth service unavailable/);
  assert.match(html,/Thử lại/);
  assert.doesNotMatch(html,/guest-order-lookup|guest-actions/);
});

test("an order's own address shows it to the guest who placed it, and asks to sign in again once a session expired",()=>{
  const accountSubView={kind:"order",orderId:"order-1"};
  const guest=parseHtml(renderAccount({status:"guest",session:null},{accountTab:"orders",accountSubView}));
  assert.equal(guest.textContent,"order order-1");
  assert.equal(guest.querySelector("a").getAttribute("href"),"/account/vi?tab=orders");
  const expired=renderAccount({status:"expired",session:null},{accountTab:"orders",accountSubView});
  assert.doesNotMatch(expired,/order order-1/);
  assert.match(expired,/guest-actions/);
});

test("signed-in Account keeps the hub and sidebar logout actions",()=>{
  const html=renderAccount({status:"authenticated",session:{subject:"member"}});
  for(const state of ["hub","sidebar"])
    assert.equal(parseHtml(html).querySelectorAll(`[data-state="${state}"] form[action="/api/auth/logout?locale=vi"]`).length,1);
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
    assert.doesNotMatch(html,/auth\/logout|<nav/);
  }
});

test("guest Account leaves the result as the only page presentation when lookup already has a result",()=>{
  const html=renderAccount({status:"guest",session:null},{lookupHasResult:true});
  assert.equal(parseHtml(html).textContent,"SO-1");
});
