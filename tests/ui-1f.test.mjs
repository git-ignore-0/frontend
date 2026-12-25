import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const h = React.createElement;
const ui = (name) => loadUiModule(`src/ui/commerce/account/${name}.tsx`)[name];
const css = (name) => read(`src/ui/commerce/account/${name}.module.css`);
const rule = (sheet, selector) =>
  sheet.match(
    new RegExp(`(?:^|\\n)${selector.replace(/[.[\]()*+?^$|]/g, "\\$&")} \\{([^}]*)\\}`),
  )?.[1] ?? "";
const press = (act, element) => act(async () => element.click());
const byText = (document, text) =>
  [...document.querySelectorAll("button")].find((node) => node.textContent === text);
const buttons = (html) =>
  [...html.matchAll(/<button[^>]*>[\s\S]*?<\/button>/g)].map(([tag]) => tag);
const button = (html, label) => buttons(html).find((tag) => tag.includes(label));
const links = (html) => [...html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)].map(([tag]) => tag);
const link = (html, label) => links(html).find((tag) => tag.includes(label));

const ICONS = [
  ["orders", "Đơn hàng", "shopping-bag"],
  ["profile", "Hồ sơ cá nhân", "user"],
  ["address", "Địa chỉ", "map-pin"],
  ["csa", "CSA của tôi", "leaf"],
  ["rewards", "Điểm thưởng", "star"],
  ["redeem", "Đổi quà", "gift"],
  ["referral", "Giới thiệu bạn bè", "users"],
];
const ITEMS = ICONS.map(([id, label]) => ({ id, label, icon: id, href: `/account/vi?tab=${id}` }));
const nav = (props) =>
  h(ui("AccountNavigation"), {
    title: "Tài khoản",
    items: ITEMS,
    activeId: "csa",
    variant: "sidebar",
    logout: { label: "Đăng xuất", action: "/logout", fields: {} },
    ...props,
  });

test("AccountNavigation sidebar lists every item with its icon and marks the active page", () => {
  const html = renderUi(nav());
  assert.match(html, /<nav[^>]*data-state="sidebar"/);
  const titleId = html.match(/aria-labelledby="([^"]+)"/)[1];
  assert.match(html, new RegExp(`id="${titleId}"[^>]*>Tài khoản<`));
  for (const [, label, icon] of ICONS) {
    assert.ok(link(html, label).includes(`data-icon="${icon}"`), label);
  }
  assert.ok(button(html, "Đăng xuất").includes('data-icon="logout"'));
  assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1);
  assert.match(link(html, "CSA của tôi"), /aria-current="page"/);
  assert.doesNotMatch(html, /data-direction="right"/);
  assert.ok(html.indexOf("Giới thiệu bạn bè") < html.indexOf("divider"));
  assert.ok(html.indexOf("divider") < html.indexOf("Đăng xuất"));
});

test("AccountNavigation hub has a chevron on each item but logout, and no active row", () => {
  const html = renderUi(nav({ variant: "hub" }));
  assert.match(html, /<nav[^>]*data-state="hub"/);
  assert.equal((html.match(/data-direction="right"/g) ?? []).length, ITEMS.length);
  assert.doesNotMatch(button(html, "Đăng xuất"), /data-direction/);
  assert.doesNotMatch(html, /aria-current/);
});

test("AccountNavigation renders without an active item", () => {
  const html = renderUi(nav({ activeId: undefined }));
  assert.doesNotMatch(html, /aria-current/);
  assert.equal(links(html).length, ITEMS.length);
  assert.equal(buttons(html).length, 1);
});

const gift = (props) =>
  h(
    "ul",
    null,
    h(ui("GiftItem"), {
      title: "Quà tặng NFV",
      points: "100 điểm",
      redeemLabel: "Đổi quà",
      available: true,
      onRedeem() {},
      ...props,
    }),
  );
const SHORT = { available: false, shortText: "Thiếu 50 điểm" };

test("GiftItem available shows its texts and an enabled filled button", () => {
  const html = renderUi(gift());
  for (const text of ["Quà tặng NFV", "100 điểm"]) assert.ok(html.includes(text), text);
  const redeem = button(html, "Đổi quà");
  assert.match(redeem, /data-variant="filled"/);
  assert.doesNotMatch(redeem, /disabled/);
  // Several items share the button text; the gift name tells them apart.
  const titleId = redeem.match(/aria-describedby="([^"]+)"/)[1];
  assert.match(html, new RegExp(`id="${titleId}"[^>]*>Quà tặng NFV<`));
});

