import {assertLogoutForms} from "./helpers/account-page.mjs";
import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import {test} from "node:test";

const source=path=>readFileSync(new URL(`../${path}`,import.meta.url),"utf8");
const header=source("src/shell/SiteHeader.tsx");
const data=source("src/data/main-navigation.ts");
const context=source("src/state/NFVContext.tsx");

// The menu's markup (links, then menuItems, then the language row) is tested on CommerceHeader in ui-2c.
test("menu shows only site links, Account and language selector",()=>{
  assert.match(header,/headerNavItems\(publicItems, ui\.locale\)/);
  assert.match(header,/headerNavItems\(\[MAIN_NAV_ACCOUNT\], ui\.locale\)/);
  assert.doesNotMatch(header,/shortcut|Quick access|Truy cập nhanh|Khám phá NFV/);
  assert.match(header,/onLocaleChange=\{switchLocale\}/);
  assert.match(data,/path:"\/account\/\{locale\}"/);
  assert.match(context,/navigationHrefForPage\(page,ui\.locale,opts\?\.tab,opts\?\.productId\)/);
  assert.match(data,/page==="account"\s*\?\s*MAIN_NAV_ACCOUNT/);
  assert.ok(existsSync(new URL("../app/account/[locale]/page.tsx",import.meta.url)));
});

test("both logout forms post the session to the local BFF route on the same origin",async t=>{
  for(const locale of ["vi","en"])await assertLogoutForms(t,locale);
});

test("private state is invalidated on session loss, with stale responses blocked",()=>{
  assert.match(context,/if\(auth.status!=="authenticated"\)/);
  assert.match(context,/orders:\[\],csa:null,rewards:null,referrals:null/);
  assert.match(context,/recipient:\{\.\.\.recipientEmpty\}/);
  assert.match(context,/epoch===authEpoch\.current/);
  assert.match(context,/if\(!current\(\)\)return;/);
});

test("Store orders use the shared Store surface and spacing tokens",()=>{
  assert.match(source("src/screens/AccountOrders.tsx"),/className="store-order-list"/);
  assert.match(source("src/screens/AccountOrders.tsx"),/<StoreSection title=\{copy.title\}/);
  const css=source("app/styles/81-store-commerce.css");
  assert.match(css,/\.store-order-list\{[^}]*gap:var\(--store-content-gap\)[^}]*margin-top:var\(--store-content-gap\)/);
});
