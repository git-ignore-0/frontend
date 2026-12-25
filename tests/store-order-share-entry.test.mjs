import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";
import {loadStoreModule} from "./helpers/load-store-module.mjs";

const ts = createRequire(import.meta.url)("typescript");
const source = path => new URL(`../${path}`, import.meta.url);
const element = (type, props, key) => ({type, props, key});
const jsx = {jsx: element, jsxs: element};
const tokenA = "a".repeat(64), tokenB = "b".repeat(64);
const hashA = `#token=${tokenA}`, hashB = `#token=${tokenB}`;

function load(path, imports, context = {}) {
  const exports = {};
  const {outputText} = ts.transpileModule(readFileSync(source(path), "utf8"), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022},
  });
  vm.runInNewContext(outputText, {exports, URL, ...context, require(name) {
    if (name === "react/jsx-runtime") return jsx;
    if (name in imports) return imports[name];
    throw Error(`Unexpected import ${name}`);
  }});
  return exports;
}

function entryHarness({hash = "", search = "", locale = "vi"} = {}) {
  let index = 0, mount, cleanup;
  const hooks = [], listeners = new Map();
  const react = {
    useState(initial) {
      const slot = hooks[index++] ??= {value: typeof initial === "function" ? initial() : initial};
      return [slot.value, value => {slot.value = value;}];
    },
    useRef(current) {return hooks[index++] ??= {current};},
    useLayoutEffect(effect) {mount = effect;},
  };
  const window = {
    location: {hash, search, pathname: `/store/orders/share/${locale}`},
    addEventListener(type, listener) {listeners.set(type, listener);},
    removeEventListener(type, listener) {
      assert.equal(listeners.get(type), listener);
      listeners.delete(type);
    },
  };
  const {SharedStoreOrderEntry} = load("src/screens/store/SharedStoreOrderEntry.tsx", {
    react,
    "@/components/UI": {DataState: "DataState"},
    "@/screens/store/StoreOrderDetail": {StoreOrderDetail: "StoreOrderDetail", StoreOrderShareUnavailable: "StoreOrderShareUnavailable"},
    "@/store/store-order-share-token": loadStoreModule(source("src/store/store-order-share-token.ts")),
  }, {window});
  const href = fragment => `https://nfv.example${window.location.pathname}${window.location.search}${fragment}`;
  function dispatch(oldHash, newHash) {
    listeners.get("hashchange")?.({oldURL: href(oldHash), newURL: href(newHash)});
  }
  return {
    render() {index = 0; return SharedStoreOrderEntry({locale});},
    mount() {cleanup = mount();},
    setHash(next) {window.location.hash = next;},
    dispatch,
    restore() {listeners.get("pageshow")?.({persisted: true});},
    change(next) {
      const old = window.location.hash;
      window.location.hash = next;
      dispatch(old, next);
    },
    dispose() {cleanup(); assert.equal(listeners.size, 0);},
  };
}

test("the server entry has a generic loading state before the browser resolves even a valid fragment", () => {
  const entry = entryHarness({hash: hashA, locale: "en"});
  const loading = entry.render();
  assert.match(JSON.stringify(loading), /"kind":"loading"/);
  assert.doesNotMatch(JSON.stringify(loading), /StoreOrderDetail|StoreOrderShareUnavailable/);
  assert.ok(!JSON.stringify(loading).includes(tokenA));

  entry.mount();
  const detail = entry.render();
  assert.equal(detail.type, "StoreOrderDetail");
  assert.equal(detail.props.locale, "en");
  assert.equal(detail.props.access.mode, "share");
  assert.equal(detail.props.access.token, tokenA);
  assert.equal(detail.props.access.isCurrent(), true);
  assert.equal(typeof detail.key, "number");
  entry.dispose();
  assert.equal(detail.props.access.isCurrent(), false);
});

test("query-only and malformed links never hand credentials to the shared Detail", () => {
  const entry = entryHarness({search: `?token=${tokenA}`});
  entry.render();
  entry.mount();
  assert.equal(entry.render().type, "StoreOrderShareUnavailable");
  entry.change(hashA);
  const first = entry.render().props.access;
  entry.change(`${hashA}&extra=1`);
  assert.equal(entry.render().type, "StoreOrderShareUnavailable");
  assert.equal(first.isCurrent(), false);
  entry.change(hashA);
  assert.notEqual(entry.render().props.access.entryId, first.entryId);
  entry.dispose();
});

