import assert from "node:assert/strict";
import test from "node:test";
import { cssRules, declares } from "./helpers/css-rules.mjs";
import { parseHtml } from "./helpers/dom.mjs";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const h = React.createElement;
const { PageIntro } = loadUiModule("src/ui/shared/PageIntro.tsx");
const { RichText } = loadUiModule("src/ui/shared/RichText.tsx");
const { WorkshopCard } = loadUiModule("src/ui/workshops/WorkshopCard.tsx");
const { WorkshopDetailLayout } = loadUiModule("src/ui/workshops/WorkshopDetailLayout.tsx");
const { WorkshopFacts } = loadUiModule("src/ui/workshops/WorkshopFacts.tsx");
const { WorkshopSection } = loadUiModule("src/ui/workshops/WorkshopSection.tsx");

const draw = (component, props, ...children) =>
  parseHtml(renderUi(h(component, props, ...children)));

test("PageIntro draws one title, with an icon only when it gets one", () => {
  const intro = { title: "Workshop", description: "Gặp gỡ và thực hành" };
  const plain = draw(PageIntro, intro);
  assert.equal(plain.querySelector("h1").textContent, "Workshop");
  assert.equal(plain.querySelector("p").textContent, "Gặp gỡ và thực hành");
  assert.ok(!plain.querySelector("[aria-hidden]"));
  const withIcon = draw(PageIntro, { ...intro, icon: "🌱", titleAs: "h2" });
  assert.ok(!withIcon.querySelector("h1"));
  assert.equal(withIcon.querySelector("h2 [aria-hidden='true']").textContent.trim(), "🌱");
});

const card = (props) => ({
  href: "/workshops/living-soil/vi",
  title: "Đất sống",
  summary: "Quan sát đất và hệ rễ",
  date: {
    dateTime: "2026-11-12T10:00:00+07:00",
    day: "12",
    month: "Th 11",
    label: "12/11/2026 · 10:00–11:00",
  },
  status: { tone: "success", label: "Sắp diễn ra" },
  openLabel: "Xem chi tiết",
  openAriaLabel: "Xem chi tiết: Đất sống",
  ...props,
});

test("WorkshopCard shows each text once, one status and one time", () => {
  const page = draw(WorkshopCard, card());
  const count = (value) => page.textContent.split(value).length - 1;
  for (const value of ["Đất sống", "Quan sát đất và hệ rễ", "Th 11", "Sắp diễn ra"])
    assert.equal(count(value), 1, value);
  const times = page.querySelectorAll("time");
  assert.equal(times.length, 1);
  assert.equal(times[0].getAttribute("datetime"), "2026-11-12T10:00:00+07:00");
  assert.equal(times[0].textContent, "12/11/2026 · 10:00–11:00");
  // The tile repeats that date for the eye only.
  assert.equal(page.querySelector(".tile").getAttribute("aria-hidden"), "true");
  assert.equal(page.querySelector(".tile").textContent, "Th 1112");
});

test("WorkshopCard opens from its title and from a button named with the title", () => {
  const page = draw(WorkshopCard, card());
  const links = [...page.querySelectorAll("a")];
  assert.deepEqual(
    links.map((link) => link.getAttribute("href")),
    ["/workshops/living-soil/vi", "/workshops/living-soil/vi"],
  );
  assert.ok(page.querySelector("h3 a") === links[0]);
  assert.equal(links[1].getAttribute("aria-label"), "Xem chi tiết: Đất sống");
  assert.equal(links[1].textContent, "Xem chi tiết");
  assert.ok(!page.querySelector("svg"), "the button is its text alone");
});

test("WorkshopCard names the language of a text in another one, and says so", () => {
  const same = draw(WorkshopCard, card());
  assert.ok(!same.querySelector("[lang]"));
  assert.equal(same.querySelectorAll("p").length, 1);
  const page = draw(WorkshopCard, card({ lang: "en", note: "Chỉ có bằng tiếng Anh" }));
  const [summary, note] = page.querySelectorAll("p");
  assert.equal(page.querySelector("h3").getAttribute("lang"), "en");
  assert.equal(summary.getAttribute("lang"), "en");
  assert.equal(note.textContent, "Chỉ có bằng tiếng Anh");
  assert.ok(!note.closest("[lang]"));
});

