import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { cssRules, declares } from "./helpers/css-rules.mjs";
import { parseHtml } from "./helpers/dom.mjs";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const h = React.createElement;
const { AdaptiveDialog } = loadUiModule("src/ui/shared/AdaptiveDialog.tsx");
const { FloatingButton } = loadUiModule("src/ui/shared/FloatingButton.tsx");
const { FallbackImage } = loadUiModule("src/ui/shared/FallbackImage.tsx");
const { MediaSplit } = loadUiModule("src/ui/shared/MediaSplit.tsx");
const { PageIntro } = loadUiModule("src/ui/shared/PageIntro.tsx");
const { returnFocus } = loadUiModule("src/ui/shared/return-focus.ts");
const { SidePanel, SidePanelMessage } = loadUiModule("src/ui/shared/SidePanel.tsx");
const { StoryCard, StoryGrid } = loadUiModule("src/ui/stories/StoryCard.tsx");
const { StoryDetails, StoryText } = loadUiModule("src/ui/stories/StoryDetails.tsx");
const { StoryFilters } = loadUiModule("src/ui/stories/StoryFilters.tsx");

const noop = () => {};
const settle = (act) => act(() => new Promise((resolve) => setTimeout(resolve, 300)));
const escape = (act, window, target) =>
  act(async () =>
    target.dispatchEvent(
      new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    ),
  );
const narrow = (window) => {
  window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
};

test("SidePanel names itself and its close button, and its footer stays out of the scroll", async () => {
  let closed = 0;
  const panel = h(
    SidePanel,
    {
      opened: true,
      title: "Những câu chuyện",
      closeLabel: "Đóng danh sách",
      onClose: () => closed++,
      footer: h("a", { href: "/all" }, "Xem tất cả"),
    },
    h("p", { id: "content" }, "Nội dung"),
  );
  await mountUi(panel, async ({ document, act }) => {
    const dialog = document.querySelector('[role="dialog"]');
    assert.equal(
      document.getElementById(dialog.getAttribute("aria-labelledby")).textContent,
      "Những câu chuyện",
    );
    const scroll = document.querySelector("#content").parentElement;
    assert.equal(scroll.className, "scroll");
    assert.equal(scroll.querySelector("a"), null);
    assert.equal(document.querySelector('a[href="/all"]').parentElement.className, "footer");
    await act(async () => dialog.querySelector('button[aria-label="Đóng danh sách"]').click());
    assert.equal(closed, 1);
  });
});

test("SidePanel leaves Escape alone while another dialog lies on top", async () => {
  for (const closeOnEscape of [undefined, false]) {
    let closed = 0;
    const panel = h(
      SidePanel,
      { opened: true, title: "T", closeLabel: "Đóng", closeOnEscape, onClose: () => closed++ },
      "Nội dung",
    );
    await mountUi(panel, async ({ document, window, act }) => {
      await escape(act, window, document.body);
      assert.equal(closed, closeOnEscape === false ? 0 : 1);
    });
  }
});

test("SidePanelMessage puts loading at the top and the others in the middle", () => {
  const placement = (props) =>
    parseHtml(renderUi(h(SidePanelMessage, props))).querySelector("[data-placement]").dataset
      .placement;
  assert.equal(placement({ state: "loading", title: "Đang tải" }), "top");
  assert.equal(placement({ state: "empty", title: "Trống", description: "Chưa có" }), "middle");
});

for (const [name, prepare] of [
  ["dialog", undefined],
  ["sheet", narrow],
]) {
  test(`AdaptiveDialog above lies one level higher as a ${name}`, async () => {
    for (const [above, level] of [
      [undefined, "var(--nfv-z-overlay)"],
      [true, "calc(var(--nfv-z-overlay) + 1)"],
    ]) {
      // Mounted closed: the shape is settled before it opens.
      let open;
      function Probe() {
        const [opened, setOpened] = React.useState(false);
        open = () => setOpened(true);
        return h(
          AdaptiveDialog,
          { opened, title: "T", closeLabel: "Đóng", above, onClose: noop },
          (sheet) => h("p", null, sheet ? "sheet" : "dialog"),
        );
      }
      await mountUi(
        h(Probe),
        async ({ document, act }) => {
          await act(async () => open());
          await settle(act);
          assert.equal(document.querySelector('[role="dialog"] p').textContent, name);
          const styles = [...document.querySelectorAll('[style*="z-index"]')].map((node) =>
            node.getAttribute("style"),
          );
          assert.ok(styles.length > 0);
          for (const style of styles) assert.ok(style.includes(level), style);
        },
        { prepare },
      );
    }
  });
}

