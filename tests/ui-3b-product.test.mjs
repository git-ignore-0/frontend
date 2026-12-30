import assert from "node:assert/strict";
import test from "node:test";
import { cssRules, declares, rule } from "./helpers/css-rules.mjs";
import { parseHtml } from "./helpers/dom.mjs";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const h = React.createElement;
const ui = (name) => loadUiModule(`src/ui/commerce/store/${name}.tsx`)[name];
const ProductPurchase = ui("ProductPurchase");
const ProductDetailLayout = ui("ProductDetailLayout");

const purchase = (props) =>
  h(ProductPurchase, {
    title: "Cải xanh",
    priceText: "20.000đ",
    unitText: "/ 500 g",
    control: h("input", { "aria-label": "Số lượng", "aria-describedby": "bound" }),
    canAdd: true,
    onAdd() {},
    boundText: "Tối đa 20 gói",
    boundTone: "muted",
    boundId: "bound",
    lineAmountText: "20.000đ",
    suppliers: [],
    labels: {
      control: "Số lượng",
      add: "Thêm vào giỏ hàng",
      lineAmount: "Tiền hàng",
      suppliers: "Nông trại cung cấp",
    },
    ...props,
  });
const render = (element) => parseHtml(renderUi(element));

test("the title is the only h1 and empty blocks leave nothing", () => {
  const bare = render(purchase());
  assert.deepEqual(
    [...bare.querySelectorAll("h1")].map((node) => node.textContent),
    ["Cải xanh"],
  );
  assert.deepEqual(
    [...bare.querySelectorAll("p")].map((node) => node.textContent),
    ["20.000đ/ 500 g", "Số lượng", "Tối đa 20 gói", "Tiền hàng20.000đ"],
  );
  assert.equal(bare.querySelector("section"), null);
  // Under a page that already has its h1, the title steps down.
  assert.equal(
    render(purchase({ titleAs: "h2" })).querySelector("h1, h2").outerHTML,
    '<h2 class="title">Cải xanh</h2>',
  );
  assert.equal(bare.querySelector("span.badge"), null);

  const full = render(
    purchase({
      badge: "1 điểm · Rau củ",
      subtitle: "Canh tác tự nhiên",
      shortDescription: "Rau trồng không hoá chất.",
      notice: "Nội dung đang hiển thị bằng ngôn ngữ có sẵn.",
    }),
  );
  const texts = [...full.querySelectorAll("p, span")].map((node) => node.textContent);
  for (const text of [
    "1 điểm · Rau củ",
    "Canh tác tự nhiên",
    "Rau trồng không hoá chất.",
    "Nội dung đang hiển thị bằng ngôn ngữ có sẵn.",
  ])
    assert.ok(texts.includes(text), text);
});

test("the bound line names the add button and switches tone", () => {
  const body = render(purchase({ boundTone: "error", boundText: "Hết hàng", canAdd: false }));
  const button = [...body.querySelectorAll("button")].find(
    (node) => node.textContent === "Thêm vào giỏ hàng",
  );
  const bound = body.querySelector(`#${button.getAttribute("aria-describedby")}`);
  assert.equal(bound.textContent, "Hết hàng");
  assert.equal(bound.getAttribute("role"), "status");
  assert.equal(bound.dataset.tone, "error");
  assert.equal(button.getAttribute("aria-disabled"), "true");
});

test("a double press adds once and keeps focus", async () => {
  let adds = 0;
  function Page() {
    const [canAdd, setCanAdd] = React.useState(true);
    return purchase({
      canAdd,
      onAdd: () => {
        adds += 1;
        setCanAdd(false);
      },
    });
  }
  await mountUi(h(Page), async ({ document, act }) => {
    const button = [...document.querySelectorAll("button")].find(
      (node) => node.textContent === "Thêm vào giỏ hàng",
    );
    button.focus();
    // Each press is its own browser event; React renders the refusal in between.
    await act(async () => button.click());
    await act(async () => button.click());
    assert.equal(adds, 1);
    assert.equal(document.activeElement, button);
    assert.equal(button.getAttribute("aria-disabled"), "true");
  });
});

