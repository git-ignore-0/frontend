import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { click } from "./helpers/dom.mjs";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const h = React.createElement;
const ui = (name) => loadUiModule(`src/ui/commerce/checkout/${name}.tsx`)[name];
const css = (name) => read(`src/ui/commerce/checkout/${name}.module.css`);
const rule = (sheet, selector) =>
  sheet.match(
    new RegExp(`(?:^|\\n)${selector.replace(/[.[\]()*+?^$|=":]/g, "\\$&")} \\{([^}]*)\\}`),
  )?.[1] ?? "";
const includesAll = (text, parts) => {
  for (const part of parts) assert.ok(text.includes(part), part);
};

const productRow = (props) =>
  h(ui("ProductRow"), {
    name: "Cải xanh",
    imageSrc: "/a.jpg",
    imageAlt: "Bó cải",
    quantityText: "2 × 500 g",
    amountText: "40.000 ₫",
    ...props,
  });

test("ProductRow shows the picture, name, quantity and amount", () => {
  const html = renderUi(productRow());
  assert.match(html, /data-state="default"/);
  includesAll(html, ["Cải xanh", "2 × 500 g", "40.000 ₫"]);
  assert.match(html, /<img[^>]*src="\/a\.jpg"/);
  assert.match(html, /<img[^>]*alt="Bó cải"/);
  assert.doesNotMatch(html, /<del/);
});

test("ProductRow adjusted adds the ordered quantity and strikes the previous amount", () => {
  const html = renderUi(
    productRow({ adjusted: { orderedText: "Lúc đặt: 3 × 500 g", previousAmountText: "60.000 ₫" } }),
  );
  assert.match(html, /data-state="adjusted"/);
  includesAll(html, ["Lúc đặt: 3 × 500 g", "40.000 ₫"]);
  assert.match(html, /<del[^>]*>60\.000 ₫<\/del>/);
});

test("ProductRow without a picture keeps its placeholder slot", () => {
  const html = renderUi(productRow({ imageSrc: undefined, imageAlt: undefined }));
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /class="[^"]*image[^"]*"/);
});

const summary = (props) =>
  h(ui("OrderSummary"), {
    title: "Tạm tính",
    mode: "estimate",
    lines: [
      { label: "Tiền hàng", value: "95.000 ₫" },
      { label: "Quyền lợi CSA", value: "−20.000 ₫", tone: "discount" },
    ],
    totalLabel: "Tổng dự kiến",
    totalValue: "95.000 ₫",
    ...props,
  });

test("OrderSummary estimate lists lines, the ruled total and the note", () => {
  const html = renderUi(summary({ note: "Có thể thay đổi." }));
  assert.match(html, /data-state="estimate"/);
  includesAll(html, ["Tạm tính", "Tiền hàng", "−20.000 ₫", "Tổng dự kiến", "Có thể thay đổi."]);
  assert.equal((html.match(/data-tone="discount"/g) ?? []).length, 1);
  const totalRow = html.indexOf('class="row total"');
  assert.ok(html.indexOf("Quyền lợi CSA") < totalRow);
  assert.ok(totalRow < html.indexOf("Tổng dự kiến"));
  // Every child of the list is a term and description group.
  assert.doesNotMatch(html, /<\/div><div><\/div>|role="presentation"/);
  const titleId = html.match(/aria-labelledby="([^"]+)"/)[1];
  assert.match(html, new RegExp(`id="${titleId}"[^>]*>Tạm tính<`));
});

test("OrderSummary final has no note unless given", () => {
  const html = renderUi(summary({ title: "Tổng đơn hàng", mode: "final" }));
  assert.match(html, /data-state="final"/);
  assert.doesNotMatch(html, /note/);
});

const DATES = [
  { value: "15", label: "T3 · 15/12" },
  { value: "17", label: "T5 · 17/12" },
  { value: "19", label: "T7 · 19/12", disabled: true },
];
const selector = (props) =>
  h(ui("DeliveryDateSelector"), {
    title: "Ngày giao hàng",
    groupLabel: "Chọn ngày giao",
    dates: DATES,
    value: "15",
    onChange() {},
    ...props,
  });
const inputs = (html) => [...html.matchAll(/<input[^>]*>/g)].map(([tag]) => tag);

