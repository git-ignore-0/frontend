import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const ts = require("typescript");

function loadAccountRoute() {
  const code = ts.transpileModule(
    readFileSync(resolve(root, "app/account/[locale]/page.tsx"), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } },
  ).outputText;
  const exports = {};
  const navigation = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(resolve(root, "src/data/account-navigation.ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports: navigation });
  const route = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(resolve(root, "src/lib/account-navigation.ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports: route, URLSearchParams, require: () => navigation });
  const NFVApp = Symbol("NFVApp");
  vm.runInNewContext(code, {
    exports,
    require: (id) => {
      if (id === "react/jsx-runtime") return { jsx: (type, props) => ({ type, props }) };
      if (id === "next/navigation") return {
        notFound: () => { throw new Error("not-found"); },
        redirect: (href) => { throw new Error(`redirect:${href}`); },
      };
      if (id === "../../NFVApp") return { NFVApp };
      if (id === "@/data/account-navigation") return navigation;
      if (id === "@/lib/account-navigation") return route;
      if (id === "@/account/referral-presentation") return {
        normalizeReferralCode: (value) => value.trim().toUpperCase(),
        isReferralCode: (value) => value === "NFV2345678",
      };
      if (id === "@/lib/csa-navigation") return {
        csaTrackerHref: (locale) => `/csa/track/${locale}`,
      };
      throw new Error(`Unexpected import ${id}`);
    },
  });
  return { Page: exports.default, NFVApp, ...route };
}

test("account route opens a valid requested tab instead of the mobile hub", async () => {
  const { Page, NFVApp } = loadAccountRoute();
  const result = await Page({
    params: Promise.resolve({ locale: "vi" }),
    searchParams: Promise.resolve({ tab: "csa" }),
  });

  assert.equal(result.type, NFVApp);
  assert.equal(result.props.initialAccountTab, "csa");
  assert.equal(result.props.initialAccountHubOpen, false);
});

test("legacy account CSA tracker route redirects to the public tracker", async () => {
  const { Page } = loadAccountRoute();
  for (const locale of ["vi", "en"]) {
    await assert.rejects(
      Page({
        params: Promise.resolve({ locale }),
        searchParams: Promise.resolve({ tab: "csa-tracker" }),
      }),
      { message: `redirect:/csa/track/${locale}` },
    );
  }
});

test("account route ignores invalid or repeated tab values and keeps the account hub", async () => {
  const { Page } = loadAccountRoute();
  for (const tab of ["admin", ["profile", "orders"]]) {
    const result = await Page({
      params: Promise.resolve({ locale: "en" }),
      searchParams: Promise.resolve({ tab }),
    });
    assert.equal(result.props.initialAccountTab, "orders");
    assert.equal(result.props.initialAccountHubOpen, true);
  }
});

test("account referral route pre-fills only a valid referral code", async () => {
  const { Page } = loadAccountRoute();
  const valid = await Page({
    params: Promise.resolve({ locale: "vi" }),
    searchParams: Promise.resolve({ tab: "referrals", ref: "nfv2345678" }),
  });
  assert.equal(valid.props.initialReferrerCode, "NFV2345678");

  const invalid = await Page({
    params: Promise.resolve({ locale: "vi" }),
    searchParams: Promise.resolve({ tab: "referrals", ref: "NFV23456I8" }),
  });
  assert.equal(invalid.props.initialReferrerCode, "");
});

const VIEWS = [
  [{ tab: "redeem", view: "history" }, true],
  [{ tab: "referrals", view: "history" }, true],
  [{ tab: "redeem" }, false],
  [{ tab: "redeem", view: "other" }, false],
  [{ tab: "redeem", view: ["history", "history"] }, false],
  [{ tab: "rewards", view: "history" }, false],
  [{ view: "history" }, false],
];

test("only Gifts and Referral have a history view, on the server and in the browser alike", async () => {
  const { Page, accountRouteState, accountTabHref } = loadAccountRoute();
  for (const [query, open] of VIEWS) {
    const result = await Page({
      params: Promise.resolve({ locale: "vi" }),
      searchParams: Promise.resolve(query),
    });
    assert.equal(result.props.initialAccountSubView?.kind === "history", open, JSON.stringify(query));
    const search = new URLSearchParams(
      Object.entries(query).flatMap(([key, value]) => [value].flat().map((item) => [key, item])),
    );
    assert.equal(
      accountRouteState({ pathname: "/account/vi", search: `?${search}` }).accountSubView?.kind === "history",
      open,
      `${search}`,
    );
  }
  assert.equal(accountTabHref("vi", "redeem", "", { kind: "history" }), "/account/vi?tab=redeem&view=history");
  assert.equal(accountTabHref("vi", "redeem", "?tab=redeem&view=history"), "/account/vi?tab=redeem");
});

test("changing the language keeps the history view", () => {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(resolve(root, "src/lib/browser-navigation.ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports });
  const moved = [];
  exports.syncLocaleRoute(
    { location: { pathname: "/account/vi", search: "?tab=redeem&view=history", replace: (href) => moved.push(href) } },
    "en",
  );
  assert.deepEqual(moved, ["/account/en?tab=redeem&view=history"]);
});
