import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { cssRules, declares, rule, rulesIn } from "./helpers/css-rules.mjs";
import { click } from "./helpers/dom.mjs";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const h = React.createElement;
const load = () => loadUiModule("src/ui/shared/CommerceHeader.tsx");

const items = [
  { id: "home", label: "Trang chủ", href: "/" },
  {
    id: "forum",
    label: "Diễn đàn",
    href: "https://forum.example.test/",
    external: true,
    ariaLabel: "Diễn đàn (mở trong tab mới)",
  },
];
const menuItems = [{ id: "orders", label: "Đơn hàng", href: "/account/orders" }];
const base = {
  brand: h("i", { id: "logo" }),
  items,
  active: null,
  accountActive: false,
  cartCount: 2,
  labels: {
    cart: "Giỏ hàng",
    account: "Tài khoản",
    navigation: "Điều hướng chính",
    openMenu: "Mở menu",
    menu: "Menu",
    close: "Đóng",
    language: "Ngôn ngữ",
  },
  onNavigate() {},
  onCart() {},
  onAccount() {},
};
const header = (props) => h(load().CommerceHeader, { ...base, ...props });

const MENU_BUTTON = "button[aria-expanded]";
const EXTERNAL = 'a[href="https://forum.example.test/"]';

test("an external link opens a new tab and never calls onNavigate", async () => {
  const calls = [];
  const onNavigate = (id, event) => {
    calls.push(id);
    event.preventDefault();
  };
  await mountUi(header({ onNavigate }), async ({ document, window, act }) => {
    const link = document.querySelector(EXTERNAL);
    assert.equal(link.getAttribute("target"), "_blank");
    assert.equal(link.getAttribute("rel"), "noopener noreferrer");
    assert.equal(link.getAttribute("aria-label"), "Diễn đàn (mở trong tab mới)");
    const icon = link.querySelector('svg[data-icon="external-link"]');
    assert.equal(icon.getAttribute("aria-hidden"), "true");
    const internal = document.querySelector('a[href="/"]');
    for (const name of ["target", "rel", "aria-label"]) {
      assert.equal(internal.getAttribute(name), null, name);
    }
    assert.equal(internal.querySelector("svg"), null);

    for (const init of [{}, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }]) {
      let prevented;
      await act(async () => {
        prevented = click(window, link, init);
      });
      assert.equal(prevented, false, JSON.stringify(init));
    }
    assert.deepEqual(calls, []);
  });
});

test("an external link in the drawer closes it without navigating in the app", async () => {
  const calls = [];
  await mountUi(
    header({ onNavigate: (id) => calls.push(id) }),
    async ({ document, window, act }) => {
      const menu = document.querySelector(MENU_BUTTON);
      await act(async () => menu.click());
      const link = document.querySelector(`[role="dialog"] ${EXTERNAL}`);
      assert.equal(link.getAttribute("target"), "_blank");
      // A modified click keeps the menu, as it does for internal links.
      await act(async () => click(window, link, { ctrlKey: true }));
      assert.equal(menu.getAttribute("aria-expanded"), "true");
      let prevented;
      await act(async () => {
        prevented = click(window, link);
      });
      assert.equal(prevented, false);
      assert.equal(menu.getAttribute("aria-expanded"), "false");
      assert.deepEqual(calls, []);
    },
  );
});

test("cart count over 99 shows 99+ and keeps the real count in its name", () => {
  const badge = (cartCount) => {
    const html = renderUi(header({ cartCount }));
    assert.match(html, new RegExp(`<button[^>]*aria-label="Giỏ hàng \\(${cartCount}\\)"`));
    return html.match(/class="cartCount"[^>]*>([^<]*)</)[1];
  };
  assert.equal(badge(99), "99");
  assert.equal(badge(100), "99+");
  assert.equal(badge(120), "99+");
});

test("the drawer adds menuItems, menuExtra and the language row", async () => {
  const locales = [];
  const navigated = [];
  const props = {
    menuItems,
    menuExtra: h("p", { id: "extra" }, "Xin chào"),
    locale: "vi",
    onLocaleChange: (code) => locales.push(code),
    onNavigate: (id, event) => {
      navigated.push(id);
      event.preventDefault();
    },
  };
  await mountUi(header(props), async ({ document, act }) => {
    // Drawer-only: the closed header has neither.
    assert.equal(document.querySelector('a[href="/account/orders"]'), null);
    assert.equal(document.querySelector("#extra"), null);
    const menu = document.querySelector(MENU_BUTTON);
    await act(async () => menu.click());
    const dialog = document.querySelector('[role="dialog"]');

    const row = dialog.querySelector('[role="group"]');
    const caption = document.getElementById(row.getAttribute("aria-labelledby"));
    assert.equal(caption.textContent, "Ngôn ngữ");
    const buttons = [...row.querySelectorAll("button")];
    assert.deepEqual(
      buttons.map((button) => `${button.textContent}:${button.getAttribute("aria-pressed")}`),
      ["VI:true", "EN:false"],
    );
    const order = [...dialog.querySelectorAll('a, #extra, [role="group"]')].map(
      (node) => node.getAttribute("href") ?? node.id ?? "",
    );
    assert.deepEqual(order.slice(0, 4), [
      "/",
      "https://forum.example.test/",
      "/account/orders",
      "extra",
    ]);
    assert.equal(order.length, 5);

    await act(async () => buttons[1].click());
    assert.deepEqual(locales, ["en"]);
    await act(async () => dialog.querySelector('a[href="/account/orders"]').click());
    assert.deepEqual(navigated, ["orders"]);
    assert.equal(menu.getAttribute("aria-expanded"), "false");
  });
});