test("suppliers read as a sentence, link to their farm, hidden when empty", () => {
  const body = render(
    purchase({
      suppliers: [
        {
          id: "a",
          prefix: "Trồng bởi",
          name: "Nông trại A",
          location: "Hà Nội",
          href: "/farm-a",
        },
        { id: "b", prefix: "Từ", name: "Nông trại B" },
      ],
    }),
  );
  const list = body.querySelector("ul");
  assert.equal(list.getAttribute("aria-label"), "Nông trại cung cấp");
  assert.deepEqual(
    [...list.querySelectorAll("li")].map((node) => node.textContent),
    ["Trồng bởi Nông trại A, Hà Nội", "Từ Nông trại B"],
  );
  assert.deepEqual(
    [...list.querySelectorAll("a")].map((node) => [node.textContent, node.getAttribute("href")]),
    [["Nông trại A", "/farm-a"]],
  );
  assert.equal(render(purchase()).querySelector("ul"), null);
});

const layout = (props) =>
  h(ProductDetailLayout, {
    breadcrumb: [
      { id: "store", label: "Cửa hàng", href: "/store/vi" },
      { id: "category", label: "Rau ăn lá", href: "/store/vi?category_id=c1" },
    ],
    current: "Cải xanh",
    breadcrumbLabel: "Đường dẫn",
    gallery: h("figure", null, "gallery"),
    purchase: h("aside", null, "purchase"),
    ...props,
  });

test("breadcrumb links lead to the store and the category, the product is text", () => {
  const body = render(layout());
  const nav = body.querySelector('nav[aria-label="Đường dẫn"]');
  assert.deepEqual(
    [...nav.querySelectorAll("a")].map((link) => [link.textContent, link.getAttribute("href")]),
    [
      ["Cửa hàng", "/store/vi"],
      ["Rau ăn lá", "/store/vi?category_id=c1"],
    ],
  );
  const current = nav.querySelector('[aria-current="page"]');
  assert.equal(current.tagName, "SPAN");
  assert.equal(current.textContent, "Cải xanh");
  assert.equal(body.querySelector("section"), null);

  const described = render(
    layout({ description: { title: "Thông tin sản phẩm", content: h("p", null, "Mô tả") } }),
  );
  const section = described.querySelector("section");
  assert.equal(section.querySelector("h2").textContent, "Thông tin sản phẩm");
  assert.equal(section.querySelector("p").textContent, "Mô tả");
});

test("layout switches by container query only", () => {
  const sheet = cssRules("src/ui/commerce/store/ProductDetailLayout.module.css");
  declares(sheet, ".overview", { "grid-template-columns": "minmax(0, 32.5rem) minmax(0, 1fr)" });
  declares(
    sheet,
    ".overview",
    { "grid-template-columns": "repeat(2, minmax(0, 1fr))", gap: "var(--mantine-spacing-lg)" },
    {
      container: "nfv (max-width: 1279px)",
    },
  );
  declares(
    sheet,
    ".overview",
    { "grid-template-columns": "minmax(0, 1fr)" },
    {
      container: "nfv (max-width: 767px)",
    },
  );
  // The field and the add button share a line only while both fit.
  declares(cssRules("src/ui/commerce/store/ProductPurchase.module.css"), ".buy", {
    "flex-wrap": "wrap",
  });
  for (const file of ["ProductDetailLayout", "ProductPurchase"])
    assert.ok(
      !cssRules(`src/ui/commerce/store/${file}.module.css`).some(({ at }) =>
        at.some((atRule) => atRule.startsWith("@media")),
      ),
      file,
    );
});

