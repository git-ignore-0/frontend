// The order lookup form of the guest page: writing the code, sending, and the focus after a failure.
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadUiModule, mountUi, React } from "./helpers/load-ui-module.mjs";

const { OrderLookupForm } = loadUiModule("src/ui/commerce/order/OrderLookupForm.tsx");
const labels = {
  reference: "Mã đơn",
  phone: "Số điện thoại",
  phonePlaceholder: "0912345678",
  phoneErrors: { invalid: "Sai số", required: "Thiếu số" },
  submit: "Tra cứu",
  submitting: "Đang xử lý…",
};

async function withForm(run, initial = {}) {
  const seen = { sent: 0, phone: null };
  let update;
  function Host() {
    const [props, setProps] = React.useState({
      reference: "",
      phone: { value: "0912345678", entry: "ready" },
      ready: true,
      busy: false,
      ...initial,
    });
    update = (change) => setProps((current) => ({ ...current, ...change }));
    return React.createElement(OrderLookupForm, {
      ...props,
      labels,
      formatReference: (value) => value.toUpperCase(),
      onReferenceChange: (reference) => update({ reference }),
      onPhoneChange: (phone) => {
        seen.phone = phone;
        update({ phone });
      },
      onSubmit: () => {
        seen.sent += 1;
      },
    });
  }
  await mountUi(React.createElement(Host), async ({ window, document, act }) => {
    const input = document.querySelector("#guestOrderReference");
    await run({
      seen,
      input,
      document,
      button: () => document.querySelector("button[type=submit]"),
      update: (change) => act(async () => update(change)),
      send: () =>
        act(async () =>
          document
            .querySelector("form")
            .dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true })),
        ),
      type: (value, caret, init, field = input) =>
        act(async () => {
          const { set } = Object.getOwnPropertyDescriptor(
            window.HTMLInputElement.prototype,
            "value",
          );
          set.call(field, value);
          field.setSelectionRange(caret, caret);
          field.dispatchEvent(new window.InputEvent("input", { bubbles: true, ...init }));
        }),
      compositionEnd: () =>
        act(async () =>
          input.dispatchEvent(new window.CompositionEvent("compositionend", { bubbles: true })),
        ),
    });
  });
}

test("the order code is written in capitals, with the caret where it was", async () => {
  await withForm(async ({ input, type }) => {
    await type("nfv-1", 2);
    assert.equal(input.value, "NFV-1");
    assert.equal(input.selectionStart, 2);
  });
});

test("an IME composition is left alone until it ends", async () => {
  await withForm(async ({ input, type, compositionEnd }) => {
    await type("nfv", 3, { isComposing: true });
    assert.equal(input.value, "nfv");
    await compositionEnd();
    assert.equal(input.value, "NFV");
  });
});

test("an old landline number of 11 digits can be looked up", async () => {
  await withForm(async ({ seen, document, type }) => {
    await type("02412345678", 11, {}, document.querySelector("#guestOrderPhone"));
    assert.deepEqual(seen.phone, { value: "02412345678", entry: "ready" });
    assert.equal(document.querySelector('[role="alert"]'), null);
  });
});

test("nothing is sent before both fields are ready, or twice", async () => {
  await withForm(
    async ({ seen, button, send, update, document }) => {
      assert.ok(button().disabled);
      await send();
      assert.equal(seen.sent, 0);
      await update({ ready: true });
      await send();
      assert.equal(seen.sent, 1);
      await update({ busy: true });
      assert.ok([...document.querySelectorAll("input")].every((field) => field.disabled));
      assert.match(button().textContent, /Đang xử lý…/);
      await send();
      assert.equal(seen.sent, 1);
    },
    { ready: false },
  );
});

test("after a failure the focus returns to the field that had it", async () => {
  await withForm(async ({ input, document, send, update }) => {
    input.focus();
    await send();
    await update({ busy: true });
    // jsdom keeps the focus on a disabled field; browsers drop it.
    input.blur();
    await update({ busy: false, error: "Không tìm thấy" });
    assert.equal(document.activeElement, input);
    assert.equal(document.querySelector('[role="alert"]').textContent, "Không tìm thấy");
  });
});

test("a failure does not take the focus from something else", async () => {
  await withForm(async ({ input, document, send, update }) => {
    const other = document.body.appendChild(document.createElement("button"));
    input.focus();
    await send();
    await update({ busy: true });
    other.focus();
    await update({ busy: false, error: "Không tìm thấy" });
    assert.equal(document.activeElement, other);
  });
});
