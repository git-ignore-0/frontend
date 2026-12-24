import assert from "node:assert/strict";
import {readFileSync, existsSync} from "node:fs";
import {test} from "node:test";

const source=path=>readFileSync(new URL(`../${path}`,import.meta.url),"utf8");
const data=source("src/data/main-navigation.ts");
const header=source("src/shell/SiteHeader.tsx");
const headerItems=source("src/data/header-navigation.ts");

test("v62 has six permanent destinations and a settings-driven Forum destination",()=>{
  const ids=[...data.matchAll(/\{id:"(home|about|workshops|csa|tracker|store|forum)"/g)].map(match=>match[1]);
  assert.deepEqual(ids,["home","about","workshops","csa","tracker","store"]);
  for(const route of ["/{locale}","/about/{locale}","/workshops/{locale}","/csa/{locale}","/tracker/{locale}","/store/{locale}"]){
    assert.ok(data.includes(`path:"${route}"`),route);
  }
  assert.match(data,/mainNavigationItems/);
  assert.doesNotMatch(data,/https:\/\/forum\.naturalfarmingvietnam\.com/);
  assert.match(data,/MAIN_NAV_ACCOUNT: MainNavItem/);
  assert.match(data,/path:"\/account\/\{locale\}"/);
  assert.doesNotMatch(data,/MAIN_NAV_SHORTCUTS|featured:true/);
});

// Link markup, modified clicks and the menu's responsive close are tested on CommerceHeader (ui-2c, ui-2f).
test("header bar and menu share the same items; only the menu includes Account",()=>{
  assert.match(header,/items=\{headerNavItems\(publicItems, ui\.locale\)\}/);
  assert.match(header,/headerNavItems\(\[MAIN_NAV_ACCOUNT\], ui\.locale\)/);
  assert.match(headerItems,/resolveMainNavHref\(item, locale\)/);
  assert.doesNotMatch(header,/MAIN_NAV_SHORTCUTS|Truy cập nhanh|Khám phá NFV/);
  assert.doesNotMatch(header,/mobile-global-nav|Chương trình CSA/);
  assert.doesNotMatch(source("app/styles/10-account-and-responsive.css"),/mobile-global-nav/);
});

test("Cart and Stories keep the shared modal panel",()=>{
  const shell=source("src/components/overlays/OverlayPrimitives.tsx");
  const keyboard=source("src/components/overlays/useOverlayDialog.ts");
  assert.match(shell,/className="nfv-mobile-nav-panel nfv-unified-panel"/);
  assert.match(shell,/aria-modal="true"/);
  assert.match(keyboard,/event.key==="Escape"/);
  assert.match(keyboard,/event.key==="Tab"/);
  assert.match(keyboard,/activePanels/);
  assert.match(keyboard,/target.focus\(\)/);
});

test("Store, CSA and Account are direct-entry Next routes",()=>{
  assert.ok(existsSync(new URL("../app/store/[segment]/page.tsx",import.meta.url)));
  assert.ok(existsSync(new URL("../app/csa/[locale]/page.tsx",import.meta.url)));
  assert.match(source("app/csa/[locale]/page.tsx"),/initialPage="csa"/);
  assert.match(source("app/store/[segment]/page.tsx"),/initialPage="store"/);
  assert.match(source("src/state/NFVContext.tsx"),/window\.addEventListener\("popstate",handlePopState\)/);
  assert.ok(existsSync(new URL("../app/account/[locale]/page.tsx",import.meta.url)));
  assert.match(source("app/account/[locale]/page.tsx"),/initialPage="account"/);
});

test("package metadata matches lockfile and navigation CSS is included",()=>{
  const pkg=JSON.parse(source("package.json"));
  const lock=JSON.parse(source("package-lock.json"));
  assert.equal(pkg.name,"natural-farming-vietnam-frontend");
  assert.equal(pkg.name,lock.name);
  assert.equal(pkg.version,lock.version);
  assert.match(source("app/styles/legacy.css"),/05-main-navigation\.css/);
});