test("the menu is a narrow drawer that leaves the page in view", async () => {
  await mountUi(header(), async ({ document, act }) => {
    await act(async () => document.querySelector(MENU_BUTTON).click());
    const root = document.querySelector(".menuDrawer");
    assert.ok(root?.querySelector('[role="dialog"]'), "the class is on the menu's root");
    // An inline size would win over the class.
    assert.equal(root.style.getPropertyValue("--drawer-size"), "");
  });
  const sheet = cssRules("src/ui/shared/CommerceHeader.module.css");
  declares(sheet, ".menuDrawer", { "--drawer-size": "var(--nfv-menu-width)" });
  const { nfvCssVariablesResolver, nfvTheme } = loadUiModule("src/ui/theme/theme.ts");
  assert.match(nfvCssVariablesResolver(nfvTheme).variables["--nfv-menu-width"], /17\.5rem/);
});

test("the drawer has no language row without onLocaleChange", async () => {
  await mountUi(header(), async ({ document, act }) => {
    await act(async () => document.querySelector(MENU_BUTTON).click());
    const dialog = document.querySelector('[role="dialog"]');
    assert.equal(dialog.querySelector('[role="group"]'), null);
    assert.doesNotMatch(dialog.textContent, /Ngôn ngữ/);
  });
});

test("the landmarks, the menu button and the drawer are named separately", async () => {
  await mountUi(header(), async ({ document, act }) => {
    const names = () =>
      [...document.querySelectorAll("nav")].map((nav) => nav.getAttribute("aria-label"));
    assert.deepEqual(names(), ["Điều hướng chính"]);
    const menu = document.querySelector(MENU_BUTTON);
    assert.equal(menu.getAttribute("aria-label"), "Mở menu");
    assert.equal(menu.getAttribute("aria-haspopup"), "dialog");
    const cart = document.querySelector('button[aria-label="Giỏ hàng (2)"]');
    assert.equal(cart.getAttribute("aria-haspopup"), "dialog");

    await act(async () => menu.click());
    assert.deepEqual(names(), ["Điều hướng chính", "Điều hướng chính"]);
    const dialog = document.querySelector('[role="dialog"]');
    const title = document.getElementById(dialog.getAttribute("aria-labelledby"));
    assert.equal(title.textContent, "Menu");
  });
});

test("the brand link draws the header focus ring", () => {
  const css = read("src/ui/shared/CommerceHeader.module.css");
  assert.match(
    css,
    /\.brand a:focus-visible,[^{}]*\{\s*outline: var\(--nfv-focus-ring\);\s*outline-offset: 2px;/,
  );
});

// The loader stubs CSS modules, so the layout is checked in the source.
test("links fold into the menu below 1280 and the header narrows below 768", () => {
  const sheet = cssRules("src/ui/shared/CommerceHeader.module.css");
  const medium = { container: "nfv (max-width: 1279px)" };
  const narrow = { container: "nfv (max-width: 767px)" };
  declares(sheet, ".nav", { display: "none" }, medium);
  declares(sheet, ".menuButton", { display: "inline-flex" }, medium);
  const narrowSelectors = rulesIn(sheet, narrow).flatMap(({ selectors }) => selectors);
  assert.ok(narrowSelectors.length);
  assert.doesNotMatch(narrowSelectors.join(), /\.nav\b|\.menuButton\b/);
  declares(sheet, ".inner", { "min-height": "var(--nfv-header-height-narrow)" }, narrow);
  assert.equal(rule(sheet, ".inner")["min-height"], "var(--nfv-header-height)");

  // The gutters are the shared ones, so the header lines up with the page content.
  assert.match(renderUi(header()), /<header[^>]*><div class="gutter inner">/);
  const layout = read("src/ui/shared/Layout.module.css");
  for (const size of ["wide", "medium", "narrow"]) {
    assert.ok(layout.includes(`var(--nfv-gutter-${size})`), size);
  }
});
