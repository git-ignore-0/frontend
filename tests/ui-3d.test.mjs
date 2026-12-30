// The parts of the checkout, Figma 289:16238.
import assert from "node:assert/strict";
import test from "node:test";
import { cssRules, declares } from "./helpers/css-rules.mjs";
import { parseHtml } from "./helpers/dom.mjs";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";
import { stubResizeObserver } from "./helpers/resize-observer.mjs";

const h = React.createElement;
const NARROW = { container: "nfv (max-width: 767px)" };
const checkout = (name) => loadUiModule(`src/ui/commerce/checkout/${name}.tsx`)[name];
const noop = () => {};
const byId = (body, id) => body.ownerDocument.getElementById(id);

const PROVINCES = [
  { code: "01", name: "Hà Nội" },
  { code: "66", name: "Đắk Lắk" },
];
const AREA_LABELS = {
  province: "Tỉnh / thành phố *",
  provincePlaceholder: "Chọn tỉnh/thành phố",
  ward: "Xã / phường *",
  wardPlaceholder: "Chọn xã/phường",
  provinceFirst: "Chọn tỉnh/thành phố trước",
  address: "Địa chỉ cụ thể *",
  addressPlaceholder: "Số nhà, đường",
  loadingAreas: "Đang tải khu vực",
  areasError: "Không tải được khu vực giao hàng.",
  retryAreas: "Thử lại",
  noMatch: "Không tìm thấy",
};
const areas = {
  provinces: PROVINCES,
  wards: [{ code: "11", name: "Phường Thanh Xuân" }],
  onChange: noop,
  onRetryAreas: noop,
};

// What Mantine's lists need and jsdom lacks.
const lists = {
  prepare(window) {
    window.Element.prototype.scrollIntoView = noop;
    window.requestAnimationFrame = (callback) => setTimeout(callback, 0);
    window.cancelAnimationFrame = clearTimeout;
  },
};