// Measured from the Figma frames 123:5490 / 123:5609 (Wide) and 123:5549 / 123:5660 (Narrow).
test("detail spacing follows the Figma frames", () => {
  const layout = cssRules("src/ui/commerce/store/ProductDetailLayout.module.css");
  const narrow = { container: "nfv (max-width: 767px)" };
  // Breadcrumb, overview and description: 24 apart on Wide, 16 on Narrow.
  declares(layout, ".root", { gap: "var(--mantine-spacing-xl)" });
  declares(layout, ".root", { gap: "var(--mantine-spacing-lg)" }, narrow);
  declares(layout, ".overview", { gap: "var(--nfv-space-40)" });
  declares(layout, ".description", { gap: "var(--mantine-spacing-sm)" });

  const purchase = cssRules("src/ui/commerce/store/ProductPurchase.module.css");
  // Badge, heading, price, short description, controls, divider, suppliers: 12 apart.
  declares(purchase, ".root", { gap: "var(--mantine-spacing-md)" });
  declares(purchase, ".heading", { gap: "var(--mantine-spacing-xs)" });
  declares(purchase, ".price", { gap: "var(--mantine-spacing-sm)" });
  // Label, field row, bound, line amount: 8 apart; the field and the button 8 apart.
  declares(purchase, ".purchase", { gap: "var(--mantine-spacing-sm)" });
  declares(purchase, ".buy", { gap: "var(--mantine-spacing-sm)" });
  declares(purchase, ".amount", { gap: "var(--mantine-spacing-sm)" });
  // Suppliers: rows 8 apart.
  declares(purchase, ".supplierList", { gap: "var(--mantine-spacing-sm)" });
  declares(purchase, ".badge", {
    padding: "var(--mantine-spacing-xs) var(--nfv-space-6)",
  });
});

// Figma text heights name the styles: 17 Caption, 19 Label, 20 Body, 25 Subheading, 41 Title. The
// price row and the line amount row centre their two texts.
test("detail type and alignment follow the Figma frames", () => {
  const layout = cssRules("src/ui/commerce/store/ProductDetailLayout.module.css");
  // The current page is as muted as the links before it.
  declares(layout, ".breadcrumb", {
    color: "var(--nfv-muted)",
    font: "var(--nfv-font-caption)",
  });
  assert.equal(rule(layout, ".current").color, undefined);
  declares(layout, ".descriptionTitle", { font: "var(--nfv-font-subheading)" });
  const column = cssRules("src/ui/commerce/store/ProductPurchase.module.css");
  declares(column, ".title", { font: "var(--nfv-font-title)" });
  declares(column, ".priceValue", { font: "var(--nfv-font-detail-price)" });
  declares(
    column,
    ".priceValue",
    { font: "var(--nfv-font-detail-price-narrow)" },
    { container: "nfv (max-width: 767px)" },
  );
  declares(column, ".unit", { font: "var(--nfv-font-body)" });
  declares(column, ".price", { "align-items": "center" });
  declares(column, ".amount", { "align-items": "center" });
  declares(column, ".amount .label", { color: "var(--nfv-muted)" });
  declares(column, ".amountValue", {
    color: "var(--nfv-ink)",
    font: "var(--nfv-font-subheading)",
  });
  declares(column, ".supplierList li", { font: "var(--nfv-font-body)" });
  declares(column, ".supplierName", { color: "var(--nfv-ink)", font: "var(--nfv-font-label)" });
  const body = render(purchase({ suppliers: [{ id: "a", name: "Nông trại A" }] }));
  assert.equal(body.querySelector("li > span").className, "supplierName");
});

test("the breadcrumb keeps its line and wraps a long name; the divider spans the column", () => {
  const layout = cssRules("src/ui/commerce/store/ProductDetailLayout.module.css");
  declares(layout, ".item", { "line-height": "inherit" });
  declares(layout, ".current", { "white-space": "normal", "overflow-wrap": "anywhere" });
  const body = parseHtml(
    renderUi(
      h(ui("ProductDetailLayout"), {
        breadcrumb: [{ id: "store", label: "Cửa hàng", href: "/store/vi" }],
        current: "Cải xanh",
        breadcrumbLabel: "Đường dẫn điều hướng",
        gallery: null,
        purchase: null,
      }),
    ),
  );
  for (const item of body.querySelectorAll("nav a, nav [aria-current]")) {
    assert.ok(item.classList.contains("item"), item.textContent);
  }
  declares(cssRules("src/ui/commerce/store/ProductPurchase.module.css"), ".divider", {
    "align-self": "stretch",
  });
});