// The bar has the colour of the "success" badge, which would vanish in it.
test("every status stands out from the date bar of a narrow WorkshopCard", () => {
  const sheet = cssRules("src/ui/workshops/WorkshopCard.module.css");
  declares(sheet, ".tile", { background: "var(--nfv-soft)" });
  const narrow = { container: "nfv (max-width: 767px)" };
  declares(sheet, ".meta > .status", { background: "var(--nfv-surface)" }, narrow);
});

test("WorkshopSection is named by its title and shows the count beside it", () => {
  const page = draw(WorkshopSection, { title: "Lịch workshop", count: "2 buổi" }, h("i", null));
  const section = page.querySelector("section");
  const title = page.querySelector("h2");
  assert.equal(section.getAttribute("aria-labelledby"), title.id);
  assert.equal(title.textContent, "Lịch workshop");
  assert.equal(title.nextElementSibling.textContent, "2 buổi");
  assert.ok(section.querySelector("i"));
});

const facts = (props) => ({
  label: "Thông tin workshop",
  items: [
    { id: "status", label: "Trạng thái", value: "Sắp diễn ra" },
    { id: "date", label: "Thời gian", value: h("time", null, "12/11/2026") },
  ],
  ...props,
});

test("WorkshopFacts is a named list, without a button until registration is open", () => {
  const page = draw(WorkshopFacts, facts());
  assert.equal(page.querySelector("aside").getAttribute("aria-label"), "Thông tin workshop");
  assert.deepEqual(
    [...page.querySelectorAll("dl > div")].map((row) =>
      [...row.children].map((x) => x.textContent),
    ),
    [
      ["Trạng thái", "Sắp diễn ra"],
      ["Thời gian", "12/11/2026"],
    ],
  );
  assert.ok(!page.querySelector("a"));
  assert.ok(page.querySelector("aside.card.large.raised"), "the shared card, with its own spacing");
});

test("the register button opens a new tab and says so aloud", () => {
  const register = {
    href: "https://example.com/register",
    label: "Đăng ký",
    ariaLabel: "Đăng ký (mở trong tab mới)",
  };
  const link = draw(WorkshopFacts, facts({ register })).querySelector("a");
  assert.equal(link.getAttribute("href"), register.href);
  assert.equal(link.target, "_blank");
  assert.match(link.rel, /noopener/);
  assert.equal(link.getAttribute("aria-label"), register.ariaLabel);
  assert.equal(link.textContent, "Đăng ký");
  assert.ok(link.querySelector('[data-icon="external-link"]'));
});

const layout = (props) => ({
  back: { label: "Quay lại", href: "/workshops/vi" },
  status: { tone: "warning", label: "Đang diễn ra" },
  title: "Living soil",
  summary: "Observe the soil",
  facts: h("aside", null, "facts"),
  children: h("p", null, "body"),
  ...props,
});

test("WorkshopDetailLayout has one title, the way back and no notice by default", () => {
  const page = draw(WorkshopDetailLayout, layout());
  assert.equal(page.querySelectorAll("h1").length, 1);
  assert.ok(!page.querySelector("main"));
  assert.deepEqual(
    [...page.querySelectorAll("a")].map((link) => link.getAttribute("href")),
    ["/workshops/vi"],
  );
  assert.ok(!page.querySelector("[lang]"));
  // The facts come first, as a narrow screen shows them.
  const order = page.querySelector("aside").compareDocumentPosition(page.querySelector("article"));
  assert.ok(order & page.ownerDocument.defaultView.Node.DOCUMENT_POSITION_FOLLOWING);
});