test("hash changes preserve same-token entries and retire identities across A to B to A", () => {
  const entry = entryHarness({hash: hashA});
  entry.render();
  entry.mount();
  const first = entry.render();
  entry.change(hashA);
  assert.equal(entry.render().props.access, first.props.access);

  entry.setHash(hashB);
  assert.equal(first.props.access.isCurrent(), false);
  entry.dispatch(hashA, hashB);
  const second = entry.render();
  assert.notEqual(second.key, first.key);
  assert.equal(second.props.access.token, tokenB);
  assert.equal(second.props.access.isCurrent(), true);

  entry.change(hashA);
  const third = entry.render();
  assert.notEqual(third.key, first.key);
  assert.notEqual(third.key, second.key);
  assert.equal(third.props.access.token, tokenA);
  assert.equal(third.props.access.isCurrent(), true);
  assert.equal(first.props.access.isCurrent(), false);
  assert.equal(second.props.access.isCurrent(), false);
  entry.dispose();
});

test("queued hash changes retire the departed entry even when the fragment already returned", () => {
  const entry = entryHarness({hash: hashA});
  entry.render();
  entry.mount();
  const first = entry.render();
  entry.setHash(hashB);
  entry.setHash(hashA);
  entry.dispatch(hashA, hashB);
  assert.equal(first.props.access.isCurrent(), false, "the hash event retires old ownership before the next render");
  const current = entry.render();
  assert.equal(current.props.access.token, tokenA);
  assert.notEqual(current.key, first.key);
  entry.dispatch(hashB, hashA);
  assert.equal(entry.render().props.access, current.props.access);
  entry.dispose();
});

test("restoring the document resynchronizes its fragment while preserving an unchanged entry", () => {
  const entry = entryHarness({hash: hashA});
  entry.render();
  entry.mount();
  const first = entry.render();
  entry.restore();
  assert.equal(entry.render().props.access, first.props.access);
  entry.setHash(hashB);
  entry.restore();
  const restored = entry.render();
  assert.equal(restored.props.access.token, tokenB);
  assert.notEqual(restored.key, first.key);
  assert.equal(first.props.access.isCurrent(), false);
  entry.dispose();
});

test("static Share route accepts only the two site locales and has generic private metadata", async () => {
  const route = load("app/store/orders/share/[locale]/page.tsx", {
    "next/navigation": {notFound() {throw Error("404");}},
    "../../../../NFVApp": {NFVApp: "NFVApp"},
    "@/screens/store/SharedStoreOrderEntry": {SharedStoreOrderEntry: "SharedStoreOrderEntry"},
  });
  for (const [locale, title] of [["vi", "Đơn hàng chia sẻ"], ["en", "Shared order"]]) {
    const props = {
      params: Promise.resolve({locale}),
      get searchParams() {assert.fail("Share route must never read a query credential");},
    };
    const page = await route.default(props);
    assert.equal(page.type, "NFVApp");
    assert.equal(page.props.initialPage, "order-share");
    assert.equal(page.props.initialLocale, locale);
    const main = page.props.children;
    assert.equal(main.type, "main");
    assert.equal(main.props.children.type, "SharedStoreOrderEntry");
    assert.deepEqual({...main.props.children.props}, {locale});
    const metadata = await route.generateMetadata(props);
    assert.deepEqual({...metadata.robots}, {index: false, follow: false});
    assert.equal(metadata.title, title);
    assert.equal(metadata.referrer, "no-referrer");
    assert.equal(metadata.alternates, undefined);
    assert.equal(metadata.openGraph, undefined);
  }
  await assert.rejects(route.default({params: Promise.resolve({locale: "fr"})}), /404/);
});

test("route classification and locale navigation keep Share and the existing private routes distinct", () => {
  const nav = loadStoreModule(source("src/data/main-navigation.ts"));
  const {syncLocaleRoute} = loadStoreModule(source("src/lib/browser-navigation.ts"));
  const id = "11111111-1111-4111-8111-111111111111";
  assert.equal(nav.localScreenFromPath("/store/orders/share/vi"), "order-share");
  assert.equal(nav.localScreenFromPath("/store/orders/share/en/"), "order-share");
  assert.equal(nav.localScreenFromPath("/store/orders/share/fr"), null);
  assert.equal(nav.localScreenFromPath(`/store/orders/${id}/vi`), "order-detail");
  assert.equal(nav.localScreenFromPath(`/account/csa-rounds/${id}/en`), "csa-round-selection");
  assert.equal(nav.navigationHrefForPage("order-detail", "en", "csa", id), `/store/orders/${id}/en?from=csa`);
  assert.equal(nav.navigationItemForPage("order-share"), undefined);

  for (const [from, to] of [["vi", "en"], ["en", "vi"]]) {
    const calls = [];
    assert.equal(syncLocaleRoute({location: {
      pathname: `/store/orders/share/${from}`,
      hash: hashA,
      replace: href => calls.push(href),
      assign: () => assert.fail("Locale change should use the existing replace behavior"),
    }}, to), true);
    assert.deepEqual(calls, [`/store/orders/share/${to}${hashA}`]);
  }
});