test("MediaSplit is a named keyboard stop only when asked", () => {
  const split = (props) =>
    parseHtml(
      renderUi(h(MediaSplit, { media: h("i"), stacked: false, ...props }, h("p", null, "Chữ"))),
    ).firstElementChild;
  const named = split({ stopLabel: "Lan" });
  assert.equal(named.getAttribute("role"), "group");
  assert.equal(named.getAttribute("aria-label"), "Lan");
  assert.equal(named.tabIndex, 0);
  assert.equal(named.hasAttribute("data-stacked"), false);
  const plain = split({ stacked: true });
  for (const name of ["role", "aria-label", "tabindex"])
    assert.equal(plain.hasAttribute(name), false, name);
  assert.ok(plain.hasAttribute("data-stacked"));
});

test("returnFocus takes the focus from the body or a dialog, and from nothing else", async () => {
  const page = h(
    "div",
    null,
    h("button", { id: "opener" }),
    h("button", { id: "other" }),
    h("div", { role: "dialog" }, h("button", { id: "inside" })),
  );
  await mountUi(page, async ({ document }) => {
    const opener = document.querySelector("#opener");
    const from = (selector) => {
      document.activeElement.blur();
      if (selector) document.querySelector(selector).focus();
      returnFocus(opener);
      return document.activeElement.id;
    };
    assert.equal(from(null), "opener");
    assert.equal(from("#inside"), "opener");
    assert.equal(from("#other"), "other");
    document.activeElement.blur();
    returnFocus(undefined);
    assert.equal(document.activeElement, document.body);
  });
});

test("FallbackImage hands on the sizes of the picture", () => {
  const image = parseHtml(
    renderUi(h(FallbackImage, { src: "/s.jpg", srcSet: "/s.jpg 480w", sizes: "72px", alt: "" })),
  ).querySelector("img");
  assert.equal(image.getAttribute("srcset"), "/s.jpg 480w");
  assert.equal(image.getAttribute("sizes"), "72px");
});

const story = (props) => ({
  picture: { src: "/lan.jpg", srcSet: "/lan.jpg 480w" },
  tag: { tone: "success", label: "Nông dân" },
  quote: "Đất đã sống lại.",
  name: "Chị Lan",
  byline: "Trồng rau · Ba Vì",
  labels: { button: "Đọc câu chuyện", open: "Đọc câu chuyện của Chị Lan" },
  onOpen: noop,
  ...props,
});
const card = (props) =>
  parseHtml(renderUi(h(StoryGrid, { title: "Câu chuyện" }, h(StoryCard, story(props)))));
const count = (page, text) => page.textContent.split(text).length - 1;

for (const layout of ["feature", "card", "row"]) {
  test(`StoryCard as a ${layout} reads each text once and opens by one named button`, () => {
    const page = card({ layout });
    assert.equal(page.querySelector("h2").textContent, "Câu chuyện");
    assert.equal(page.querySelector("h3").textContent, "Chị Lan");
    assert.equal(page.querySelector("q").textContent, "Đất đã sống lại.");
    for (const text of ["Chị Lan", "Trồng rau · Ba Vì", "Đất đã sống lại."])
      assert.equal(count(page, text), 1, text);
    const [button, ...others] = page.querySelectorAll("button");
    assert.deepEqual(others, []);
    // The visible words are part of the name, for people who speak to press it (WCAG 2.5.3).
    assert.equal(button.getAttribute("aria-label"), "Đọc câu chuyện của Chị Lan");
    assert.ok(button.getAttribute("aria-label").includes(button.textContent));
    assert.equal(button.textContent, layout === "row" ? "Chị Lan" : "Đọc câu chuyện");
    // Nothing else is replaced by a label.
    assert.deepEqual([...page.querySelectorAll("[aria-label]")], [button]);
    assert.equal(count(page, "Nông dân"), layout === "row" ? 0 : 1);
  });
}

test("StoryCard asks for a picture as wide as it draws it", () => {
  const sizes = (props) => card(props).querySelector("img").getAttribute("sizes");
  assert.equal(sizes({ layout: "row" }), "72px");
  assert.equal(sizes({ layout: "feature" }), "(min-width: 768px) 320px, 100vw");
  assert.equal(sizes(), "(min-width: 1280px) 420px, (min-width: 768px) 50vw, 100vw");
  assert.equal(sizes({ pictureSizes: "420px" }), "420px");
});

