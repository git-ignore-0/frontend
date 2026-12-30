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

function renderAccount(auth,{locale="vi",accountTab="csa",accountHubOpen=true,accountSubView=null}={}){
  const {Account}=loadAppModule("src/screens/Account.tsx",{stubs:{
    "@/state/NFVContext":{useNFV:()=>({accountSessionKey:auth.status==="authenticated"?auth.session?.subject:"guest",ui:{locale,accountTab,accountHubOpen,accountSubView,accountFetchState:{}},patch:()=>{}})},
    "@/auth/AuthProvider":{useAuth:()=>auth},
    "@/screens/account/OrdersTab":{OrdersTab:()=>null},"@/screens/account/AddressTab":{AddressTab:()=>null},"@/screens/account/ProfileTab":{ProfileTab:()=>null},
    "@/screens/AccountBenefits":{BenefitsView:()=>null},
    "@/screens/store/StoreOrderDetail":{StoreOrderDetail:({access,back})=>React.createElement("a",{href:back?.href},`order ${access.orderId}`)},
  }});
  return renderUi(React.createElement(Account));
}

test("signed-in Account navigation includes My CSA and the other member tabs",()=>{
  const {ACCOUNT_NAV}=loadModule("src/data/account-navigation.ts");
  assert.deepEqual(Array.from(ACCOUNT_NAV,item=>item.id),["orders","coins","profile","address","csa","rewards","redeem","referrals"]);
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
  assert.doesNotMatch(html,/guestOrderReference|Đăng nhập/);
});

test("an order's own address shows it to the guest who placed it, and asks to sign in again once a session expired",()=>{
  const accountSubView={kind:"order",orderId:"order-1"};
  const guest=parseHtml(renderAccount({status:"guest",session:null},{accountTab:"orders",accountSubView}));
  assert.equal(guest.textContent,"order order-1");
  assert.equal(guest.querySelector("a").getAttribute("href"),"/account/vi?tab=orders");
  const expired=renderAccount({status:"expired",session:null},{accountTab:"orders",accountSubView});
  assert.doesNotMatch(expired,/order order-1/);
  assert.match(expired,/guestOrderReference/);
});

test("signed-in Account keeps the hub and sidebar logout actions",()=>{
  const html=renderAccount({status:"authenticated",session:{subject:"member"}});
  for(const state of ["hub","sidebar"])
    assert.equal(parseHtml(html).querySelectorAll(`[data-state="${state}"] form[action="/api/auth/logout?locale=vi"]`).length,1);
  assert.doesNotMatch(html,/guestOrderReference/);
});

const link=(body,name)=>[...body.querySelectorAll("a")].find(item=>item.textContent===name);
const returnTo=item=>new URL(item.getAttribute("href"),"https://site.test").searchParams.get("returnTo");

test("the default guest page offers account access and order lookup under one title",()=>{
  for(const [locale,title,intro,signIn,register,lookup] of [
    ["vi","Tài khoản","Bạn đang sử dụng chế độ khách","Đăng nhập","Đăng ký","Kiểm tra đơn hàng"],
    ["en","Account","You are browsing as a guest","Sign in","Register","Check an order"],
  ]){
    const body=parseHtml(renderAccount({status:"guest",session:null},{locale,accountTab:"orders"}));
    assert.deepEqual([...body.querySelectorAll("h1")].map(item=>item.textContent),[title]);
    assert.deepEqual([...body.querySelectorAll("h2")].map(item=>item.textContent),[intro,lookup]);
    for(const [name,mode] of [[signIn,"login"],[register,"register"]])
      assert.match(link(body,name).getAttribute("href"),new RegExp(mode));
    assert.ok(body.querySelector("#guestOrderReference"));
    assert.equal(body.querySelector('[role="status"], .nfv-legacy-type'),null);
    assert.doesNotMatch(body.textContent,/guestAccount\./);
  }
});

test("expired sessions still allow guest lookup",()=>{
  const body=parseHtml(renderAccount({status:"expired",session:null},{accountTab:"orders"}));
  assert.equal(body.querySelector('[role="status"]').textContent,"Phiên đăng nhập đã hết hạn.");
  assert.ok(link(body,"Đăng nhập"));
  assert.ok(body.querySelector("#guestOrderReference"));
});

test("signing in again returns to the order, below the tab it was opened from",()=>{
  for(const [accountTab,address] of [["orders","/store/orders/order-1/vi"],["csa","/store/orders/order-1/vi?from=csa"],["coins","/store/orders/order-1/vi?from=coins"]]){
    const body=parseHtml(renderAccount({status:"expired",session:null},{accountTab,accountSubView:{kind:"order",orderId:"order-1"}}));
    assert.equal(returnTo(link(body,"Đăng nhập")),address);
  }
});

test("guest Account explains the CSA sign-in requirement and keeps order lookup available",()=>{
  for(const [locale,text,signIn,register] of [
    ["vi",/Đăng nhập để mua CSA/,"Đăng nhập","Đăng ký"],
    ["en",/Sign in to purchase CSA/,"Sign in","Register"],
  ]){
    const body=parseHtml(renderAccount({status:"guest",session:null},{locale}));
    assert.match(body.textContent,text);
    assert.ok(body.querySelector("#guestOrderReference"));
    for(const name of [signIn,register]) assert.equal(returnTo(link(body,name)),`/account/${locale}?tab=csa`);
    assert.equal(body.querySelector('nav, form[action*="logout"]'),null);
  }
});