test("the Owner route still requires a UUID and the sitemap publishes no Share entries", async () => {
  const owner = load("app/store/orders/[id]/[locale]/page.tsx", {
    "next/navigation": {notFound() {throw Error("404");}},
    "../../../../NFVApp": {NFVApp: "NFVApp"},
    "@/screens/store/StoreOrderDetail": {StoreOrderDetail: "StoreOrderDetail"},
  });
  await assert.rejects(owner.default({params: Promise.resolve({id: "share", locale: "en"})}), /404/);
  const sitemap = load("app/sitemap.ts", {
    "@/config/site-brand": {SITE_ORIGIN: "https://nfv.example"},
    "@/lib/public-workshop": {getPublicContentOrigin: () => null},
    "@/lib/sitemap-workshops": {getSitemapWorkshops: () => assert.fail("No workshop origin is configured")},
  });
  const pages = await sitemap.default();
  assert.equal(pages.some(page => page.url === "https://nfv.example/store/vi"), true);
  assert.ok(pages.every(page => !page.url.includes("/store/orders/share/")));
});

test("the Share shell renders its child once across auth states and cannot fall back to gated Owner Detail", () => {
  const props = {initialPage: "order-share", initialLocale: "en"};
  const child = element("SharedStoreOrderEntry", {locale: "en"});
  const ui = {page: "order-share", locale: "en", addressEditing: false, orderDateOpen: false, giftIntent: null};
  const auth = {status: "guest"};
  const tags = new Proxy({}, {get: (_target, name) => name});
  const imports = new Proxy({
    react: {useEffect() {}},
    "@/state/NFVContext": {NFVProvider: "NFVProvider", useNFV: () => ({ui, patch() {}})},
    "@/auth/AuthProvider": {AuthProvider: "AuthProvider", useAuth: () => auth},
    "@/components/account/referral-floating-action-model": loadStoreModule(source("src/components/account/referral-floating-action-model.ts")),
    "@/shell/legacy-screens": loadStoreModule(source("src/shell/legacy-screens.ts")),
    "@/data/shell-copy": loadStoreModule(source("src/data/shell-copy.ts")),
  }, {
    has: (target, name) => name in target || name.startsWith("@/"),
    get: (target, name) => target[name] ?? tags,
  });
  const {NFVClientApp} = load("app/NFVClientApp.tsx", imports);
  const childrenFor = children => {
    const body = NFVClientApp({...props, children}).props.children.props.children.props.children;
    const app = body.type(body.props);
    const [shell, ...rest] = app.props.children;
    const overlays = rest.find(element => element?.props?.className === "nfv-legacy-type");
    assert.equal(shell.type, "AppShell");
    // A legacy child renders its own main, so the shell content is a div with the old type. Without
    // a child the Store list shows, which the shell treats as a rebuilt screen.
    assert.equal(shell.props.contentAs, children ? "div" : undefined);
    assert.equal(shell.props.contentClassName, children ? "nfv-legacy-type" : undefined);
    return [shell.props.header, shell.props.children, shell.props.footer, ...rest.filter(element => element !== overlays), ...overlays.props.children].filter(Boolean);
  };
  for (const status of ["guest", "checking", "authenticated", "error", "expired"]) {
    auth.status = status;
    const children = childrenFor(child);
    assert.equal(children.filter(element => element === child).length, 1);
    assert.ok(children.some(element => element.type === "SiteHeader"));
    assert.ok(children.some(element => element.type === "SiteFooter"));
    assert.ok(children.every(element => !["AuthGate", "OrderDetail", "StoriesWidget", "ReferralFloatingAction"].includes(element.type)));
    assert.ok(childrenFor(undefined).every(element => !["AuthGate", "OrderDetail"].includes(element.type)));
  }
});
