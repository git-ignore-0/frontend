import assert from "node:assert/strict";
import test from "node:test";
import { cssRules, declares } from "./helpers/css-rules.mjs";
import { click } from "./helpers/dom.mjs";
import { loadUiModule, mountUi, React } from "./helpers/load-ui-module.mjs";

const h = React.createElement;
const { CartDrawer, CartList } = loadUiModule("src/ui/commerce/cart/CartDrawer.tsx");
const { SidePanelMessage } = loadUiModule("src/ui/shared/SidePanel.tsx");
const { CartItem } = loadUiModule("src/ui/commerce/cart/CartItem.tsx");

const LABELS = {
  close: "Đóng giỏ hàng",
  subtotal: "Tiền hàng",
  checkout: "Tiến hành đặt hàng",
  checking: "Đang kiểm tra…",
  processing: "Đang xử lý…",
  continue: "Tiếp tục mua sắm",
};

function mountDrawer(props, run) {
  const calls = { close: 0, checkout: 0, continue: 0 };
  return mountUi(
    h(
      CartDrawer,
      {
        opened: true,
        title: "Giỏ hàng (2)",
        subtotalText: "57.500đ",
        checkout: "ready",
        labels: LABELS,
        onClose: () => calls.close++,
        onCheckout: () => calls.checkout++,
        onContinue: () => calls.continue++,
        ...props,
      },
      props.children ??
        h(CartList, null, h("p", { id: "one" }, "Cải xanh"), h("p", { id: "two" }, "Cà chua")),
    ),
    async (env) => {
      const dialog = env.document.querySelector('[role="dialog"]');
      const button = (name) =>
        [...dialog.querySelectorAll("button")].find(
          (node) => node.textContent === name || node.getAttribute("aria-label") === name,
        );
      const press = (element) => env.act(async () => click(env.window, element));
      await run({ ...env, dialog, button, press, calls });
    },
  );
}

test("the cart drawer names itself, lists the lines and closes", async () => {
  await mountDrawer({}, async ({ document, dialog, button, press, calls }) => {
    const title = document.getElementById(dialog.getAttribute("aria-labelledby"));
    assert.equal(title.textContent, "Giỏ hàng (2)");
    const items = dialog.querySelectorAll("ul > li");
    assert.deepEqual(
      [...items].map((item) => item.textContent),
      ["Cải xanh", "Cà chua"],
    );
    await press(button("Đóng giỏ hàng"));
    assert.equal(calls.close, 1);
    await press(button("Tiếp tục mua sắm"));
    assert.equal(calls.continue, 1);
  });
});

test("the footer shows the subtotal and checks out when the cart is ready", async () => {
  await mountDrawer({}, async ({ dialog, button, press, calls }) => {
    assert.match(dialog.textContent, /Tiền hàng.*57\.500đ/);
    const checkout = button("Tiến hành đặt hàng");
    await press(checkout);
    await press(checkout);
    assert.equal(calls.checkout, 2);
  });
});

test("a blocked checkout keeps focus, ignores presses and is described by the footer status", async () => {
  await mountDrawer(
    { checkout: "blocked", statusText: "Tối đa 50 sản phẩm · Xóa bớt" },
    async ({ document, button, press, calls }) => {
      const checkout = button("Tiến hành đặt hàng");
      checkout.focus();
      await press(checkout);
      assert.equal(calls.checkout, 0);
      assert.equal(checkout.getAttribute("aria-disabled"), "true");
      assert.equal(checkout.disabled, false);
      assert.equal(document.activeElement, checkout);
      const status = document.getElementById(checkout.getAttribute("aria-describedby"));
      assert.equal(status.textContent, "Tối đa 50 sản phẩm · Xóa bớt");
      assert.equal(status.getAttribute("aria-live"), "polite");
    },
  );
});

test("while products are checked only the checkout button shows it is working", async () => {
  await mountDrawer({ checkout: "checking" }, async ({ button, press, calls }) => {
    const checkout = button("Đang kiểm tra…");
    assert.ok(checkout.hasAttribute("data-loading"));
    await press(checkout);
    assert.equal(calls.checkout, 0);
    await press(button("Tiếp tục mua sắm"));
    assert.equal(calls.continue, 1);
  });
});

test("while an order is processing neither footer button works, but the drawer still closes", async () => {
  await mountDrawer({ checkout: "processing" }, async ({ button, press, calls }) => {
    const checkout = button("Đang xử lý…");
    assert.ok(checkout.hasAttribute("data-loading"));
    await press(checkout);
    const next = button("Tiếp tục mua sắm");
    await press(next);
    assert.equal(next.getAttribute("aria-disabled"), "true");
    // Faded with its own look, not the grey disabled one.
    assert.equal(next.hasAttribute("data-disabled"), false);
    assert.deepEqual(calls, { close: 0, checkout: 0, continue: 0 });
    await press(button("Đóng giỏ hàng"));
    assert.equal(calls.close, 1);
  });
});

test("the footer stays with an empty or loading cart", async () => {
  await mountDrawer(
    {
      checkout: "blocked",
      subtotalText: "—",
      children: h(SidePanelMessage, { state: "loading", title: "Đang tải giỏ hàng…" }),
    },
    async ({ dialog, button }) => {
      const state = dialog.querySelector('[data-state="loading"]');
      assert.match(state.textContent, /Đang tải giỏ hàng…/);
      // Loading sits at the top of the list's place; empty and errors in its middle.
      assert.equal(state.parentElement.dataset.placement, "top");
      assert.match(dialog.textContent, /Tiền hàng—/);
      assert.equal(button("Tiến hành đặt hàng").getAttribute("aria-disabled"), "true");
    },
  );
});