test("GiftItem shows the gift icon, or the picture, which the name describes", async () => {
  const bare = renderUi(gift());
  assert.match(bare, /data-icon="gift"[^>]*width="36"/);
  assert.doesNotMatch(bare, /<img/);
  await mountUi(gift({ imageSrc: "/g.jpg" }), async ({ document, act }) => {
    const picture = document.querySelector("img");
    assert.equal(picture.getAttribute("src"), "/g.jpg");
    assert.equal(picture.getAttribute("alt"), "");
    assert.equal(document.querySelector('[data-icon="gift"]'), null);
    await act(async () => picture.dispatchEvent(new document.defaultView.Event("error")));
    assert.equal(document.querySelector("img"), null);
    assert.ok(document.querySelector('[data-icon="gift"]'));
  });
});

test("GiftItem short of points stays focusable, says why and cannot redeem", async () => {
  const html = renderUi(gift(SHORT));
  const redeem = button(html, "Đổi quà");
  // Not natively disabled, so a keyboard reaches it and hears why.
  assert.doesNotMatch(redeem, /\sdisabled=""/);
  assert.match(redeem, /aria-disabled="true"/);
  assert.match(redeem, /data-disabled="true"/);
  const shortId = redeem.match(/aria-describedby="\S+ ([^"]+)"/)[1];
  assert.match(html, new RegExp(`id="${shortId}"[^>]*>Thiếu 50 điểm<`));
  const pressed = [];
  const onRedeem = (element) => pressed.push(element.textContent);
  await mountUi(gift({ ...SHORT, onRedeem }), async ({ document, act }) => {
    await press(act, byText(document, "Đổi quà"));
  });
  assert.deepEqual(pressed, []);
  await mountUi(gift({ onRedeem }), async ({ document, act }) => {
    await press(act, byText(document, "Đổi quà"));
  });
  assert.deepEqual(pressed, ["Đổi quà"]);
});

test("AccountNavigation CSS: 280 wide sidebar, rows compact and large, subheading title", () => {
  const sheet = css("AccountNavigation");
  assert.match(
    rule(sheet, '.root[data-state="sidebar"]'),
    /width: var\(--nfv-account-sidebar-width\);/,
  );
  assert.match(rule(sheet, '.root[data-state="hub"]'), /width: 100%;/);
  assert.match(rule(sheet, ".row"), /height: var\(--nfv-control-compact\);/);
  assert.match(rule(sheet, ".row"), /padding: 0 var\(--nfv-space-10\);/);
  assert.match(rule(sheet, '.root[data-state="hub"] .row'), /height: var\(--nfv-control-large\);/);
  assert.match(rule(sheet, '.row[aria-current="page"]'), /background: var\(--nfv-soft\);/);
  assert.match(rule(sheet, ".title"), /font: var\(--nfv-font-subheading\);/);
  const { nfvTokens } = loadUiModule("src/ui/theme/tokens.ts");
  assert.deepEqual({ ...nfvTokens.type.subheading }, { size: 16, lineHeight: 24, weight: 600 });
  const { nfvCssVariablesResolver } = loadUiModule("src/ui/theme/theme.ts");
  const { variables } = nfvCssVariablesResolver();
  assert.equal(variables["--nfv-account-sidebar-width"], "calc(17.5rem * var(--mantine-scale))");
  assert.equal(
    variables["--nfv-font-subheading"],
    `600 calc(1rem * var(--mantine-scale))/${24 / 16} var(--mantine-font-family)`,
  );
});

test("account cards CSS: 8 radius, 12 padding, square gift pictures, 34 high button", () => {
  const card = rule(read("src/ui/shared/Card.module.css"), ".card");
  assert.match(card, /padding: var\(--nfv-card-padding\);/);
  assert.match(card, /border-radius: var\(--mantine-radius-md\);/);
  assert.match(card, /border: 1px solid var\(--nfv-border\);/);
  assert.match(card, /gap: var\(--mantine-spacing-sm\);/);
  const sheet = css("GiftItem");
  assert.match(rule(sheet, ".item"), /min-height: 6rem;/);
  assert.match(rule(sheet, ".media"), /width: 4\.5rem;\s*height: 4\.5rem;/);
  assert.match(rule(sheet, ".summary .media"), /width: 3\.5rem;\s*height: 3\.5rem;/);
  assert.match(rule(sheet, ".picture"), /object-fit: cover;/);
  assert.match(rule(sheet, ".main"), /overflow-wrap: anywhere;/);
  assert.match(rule(sheet, ".item .action[data-disabled]"), /border-color: var\(--nfv-border\);/);
  // The button takes the theme's default control height.
  assert.match(renderUi(gift()), /--button-height:calc\(2\.125rem/);
});

test("UiPreview shows every 1f state", () => {
  const { UiPreview } = loadUiModule("src/ui/preview/UiPreview.tsx");
  const html = renderUi(h(UiPreview));
  const section = html.slice(html.indexOf('<section id="1f"'));
  assert.match(section, /<h2[^>]*>1f · Account<\/h2>/);
  for (const node of ["8:505", "396:318", "379:18035"]) assert.ok(section.includes(node), node);
  for (const state of ["sidebar", "hub"]) {
    assert.ok(section.includes(`data-state="${state}"`), state);
  }
});