async function type(window, act, input, value) {
  const { set } = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value");
  await act(async () => {
    set.call(input, value);
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  // A list marks its first match a moment later.
  await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
}

async function press(window, act, element, key) {
  const event = new window.KeyboardEvent("keydown", {
    key,
    code: key,
    bubbles: true,
    cancelable: true,
  });
  await act(async () => {
    element.dispatchEvent(event);
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  return event;
}

test("AddressFields clears the ward when the province changes", async (t) => {
  stubResizeObserver(t);
  const { AddressFields } = loadUiModule("src/ui/commerce/account/AddressFields.tsx");
  const changes = [];
  await mountUi(
    h(AddressFields, {
      ...areas,
      labels: AREA_LABELS,
      value: { provinceCode: "01", wardCode: "11", address: "" },
      onChange: (change) => changes.push(change),
    }),
    async ({ document, window, act }) => {
      const input = document.querySelector("input:not([type=hidden])");
      await act(async () => input.focus());
      await type(window, act, input, "dak lak");
      await press(window, act, input, "Enter");
    },
    lists,
  );
  assert.deepEqual(changes, [{ provinceCode: "66", wardCode: "" }]);
});

test("AddressFields asks for the province first until one of the list is chosen", () => {
  const { AddressFields } = loadUiModule("src/ui/commerce/account/AddressFields.tsx");
  const ward = (provinceCode, props) => {
    const value = { provinceCode, wardCode: "", address: "" };
    const body = parseHtml(
      renderUi(h(AddressFields, { ...areas, labels: AREA_LABELS, value, ...props })),
    );
    const label = [...body.querySelectorAll("label")].find((el) => /phường/.test(el.textContent));
    const { disabled, placeholder } = byId(body, label.htmlFor);
    return { disabled, placeholder };
  };
  const first = { disabled: true, placeholder: AREA_LABELS.provinceFirst };
  assert.deepEqual(ward(""), first);
  assert.deepEqual(ward("99", { wards: [] }), first, "a province no longer delivered to");
  assert.deepEqual(ward("01"), { disabled: false, placeholder: AREA_LABELS.wardPlaceholder });
  // While the areas load, a saved province is not called missing.
  assert.deepEqual(ward("01", { provinces: [], wards: [], areasLoading: true }), {
    disabled: true,
    placeholder: AREA_LABELS.wardPlaceholder,
  });
});

const guestForm = (props) =>
  h(checkout("GuestBuyerForm"), {
    ...areas,
    value: {
      name: "",
      phone: { value: "", entry: "ready" },
      provinceCode: "01",
      wardCode: "",
      address: "Số 1",
    },
    labels: {
      ...AREA_LABELS,
      name: "Họ và tên *",
      namePlaceholder: "Họ và tên",
      phone: "Số điện thoại *",
      phonePlaceholder: "Số điện thoại",
    },
    nameMaxLength: 100,
    phoneErrors: { invalid: "Số điện thoại không hợp lệ", required: "Nhập số điện thoại" },
    phoneMissing: false,
    ...props,
  });
const marked = (body) =>
  [...body.querySelectorAll('[aria-invalid="true"]')].map(({ name }) => name);
const alerts = (body) => [...body.querySelectorAll('[role="alert"]')].map((el) => el.textContent);

test("GuestBuyerForm marks only the fields named in errors", () => {
  assert.deepEqual(marked(parseHtml(renderUi(guestForm()))), []);
  const body = parseHtml(renderUi(guestForm({ errors: { name: true, wardCode: true } })));
  assert.equal(marked(body).length, 2);
  assert.equal(marked(body)[0], "name");
  const ward = [...body.querySelectorAll("label")].find((el) => /phường/.test(el.textContent));
  assert.equal(byId(body, ward.htmlFor).getAttribute("aria-invalid"), "true");
});

test("GuestBuyerForm says that the phone number is missing, at its field", () => {
  const body = parseHtml(renderUi(guestForm({ phoneMissing: true })));
  assert.deepEqual(marked(body), ["phone"]);
  assert.deepEqual(alerts(body), ["Nhập số điện thoại"]);
});

test("GuestBuyerForm announces its message, and disabled locks every field", () => {
  const body = parseHtml(renderUi(guestForm({ message: "Điền đủ thông tin.", disabled: true })));
  assert.deepEqual(alerts(body), ["Điền đủ thông tin."]);
  const fields = [...body.querySelectorAll("input:not([type=hidden])")];
  assert.equal(fields.length, 5);
  for (const field of fields) assert.ok(field.disabled, field.name);
});

test("GuestBuyerForm reports a change of one field alone", async (t) => {
  stubResizeObserver(t);
  const changes = [];
  await mountUi(
    guestForm({ onChange: (change) => changes.push(change) }),
    async ({ document, window, act }) => {
      await type(window, act, document.querySelector('input[name="name"]'), "An");
      await type(window, act, document.querySelector('input[name="phone"]'), "0901234567");
    },
    lists,
  );
  assert.deepEqual(changes, [{ name: "An" }, { phone: { value: "0901234567", entry: "ready" } }]);
});

const DATES = [
  { value: "2026-12-11", weekday: "T6", date: "11/12", label: "T6 11/12, 2026-12-11" },
  {
    value: "2026-12-12",
    weekday: "T7",
    date: "12/12",
    note: "Miễn phí",
    label: "T7 12/12, Miễn phí",
  },
];
const selector = (props) =>
  h(checkout("DeliveryDateSelector"), {
    groupLabel: "Ngày giao dự kiến",
    dates: DATES,
    value: "2026-12-11",
    onChange: noop,
    ...props,
  });

test("DeliveryDateSelector shows weekday, date and note, and names each radio with its label", () => {
  const body = parseHtml(renderUi(selector()));
  const group = body.querySelector('[role="radiogroup"]');
  assert.equal(group.getAttribute("aria-label"), "Ngày giao dự kiến");
  assert.equal(group.getAttribute("aria-invalid"), null);
  const radios = [...body.querySelectorAll('input[type="radio"]')];
  assert.deepEqual(
    radios.map((radio) => radio.getAttribute("aria-label")),
    DATES.map((d) => d.label),
  );
  assert.deepEqual(
    radios.map((radio) => radio.checked),
    [true, false],
  );
  assert.equal(new Set(radios.map(({ name }) => name)).size, 1);
  assert.match(radios[1].closest("label").textContent, /T7.*12\/12.*Miễn phí/);
});

test("DeliveryDateSelector with an error points the group to it", () => {
  const body = parseHtml(renderUi(selector({ value: undefined, error: "Vui lòng chọn lại." })));
  const group = body.querySelector('[role="radiogroup"]');
  assert.equal(group.getAttribute("aria-invalid"), "true");
  assert.equal(
    byId(body, group.getAttribute("aria-describedby")).textContent,
    "Vui lòng chọn lại.",
  );
  assert.deepEqual(alerts(body), ["Vui lòng chọn lại."]);
  assert.equal(body.querySelector("input:checked"), null);
});

test("DeliveryDateSelector reports the chosen value, and nothing while disabled", async () => {
  const calls = [];
  const onChange = (value) => calls.push(value);
  await mountUi(selector({ onChange }), async ({ document, act }) => {
    await act(async () => document.querySelectorAll("input")[1].click());
  });
  await mountUi(selector({ onChange, disabled: true }), async ({ document, act }) => {
    await act(async () => document.querySelectorAll("input")[1].click());
  });
  assert.deepEqual(calls, ["2026-12-12"]);
});

const voucher = (props) =>
  h(checkout("VoucherField"), {
    value: "SALE",
    labels: {
      field: "Mã giảm giá",
      placeholder: "Nhập mã giảm giá",
      apply: "Áp dụng",
      clear: "Bỏ mã",
    },
    canApply: true,
    onChange: noop,
    onClear: noop,
    onApply: noop,
    ...props,
  });
const controls = (body) => [...body.querySelectorAll("input, button")];

test("VoucherField applies on Enter and never submits a form", async () => {
  let applied = 0;
  let submitted = 0;
  const onSubmit = (event) => {
    event.preventDefault();
    submitted++;
  };
  await mountUi(
    h("form", { onSubmit }, voucher({ onApply: () => applied++ })),
    async ({ document, window, act }) => {
      const event = await press(window, act, document.querySelector("input"), "Enter");
      assert.ok(event.defaultPrevented);
      for (const button of document.querySelectorAll("button"))
        await act(async () => button.click());
    },
  );
  assert.equal(applied, 2);
  assert.equal(submitted, 0);
});

test("VoucherField does not apply on Enter while it may not, or while it is applying", async () => {
  let applied = 0;
  for (const props of [{ canApply: false }, { loading: true }, { value: "  " }])
    await mountUi(
      voucher({ ...props, onApply: () => applied++ }),
      async ({ document, window, act }) => {
        const event = await press(window, act, document.querySelector("input"), "Enter");
        assert.ok(event.defaultPrevented);
      },
    );
  assert.equal(applied, 0);
});

test("VoucherField writes a code in capitals and offers to clear it only when there is one", async () => {
  const codes = [];
  await mountUi(
    voucher({ value: "", onChange: (code) => codes.push(code) }),
    async ({ document, window, act }) => {
      assert.equal(document.querySelector('[aria-label="Bỏ mã"]'), null);
      await type(window, act, document.querySelector("input"), "tet");
    },
  );
  assert.deepEqual(codes, ["TET"]);
});

test("VoucherField disabled locks all its controls, and shows the sign-in link and the error", () => {
  const body = parseHtml(
    renderUi(
      voucher({
        disabled: true,
        error: "Mã đã hết hạn.",
        signIn: { label: "Đăng nhập", href: "/in" },
      }),
    ),
  );
  assert.equal(controls(body).length, 3);
  for (const control of controls(body)) assert.ok(control.disabled);
  assert.equal(body.querySelector("a").getAttribute("href"), "/in");
  assert.deepEqual(alerts(body), ["Mã đã hết hạn."]);
  assert.equal(body.querySelector("input").getAttribute("aria-invalid"), "true");
});

test("PaymentOption is one named checkbox that reports its new state", async () => {
  const calls = [];
  await mountUi(
    h(checkout("PaymentOption"), {
      label: "Dùng 2 điểm CSA",
      checked: true,
      onChange: (checked) => calls.push(checked),
    }),
    async ({ document, act }) => {
      const box = document.querySelector('input[type="checkbox"]');
      assert.ok(box.checked);
      assert.equal(box.labels[0].textContent, "Dùng 2 điểm CSA");
      await act(async () => box.click());
    },
  );
  assert.deepEqual(calls, [false]);
});

test("OrderNoteField shows the count, and an error that describes the field", () => {
  const field = (props) =>
    parseHtml(
      renderUi(
        h(checkout("OrderNoteField"), {
          label: "Ghi chú đơn hàng",
          value: "Gọi trước",
          countText: "9/120",
          onChange: noop,
          ...props,
        }),
      ),
    );
  const body = field();
  assert.equal(body.querySelector("textarea").getAttribute("aria-label"), "Ghi chú đơn hàng");
  assert.match(body.textContent, /9\/120/);
  assert.deepEqual(alerts(body), []);
  const long = field({ error: "Ghi chú quá dài.", disabled: true });
  const textarea = long.querySelector("textarea");
  assert.ok(textarea.disabled);
  assert.equal(textarea.getAttribute("aria-invalid"), "true");
  const described = byId(long, textarea.getAttribute("aria-describedby"));
  assert.equal(described.textContent, "Ghi chú quá dài.");
});

test("OrderRows puts the caption in the group of its label and value", () => {
  const { OrderRows } = loadUiModule("src/ui/commerce/order/OrderDetail.tsx");
  const rows = [
    { label: "Tiền hàng", value: "20.000đ" },
    { label: "Phí giao hàng", value: "Miễn phí", caption: "Giao kèm đợt CSA" },
  ];
  const groups = [...parseHtml(renderUi(h(OrderRows, { rows }))).querySelectorAll("dl > div")];
  assert.deepEqual(
    groups.map((group) => [...group.querySelectorAll("dd")].map((dd) => dd.textContent)),
    [["20.000đ"], ["Miễn phí", "Giao kèm đợt CSA"]],
  );
});

test("CheckoutLayout has the way back, the only h1, the main column, then the side", () => {
  const body = parseHtml(
    renderUi(
      h(checkout("CheckoutLayout"), {
        title: "Đặt nông sản",
        back: { label: "Cửa hàng", href: "/store/vi" },
        main: "chính",
        side: "bên",
        busy: true,
      }),
    ),
  );
  assert.equal(body.querySelectorAll("h1").length, 1);
  assert.match(body.textContent, /^Cửa hàngĐặt nông sảnchínhbên$/);
  assert.equal(body.querySelector("a").getAttribute("href"), "/store/vi");
  assert.ok(body.querySelector('[aria-busy="true"]'));
});

// The columns are a contract: long names must not widen them at 320px.
test("the date cells and the columns of the checkout can shrink", () => {
  const dates = cssRules("src/ui/commerce/checkout/DeliveryDateSelector.module.css");
  declares(dates, ".dates", {
    "grid-template-columns": "repeat(8, minmax(0, 1fr))",
    gap: "var(--mantine-spacing-sm)",
  });
  declares(
    dates,
    ".dates",
    {
      "grid-template-columns": "repeat(4, minmax(0, 1fr))",
      "row-gap": "var(--mantine-spacing-md)",
    },
    NARROW,
  );
  const layout = cssRules("src/ui/commerce/checkout/CheckoutLayout.module.css");
  declares(layout, ".columns", { "grid-template-columns": "minmax(0, 592fr) minmax(0, 400fr)" });
  declares(layout, ".columns", { "grid-template-columns": "minmax(0, 1fr)" }, NARROW);
});

test("CheckoutIssue says what is wrong once and holds what to do about it", () => {
  const issue = (props) =>
    parseHtml(renderUi(h(checkout("CheckoutIssue"), props, h("button", null, "Xóa"))));
  const body = issue({ message: "Sản phẩm không còn bán" });
  const alerts = body.querySelectorAll("[role=alert]");
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].textContent, "Sản phẩm không còn bán");
  assert.equal(body.querySelector("button").textContent, "Xóa");
  assert.equal(body.querySelector(".raised"), null);
  assert.ok(issue({ message: "Không còn hợp lệ", raised: true }).querySelector(".raised"));
  const news = issue({ message: "Giá đã thay đổi", polite: true });
  assert.equal(news.querySelector("[role=alert]"), null);
  assert.equal(news.querySelector("[role=status]").textContent, "Giá đã thay đổi");
});

test("IssueButton is one look for a button and for a link", () => {
  const { IssueButton } = loadUiModule("src/ui/commerce/checkout/CheckoutIssue.tsx");
  const issueButton = (props) =>
    parseHtml(renderUi(h(IssueButton, props, "Thử lại"))).querySelector("a, button");
  const button = issueButton({ disabled: true });
  const link = issueButton({ href: "/store/vi" });
  assert.equal(button.tagName, "BUTTON");
  assert.equal(button.hasAttribute("disabled"), true);
  assert.equal(link.tagName, "A");
  assert.equal(link.getAttribute("href"), "/store/vi");
  for (const shown of [button, link]) {
    assert.equal(shown.dataset.variant, "outline");
    assert.equal(shown.dataset.size, "compact");
  }
});

test("a PaymentOption whose label is not known yet keeps only its room", () => {
  const choice = (hidden) =>
    parseHtml(
      renderUi(
        h(checkout("PaymentOption"), { label: "Dùng CSA", checked: true, hidden, onChange() {} }),
      ),
    );
  assert.ok(choice(true).querySelector(".hidden"));
  assert.equal(choice(false).querySelector(".hidden"), null);
  const css = cssRules("src/ui/commerce/checkout/PaymentOption.module.css");
  declares(css, ".hidden", { visibility: "hidden" });
});

test("locked delivery dates do not look like a choice", () => {
  const css = cssRules("src/ui/commerce/checkout/DeliveryDateSelector.module.css");
  declares(css, ".input:disabled:not(:checked) + .cell", { background: "var(--nfv-disabled)" });
  declares(css, ".input:disabled:not(:checked) + .cell .date", { color: "var(--nfv-muted)" });
});
