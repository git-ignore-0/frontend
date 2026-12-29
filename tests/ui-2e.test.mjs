import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { cssRules, rule } from "./helpers/css-rules.mjs";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const h = React.createElement;
const CSS = "src/ui/shared/CommerceFooter.module.css";
const MEDIUM = "nfv (max-width: 1279px)";
const NARROW = "nfv (max-width: 767px)";

const props = {
  brand: h("i", { id: "logo" }),
  title: "Natural Farming Vietnam",
  description: "Ngôi nhà kiến thức.",
  contact: {
    title: "Kết nối",
    items: [
      { label: "Email", value: "a@example.test", href: "mailto:a@example.test" },
      { label: "Điện thoại", value: "0901 234 567", href: "tel:0901234567" },
    ],
    socials: [
      {
        id: "facebook",
        label: "Facebook",
        href: "https://facebook.example.test/",
        external: true,
        ariaLabel: "Facebook (tab mới)",
      },
    ],
    note: "Dành cho trao đổi.",
  },
  links: [
    { id: "about", label: "Giới thiệu", href: "/about/vi" },
    {
      id: "forum",
      label: "Diễn đàn",
      href: "https://forum.example.test/",
      external: true,
      ariaLabel: "Diễn đàn (tab mới)",
    },
  ],
  legal: "© 2026 NFV.",
  closing: "Đất sống",
  labels: { links: "Liên kết cuối trang", socials: "Mạng xã hội" },
};
const footer = (override) =>
  h(loadUiModule("src/ui/shared/CommerceFooter.tsx").CommerceFooter, { ...props, ...override });

const style = (selector, container) => rule(cssRules(CSS), selector, { container });

test("renders the old footer's sections in order", async () => {
  await mountUi(footer(), async ({ document }) => {
    const root = document.querySelector("footer");
    const about = root.querySelector('section[aria-label="Natural Farming Vietnam"]');
    assert.equal(about.querySelector("#logo + strong").textContent, props.title);
    assert.equal(about.querySelector("p").textContent, props.description);

    // Checkout links to #site-contact.
    const contact = root.querySelector("section#site-contact");
    assert.equal(contact.querySelector("h2").textContent, "Kết nối");
    assert.deepEqual(
      [...contact.querySelectorAll("dl > div")].map((row) => [
        row.querySelector("dt").textContent,
        row.querySelector("dd a").textContent,
        row.querySelector("dd a").getAttribute("href"),
        row.querySelector("dd a").getAttribute("target"),
      ]),
      [
        ["Email", "a@example.test", "mailto:a@example.test", null],
        ["Điện thoại", "0901 234 567", "tel:0901234567", null],
      ],
    );
    assert.equal(contact.lastElementChild.textContent, props.contact.note);

    const socials = contact.querySelector('nav[aria-label="Mạng xã hội"]');
    const links = root.querySelector('nav[aria-label="Liên kết cuối trang"]');
    for (const [link, name] of [
      [socials.querySelector("a"), "Facebook (tab mới)"],
      [links.querySelector('a[href^="https:"]'), "Diễn đàn (tab mới)"],
    ]) {
      assert.equal(link.getAttribute("target"), "_blank");
      assert.equal(link.getAttribute("rel"), "noopener noreferrer");
      assert.equal(link.getAttribute("aria-label"), name);
      assert.equal(
        link.querySelector('svg[data-icon="external-link"]').getAttribute("aria-hidden"),
        "true",
      );
    }
    const internal = links.querySelector('a[href="/about/vi"]');
    for (const name of ["target", "rel", "aria-label"]) {
      assert.equal(internal.getAttribute(name), null, name);
    }
    assert.equal(internal.querySelector("svg"), null);

    const order = [about, contact, links, root.querySelector(".bottom")];
    order.slice(1).forEach((next, index) => {
      assert.ok(order[index].compareDocumentPosition(next) & 4, `section ${index + 1} order`);
    });
    assert.deepEqual(
      [...order[3].children].map((node) => node.textContent),
      [props.legal, props.closing],
    );
  });
});

test("empty contact items and socials render no list and no social nav", () => {
  const html = renderUi(footer({ contact: { ...props.contact, items: [], socials: [] } }));
  assert.doesNotMatch(html, /<dl|Mạng xã hội/);
  assert.equal(html.match(/<nav/g).length, 1);
});

test("layout: three columns from 1280, two plus a link row from 768, one column below", () => {
  const columns = (selector, container) => style(selector, container)["grid-template-columns"];
  assert.equal(columns(".main"), "minmax(0, 1.12fr) minmax(0, 0.88fr) minmax(0, 1.4fr)");
  assert.equal(columns(".links"), "repeat(2, minmax(0, 1fr))");
  assert.equal(columns(".main", MEDIUM), "repeat(2, minmax(0, 1fr))");
  assert.equal(style(".links", MEDIUM)["grid-column"], "1 / -1");
  assert.equal(columns(".links", MEDIUM), "repeat(3, minmax(0, 1fr))");
  assert.equal(columns(".main", NARROW), "minmax(0, 1fr)");
  assert.equal(style(".links", NARROW)["grid-column"], "auto");
  assert.equal(columns(".links", NARROW), "repeat(2, minmax(0, 1fr))");
});

test("style from tokens only", () => {
  const bold = "var(--mantine-font-weight-bold)";
  const white = "var(--mantine-color-white)";
  assert.equal(style(".root").background, "var(--nfv-footer-background)");
  const { nfvCssVariablesResolver } = loadUiModule("src/ui/theme/theme.ts");
  assert.equal(
    nfvCssVariablesResolver().variables["--nfv-footer-background"],
    "color-mix(in srgb, var(--nfv-primary) 86%, black)",
  );
  // In the page flow, so it never covers the content.
  assert.equal(style(".root").position, undefined);
  assert.equal(style(".links").display, "grid");
  assert.equal(style(".root").color, white);
  assert.equal(style(".root").font, "var(--nfv-font-label)");
  assert.equal(style(".root")["font-weight"], "var(--mantine-font-weight-regular)");
  assert.equal(style(".title").font, "var(--nfv-font-subheading)");
  assert.equal(style(".heading").font, "var(--nfv-font-compact-heading)");
  assert.equal(style(".term")["font-weight"], bold);
  assert.equal(style(".socials")["font-weight"], bold);
  assert.equal(style(".links")["font-weight"], "var(--mantine-font-weight-medium)");
  for (const selector of [".description", ".note", ".bottom"]) {
    assert.equal(style(selector).color, "var(--nfv-soft)", selector);
  }
  assert.equal(style(".root a:focus-visible").outline, `2px solid ${white}`);
  assert.equal(style(".inner")["padding-block"], "var(--nfv-space-40) var(--mantine-spacing-xl)");
  assert.equal(
    style(".inner", NARROW)["padding-block"],
    "var(--nfv-space-32) var(--mantine-spacing-lg)",
  );
  const sheet = readFileSync(new URL(`../${CSS}`, import.meta.url), "utf8");
  assert.doesNotMatch(sheet, /#[0-9a-f]{3,8}\b|rgba?\(|font-size/i);
  assert.doesNotMatch(sheet, /font-weight:\s*\d/);
});

test("uses PageContainer for its gutters", () => {
  assert.match(
    renderUi(footer()),
    /<footer class="container root"><div class="gutter"><div class="inner">/,
  );
});
