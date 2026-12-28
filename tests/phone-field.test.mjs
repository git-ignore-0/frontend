// The phone field of the new UI. The rules of typing are covered in phone-input.test.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadUiModule, mountUi, React } from "./helpers/load-ui-module.mjs";

const { PhoneField } = loadUiModule("src/ui/shared/PhoneField.tsx");

async function withField(props, run) {
  const seen = { state: { value: "", entry: "ready" } };
  function Host() {
    const [state, setState] = React.useState(seen.state);
    seen.state = state;
    return React.createElement(PhoneField, {
      label: "Số điện thoại",
      errors: { invalid: "Sai số", required: "Thiếu số" },
      state,
      onChange: setState,
      ...props,
    });
  }
  await mountUi(React.createElement(Host), async ({ window, document, act }) => {
    const input = document.querySelector("input");
    await run({
      seen,
      input,
      error: () => document.querySelector('[role="alert"]')?.textContent,
      document,
      blur: () =>
        act(async () => input.dispatchEvent(new window.FocusEvent("focusout", { bubbles: true }))),
      type: (value) =>
        act(async () => {
          const { set } = Object.getOwnPropertyDescriptor(
            window.HTMLInputElement.prototype,
            "value",
          );
          set.call(input, value);
          input.dispatchEvent(new window.InputEvent("input", { bubbles: true }));
        }),
    });
  });
}

test("the phone field keeps digits only and has its label", async () => {
  await withField({}, async ({ document, input, type, seen, error }) => {
    assert.equal(document.querySelector(`label[for="${input.id}"]`).textContent, "Số điện thoại");
    await type("0912 345 678");
    assert.equal(input.value, "0912345678");
    assert.deepEqual(seen.state, { value: "0912345678", entry: "ready" });
    assert.equal(error(), undefined);
  });
});

test("a lookup accepts old numbers of 11 digits and refuses a twelfth", async () => {
  await withField({ mode: "historical-lookup" }, async ({ input, type, seen }) => {
    await type("02412345678");
    assert.equal(seen.state.entry, "ready");
    await type("024123456789");
    assert.equal(input.value, "02412345678");
    assert.equal(seen.state.entry, "rejected");
  });
});

test("a wrong or missing number is explained at its field", async () => {
  await withField({ required: true }, async ({ document, input, type, blur, error }) => {
    await blur();
    assert.equal(error(), "Thiếu số");
    await type("0612345678");
    assert.equal(error(), "Sai số");
    assert.equal(input.getAttribute("aria-invalid"), "true");
    const described = document.getElementById(input.getAttribute("aria-describedby"));
    assert.equal(described.textContent, "Sai số");
  });
});

test("a disabled phone field cannot be changed", async () => {
  await withField({ disabled: true }, async ({ input }) => assert.ok(input.disabled));
});
