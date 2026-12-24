import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const h = React.createElement;
const ui = (name) => loadUiModule(`src/ui/commerce/csa/${name}.tsx`)[name];
const css = (name) => read(`src/ui/commerce/csa/${name}.module.css`);
const rule = (sheet, selector) =>
  sheet.match(
    new RegExp(`(?:^|\\n)${selector.replace(/[.[\]()*+?^$|=":]/g, "\\$&")} \\{([^}]*)\\}`),
  )?.[1] ?? "";
const includesAll = (text, parts) => {
  for (const part of parts) assert.ok(text.includes(part), part);
};
const inputs = (html) => [...html.matchAll(/<input[^>]*>/g)].map(([tag]) => tag);

const option = (value, label) => ({
  value,
  label,
  monthlyLabel: "Giá mỗi tháng",
  monthlyText: `${value}-tháng`,
  totalLabel: "Tổng gói",
  totalText: `${value}-tổng`,
});
const packageCard = (props) =>
  h(ui("CsaPackageCard"), {
    name: "Gói CSA",
    description: "Rau củ và nông sản theo tháng",
    allocationsTitle: "Quyền lợi mỗi tháng",
    allocations: [
      { label: "Rau ăn lá", value: "4 kg" },
      { label: "Trái cây", value: "2 kg" },
    ],
    durationTitle: "Chọn thời hạn",
    options: [option("p1", "1 tháng"), option("p6", "6 tháng")],
    radioName: "csa",
    onSelectOption() {},
    ...props,
  });

test("CsaPackageCard default shows every text and one unchecked native group", () => {
  const html = renderUi(packageCard());
  assert.match(html, /data-state="default"/);
  includesAll(html, ["Gói CSA", "Rau củ và nông sản theo tháng", "Quyền lợi mỗi tháng"]);
  includesAll(html, ["Rau ăn lá", "4 kg", "Trái cây", "Chọn thời hạn", "1 tháng", "6 tháng"]);
  includesAll(html, ["Giá mỗi tháng", "p1-tháng", "Tổng gói", "p6-tổng"]);
  const radios = inputs(html);
  assert.equal(radios.length, 2);
  for (const radio of radios) {
    assert.match(radio, /type="radio"/);
    assert.match(radio, /name="csa"/);
  }
  assert.doesNotMatch(html, /\schecked=""|data-checked|<button/);
  // The header indicator is decoration only.
  assert.match(
    html,
    /<div[^>]*aria-hidden="true"[^>]*mantine-RadioIndicator-indicator|mantine-RadioIndicator-indicator[^>]*aria-hidden="true"/,
  );
  assert.match(html, /role="group"/);
});

test("CsaPackageCard is selected when the chosen option is one of its own", () => {
  const html = renderUi(packageCard({ selectedOptionValue: "p6" }));
  assert.match(html, /data-state="selected"/);
  const radios = inputs(html);
  assert.doesNotMatch(radios[0], /\schecked=""/);
  assert.match(radios[1], /\schecked=""/);
  assert.equal((html.match(/<label[^>]*data-checked="true"/g) ?? []).length, 1);
  assert.match(html, /mantine-RadioIndicator-indicator[^>]*data-checked/);
  const other = renderUi(packageCard({ selectedOptionValue: "another-package" }));
  assert.match(other, /data-state="default"/);
  assert.doesNotMatch(other, /data-checked/);
});

test("CsaPackageCard without a description or allocations still renders", () => {
  const html = renderUi(packageCard({ description: undefined, allocations: [] }));
  includesAll(html, ["Gói CSA", "1 tháng"]);
});

test("CsaPackageCards sharing radioName are one group and report the chosen option", async () => {
  const calls = [];
  const onSelectOption = (value) => calls.push(value);
  const cards = h(
    "div",
    null,
    packageCard({ onSelectOption }),
    packageCard({ onSelectOption, options: [option("q3", "3 tháng")] }),
  );
  await mountUi(cards, async ({ document, act }) => {
    const radios = [...document.querySelectorAll("input")];
    assert.deepEqual(
      radios.map((radio) => radio.name),
      ["csa", "csa", "csa"],
    );
    await act(async () => radios[1].click());
    // The whole option box is the label of its radio.
    await act(async () => document.querySelectorAll("label")[2].click());
  });
  assert.deepEqual(calls, ["p6", "q3"]);
});