test("DeliveryDateSelector is one radio group with the chosen date checked", () => {
  const html = renderUi(selector({ helperText: "Giao kèm CSA" }));
  assert.match(html, /data-state="ready"/);
  assert.match(html, /role="radiogroup"[^>]*aria-label="Chọn ngày giao"/);
  includesAll(html, ["Ngày giao hàng", "T3 · 15/12", "T7 · 19/12", "Giao kèm CSA"]);
  const radios = inputs(html);
  assert.equal(radios.length, 3);
  for (const radio of radios) assert.match(radio, /type="radio"/);
  assert.equal(new Set(radios.map((tag) => tag.match(/name="([^"]+)"/)[1])).size, 1);
  assert.match(radios[0], /\schecked=""/);
  assert.match(radios[2], /\sdisabled=""/);
  assert.doesNotMatch(html, /aria-invalid/);
  const helperId = html.match(/aria-describedby="([^"]+)"/)[1];
  assert.match(html, new RegExp(`id="${helperId}"[^>]*>Giao kèm CSA<`));
});

test("DeliveryDateSelector invalid marks the group and describes it by the helper", () => {
  const html = renderUi(selector({ invalid: true, helperText: "Chọn lại ngày giao." }));
  assert.match(html, /data-state="invalid"/);
  assert.match(html, /role="radiogroup"[^>]*aria-invalid="true"/);
  const helperId = html.match(/aria-describedby="([^"]+)"/)[1];
  assert.match(html, new RegExp(`id="${helperId}"[^>]*>Chọn lại ngày giao\\.<`));
});

test("DeliveryDateSelector without helper or value renders with no description", () => {
  const html = renderUi(selector({ value: undefined }));
  assert.doesNotMatch(html, /aria-describedby|\schecked=""/);
});

test("DeliveryDateSelector reports the chosen value", async () => {
  const calls = [];
  await mountUi(selector({ onChange: (value) => calls.push(value) }), async ({ document, act }) => {
    const radios = document.querySelectorAll("input");
    await act(async () => radios[1].click());
    await act(async () => radios[2].click());
  });
  assert.deepEqual(calls, ["17"]);
});

const item = (name) => ({ name, imageSrc: "/a.jpg", quantityText: "2 × 500 g" });
const orderCard = (props) =>
  h(ui("OrderCard"), {
    code: "NFV-261210",
    statusTone: "warning",
    statusLabel: "Chờ xác nhận",
    placedText: "Đặt ngày 10/12/2026",
    deliveryText: "Ngày giao hàng: 12/12/2026",
    items: [item("Cải xanh"), item("Cà chua")],
    totalLabel: "Tạm tính tổng",
    totalText: "95.000 ₫",
    href: "/orders/1",
    onOpen() {},
    ...props,
  });

test("OrderCard shows every text in each tone", () => {
  for (const [statusTone, statusLabel] of [
    ["warning", "Chờ xác nhận"],
    ["success", "Hoàn thành"],
    ["neutral", "Đã hủy"],
  ]) {
    const html = renderUi(orderCard({ statusTone, statusLabel, note: "Từ chối trả hàng" }));
    assert.match(html, new RegExp(`data-state="${statusTone}"`));
    includesAll(html, [
      statusLabel,
      "Từ chối trả hàng",
      "NFV-261210",
      "Đặt ngày 10/12/2026",
      "Ngày giao hàng: 12/12/2026",
      "Cải xanh",
      "Cà chua",
      "Tạm tính tổng",
      "95.000 ₫",
    ]);
    assert.match(html, new RegExp(`<a[^>]*aria-label="NFV-261210 ${statusLabel}"`));
    assert.equal((html.match(/<a\s/g) ?? []).length, 1);
    assert.doesNotMatch(html, /<button/);
  }
});

test("OrderCard shows moreText only when given", () => {
  assert.ok(renderUi(orderCard({ moreText: "+1 sản phẩm khác" })).includes("+1 sản phẩm khác"));
  assert.doesNotMatch(renderUi(orderCard()), /sản phẩm khác/);
});

test("OrderCard is one link, and only a plain click reaches the app", async () => {
  let opens = 0;
  await mountUi(orderCard({ onOpen: () => opens++ }), async ({ document, window }) => {
    const open = document.querySelector("a");
    assert.equal(open.getAttribute("href"), "/orders/1");
    click(window, open, { ctrlKey: true });
    assert.equal(opens, 0);
    click(window, open);
  });
  assert.equal(opens, 1);
});