test("the drawer is 420 wide from the drawer token, full width below 768, and a query container", () => {
  const sheet = cssRules("src/ui/shared/SidePanel.module.css");
  declares(sheet, ".root", { "--drawer-size": "var(--nfv-drawer-width)" });
  declares(sheet, ".root", { "--drawer-size": "100%" }, { media: "(max-width: 767px)" });
  declares(sheet, ".scroll", { container: "nfv / inline-size" });
  const { nfvCssVariablesResolver, nfvTheme } = loadUiModule("src/ui/theme/theme.ts");
  assert.match(
    nfvCssVariablesResolver(nfvTheme).variables["--nfv-drawer-width"],
    /^calc\(26\.25rem/,
  );
});

test("a locked cart item refuses removal and reload but keeps focus", async () => {
  const calls = { remove: 0, reload: 0 };
  const item = (props) =>
    h(CartItem, {
      name: "Cải xanh",
      control: null,
      labels: { remove: "Xóa", reload: "Tải lại" },
      onRemove: () => calls.remove++,
      onReload: () => calls.reload++,
      locked: true,
      ...props,
    });
  await mountUi(
    h("div", null, item({ state: "changed", message: "Thông tin thay đổi" })),
    async ({ document, window, act }) => {
      const remove = document.querySelector('button[aria-label="Xóa Cải xanh"]');
      const reload = [...document.querySelectorAll("button")].find(
        (node) => node.textContent === "Tải lại",
      );
      for (const button of [remove, reload]) {
        button.focus();
        await act(async () => click(window, button));
        assert.equal(button.getAttribute("aria-disabled"), "true");
        assert.equal(document.activeElement, button);
      }
      // The whole row fades instead of the button turning grey.
      assert.ok(document.querySelector("[data-locked]"));
      assert.equal(reload.hasAttribute("data-disabled"), false);
      assert.deepEqual(calls, { remove: 0, reload: 0 });
    },
  );
});

test("locked cart controls refuse changes with their usual look and keep focus", async () => {
  const { QuantitySelector } = loadUiModule("src/ui/commerce/cart/QuantitySelector.tsx");
  const { WeightInput } = loadUiModule("src/ui/commerce/cart/WeightInput.tsx");
  const changes = [];
  const onChange = (value) => changes.push(value);
  await mountUi(
    h(
      "div",
      null,
      h(QuantitySelector, {
        value: 5,
        min: 1,
        max: 5,
        labels: { decrease: "Giảm", increase: "Tăng" },
        locked: true,
        onChange,
      }),
      h(WeightInput, {
        value: "0,5",
        unitLabel: "kg",
        label: "Khối lượng",
        decimalSeparator: ",",
        locked: true,
        onChange,
      }),
    ),
    async ({ document, window, act }) => {
      const [decrease, increase] = document.querySelectorAll("button");
      for (const button of [decrease, increase]) {
        await act(async () => click(window, button));
        assert.equal(button.getAttribute("aria-disabled"), "true");
      }
      assert.equal(decrease.hasAttribute("data-disabled"), false);
      // At the maximum the plus stays grey, locked or not.
      assert.ok(increase.hasAttribute("data-disabled"));
      const input = document.querySelector("input");
      assert.equal(input.readOnly, true);
      assert.equal(input.disabled, false);
      // Two pasted lines are handled by the component itself, which must refuse them too.
      const paste = new window.Event("paste", { bubbles: true, cancelable: true });
      paste.clipboardData = { getData: () => "0,7\n" };
      await act(async () => input.dispatchEvent(paste));
      assert.deepEqual(changes, []);
    },
  );
});

test("the cart states are as tall as Figma draws them", () => {
  const sheet = cssRules("src/ui/shared/SidePanel.module.css");
  declares(sheet, ".message > [data-state]", { "min-height": "9.5rem" });
  declares(sheet, '.message > [data-state="loading"]', { "min-height": "12.5rem" });
});

// Figma 7:155: 84 inside the padding, as a 19 name, a 20 line and a 40 row, 2 apart. The control
// starts that row; the total and the reload button end it.
test("a cart item row is a fixed 96 high and its total sits at the bottom", () => {
  const sheet = cssRules("src/ui/commerce/cart/CartItem.module.css");
  declares(sheet, ".root", { height: "6rem" });
  declares(sheet, ".heading", { "min-height": "1.1875rem" });
  declares(sheet, ".actions", { "align-items": "flex-end", "min-height": "2.5rem" });
  declares(sheet, ".control", { "align-self": "flex-start" });
});

test("the page behind a drawer is washed with ink, as Figma draws it", async () => {
  await mountDrawer({}, async ({ document }) => {
    const overlay = document.querySelector(".mantine-Drawer-overlay");
    assert.match(overlay.getAttribute("style"), /rgba\(36, 54, 41, 0\.34\)/);
  });
});

test("/ui-preview opens the cart drawer in each of the ten Figma states", async () => {
  const { CartPreview } = loadUiModule("src/ui/preview/sections/CartPreview.tsx");
  await mountUi(h(CartPreview), async ({ document, window, act }) => {
    const frame = [...document.querySelectorAll("section")].find((section) =>
      section.textContent.includes("Cart drawer · 10 trạng thái"),
    );
    const states = [...frame.querySelectorAll("button")];
    assert.equal(states.length, 10);
    await act(async () =>
      click(
        window,
        states.find((node) => node.textContent === "Quá 50 sản phẩm"),
      ),
    );
    const dialog = document.querySelector('[role="dialog"]');
    assert.equal(dialog.querySelectorAll("li").length, 51);
    assert.match(dialog.textContent, /Tối đa 50 sản phẩm · Xóa bớt/);
  });
});