const PLANS = [
  {
    value: "full",
    kind: "full",
    label: "Thanh toán một lần",
    description: "Toàn bộ",
    amountText: "6.000.000 ₫",
  },
  {
    value: "two",
    kind: "installment",
    label: "Thanh toán 2 đợt",
    description: "Đợt đầu trong 2 đợt",
    amountText: "3.000.000 ₫",
  },
];
const plan = (props) =>
  h(ui("PaymentPlanSelector"), {
    title: "Hình thức thanh toán",
    subtitle: "Gói CSA · 6 tháng",
    groupLabel: "Chọn đợt thanh toán",
    options: PLANS,
    value: "full",
    onChange() {},
    totalLabel: "Tổng giá trị gói",
    totalText: "6.000.000 ₫",
    payLabel: "Trả ngay",
    payText: "6.000.000 ₫",
    note: "Chưa áp dụng voucher.",
    ...props,
  });

for (const [state, props] of [
  ["full", {}],
  ["installment", { value: "two", payText: "3.000.000 ₫" }],
  ["single", { options: [PLANS[0]] }],
]) {
  test(`PaymentPlanSelector ${state}`, () => {
    const html = renderUi(plan(props));
    assert.match(html, new RegExp(`data-state="${state}"`));
    includesAll(html, ["Hình thức thanh toán", "Gói CSA · 6 tháng", "Chọn đợt thanh toán"]);
    includesAll(html, ["Tổng giá trị gói", "Trả ngay", "Chưa áp dụng voucher.", "Toàn bộ"]);
    assert.match(html, /role="radiogroup"[^>]*aria-labelledby="[^"]+"/);
    const radios = inputs(html);
    assert.equal(radios.length, state === "single" ? 1 : 2);
    assert.equal(radios.filter((tag) => /\schecked=""/.test(tag)).length, 1);
  });
}

test("PaymentPlanSelector without subtitle or note still renders", () => {
  const html = renderUi(plan({ subtitle: undefined, note: undefined }));
  includesAll(html, ["Hình thức thanh toán", "Thanh toán 2 đợt"]);
});

test("PaymentPlanSelector reports the chosen plan", async () => {
  const calls = [];
  await mountUi(plan({ onChange: (value) => calls.push(value) }), async ({ document, act }) => {
    await act(async () => document.querySelectorAll("input")[1].click());
  });
  assert.deepEqual(calls, ["two"]);
});

const roundCard = (props) =>
  h(ui("CsaRoundCard"), {
    title: "Đợt giao 15/12",
    status: "open",
    statusLabel: "Đang mở chọn hàng",
    deadlineText: "Hạn chọn: 14/12 · 18:00",
    actionLabel: "Chọn hàng",
    onAction() {},
    ...props,
  });

