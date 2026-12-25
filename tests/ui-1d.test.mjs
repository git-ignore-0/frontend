import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const rule = (css, selector) => {
  const start = css.indexOf(`\n${selector} {`);
  assert.ok(start >= 0, selector);
  return css.slice(start, css.indexOf("}", start));
};
const h = React.createElement;
const loadQuantity = () =>
  loadUiModule("src/ui/commerce/cart/QuantitySelector.tsx").QuantitySelector;
const loadWeight = () => loadUiModule("src/ui/commerce/cart/WeightInput.tsx").WeightInput;

// These components use no hooks, so calling it gives the element tree with its handlers.
function find(node, match) {
  if (Array.isArray(node)) return node.flatMap((child) => find(child, match));
  if (!React.isValidElement(node)) return [];
  return [...(match(node) ? [node] : []), ...find(node.props.children, match)];
}

const quantity = {
  value: 2,
  min: 1,
  max: 5,
  limitMessage: "Tối đa 5 sản phẩm",
  labels: { decrease: "Giảm số lượng", increase: "Tăng số lượng" },
  onChange() {},
};
const renderQuantity = (props) => renderUi(h(loadQuantity(), { ...quantity, ...props }));
const button = (html, label) =>
  html.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`))?.[0];
// aria-disabled keeps the button focusable; a native `disabled` would drop keyboard focus.
const isDisabled = (html, label) => {
  const tag = button(html, label);
  assert.doesNotMatch(tag, /\sdisabled=""/, label);
  return /aria-disabled="true"/.test(tag);
};
const press = (props) => {
  const changes = [];
  const tree = loadQuantity()({ ...quantity, ...props, onChange: (value) => changes.push(value) });
  for (const node of find(tree, (element) => element.type === "button")) node.props.onClick();
  return changes;
};

test("QuantitySelector has two labelled buttons around an announced value", () => {
  const html = renderQuantity();
  for (const label of ["Giảm số lượng", "Tăng số lượng"]) {
    assert.match(button(html, label), /type="button"/);
    assert.equal(isDisabled(html, label), false, label);
  }
  assert.match(html, /<output class="value">2<\/output>/);
  assert.match(html, /data-state="default"/);
  assert.doesNotMatch(html, /Tối đa/);
});

test("QuantitySelector at min disables decrease only", () => {
  const html = renderQuantity({ value: 1 });
  assert.equal(isDisabled(html, "Giảm số lượng"), true);
  assert.equal(isDisabled(html, "Tăng số lượng"), false);
});

test("QuantitySelector AtLimit disables increase and announces the limit message", () => {
  for (const value of [5, 6]) {
    const html = renderQuantity({ value });
    assert.match(html, /data-state="atLimit"/);
    assert.equal(isDisabled(html, "Tăng số lượng"), true);
    assert.equal(isDisabled(html, "Giảm số lượng"), false);
    assert.match(html, /<div aria-live="polite"><p class="limit">Tối đa 5 sản phẩm<\/p><\/div>/);
  }
});

test("QuantitySelector AtLimit without a message has no caption", () => {
  const html = renderQuantity({ value: 5, limitMessage: undefined });
  assert.match(html, /data-state="atLimit"/);
  assert.doesNotMatch(html, /class="limit"/);
});

test("QuantitySelector buttons report the next value", () => {
  assert.deepEqual(press(), [1, 3]);
});

test("QuantitySelector blocked buttons report nothing", () => {
  assert.deepEqual(press({ value: 1 }), [2]);
  assert.deepEqual(press({ value: 5 }), [4]);
});

test("QuantitySelector brings an out-of-range value back inside the bounds", () => {
  assert.deepEqual(press({ value: 9 }), [5]);
  assert.deepEqual(press({ value: 0 }), [1]);
});

test("QuantitySelector disabled blocks both buttons and keeps them focusable", () => {
  const html = renderQuantity({ disabled: true });
  assert.equal(isDisabled(html, "Giảm số lượng"), true);
  assert.equal(isDisabled(html, "Tăng số lượng"), true);
  assert.deepEqual(press({ disabled: true }), []);
});

// The loader stubs CSS modules, so the Figma geometry is checked in the source.
test("QuantitySelector follows the 7:46 geometry and its AtLimit look", () => {
  const css = read("src/ui/commerce/cart/QuantitySelector.module.css");
  assert.match(rule(css, ".stepper"), /width: 8\.5rem;[^}]*height: var\(--nfv-control-default\);/);
  assert.match(rule(css, ".button"), /width: 2\.4375rem;/);
  assert.match(rule(css, ".value"), /width: 3\.375rem;/);
  assert.match(rule(css, ".separator"), /width: 1px;[^}]*height: 1\.25rem;/);
  // Figma AtLimit: only a button at its bound turns grey, not one the cart has locked.
  assert.match(
    rule(css, ".button[data-disabled]"),
    /background: var\(--nfv-disabled\);[^}]*color: var\(--nfv-muted\);/,
  );
});

const weight = {
  value: "",
  unitLabel: "kg",
  label: "Khối lượng",
  decimalSeparator: ",",
  onChange() {},
};
const renderWeight = (props) => renderUi(h(loadWeight(), { ...weight, ...props }));
const input = (html) => html.match(/<input [^>]*>/)[0];

test("WeightInput is a decimal text field named with its unit", () => {
  const html = renderWeight();
  assert.match(input(html), /type="text"/);
  assert.match(input(html), /inputMode="decimal"/);
  assert.match(input(html), /aria-label="Khối lượng \(kg\)"/);
  assert.doesNotMatch(input(html), /aria-invalid="true"/);
  assert.match(html, /<span[^>]*aria-hidden="true"[^>]*>kg<\/span>/);
});

test("WeightInput shows the parent's text as is, including a decimal comma", () => {
  for (const value of ["1,5", "0,25", "0,"]) {
    assert.match(input(renderWeight({ value })), new RegExp(`value="${value}"`));
  }
});

test("WeightInput Invalid marks the field and describes it with the caption", () => {
  const html = renderWeight({ value: "0,25", error: "0,5 – 5 kg" });
  assert.match(input(html), /aria-invalid="true"/);
  const id = input(html).match(/aria-describedby="([^"]+)"/)[1];
  assert.match(html, new RegExp(`<p[^>]*id="${id}"[^>]*>0,5 – 5 kg</p>`));
});

const typedEvent = (value, selectionStart = value.length) => ({
  currentTarget: { value, selectionStart, ownerDocument: {} },
});

test("WeightInput lets only a well-formed weight be typed", (t) => {
  // The caret is put back on the next frame; only the mounted test below checks it.
  globalThis.requestAnimationFrame = () => 0;
  t.after(() => delete globalThis.requestAnimationFrame);
  const changes = [];
  const field = (separator) =>
    find(
      loadWeight()({
        ...weight,
        decimalSeparator: separator,
        onChange: (value) => changes.push(value),
      }),
      (element) => element.props.inputMode === "decimal",
    )[0];
  const vi = field(",");
  for (const typed of ["0,25", "0,5kg", "abc", "1.2 x", "1,2,3", "0,12345", "123456789", ","]) {
    vi.props.onChange(typedEvent(typed));
  }
  field(".").props.onChange(typedEvent("1,5"));
  assert.deepEqual(changes, ["0,25", "0,5", "", "1,2", "1,23", "0,123", "1234567", ",", "1.5"]);
});

test("WeightInput takes one pasted row and leaves several rows out", () => {
  const changes = [];
  const tree = loadWeight()({
    ...weight,
    value: "12",
    onChange: (value) => changes.push(value),
  });
  const [field] = find(tree, (element) => element.props.inputMode === "decimal");
  const paste = (text) => {
    let prevented = false;
    field.props.onPaste({
      clipboardData: { getData: () => text },
      currentTarget: { selectionStart: 1, selectionEnd: 2 },
      preventDefault: () => (prevented = true),
    });
    return prevented;
  };
  assert.equal(paste("5"), false);
  assert.equal(paste("3\r\n4"), true);
  assert.equal(paste("0,5 kg\n"), true);
  assert.equal(paste("\r\n3\n4\r\n"), true);
  assert.deepEqual(changes, ["10,5"]);
});

test("WeightInput keeps the caret where a dropped character was typed", async () => {
  function Parent() {
    const [value, setValue] = React.useState("12");
    return h(loadWeight(), { ...weight, value, onChange: setValue });
  }
  await mountUi(h(Parent), async ({ document, window, act }) => {
    const field = document.querySelector('input[inputmode="decimal"]');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    await act(async () => {
      field.focus();
      setter.call(field, "1a2");
      field.setSelectionRange(2, 2);
      field.dispatchEvent(new window.Event("input", { bubbles: true }));
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 5)));
    assert.equal(field.value, "12");
    assert.equal(field.selectionStart, 1);
  });
});

test("WeightInput invalid draws the error border without its own caption", () => {
  const html = renderWeight({ value: "0,25", invalid: true, describedBy: "bound" });
  assert.match(input(html), /aria-invalid="true"/);
  assert.match(input(html), /aria-describedby="bound"/);
  assert.doesNotMatch(html, /<p\b/);
});

test("WeightInput describedBy is added to the error caption", () => {
  const html = renderWeight({ error: "Sai định dạng", describedBy: "bound" });
  const ids = input(html)
    .match(/aria-describedby="([^"]+)"/)[1]
    .split(" ");
  assert.equal(ids.length, 2);
  assert.equal(ids[1], "bound");
  assert.match(html, new RegExp(`<p[^>]*id="${ids[0]}"[^>]*>Sai định dạng</p>`));
});

test("WeightInput disabled disables the field", () => {
  assert.match(input(renderWeight({ disabled: true })), /\sdisabled=""/);
  assert.doesNotMatch(input(renderWeight()), /\sdisabled=""/);
});

test("WeightInput follows the 7:57 geometry", () => {
  const css = read("src/ui/commerce/cart/WeightInput.module.css");
  assert.match(rule(css, ".wrapper"), /width: 8\.5rem;/);
  assert.match(rule(css, ".root .input"), /font: var\(--nfv-font-body\);/);
  assert.match(rule(css, ".unit"), /color: var\(--nfv-muted\);/);
});

const loadCartItem = () => loadUiModule("src/ui/commerce/cart/CartItem.tsx").CartItem;
const item = {
  name: "Cải xanh",
  imageSrc: "/cai-xanh.jpg",
  metaText: "Tối đa 20 gói",
  priceText: "20.000 ₫ / gói",
  totalText: "40.000 ₫",
  control: h("span", { "data-control": true }, "control"),
  state: "ready",
  message: "Thông tin thay đổi",
  labels: { remove: "Xóa", reload: "Tải lại", reloading: "Đang xử lý…" },
  onRemove() {},
  onReload() {},
};
const renderItem = (props) => renderUi(h(loadCartItem(), { ...item, ...props }));
const announced = (html) => html.match(/<span[^>]*aria-live="polite"[^>]*>([^<]*)<\/span>/)[1];
const removeButton = /<button[^>]*aria-label="Xóa Cải xanh"[^>]*>Xóa<\/button>/;

test("CartItem ready shows bound, unit price, control and line total", () => {
  const html = renderItem();
  assert.match(html, /data-state="ready"/);
  for (const text of ["Cải xanh", "Tối đa 20 gói", "20.000 ₫ / gói", "40.000 ₫"]) {
    assert.ok(html.includes(text), text);
  }
  assert.match(html, /data-control="true"/);
  assert.match(html, /<img[^>]*src="\/cai-xanh\.jpg"[^>]*>/);
  assert.match(html, /<img[^>]*alt=""/);
  assert.match(html, removeButton);
  assert.equal(announced(html), "");
  assert.doesNotMatch(html, /Thông tin thay đổi|Tải lại/);
});

test("CartItem weightInvalid keeps the control, dashes the total and announces the bound", () => {
  const html = renderItem({ state: "weightInvalid", metaText: "0,5 – 5 kg", metaId: "bound" });
  assert.match(html, /data-state="weightInvalid"/);
  assert.match(html, /<span[^>]*id="bound"[^>]*>0,5 – 5 kg<\/span>/);
  assert.match(html, /data-control="true"/);
  assert.match(html, /20\.000 ₫ \/ gói/);
  assert.doesNotMatch(html, /40\.000/);
  assert.match(html, /—/);
  assert.equal(announced(html), "Cải xanh: 0,5 – 5 kg");
});

for (const [state, message] of [
  ["changed", "Thông tin thay đổi"],
  ["refreshError", "Không tải được sản phẩm"],
  ["unavailable", "Ngừng bán"],
]) {
  test(`CartItem ${state} hides stale bounds, price, control and total`, () => {
    const html = renderItem({ state, message });
    assert.match(html, new RegExp(`data-state="${state}"`));
    assert.match(html, new RegExp(`<p[^>]*>${message}</p>`));
    assert.doesNotMatch(html, /Tối đa|20\.000|40\.000|data-control/);
    assert.match(html, /—/);
    assert.match(html, removeButton);
    assert.equal(announced(html), `Cải xanh: ${message}`);
    assert.equal(html.includes("Tải lại"), state !== "unavailable");
  });
}

test("CartItem remove and reload report to the parent", () => {
  const calls = [];
  const press = (props) => {
    const tree = loadCartItem()({
      ...item,
      ...props,
      onRemove: () => calls.push("remove"),
      onReload: () => calls.push("reload"),
    });
    for (const node of find(tree, (element) => element.props.onClick)) node.props.onClick();
  };
  press({ state: "changed" });
  press({ state: "refreshError" });
  assert.deepEqual(calls, ["remove", "reload", "remove", "reload"]);
  calls.length = 0;
  press({ state: "changed", reloading: true });
  assert.deepEqual(calls, ["remove"]);
});

test("CartItem reloading stays focusable, shows the loading label and drops the announcement", () => {
  const html = renderItem({ state: "refreshError", reloading: true });
  const reload = html.match(/<button[^>]*aria-busy="true"[^>]*>/)[0];
  assert.match(reload, /aria-disabled="true"/);
  assert.doesNotMatch(reload, /\sdisabled=""/);
  // Busy, not disabled: it keeps the Outline look instead of the grey disabled fill.
  assert.doesNotMatch(reload, /data-disabled/);
  assert.match(html, /Đang xử lý…/);
  // Cleared, so the same error is read again if the retry fails.
  assert.equal(announced(html), "");
});

test("CartItem renders without optional props", () => {
  const html = renderUi(
    h(loadCartItem(), {
      name: "Cà chua",
      control: null,
      state: "changed",
      labels: { remove: "Xóa", reload: "Tải lại" },
      onRemove() {},
    }),
  );
  assert.match(html, /Cà chua/);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /<div class="root image"><\/div>/);
  // Without a handler there is nothing to reload.
  assert.doesNotMatch(html, /Tải lại/);
});

test("CartItem shows the placeholder label when the image is missing", () => {
  const html = renderItem({
    imageSrc: undefined,
    labels: { ...item.labels, imagePlaceholder: "Ảnh" },
  });
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /<div class="root image"><span[^>]*>Ảnh<\/span><\/div>/);
});

test("CartItem ready without totalText draws the dash", () => {
  const html = renderItem({ totalText: undefined });
  assert.match(html, /<span[^>]*aria-hidden="true"[^>]*>—<\/span>/);
  assert.doesNotMatch(html, /40\.000/);
});

test("CartItem picture is lazy", () => {
  assert.match(renderItem(), /<img[^>]*loading="lazy"/);
});

test("QuantitySelector describedBy describes the increase button only", () => {
  const html = renderUi(
    h(loadUiModule("src/ui/commerce/cart/QuantitySelector.tsx").QuantitySelector, {
      value: 5,
      min: 1,
      max: 5,
      describedBy: "bound",
      labels: { decrease: "Giảm", increase: "Tăng" },
      onChange() {},
    }),
  );
  assert.equal(html.match(/aria-describedby/g).length, 1);
  assert.match(html, /<button[^>]*aria-label="Tăng"[^>]*aria-describedby="bound"/);
});

test("CartItem unavailable caption and remove hit area", () => {
  const css = read("src/ui/commerce/cart/CartItem.module.css");
  assert.match(css, /\[data-state="unavailable"\] \.message \{[^}]*min-height: 0;/);
  assert.match(rule(css, ".remove"), /position: relative;/);
  assert.match(rule(css, ".remove::after"), /position: absolute;[^}]*inset: -6px -8px;/);
});

test("CartItem follows the 7:155 geometry", () => {
  const css = read("src/ui/commerce/cart/CartItem.module.css");
  assert.match(rule(css, ".image"), /width: 5\.25rem;[^}]*height: 5\.25rem;/);
  assert.match(rule(css, ".reload"), /width: 8\.5rem;/);
  assert.match(css, /\.root\[data-state="weightInvalid"\] \.meta \{\s*color: var\(--nfv-error\);/);
});

test("CartItem announcement uses Mantine VisuallyHidden", () => {
  const html = renderItem({ state: "refreshError" });
  assert.match(
    html,
    /<span[^>]*class="[^"]*mantine-VisuallyHidden-root[^"]*"[^>]*aria-live="polite"/,
  );
  assert.doesNotMatch(read("src/ui/commerce/cart/CartItem.module.css"), /announcement|clip-path/);
});

test("UiPreview shows the 1d cart section", () => {
  const { UiPreview } = loadUiModule("src/ui/preview/UiPreview.tsx");
  const html = renderUi(h(UiPreview));
  assert.match(html, /<h2[^>]*>1d · Cart<\/h2>/);
  for (const text of ["7:46", "7:57", "7:155", "Tối đa 5 sản phẩm", "0,5 – 5 kg"]) {
    assert.ok(html.includes(text), text);
  }
  assert.match(html, /value="0,25"/);
  for (const state of ["ready", "changed", "refreshError", "unavailable", "weightInvalid"]) {
    assert.ok(html.includes(`data-state="${state}"`), state);
  }
});

test("the CSS module stub resolves only classes of the real file", () => {
  const { nfvComponents } = loadUiModule("src/ui/theme/components.ts");
  const classes = nfvComponents.TextInput.classNames;
  assert.equal(classes.wrapper, "wrapper");
  assert.equal(classes.missing, undefined);
});