test("OrderCardSkeleton is hidden from screen readers and has no text", () => {
  const html = renderUi(h(ui("OrderCardSkeleton")));
  assert.match(html, /^<div[^>]*aria-hidden="true"/);
  assert.match(html, /data-state="loading"/);
  assert.equal(html.replace(/<[^>]*>/g, ""), "");
  assert.equal((html.match(/mantine-Skeleton-root/g) ?? []).length, 12);
});

const EVENTS = [
  { label: "Đã hủy", timeText: "01/12/2026 · 08:45", tone: "cancelled" },
  { label: "Đã đặt", timeText: "01/12/2026 · 08:15" },
];

test("OrderTimeline lists events in the given order with their markers", () => {
  const html = renderUi(h(ui("OrderTimeline"), { events: EVENTS, label: "Lịch sử đơn" }));
  assert.match(html, /<ol[^>]*aria-label="Lịch sử đơn"/);
  const items = html.split("<li").slice(1);
  assert.equal(items.length, 2);
  assert.match(items[0], /data-state="cancelled"/);
  assert.match(items[0], /data-icon="x"[^>]*width="14"/);
  includesAll(items[0], ["Đã hủy", "01/12/2026 · 08:45", "connector"]);
  assert.match(items[1], /data-state="done"/);
  assert.match(items[1], /data-icon="check"[^>]*width="14"/);
  assert.doesNotMatch(items[1], /connector/);
});

const LABELS = {
  title: "Thông tin chuyển khoản",
  unavailable: "QR chưa khả dụng",
  qrAlt: "Mã QR chuyển khoản",
  qrPlaceholder: "VietQR",
  bank: "Ngân hàng",
  accountNumber: "Số tài khoản",
  accountName: "Chủ tài khoản",
  transferNote: "Nội dung",
  amount: "Số tiền",
  copyAccountNumber: "Sao chép số tài khoản",
  copiedAccountNumber: "Đã chép số tài khoản",
  copyTransferNote: "Sao chép nội dung",
  copiedTransferNote: "Đã chép nội dung",
};
const panel = (props) =>
  h(ui("BankTransferPanel"), {
    available: true,
    bankName: "Ngân hàng mẫu",
    accountNumber: "123456789012",
    accountName: "NATURAL FARMING VIETNAM",
    transferNote: "NFV-CSA",
    amountText: "1.200.000 ₫",
    labels: LABELS,
    ...props,
  });

test("BankTransferPanel ready shows the QR and five rows with two copy buttons", () => {
  const html = renderUi(panel({ qrSrc: "/qr.png" }));
  assert.match(html, /data-state="ready"/);
  assert.match(html, /<img[^>]*src="\/qr\.png"/);
  assert.match(html, /<img[^>]*alt="Mã QR chuyển khoản"/);
  assert.doesNotMatch(html, /VietQR|QR chưa khả dụng/);
  const order = [
    "Ngân hàng mẫu",
    "123456789012",
    "NATURAL FARMING VIETNAM",
    "NFV-CSA",
    "1.200.000 ₫",
  ].map((value) => html.indexOf(`>${value}<`));
  assert.ok(order.every((at) => at >= 0));
  assert.deepEqual(
    order,
    order.toSorted((a, b) => a - b),
  );
  assert.equal((html.match(/<button/g) ?? []).length, 2);
  includesAll(html, ['aria-label="Sao chép số tài khoản"', 'aria-label="Sao chép nội dung"']);
});

test("BankTransferPanel without a QR picture shows the placeholder", () => {
  const html = renderUi(panel());
  includesAll(html, ["VietQR"]);
  assert.doesNotMatch(html, /<img/);
});

test("BankTransferPanel unavailable has a badge and no QR", () => {
  const html = renderUi(panel({ available: false, qrSrc: "/qr.png" }));
  assert.match(html, /data-state="unavailable"/);
  includesAll(html, ["QR chưa khả dụng", "123456789012", "NFV-CSA"]);
  assert.doesNotMatch(html, /<img|VietQR/);
  assert.equal((html.match(/<button/g) ?? []).length, 2);
});

test("BankTransferPanel copies the full account number and the note", async () => {
  const copied = [];
  await mountUi(panel({ onCopied: () => copied.push("ok") }), async ({ document, window, act }) => {
    Object.defineProperty(window.navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (value) => copied.push(value) },
    });
    window.isSecureContext = true;
    for (const button of document.querySelectorAll("button")) {
      await act(async () => button.click());
    }
  });
  assert.deepEqual(copied, ["123456789012", "ok", "NFV-CSA", "ok"]);
});