test("StoryCard draws the quote mark without a picture and for one that fails", async () => {
  assert.ok(card({ picture: undefined }).querySelector('[data-icon="quote"]'));
  const opened = [];
  const list = h(StoryGrid, { title: "T" }, h(StoryCard, story({ onOpen: (b) => opened.push(b) })));
  await mountUi(list, async ({ document, window, act }) => {
    assert.equal(document.querySelector('[data-icon="quote"]'), null);
    await act(async () => document.querySelector("img").dispatchEvent(new window.Event("error")));
    assert.equal(document.querySelector("img"), null);
    assert.ok(document.querySelector('[data-icon="quote"]'));
    const button = document.querySelector("button");
    await act(async () => button.click());
    assert.deepEqual(opened, [button]);
  });
});

// Mantine moves a pressed button by a pixel. A transform would shrink the target over the card to
// the button, and a press beside it would no longer end where it began.
test("the whole card stays the target of its button, pressed too", () => {
  const sheet = cssRules("src/ui/stories/StoryCard.module.css");
  declares(sheet, ".open.open", { position: "static", overflow: "visible" });
  declares(sheet, ".open.open:active", { transform: "none" });
});

test("a feature takes the whole row, with the picture beside the text until 768 px", () => {
  const sheet = cssRules("src/ui/stories/StoryCard.module.css");
  const feature = '.root.root[data-layout="feature"]';
  const narrow = { container: "nfv (max-width: 767px)" };
  declares(sheet, feature, { "grid-column": "1 / -1", "flex-direction": "row" });
  declares(sheet, feature, { "flex-direction": "column" }, narrow);
  declares(sheet, '.root[data-layout="feature"] .media', { width: "13.75rem" });
  declares(sheet, '.root[data-layout="feature"] .media', { width: "auto" }, narrow);
});

test("the button of a story lies at the right: beside the person in a feature, else on its own", () => {
  const sheet = cssRules("src/ui/stories/StoryCard.module.css");
  declares(sheet, ".open.open", { "align-self": "flex-end", flex: "none" });
  const footer = card({ layout: "feature" }).querySelector("button").parentElement;
  assert.equal(footer.textContent, "Chị LanTrồng rau · Ba VìĐọc câu chuyện");
  assert.equal(footer.previousElementSibling.textContent, "Đất đã sống lại.");
  assert.equal(
    card().querySelector("button").previousElementSibling.textContent,
    "Đất đã sống lại.",
  );
});

test("PageIntro stands at the left when asked, and in the middle otherwise", () => {
  const align = (props) =>
    parseHtml(renderUi(h(PageIntro, { title: "T", description: "D", ...props }))).firstElementChild
      .dataset.align;
  assert.equal(align(), undefined);
  assert.equal(align({ align: "start" }), "start");
});

test("StoryFilters says how many stories there are, once for each reader", () => {
  const filters = (countText) =>
    parseHtml(
      renderUi(
        h(StoryFilters, {
          label: "Lọc",
          value: "all",
          options: [{ value: "all", label: "Tất cả" }],
          countText,
          onChange: noop,
        }),
      ),
    );
  const page = filters("12 câu chuyện");
  assert.equal(page.querySelector("[aria-live]").textContent, "12 câu chuyện");
  assert.equal(page.querySelector('[aria-hidden="true"]').textContent, "12 câu chuyện");
  assert.equal(count(page, "12 câu chuyện"), 2);
  // The region stays while the stories load, so the next count is read out.
  assert.equal(filters().querySelector("[aria-live]").textContent, "");
  assert.equal(filters().querySelector('[aria-hidden="true"]'), null);
});

test("StoryFilters marks the chosen one and never drops the focus", async () => {
  const chosen = [];
  const filters = h(StoryFilters, {
    label: "Lọc câu chuyện",
    value: "farmer",
    options: [
      { value: "all", label: "Tất cả" },
      { value: "farmer", label: "Nông dân" },
    ],
    onChange: (value) => chosen.push(value),
  });
  await mountUi(filters, async ({ document, act }) => {
    const group = document.querySelector('[role="group"]');
    assert.equal(group.getAttribute("aria-label"), "Lọc câu chuyện");
    const buttons = [...group.querySelectorAll("button")];
    assert.deepEqual(
      buttons.map((button) => [button.getAttribute("aria-pressed"), button.disabled]),
      [
        ["false", false],
        ["true", false],
      ],
    );
    await act(async () => buttons[0].click());
    assert.deepEqual(chosen, ["all"]);
  });
});

