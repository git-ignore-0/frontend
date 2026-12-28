import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import vm from "node:vm";
import test from "node:test";
import {compactSource} from "./helpers/compact-source.mjs";
const require=createRequire(import.meta.url),ts=require("typescript"),root=resolve(new URL("..",import.meta.url).pathname);
const source=file=>readFileSync(resolve(root,file),"utf8");
const compile=file=>ts.transpileModule(source(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
test("new dialogs compose the existing overlay and actions without IO or mutations",()=>{
 for(const file of ["src/components/auth/SignInRequiredDialog.tsx","src/components/account/ShippingAddressRequiredDialog.tsx"]){
  const s=source(file);assert.match(s,/<ResponsiveDialog/);assert.match(s,/returnRef/);assert.match(s,/descriptionId/);assert.doesNotMatch(s,/fetch\(|accountApi|useNFV|localStorage|setInterval|style=/);
 }
 assert.match(source("src/components/auth/SignInRequiredDialog.tsx"),/<GuestAuthActions locale=\{locale\} returnTo=\{returnTo\}/);
 const copy=source("src/data/purchase-prerequisite-copy.ts");assert.match(copy,/Đăng nhập để tiếp tục/);assert.match(copy,/Sign in to continue/);
});
test("Store edits the address in place, apart from the guarded real submit",()=>{
 const s=compactSource("src/store/use-checkout.ts"),delivery=source("src/screens/store/checkout/CheckoutDelivery.tsx");assert.doesNotMatch(s,/checkoutAddressHref/);
 assert.match(s,/if\(!ready\|\|addressForm\|\|!selectedDay\|\|delivery.invalidDate\|\|delivery.calendarError\|\|requote\)return/);
 assert.match(s,/addressState===\"ready\"/);assert.match(delivery,/<AddressEditor/);assert.match(delivery,/<GuestBuyerForm/);
});

test("dialog actions preserve exact auth destination and only invoke caller navigation on address action",()=>{
 const jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};
 const modules=new Map();
 const load=file=>{
  if(modules.has(file))return modules.get(file);const exports={};modules.set(file,exports);
  vm.runInNewContext(compile(file),{exports,URLSearchParams,require(name){
   if(name==="react/jsx-runtime")return jsx;
   if(name==="react")return {useId:()=>"description"};
   if(name==="@/components/overlays/OverlayPrimitives")return {ResponsiveDialog:"ResponsiveDialog"};
   if(name==="@/components/UI")return {Button:"Button"};
   const path=name==="./GuestAuthActions"?"src/components/auth/GuestAuthActions.tsx":name==="@/auth/site-auth"?"src/auth/site-auth.ts":name==="@/data/purchase-prerequisite-copy"?"src/data/purchase-prerequisite-copy.ts":null;
   if(path)return load(path);throw Error(name);
  }});return exports;
 };
 const walk=node=>!node||typeof node!=="object"?[]:[node,...(typeof node.type==="function"?walk(node.type(node.props)):[node.props?.children].flat(Infinity).flatMap(walk))];
 const exact="/csa/purchase/en?package=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa&page=2&option=bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb&plan=none";
 let close=0,edit=0;const ref={current:{}};
 const auth=load("src/components/auth/SignInRequiredDialog.tsx").SignInRequiredDialog({locale:"en",returnTo:exact,onClose:()=>close++,returnRef:ref});
 assert.equal(auth.type,"ResponsiveDialog");assert.equal(auth.props.returnRef,ref);assert.equal(auth.props.descriptionId,"description");
 assert.equal(auth.props.closeLabel,"Close");
 assert.equal(walk(auth).some(node=>node.type==="Button"||node.type==="button"),false);
 const links=walk(auth).filter(node=>node.type==="a");assert.equal(links.length,2);
 assert.equal(new URL(links[0].props.href,"https://site.invalid").searchParams.get("returnTo"),exact);
 assert.equal(new URL(links[1].props.href,"https://site.invalid").pathname,"/api/auth/register");
 auth.props.onClose();assert.equal(close,1);
 const address=load("src/components/account/ShippingAddressRequiredDialog.tsx").ShippingAddressRequiredDialog({locale:"vi",onEditAddress:()=>edit++,onClose:()=>close++,returnRef:ref});
 const buttons=walk(address).filter(node=>node.type==="Button");buttons[1].props.onClick();assert.equal(edit,0);buttons[0].props.onClick();assert.equal(edit,1);assert.equal(close,2);
});


test("an unfinished request is pointed to from a dialog that only offers its page and a way to leave",()=>{
 const jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};
 const exports={};
 vm.runInNewContext(compile("src/screens/account-csa/CsaOpenRequestDialog.tsx"),{exports,require(name){
  if(name==="react/jsx-runtime")return jsx;
  if(name==="react")return {useId:()=>"description"};
  if(name==="@/components/overlays/OverlayPrimitives")return {ResponsiveDialog:"ResponsiveDialog"};
  if(name==="@/components/UI")return {Button:"Button",ActionLink:"ActionLink"};
  if(name==="@/data/purchase-prerequisite-copy"){const copy={};vm.runInNewContext(compile("src/data/purchase-prerequisite-copy.ts"),{exports:copy});return copy;}
  if(name==="@/lib/csa-navigation"){const nav={};vm.runInNewContext(compile("src/lib/csa-navigation.ts"),{exports:nav,URLSearchParams});return nav;}
  throw Error(name);
 }});
 let closed=0;
 const dialog=exports.CsaOpenRequestDialog({locale:"vi",requestCode:"CSA-OPEN",onClose:()=>closed++});
 assert.equal(dialog.type,"ResponsiveDialog");assert.equal(dialog.props.title,"Bạn đang có yêu cầu mua chưa hoàn tất");
 const walk=node=>!node||typeof node!=="object"?[]:[node,...[node.props?.children].flat(Infinity).flatMap(walk)];
 const link=walk(dialog).find(node=>node.type==="ActionLink");
 assert.equal(link.props.href,"/account/csa-requests/CSA-OPEN/vi");
 const later=walk(dialog).find(node=>node.type==="Button");later.props.onClick();assert.equal(closed,1);
 assert.equal(source("src/screens/account-csa/CsaOpenRequestDialog.tsx").match(/fetch\(|accountApi|useNFV|localStorage/),null);
});