// The loader stubs CSS modules, so sizes are checked in the source.
test("1e key sizes follow Figma", () => {
  const row = css("ProductRow");
  assert.match(rule(row, ".root"), /min-height: 3\.5rem;/);
  assert.match(rule(row, ".image"), /width: 3\.5rem;\s*height: 3\.5rem;/);
  assert.match(
    rule(row, ".amounts"),
    /min-width: 5\.5rem;\s*text-align: right;\s*white-space: nowrap;/,
  );
  const chips = css("DeliveryDateSelector");
  assert.match(
    rule(chips, ".chip"),
    /padding: var\(--mantine-spacing-xs\) var\(--mantine-spacing-sm\);/,
  );
  assert.ok(chips.indexOf(".input:checked + .chip") < chips.indexOf(".input:disabled + .chip"));
  const order = css("OrderCard");
  assert.match(rule(order, ".header"), /min-height: 1\.5rem;/);
  assert.match(rule(order, ".image"), /width: 2\.75rem;\s*height: 2\.75rem;/);
  assert.match(rule(order, ".details"), /gap: var\(--nfv-space-2\);/);
  assert.match(renderUi(orderCard()), /class="card raised root"/);
  // Drawn as a border: a 1px box looks thicker or thinner by where it lies on a scaled screen.
  const shared = read("src/ui/shared/Card.module.css");
  assert.match(rule(shared, ".divider"), /border-top: 1px solid var\(--nfv-border\);/);
  assert.doesNotMatch(rule(shared, ".divider"), /height|background/);
  const list = css("OrderList");
  assert.match(rule(list, ".list"), /gap: var\(--mantine-spacing-md\);/);
  assert.match(rule(list, ".root"), /--nfv-list-footer-gap: var\(--mantine-spacing-lg\);/);
  assert.match(rule(list, ".dropdown.dropdown"), /padding: var\(--mantine-spacing-xs\);/);
  assert.match(
    rule(list, ".dropdown .option"),
    /min-height: 2\.125rem;\s*padding: 0 var\(--mantine-spacing-sm\);/,
  );
  assert.match(
    rule(css("OrderCardSkeleton"), ".root[data-state]"),
    /padding: calc\(var\(--nfv-card-padding\) - 1px\);/,
  );
  const timeline = css("OrderTimeline");
  assert.match(rule(timeline, ".item"), /min-height: 1\.5rem;/);
  assert.match(rule(timeline, ".item:last-child"), /min-height: 1\.125rem;/);
  assert.match(rule(timeline, ".marker"), /width: 1rem;\s*height: 1rem;/);
  const bank = css("BankTransferPanel");
  assert.match(rule(bank, ".root[data-state]"), /padding-inline: var\(--mantine-spacing-lg\);/);
  assert.match(rule(bank, ".qr"), /width: 6\.5rem;\s*height: 6\.5rem;/);
  assert.match(bank, /@container nfv \(max-width: 767px\) \{[\s\S]*width: 9rem;\s*height: 9rem;/);
});

test("UiPreview shows every 1e state in Draft frames", () => {
  const { UiPreview } = loadUiModule("src/ui/preview/UiPreview.tsx");
  const html = renderUi(h(UiPreview));
  const section = html.slice(html.indexOf('<section id="1e"'), html.indexOf('<section id="1f"'));
  includesAll(section, ["7:107", "7:187", "7:208", "7:242", "8:590", "7:414", "185:253"]);
  for (const state of [
    "default",
    "adjusted",
    "estimate",
    "final",
    "ready",
    "invalid",
    "warning",
    "success",
    "neutral",
    "cancelled",
    "loading",
    "done",
    "unavailable",
  ]) {
    assert.ok(section.includes(`data-state="${state}"`), state);
  }
  assert.equal((section.match(/>Draft</g) ?? []).length, (section.match(/<header/g) ?? []).length);
});

test("1e status badges are the themed compact Mantine Badge", () => {
  for (const html of [renderUi(orderCard()), renderUi(panel({ available: false }))]) {
    assert.match(html, /mantine-Badge-root/);
    assert.match(html, /--badge-height:calc\(1\.5rem/);
    assert.match(html, /--badge-bg:var\(--nfv-warning-soft\)/);
    assert.match(html, /--badge-fw:var\(--mantine-font-weight-regular\)/);
    assert.match(html, /--nfv-badge-lh:var\(--mantine-line-height-xs\)/);
  }
});
