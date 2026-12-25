import assert from "node:assert/strict";
import test from "node:test";
import { cssRules, declares, rule } from "./helpers/css-rules.mjs";
import { click, parseHtml } from "./helpers/dom.mjs";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const h = React.createElement;
const ui = (name) => loadUiModule(`src/ui/commerce/account/${name}.tsx`)[name];
const css = (name) => cssRules(`src/ui/commerce/account/${name}.module.css`);
const medium = { container: "nfv (max-width: 1279px)" };

const navigation = {
  title: "Tài khoản",
  items: [
    { id: "orders", label: "Đơn hàng", href: "/account/vi?tab=orders", icon: "orders" },
    { id: "address", label: "Địa chỉ", href: "/account/vi?tab=address", icon: "address" },
  ],
  activeId: "orders",
  logout: {
    label: "Đăng xuất",
    action: "/auth/logout?locale=vi",
    fields: { sessionBinding: "binding-1" },
  },
};
const nav = (props) => h(ui("AccountNavigation"), { ...navigation, variant: "sidebar", ...props });
const frame = (props) =>
  h(
    ui("AccountFrame"),
    {
      title: "Tài khoản",
      navigation,
      hubOpen: false,
      back: { label: "Về tài khoản", href: "/account/vi" },
      contentLabel: "Đơn hàng",
      ...props,
    },
    h("p", null, "pane"),
  );

test("navigation rows are links; modified clicks are left to the browser", async () => {
  const calls = [];
  const onSelect = (id, event) => {
    event.preventDefault();
    calls.push(id);
  };
  await mountUi(nav({ onSelect }), async ({ document, window, act }) => {
    const row = document.querySelector('[data-item="address"]');
    assert.equal(row.localName, "a");
    assert.equal(row.getAttribute("href"), "/account/vi?tab=address");
    const press = async (init) => {
      let prevented;
      await act(async () => (prevented = click(window, row, init)));
      return prevented;
    };
    for (const init of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }]) {
      assert.equal(await press(init), false, JSON.stringify(init));
    }
    assert.deepEqual(calls, []);
    assert.equal(await press(), true);
    assert.deepEqual(calls, ["address"]);
  });
});

// Static markup has no React handlers, so this is also what works before hydration.
test("logout posts its fields", () => {
  for (const variant of ["sidebar", "hub"]) {
    const form = parseHtml(renderUi(nav({ variant }))).querySelector("form");
    assert.equal(form.method, "post");
    assert.equal(form.getAttribute("action"), "/auth/logout?locale=vi");
    const fields = new form.ownerDocument.defaultView.FormData(form);
    assert.deepEqual([...fields], [["sessionBinding", "binding-1"]]);
    const button = form.querySelector("button");
    assert.equal(button.type, "submit");
    assert.equal(button.textContent, "Đăng xuất");
  }
});

test("the frame holds the page's h1, both ways to navigate and the named pane", () => {
  for (const hubOpen of [true, false]) {
    const body = parseHtml(renderUi(frame({ hubOpen })));
    assert.deepEqual(
      [...body.querySelectorAll("h1")].map((node) => node.textContent),
      ["Tài khoản"],
    );
    // The hub and the back link never exist together, so neither can be reached beside the other.
    assert.deepEqual(
      [...body.querySelectorAll("nav")].map((node) => node.dataset.state),
      hubOpen ? ["sidebar", "hub"] : ["sidebar"],
    );
    const back = [...body.querySelectorAll("a")].filter(
      (node) => node.textContent === "Về tài khoản",
    );
    assert.equal(back.length, hubOpen ? 0 : 1);
    // The pane stays mounted behind the hub.
    const pane = body.querySelector("section");
    assert.equal(pane.getAttribute("aria-label"), "Đơn hàng");
    assert.equal(pane.textContent, "pane");
    const ids = [...body.querySelectorAll("[id]")].map((node) => node.id);
    assert.equal(new Set(ids).size, ids.length);
  }
});

test("the frame shows sidebar and pane when wide, hub or pane when narrow", () => {
  const sheet = css("AccountFrame");
  for (const hubOpen of [true, false]) {
    const body = parseHtml(renderUi(frame({ hubOpen })));
    assert.ok(body.querySelector('.sidebar > nav[data-state="sidebar"]'));
    assert.ok(body.querySelector(`.narrow > ${hubOpen ? 'nav[data-state="hub"]' : "a"}`));
    assert.equal(body.querySelector("section.content").matches("[data-hub-open]"), hubOpen);
  }
  // Wide: whatever `hubOpen` is.
  declares(sheet, ".root", { display: "flex", gap: "var(--mantine-spacing-xl)" });
  assert.notEqual(rule(sheet, ".sidebar").display, "none");
  assert.notEqual(rule(sheet, ".content").display, "none");
  assert.deepEqual(rule(sheet, ".content[data-hub-open]"), {});
  // Below 1280 px: one column, and the pane gives way to an open hub only.
  declares(
    sheet,
    ".root",
    { "flex-direction": "column", gap: "var(--mantine-spacing-lg)" },
    medium,
  );
  declares(sheet, ".narrow", { display: "flex" }, medium);
  declares(sheet, ".content[data-hub-open]", { display: "none" }, medium);
  assert.notEqual(rule(sheet, ".content", medium).display, "none");
  assert.ok(
    sheet.every(({ at }) => at.every((atRule) => atRule === `@container ${medium.container}`)),
  );
});

test("the hidden navigation is display none", () => {
  const sheet = css("AccountFrame");
  declares(sheet, ".narrow", { display: "none" });
  declares(sheet, ".sidebar", { display: "none" }, medium);
});

test("the frame is a page container of its own", () => {
  const container = parseHtml(renderUi(frame())).firstElementChild;
  assert.equal(container.className, "container");
  assert.ok(container.firstElementChild.classList.contains("page"));
});

test("the refs give the element that hides and the focusable pane; the pane survives the hub", async () => {
  const sidebarRef = React.createRef();
  const contentRef = React.createRef();
  let setHubOpen;
  function Screen() {
    const [hubOpen, set] = React.useState(false);
    setHubOpen = set;
    return frame({ hubOpen, sidebarRef, contentRef });
  }
  await mountUi(h(Screen), async ({ document, act }) => {
    assert.ok(sidebarRef.current.classList.contains("sidebar"));
    contentRef.current.focus();
    assert.ok(document.activeElement === document.querySelector("section"));
    const pane = document.querySelector("section p");
    await act(async () => setHubOpen(true));
    assert.ok(document.querySelector("section p") === pane);
    // Where the screen returns the focus after going back.
    const row = document.querySelector('[data-state="hub"] [data-item="orders"]');
    row.focus();
    assert.ok(document.activeElement === row);
  });
});

test("the preview shows the frame at each width with the hub open and closed", () => {
  const { previewSections } = loadUiModule("src/ui/preview/UiPreview.tsx");
  const page = parseHtml(renderUi(previewSections.find(({ id }) => id === "1f").render()));
  const titles = [...page.querySelectorAll("h3")].map((node) => node.textContent);
  for (const width of ["Wide", "Medium", "Narrow"]) {
    for (const state of ["hub", "tab"]) {
      assert.ok(titles.includes(`AccountFrame · ${width} · ${state}`), `${width} ${state}`);
    }
  }
});