test("StoryDetails shows the person, the quote and the story with its line breaks", () => {
  const { tag, quote, name, byline, picture } = story();
  const details = (props, children) =>
    parseHtml(
      renderUi(h(StoryDetails, { tag, quote, name, byline, stacked: false, ...props }, children)),
    );
  const page = details(
    { picture: { ...picture, alt: "Ảnh của Chị Lan" } },
    h(StoryText, null, "Dòng một\n\nDòng hai"),
  );
  assert.equal(page.querySelector("h3").textContent, "Chị Lan");
  assert.equal(page.querySelector("blockquote").textContent, "Đất đã sống lại.");
  assert.match(
    page.textContent,
    /Trồng rau · Ba Vì.*Nông dân.*Đất đã sống lại\.Dòng một\n\nDòng hai/s,
  );
  assert.equal(page.querySelector("img").alt, "Ảnh của Chị Lan");
  // Wide enough for the height the picture fills beside a long story.
  assert.equal(page.querySelector("img").getAttribute("sizes"), "820px");
  assert.equal(page.querySelector('[role="group"]').getAttribute("aria-label"), "Chị Lan");
  declares(cssRules("src/ui/stories/StoryDetails.module.css"), ".story", {
    "white-space": "pre-wrap",
  });
  const waiting = details({}, h("p", { id: "state" }, "Đang tải"));
  assert.ok(waiting.querySelector("#state"));
  assert.ok(waiting.querySelector('[data-icon="quote"]'));
});

test("the quote of a story and of an article are one look", () => {
  const sheet = cssRules("src/ui/shared/Quote.module.css");
  declares(sheet, ".quote", { color: "var(--nfv-primary)" });
  assert.doesNotMatch(
    JSON.stringify(cssRules("src/ui/shared/RichText.module.css")),
    /border-inline-start/,
  );
});

test("FloatingButton is a link with an address, otherwise a button that opens a dialog", async () => {
  const link = parseHtml(
    renderUi(
      h(FloatingButton, {
        side: "right",
        variant: "outline",
        label: "Giới thiệu bạn bè",
        icon: h("i"),
        iconOnlyWhenNarrow: true,
        href: "/account/vi?tab=referrals",
      }),
    ),
  ).querySelector("a");
  assert.equal(link.getAttribute("href"), "/account/vi?tab=referrals");
  // Hidden from sight on a phone only, never from screen readers.
  assert.equal(link.getAttribute("aria-label"), "Giới thiệu bạn bè");
  assert.equal(link.querySelector("[aria-hidden]"), null);

  const openers = [];
  for (const expanded of [false, true]) {
    const button = h(FloatingButton, {
      side: "left",
      variant: "filled",
      label: "Lời chứng",
      icon: h("i"),
      expanded,
      onOpen: (opener) => openers.push(opener),
    });
    await mountUi(button, async ({ document, act }) => {
      const node = document.querySelector("button");
      assert.equal(node.textContent, "Lời chứng");
      assert.equal(node.getAttribute("aria-haspopup"), "dialog");
      assert.equal(node.getAttribute("aria-expanded"), String(expanded));
      await act(async () => node.click());
      assert.equal(openers.at(-1), node);
    });
  }
});

test("the floating buttons lie above the header and below every overlay", () => {
  const { nfvCssVariablesResolver, nfvTheme } = loadUiModule("src/ui/theme/theme.ts");
  const { variables } = nfvCssVariablesResolver(nfvTheme);
  const z = (name) => Number(variables[`--nfv-z-${name}`]);
  assert.ok(z("floating") > z("header"));
  assert.ok(z("floating") < z("overlay"));
  declares(cssRules("src/ui/shared/FloatingButton.module.css"), ".root.root", {
    position: "fixed",
    "z-index": "var(--nfv-z-floating)",
  });
});

test("the sign-in dialog of the CSA page lies above the floating buttons", () => {
  const { zIndex } = loadUiModule("src/ui/theme/tokens.ts").nfvTokens;
  const css = (name) => readFileSync(new URL(`../app/styles/${name}.css`, import.meta.url), "utf8");
  const [, dialog] = css("20-history-and-catalog").match(/\.filter-sheet\{[^}]*z-index:(\d+)/);
  assert.ok(Number(dialog) > zIndex.floating);
  // The dialog is inside the page: a stacking context there would keep it below the buttons.
  const [, page] = css("13-csa").match(/^\.nfv-csa\{([^}]*)\}/m);
  assert.doesNotMatch(page, /isolation|z-index|transform|filter|opacity|contain/);
});