test("WorkshopDetailLayout names the language of the workshop, not of the notice about it", () => {
  const notice = {
    text: "Chỉ có bằng tiếng Anh",
    link: { label: "Đọc bản gốc", href: "/workshops/living-soil/en" },
  };
  const page = draw(WorkshopDetailLayout, layout({ lang: "en", notice }));
  for (const selector of ["h1", "h1 + p", "article"])
    assert.equal(page.querySelector(selector).getAttribute("lang"), "en", selector);
  const link = [...page.querySelectorAll("a")].at(-1);
  assert.equal(link.textContent, "Đọc bản gốc");
  assert.equal(link.getAttribute("data-variant"), "outline");
  assert.equal(link.getAttribute("href"), "/workshops/living-soil/en");
  assert.ok(!link.closest("[lang]"));
  assert.ok(page.textContent.includes("Chỉ có bằng tiếng Anh"));
});

const text = (value, marks) => ({ type: "text", text: value, marks });
const link = (href) => [{ type: "link", attrs: { href } }];
const DOCUMENT = {
  type: "doc",
  content: [
    { type: "blockquote", content: [{ type: "paragraph", content: [text("Trích dẫn")] }] },
    { type: "image", attrs: { src: "https://example.com/soil.webp", alt: "Đất" } },
    { type: "image", attrs: { src: "javascript:alert(1)" } },
    {
      type: "paragraph",
      content: [
        text("xấu", link("javascript:alert(1)")),
        text("tốt", link("https://example.com/")),
        text("thư", link("mailto:a@example.com")),
      ],
    },
  ],
};

test("RichText shows quotes and pictures only with media", () => {
  const plain = draw(RichText, { document: DOCUMENT });
  assert.ok(!plain.querySelector("blockquote, img"));
  assert.doesNotMatch(plain.textContent, /Trích dẫn/);
  const media = draw(RichText, { document: DOCUMENT, media: true });
  assert.equal(media.querySelector("blockquote p").textContent, "Trích dẫn");
  const images = media.querySelectorAll("img");
  assert.equal(images.length, 1);
  assert.equal(images[0].getAttribute("src"), "https://example.com/soil.webp");
  assert.equal(images[0].alt, "Đất");
  assert.equal(images[0].getAttribute("loading"), "lazy");
  // The links follow one rule either way.
  for (const page of [plain, media])
    assert.deepEqual(
      [...page.querySelectorAll("a")].map((item) => item.getAttribute("href")),
      ["https://example.com/", "mailto:a@example.com"],
    );
});

test("a picture of a text that fails leaves nothing behind", async () => {
  await mountUi(
    h(RichText, { document: DOCUMENT, media: true }),
    async ({ document, window, act }) => {
      await act(async () => document.querySelector("img").dispatchEvent(new window.Event("error")));
      assert.ok(!document.querySelector("img"));
      assert.ok(document.querySelector("blockquote"));
    },
  );
});

// The server's page may show a picture, and have it fail, before React listens to its events.
test("a picture that failed before the page came alive is found out too", async () => {
  const prepare = ({ HTMLImageElement, Event }) => {
    const { prototype } = HTMLImageElement;
    const { setAttribute } = prototype;
    Object.defineProperties(prototype, {
      complete: { get: () => true },
      naturalWidth: { get: () => 0 },
      setAttribute: {
        value(name, value) {
          setAttribute.call(this, name, value);
          // Set again on the page, it is asked for again, and fails again.
          if (name === "src" && this.isConnected) this.dispatchEvent(new Event("error"));
        },
      },
    });
  };
  await mountUi(
    h(RichText, { document: DOCUMENT, media: true }),
    async ({ document }) => assert.ok(!document.querySelector("img")),
    { prepare },
  );
});

// Never wider than the text, and a small one keeps its size.
test("a picture of a text keeps its own size", () => {
  declares(cssRules("src/ui/shared/RichText.module.css"), ".picture", {
    width: "auto",
    "max-width": "100%",
    height: "auto",
    "align-self": "flex-start",
  });
});