for (const [status, variant, color] of [
  ["open", "filled", "soft"],
  ["readOnly", "outline", "soft"],
  ["reselect", "filled", "warning-soft"],
]) {
  test(`CsaRoundCard ${status} has its badge tone and one ${variant} action`, async () => {
    const element = roundCard({ status });
    const html = renderUi(element);
    assert.match(html, new RegExp(`data-state="${status}"`));
    includesAll(html, ["Đợt giao 15/12", "Đang mở chọn hàng", "Hạn chọn: 14/12 · 18:00"]);
    assert.match(html, new RegExp(`--badge-bg:var\\(--nfv-${color}\\)`));
    assert.match(html, /--badge-height:calc\(1\.5rem/);
    assert.match(html, new RegExp(`<button[^>]*data-variant="${variant}"`));
    assert.match(html, /<button[^>]*data-block="true"/);
    assert.doesNotMatch(html, /<button[^>]*disabled/);
    let calls = 0;
    await mountUi(roundCard({ status, onAction: () => calls++ }), async ({ document, act }) => {
      await act(async () => document.querySelector("button").click());
    });
    assert.equal(calls, 1);
  });
}

const quota = (props) =>
  h(ui("CsaQuota"), {
    groupLabel: "Rau củ",
    cycleText: "24 kg / kỳ",
    remaining: 12,
    reserved: 4,
    used: 8,
    total: 24,
    format: (value) => `${value} đv`,
    labels: {
      remaining: "Còn có thể đặt",
      reserved: "Đang đặt hàng",
      used: "Đã sử dụng",
      incomplete: "Chưa đủ dữ liệu",
    },
    ...props,
  });
const widths = (html) =>
  [...html.matchAll(/data-segment="(\w+)" style="width:([\d.]+)%"/g)].map(([, name, width]) => [
    name,
    Math.round(Number(width)),
  ]);

for (const [state, props, segments] of [
  [
    "available",
    {},
    [
      ["remaining", 50],
      ["reserved", 17],
      ["used", 33],
    ],
  ],
  [
    "exhausted",
    { remaining: 0, used: 20 },
    [
      ["reserved", 17],
      ["used", 83],
    ],
  ],
  ["unused", { remaining: 24, reserved: 0, used: 0 }, [["remaining", 100]]],
  ["incomplete", { reserved: null, used: null }, []],
  ["unused", { remaining: 0, reserved: 0, used: 0, total: 0 }, []],
]) {
  test(`CsaQuota ${state}`, () => {
    const html = renderUi(quota(props));
    assert.match(html, new RegExp(`data-state="${state}"`));
    includesAll(html, ["Rau củ", "24 kg / kỳ", "Còn có thể đặt", "Đang đặt hàng", "Đã sử dụng"]);
    assert.deepEqual(widths(html), segments);
    assert.equal(html.includes("Chưa đủ dữ liệu"), state === "incomplete");
  });
}

test("CsaQuota judges its state by the same hundredths as the bar", () => {
  const html = renderUi(quota({ remaining: 0.004, used: 20 }));
  assert.match(html, /data-state="exhausted"/);
  assert.match(html, /data-empty="true"/);
  const unused = renderUi(quota({ remaining: 24, reserved: 0.004, used: 0 }));
  assert.match(unused, /data-state="unused"/);
});

test("CsaQuota shows an em dash for unknown values and formats the known ones", () => {
  const html = renderUi(quota({ reserved: null, used: null }));
  assert.equal((html.match(/>—</g) ?? []).length, 2);
  includesAll(html, [">12 đv<"]);
  const unknown = renderUi(quota({ remaining: null, reserved: null, used: null, total: null }));
  assert.equal((unknown.match(/>—</g) ?? []).length, 3);
  // Unknown values are not drawn in the primary colour.
  assert.equal((unknown.match(/data-empty="true"/g) ?? []).length, 3);
});

test("CsaQuota shows an em dash, not a negative amount, for a value it cannot use", () => {
  const html = renderUi(quota({ remaining: -0.5 }));
  assert.match(html, /data-state="incomplete"/);
  assert.doesNotMatch(html, /-0/);
  assert.equal((html.match(/data-empty="true"[^>]*>—</g) ?? []).length, 1);
});

test("CsaQuota hides the decorative bar and dots and marks an empty remainder", () => {
  const html = renderUi(quota({ remaining: 0, used: 20 }));
  assert.match(html, /class="track" aria-hidden="true"/);
  assert.equal((html.match(/class="dot[^"]*" aria-hidden="true"/g) ?? []).length, 3);
  assert.match(html, /data-empty="true"[^>]*>0 đv</);
});

// The loader stubs CSS modules, so sizes are checked in the source.
test("1g key sizes follow Figma", () => {
  const shared = read("src/ui/shared/Card.module.css");
  assert.match(rule(shared, ".card"), /padding: var\(--nfv-card-padding\);/);
  assert.match(rule(shared, ".card"), /border-radius: var\(--mantine-radius-md\);/);
  assert.match(rule(shared, ".card"), /gap: var\(--mantine-spacing-sm\);/);
  const card = css("CsaPackageCard");
  assert.match(rule(card, ".root[data-state]"), /gap: var\(--mantine-spacing-md\);/);
  assert.match(rule(card, '.root[data-state="selected"]'), /border-color: var\(--nfv-primary\);/);
  assert.match(rule(card, ".allocations"), /gap: var\(--nfv-space-6\);/);
  assert.match(rule(card, ".durations"), /gap: var\(--mantine-spacing-sm\);/);
  assert.match(rule(card, ".option"), /gap: var\(--nfv-space-6\);/);
  assert.match(rule(css("OptionBox"), ".option"), /padding: var\(--nfv-space-10\);/);
  const payment = css("PaymentPlanSelector");
  assert.match(rule(payment, ".root[data-state]"), /gap: var\(--mantine-spacing-md\);/);
  assert.match(rule(payment, ".option"), /gap: var\(--nfv-space-10\);/);
  const sheet = css("CsaQuota");
  assert.match(rule(sheet, ".root[data-state]"), /min-height: 8\.25rem;/);
  assert.match(rule(sheet, '.root[data-state="incomplete"]'), /gap: var\(--nfv-space-9\);/);
  assert.match(rule(sheet, ".track"), /height: 0\.5rem;[\s\S]*border-radius: 0\.25rem;/);
  assert.match(rule(sheet, ".dot"), /width: 0\.4375rem;\s*height: 0\.4375rem;/);
  assert.match(rule(sheet, ".metrics"), /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/);
  const { nfvTokens } = loadUiModule("src/ui/theme/tokens.ts");
  assert.deepEqual(
    [nfvTokens.color.quotaAvailable, nfvTokens.color.quotaReserved, nfvTokens.color.quotaUsed],
    ["#669878", "#86a7c6", "#d6ddd8"],
  );
  assert.ok(read("app/layout.tsx").includes("@mantine/core/styles/RadioIndicator.layer.css"));
});

test("1g option boxes, large numbers and hidden label reuse the shared styles", () => {
  for (const html of [renderUi(packageCard()), renderUi(plan())]) {
    assert.match(html, /<label class="option option"/);
    assert.match(html, /class="accent /);
  }
  assert.match(renderUi(plan()), /<dd class="heading pay">/);
  assert.match(renderUi(plan()), /mantine-VisuallyHidden-root[^>]*>Chọn đợt thanh toán</);
  assert.match(renderUi(quota()), /<dd class="heading value"/);
});

test("1g preview draws wide cards at the Figma widths", () => {
  const sheet = read("src/ui/preview/sections/CsaPreview.module.css");
  assert.match(rule(sheet, ".row"), /repeat\(auto-fill, minmax\(22rem, 1fr\)\)/);
  const { UiPreview } = loadUiModule("src/ui/preview/UiPreview.tsx");
  assert.match(renderUi(h(UiPreview)), /AvailableWide<[\s\S]{0,200}498px/);
});

test("UiPreview shows every 1g state in Draft frames", () => {
  const { UiPreview } = loadUiModule("src/ui/preview/UiPreview.tsx");
  const html = renderUi(h(UiPreview));
  const section = html.slice(html.indexOf('<section id="1g"'), html.indexOf('<section id="2"'));
  includesAll(section, ["7:302", "7:321", "7:375", "7:353"]);
  for (const state of [
    "default",
    "selected",
    "full",
    "installment",
    "single",
    "open",
    "readOnly",
    "reselect",
    "available",
    "exhausted",
    "unused",
    "incomplete",
  ]) {
    assert.ok(section.includes(`data-state="${state}"`), state);
  }
  assert.equal((section.match(/>Draft</g) ?? []).length, (section.match(/<header/g) ?? []).length);
});