const RichText = loadUiModule("src/ui/shared/RichText.tsx").RichText;
const node = (type, content, extra) => ({ type, content, ...extra });
const text = (value, marks) => ({ type: "text", text: value, marks });
const paragraph = (value) => node("paragraph", [text(value)]);

test("RichText renders headings, marks, lists and line breaks", () => {
  const body = render(
    h(RichText, {
      document: node("doc", [
        node("heading", [text("Bảo quản")], { attrs: { level: 3 } }),
        node("paragraph", [
          text("Mát", [{ type: "bold" }, { type: "italic" }]),
          { type: "hardBreak" },
          text("Khô"),
        ]),
        node("orderedList", [node("listItem", [paragraph("Một")])], { attrs: { start: 3 } }),
        node("bulletList", [node("listItem", [paragraph("Hai")])]),
      ]),
    }),
  );
  const root = body.firstElementChild;
  assert.equal(root.className, "root");
  assert.equal(root.querySelector("h3").textContent, "Bảo quản");
  assert.equal(root.querySelector("em > strong").textContent, "Mát");
  assert.ok(root.querySelector("p br"));
  assert.equal(root.querySelector("ol").getAttribute("start"), "3");
  assert.equal(root.querySelector("ul li").textContent, "Hai");
});

test("RichText keeps only safe links and drops media and unknown blocks", () => {
  const link = (href) => text(href, [{ type: "link", attrs: { href } }]);
  const body = render(
    h(RichText, {
      document: node("doc", [
        node("paragraph", [
          link("javascript:alert(1)"),
          link("https://example.com/path"),
          link("/store"),
          link("mailto:a@example.com"),
        ]),
        { type: "image", attrs: { src: "https://example.com/a.webp" } },
        node("blockquote", [paragraph("Quote")]),
      ]),
    }),
  );
  const hrefs = [...body.querySelectorAll("a")].map((a) => a.getAttribute("href"));
  assert.deepEqual(hrefs, ["https://example.com/path", "mailto:a@example.com"]);
  // A web link opens in a new tab without handing over the page.
  const web = body.querySelector('a[href^="https"]');
  assert.equal(web.getAttribute("target"), "_blank");
  assert.equal(web.getAttribute("rel"), "noreferrer");
  assert.equal(body.querySelector('a[href^="mailto"]').getAttribute("target"), null);
  assert.equal(body.querySelector("img, blockquote"), null);
  assert.doesNotMatch(body.textContent, /Quote/);
});

test("RichText shows plain text as one paragraph with its line breaks", () => {
  const body = render(h(RichText, { text: "<b>Một</b>\nHai\n\nBa" }));
  const paragraphs = body.querySelectorAll("p");
  assert.equal(paragraphs.length, 1);
  assert.equal(paragraphs[0].textContent, "<b>Một</b>\nHai\n\nBa");
  assert.equal(body.querySelector("b"), null);
});

// Body text, Subheading and Compact heading from the tokens; paragraphs keep their line breaks.
test("RichText prose comes from the tokens", () => {
  const sheet = cssRules("src/ui/shared/RichText.module.css");
  declares(sheet, ".root", {
    color: "var(--nfv-ink)",
    font: "var(--nfv-font-body)",
    "overflow-wrap": "anywhere",
  });
  declares(sheet, ".root h2", { font: "var(--nfv-font-subheading)" });
  declares(sheet, ".root h3", { font: "var(--nfv-font-compact-heading)" });
  declares(sheet, ".root h4", { font: "var(--nfv-font-compact-heading)" });
  // The editor's spaces and line breaks stay in headings and paragraphs.
  for (const tag of ["h2", "h3", "h4", "p"])
    declares(sheet, `.root ${tag}`, { "white-space": "pre-wrap" });
  // Blocks inside a list item or a quote sit as close as the items.
  declares(sheet, ".root :is(li, blockquote) > * + *", {
    "margin-top": "var(--mantine-spacing-xs)",
  });
  declares(sheet, ".root a", { color: "var(--nfv-primary)" });
  assert.ok(!sheet.some(({ at }) => at.some((atRule) => atRule.startsWith("@media"))));
});
