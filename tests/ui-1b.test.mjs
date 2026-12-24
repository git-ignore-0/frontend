import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const h = React.createElement;
const load = () => loadUiModule("src/ui/shared/CommerceHeader.tsx");

const items = [
  { id: "home", label: "Trang chủ", href: "/" },
  { id: "about", label: "Giới thiệu", href: "/about" },
  { id: "workshops", label: "Workshop", href: "/workshops" },
  { id: "csa", label: "CSA", href: "/csa" },
  { id: "tracker", label: "Theo dõi nông trại", href: "/tracker" },
  { id: "store", label: "Cửa hàng", href: "/store" },
];
const base = {
  brand: h("img", { alt: "NFV", src: "/logo.svg" }),
  items,
  active: null,
  accountActive: false,
  cartCount: 2,
  labels: {
    cart: "Giỏ hàng",
    account: "Tài khoản",
    navigation: "Điều hướng chính",
    openMenu: "Mở menu",
    menu: "Menu",
    close: "Đóng",
    language: "Ngôn ngữ",
  },
  onNavigate() {},
  onCart() {},
  onAccount() {},
};
const render = (props) => renderUi(h(load().CommerceHeader, { ...base, ...props }));
const current = (html) =>
  [...html.matchAll(/<[^>]*aria-current="page"[^>]*>/g)].map(([tag]) => tag);
const button = (html, label) =>
  html.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`))?.[0];

for (const { id, href } of items) {
  test(`Header active=${id} marks only that link`, () => {
    const html = render({ active: id });
    assert.match(html, new RegExp(`data-active="${id}"`));
    const marked = current(html);
    assert.equal(marked.length, 1);
    assert.match(marked[0], new RegExp(`^<a [^>]*href="${href}"`));
  });
}

test("Header accountActive marks the account button and no link", () => {
  const html = render({ active: "account", accountActive: true });
  const marked = current(html);
  assert.equal(marked.length, 1);
  assert.match(marked[0], /^<button [^>]*aria-label="Tài khoản"/);
});

test("Header active=null marks nothing", () => {
  const html = render({ active: null });
  assert.match(html, /data-active="none"/);
  assert.equal(current(html).length, 0);
});

test("Header renders the nav links in order, the actions and the menu button", () => {
  const html = render();
  assert.match(html, /<nav[^>]*aria-label="Điều hướng chính"/);
  assert.deepEqual(
    [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((match) => match[1]),
    items.map((item) => item.href),
  );
  for (const label of ["Giỏ hàng \\(2\\)", "Tài khoản", "Mở menu"]) {
    assert.ok(button(html, label), label);
  }
});

test("Header cartCount 0 shows no number", () => {
  const html = render({ cartCount: 0 });
  assert.ok(button(html, "Giỏ hàng"));
  assert.doesNotMatch(html, /class="cartCount"/);
  assert.match(render({ cartCount: 12 }), /class="cartCount"[^>]*>12</);
});

test("Header renders the brand it is given and no text of its own", () => {
  const html = render();
  assert.match(html, /<div class="brand"><img alt="NFV" src="\/logo.svg"\/><\/div>/);
  assert.doesNotMatch(html, /Natural Farming|VIETNAM/);
});

test("Header shows the locale toggle only with onLocaleChange", () => {
  assert.doesNotMatch(render(), />EN</);
  for (const locale of ["vi", "en"]) {
    const html = render({ locale, onLocaleChange() {} });
    const pressed = [...html.matchAll(/aria-pressed="(\w+)"[^>]*>(\w+)</g)].map(
      (match) => `${match[2]}:${match[1]}`,
    );
    assert.deepEqual(pressed, [`VI:${locale === "vi"}`, `EN:${locale === "en"}`]);
  }
});

test("Header menu closes once the layout is Wide and its button is hidden", async () => {
  const observers = [];
  globalThis.ResizeObserver = class {
    constructor(callback) {
      this.callback = callback;
      observers.push(this);
    }
    observe(target) {
      this.target = target;
    }
    unobserve() {}
    disconnect() {
      this.disconnected = true;
    }
  };
  try {
    await mountUi(h(load().CommerceHeader, base), async ({ document, act }) => {
      const menu = document.querySelector('button[aria-label="Mở menu"][aria-haspopup="dialog"]');
      await act(async () => menu.click());
      assert.equal(menu.getAttribute("aria-expanded"), "true");
      const watcher = observers.find(
        (observer) => observer.target === menu && !observer.disconnected,
      );
      assert.ok(watcher, "the open menu watches its button");
      // Wide: the container query hides the button.
      Object.defineProperty(menu, "offsetWidth", { configurable: true, value: 0 });
      await act(async () => watcher.callback([]));
      assert.equal(menu.getAttribute("aria-expanded"), "false");
      assert.ok(watcher.disconnected);
    });
  } finally {
    delete globalThis.ResizeObserver;
  }
});

test("Header menu links list the same items with the active one marked", () => {
  const { PublicLinks } = load();
  const html = renderUi(h(PublicLinks, { items, active: "csa", variant: "menu", onNavigate() {} }));
  assert.equal(html.match(/<a /g).length, items.length);
  assert.match(current(html)[0], /href="\/csa"/);
  assert.match(html, /class="menuLink"/);
});

test("Header calls onNavigate only for unmodified primary clicks", () => {
  const { PublicLinks } = load();
  const calls = [];
  const list = PublicLinks({
    items,
    active: null,
    variant: "bar",
    onNavigate: (id, event) => calls.push([id, event]),
  });
  // PublicLinks renders ExternalAwareLink, which renders the anchor.
  const { ExternalAwareLink } = loadUiModule("src/ui/shared/links.tsx");
  const link = ExternalAwareLink(list.props.children[0].props.children.props);
  const click = { button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
  for (const change of [
    { button: 1 },
    { ctrlKey: true },
    { metaKey: true },
    { shiftKey: true },
    { altKey: true },
  ]) {
    link.props.onClick({ ...click, ...change });
  }
  assert.equal(calls.length, 0);
  link.props.onClick(click);
  assert.deepEqual(calls, [["home", click]]);
});

test("Header cart badge sits at the Figma position: the action has no border", () => {
  const css = read("src/ui/shared/CommerceHeader.module.css");
  assert.match(css, /\.action \{[^}]*\bborder: 0;/);
});

// The loader stubs CSS modules, so layout switching is checked in the source.
test("Header switches layout with the nfv container only", () => {
  const css = read("src/ui/shared/CommerceHeader.module.css");
  assert.match(css, /@container nfv \(max-width: 1279px\)/);
  assert.match(css, /@container nfv \(max-width: 767px\)/);
  assert.doesNotMatch(css, /@media/);
  assert.doesNotMatch(read("src/ui/shared/CommerceHeader.tsx"), /useMediaQuery|[hv]isibleFrom/);
});

test("layout loads the CSS of the header's Mantine components, dependencies first", () => {
  const names = [
    ...read("app/layout.tsx").matchAll(/@mantine\/core\/styles\/(\w+)\.layer\.css/g),
  ].map((match) => match[1]);
  for (const [before, after] of [
    ["UnstyledButton", "ActionIcon"],
    ["Loader", "ActionIcon"],
    ["ScrollArea", "Drawer"],
    ["Paper", "ModalBase"],
    ["Overlay", "ModalBase"],
    ["CloseButton", "ModalBase"],
    ["ModalBase", "Drawer"],
  ]) {
    assert.ok(names.includes(before) && names.indexOf(before) < names.indexOf(after), after);
  }
});

const shared = (name) => loadUiModule(`src/ui/shared/${name}.tsx`)[name];
const renderShared = (name, props) => renderUi(h(shared(name), props));
// Calls a hook-free component and returns every element of the tree matching `match`.
const find = (node, match, found = []) => {
  if (Array.isArray(node)) {
    for (const child of node) find(child, match, found);
  } else if (node?.props) {
    if (match(node)) found.push(node);
    find(node.props.children, match, found);
  }
  return found;
};

const PAGE_COPY = {
  empty: ["Chưa có dữ liệu", "Thông tin sẽ hiển thị tại đây khi có dữ liệu.", "inbox"],
  error: ["Không thể tải dữ liệu", "Vui lòng kiểm tra kết nối và thử lại.", "alert-circle"],
  emptySearch: ["Không tìm thấy kết quả", "Thử từ khóa khác hoặc thay đổi bộ lọc.", "search-off"],
  auth: ["Bạn chưa đăng nhập", "Đăng nhập để xem thông tin tài khoản.", "lock"],
  offline: ["Không có kết nối mạng", "Kiểm tra kết nối Internet rồi thử lại.", "wifi-off"],
  emptyInline: ["Chưa có dữ liệu", "Chưa có thông tin trong mục này.", "inbox"],
  errorInline: ["Không thể tải mục này", "Thử lại để cập nhật thông tin.", "alert-circle"],
};
const ACTIONS = {
  error: "Thử lại",
  offline: "Thử lại",
  errorInline: "Thử lại",
  emptySearch: "Xóa bộ lọc",
  auth: "Đăng nhập",
};

for (const [state, [title, description, icon]] of Object.entries(PAGE_COPY)) {
  test(`DataState ${state} shows its copy, icon and action`, () => {
    const action = ACTIONS[state];
    const html = renderShared("DataState", {
      state,
      title,
      description,
      ...(action && { actionLabel: action, onAction() {} }),
    });
    assert.match(html, new RegExp(`data-state="${state}"`));
    for (const text of [title, description]) assert.ok(html.includes(text), text);
    assert.match(html, new RegExp(`data-icon="${icon}"`));
    assert.equal((html.match(/<button/g) ?? []).length, action ? 1 : 0);
    if (action) assert.ok(html.includes(action), action);
    const alerts = html.match(/role="alert"/g) ?? [];
    assert.equal(alerts.length, state === "error" || state === "errorInline" ? 1 : 0);
    assert.doesNotMatch(html, /aria-live|role="status"/);
  });
}

test("DataState draws no action without a handler", () => {
  const html = renderShared("DataState", {
    state: "auth",
    title: "Sign in",
    description: "To see your account.",
  });
  assert.doesNotMatch(html, /<button/);
});

for (const [state, width] of [
  ["emptySearch", "8rem"],
  ["auth", "7.375rem"],
]) {
  test(`DataState ${state} button has the Figma minimum width`, () => {
    const [title, description] = PAGE_COPY[state];
    const props = { state, title, description, actionLabel: ACTIONS[state], onAction() {} };
    const button = renderShared("DataState", props).match(/<button[^>]*>/)[0];
    assert.match(button, new RegExp(`min-width:calc\\(${width.replace(".", "\\.")} `));
  });
}

for (const [state, bars] of [
  ["loading", 12],
  ["loadingGrid", 8],
  ["loadingInline", 3],
]) {
  test(`DataState ${state} is a busy, labelled skeleton`, () => {
    const html = renderShared("DataState", { state, title: "Đang tải…" });
    assert.match(html, new RegExp(`data-state="${state}"`));
    // `aria-busy` around the status text would hold its announcement back.
    assert.doesNotMatch(html, /aria-busy/);
    assert.match(html, /<span[^>]*role="status"[^>]*>Đang tải…<\/span>/);
    assert.equal((html.match(/mantine-Skeleton-root/g) ?? []).length, bars);
    assert.doesNotMatch(html, /<button/);
  });
}

test("CartNotification shows the message with a labelled close button", () => {
  const html = renderShared("CartNotification", {
    message: "Đã thêm vào giỏ hàng",
    closeLabel: "Đóng",
    onClose() {},
  });
  assert.match(html, /role="status"/);
  assert.match(html, /Đã thêm vào giỏ hàng/);
  assert.match(html, /data-icon="check"/);
  assert.match(html, /<button[^>]*aria-label="Đóng"/);
  assert.match(html, /data-icon="x"/);
});

const STEPS = ["Chọn gói", "Thông tin", "Điều khoản", "Thanh toán"];
const STATUS_LABELS = { done: "Đã xong", stopped: "Đã dừng" };
const renderStepper = (props) =>
  renderShared("OrderStepper", { labels: STEPS, statusLabels: STATUS_LABELS, ...props });
const stepStatuses = (html) =>
  [...html.matchAll(/<li[^>]*data-status="(\w+)"/g)].map((match) => match[1]);

for (const activeStep of [0, 1, 2, 3]) {
  for (const status of ["active", "stopped"]) {
    test(`OrderStepper ${status} at step ${activeStep + 1}`, () => {
      const html = renderStepper({ activeStep, status });
      const reached = status === "active" ? "current" : "stopped";
      assert.match(html, new RegExp(`<ol[^>]*data-state="${status}"`));
      assert.match(html, /<ol[^>]*role="list"/);
      assert.deepEqual(
        stepStatuses(html),
        STEPS.map((_, i) => (i < activeStep ? "done" : i === activeStep ? reached : "upcoming")),
      );
      for (const label of STEPS) assert.ok(html.includes(label), label);
      assert.equal((html.match(/aria-current="step"/g) ?? []).length, status === "active" ? 1 : 0);
      assert.equal((html.match(/Đã xong/g) ?? []).length, activeStep);
      assert.equal((html.match(/Đã dừng/g) ?? []).length, status === "stopped" ? 1 : 0);
    });
  }
}

test("OrderStepper done marks every step done and reaches every connector", () => {
  const html = renderStepper({ activeStep: 0, status: "done" });
  assert.deepEqual(stepStatuses(html), ["done", "done", "done", "done"]);
  assert.doesNotMatch(html, /aria-current/);
  assert.equal((html.match(/data-reached="true"/g) ?? []).length, 8);
});

test("OrderStepper reaches the line up to the current step", () => {
  const html = renderStepper({ activeStep: 1, status: "active" });
  // Step 1: both sides; step 2: its left side only.
  assert.equal((html.match(/data-reached="true"/g) ?? []).length, 3);
});

test("BackLink is a link with a chevron and its label", () => {
  const html = renderShared("BackLink", { label: "Tài khoản", href: "/account" });
  assert.match(html, /<a [^>]*href="\/account"/);
  // The chevron is muted by its own class, the label stays primary.
  assert.match(html, /<svg class="chevron" data-direction="left"/);
  assert.match(
    read("src/ui/shared/icons.module.css"),
    /\.chevron \{[^}]*color: var\(--nfv-muted\);/,
  );
  assert.match(html, /width="16"/);
  assert.match(html, /Tài khoản/);
});

test("BackLink calls onClick only for unmodified primary clicks", () => {
  const calls = [];
  const link = shared("BackLink")({
    label: "Tài khoản",
    href: "/account",
    onClick: (event) => calls.push(event),
  });
  const click = { button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
  link.props.onClick({ ...click, metaKey: true });
  link.props.onClick({ ...click, button: 1 });
  link.props.onClick(click);
  assert.deepEqual(calls, [click]);
});

test("RetryActionIcon is a labelled button that is busy while loading", () => {
  const html = renderShared("RetryActionIcon", { label: "Thử lại", onClick() {} });
  assert.match(html, /<button[^>]*aria-label="Thử lại"/);
  assert.match(html, /data-icon="refresh"/);
  assert.doesNotMatch(html, />Thử lại</);
  const busy = renderShared("RetryActionIcon", { label: "Thử lại", loading: true });
  // Not natively disabled: whoever pressed it keeps the focus while it retries.
  assert.doesNotMatch(busy, /<button[^>]*\sdisabled=""/);
  assert.match(busy, /<button[^>]*aria-disabled="true"/);
  assert.match(busy, /<button[^>]*aria-busy="true"/);
  assert.doesNotMatch(busy, /<button[^>]*data-disabled/);
  assert.match(busy, /mantine-Loader-root/);
  assert.doesNotMatch(busy, /data-icon="refresh"/);
});

test("RetryActionIcon ignores presses while loading", async () => {
  const calls = [];
  const Retry = loadUiModule("src/ui/shared/RetryActionIcon.tsx").RetryActionIcon;
  await mountUi(
    h(Retry, { label: "Thử lại", loading: true, onClick: () => calls.push(1) }),
    async ({ document, act }) => {
      await act(async () => document.querySelector("button").click());
      assert.deepEqual(calls, []);
    },
  );
});

test("RetryActionIcon reports the press", () => {
  const calls = [];
  const tree = shared("RetryActionIcon")({ label: "Thử lại", onClick: () => calls.push(1) });
  for (const node of find(tree, (element) => element.props.onClick)) node.props.onClick();
  assert.deepEqual(calls, [1]);
});

test("CopyActionIcon is a labelled button, not yet copied", () => {
  const html = renderShared("CopyActionIcon", {
    label: "Sao chép số tài khoản",
    copiedLabel: "Đã sao chép",
    value: "0123456789",
  });
  assert.match(html, /<button[^>]*aria-label="Sao chép số tài khoản"/);
  assert.match(html, /data-icon="copy"/);
  assert.doesNotMatch(html, /Đã sao chép|0123456789/);
});

test("loadingGrid keeps the 236px card height and Retry has a hover", () => {
  const css = read("src/ui/shared/DataState.module.css");
  assert.doesNotMatch(css, /min-height: 0;\s*\}\s*\n\.icon|\[data-state="loadingGrid"\] \{/);
  assert.match(
    read("src/ui/shared/RetryActionIcon.module.css"),
    /\.root:hover:not\(\[aria-busy="true"\]\) \{\s*background: var\(--nfv-soft\);/,
  );
});

test("Retry and Copy tooltips open on keyboard focus", () => {
  const tooltip = shared("RetryActionIcon")({ label: "Thử lại" });
  assert.deepEqual({ ...tooltip.props.events }, { hover: true, focus: true, touch: false });
  assert.match(
    read("src/ui/shared/CopyActionIcon.tsx"),
    /events=\{\{ hover: true, focus: true, touch: false \}\}/,
  );
});

// Renders into jsdom, so presses and effects run.
const mount = (name, props, run) =>
  mountUi(h(shared(name), props), ({ document, window }) => {
    const press = () => React.act(async () => document.querySelector("button").click());
    return run({ press, document, clipboard: window.navigator });
  });

test("CartNotification close button calls onClose", async () => {
  let closed = 0;
  const props = { message: "Đã thêm", closeLabel: "Đóng", onClose: () => closed++ };
  await mount("CartNotification", props, async ({ press }) => press());
  assert.equal(closed, 1);
});

for (const state of ["error", "errorInline", "offline", "emptySearch", "auth"]) {
  test(`DataState ${state} action calls onAction`, async () => {
    let calls = 0;
    const [title, description] = PAGE_COPY[state];
    const props = {
      state,
      title,
      description,
      actionLabel: ACTIONS[state],
      onAction: () => calls++,
    };
    await mount("DataState", props, async ({ press }) => press());
    assert.equal(calls, 1);
  });
}

function copyProps() {
  const calls = { copied: 0, errors: [] };
  const props = {
    label: "Sao chép",
    copiedLabel: "Đã sao chép",
    value: "0123456789",
    onCopied: () => calls.copied++,
    onCopyError: (error) => calls.errors.push(error),
  };
  return { calls, props };
}

test("CopyActionIcon writes the value and reports every successful copy", async () => {
  const { calls, props } = copyProps();
  const written = [];
  await mount("CopyActionIcon", props, async ({ press, document, clipboard }) => {
    clipboard.clipboard = { writeText: async (text) => written.push(text) };
    const button = document.querySelector("button");
    await press();
    assert.equal(button.getAttribute("aria-label"), "Đã sao chép");
    assert.ok(button.querySelector('[data-icon="check"]'));
    // Again while still showing the copied state.
    await press();
    assert.equal(calls.copied, 2);
  });
  assert.deepEqual(written, ["0123456789", "0123456789"]);
  assert.deepEqual(calls.errors, []);
});

test("CopyActionIcon reports a rejected write and does not call onCopied", async () => {
  const { calls, props } = copyProps();
  const denied = new Error("denied");
  await mount("CopyActionIcon", props, async ({ press, document, clipboard }) => {
    clipboard.clipboard = { writeText: () => Promise.reject(denied) };
    await press();
    const button = document.querySelector("button");
    assert.equal(button.getAttribute("aria-label"), "Sao chép");
    assert.ok(button.querySelector('[data-icon="copy"]'));
  });
  assert.equal(calls.copied, 0);
  assert.deepEqual(calls.errors, [denied]);
});

test("CopyActionIcon reports a missing clipboard", async () => {
  const { calls, props } = copyProps();
  await mount("CopyActionIcon", props, async ({ press, document, clipboard }) => {
    assert.equal(clipboard.clipboard, undefined);
    await press();
    assert.equal(document.querySelector("button").getAttribute("aria-label"), "Sao chép");
  });
  assert.equal(calls.copied, 0);
  assert.equal(calls.errors.length, 1);
});

test("CopyActionIcon copies through the shared clipboard helper", () => {
  const source = read("src/ui/shared/CopyActionIcon.tsx");
  assert.match(source, /copyTextToClipboard.*"@\/lib\/clipboard"/);
  assert.doesNotMatch(source, /navigator\.clipboard/);
});

test("shared styles keep legacy fading off and use the token shadows", () => {
  // Retry is never natively disabled, so only Copy needs the reset.
  assert.match(read("src/ui/shared/CopyActionIcon.module.css"), /:disabled[^{]*\{[^}]*opacity: 1;/);
  assert.match(read("src/ui/shared/DataState.module.css"), /var\(--nfv-shadow-card\)/);
  assert.match(
    read("src/ui/shared/NotificationCard.module.css"),
    /var\(--nfv-shadow-notification\)/,
  );
});

test("layout loads the CSS of the shared Mantine components, dependencies first", () => {
  const names = [
    ...read("app/layout.tsx").matchAll(/@mantine\/core\/styles\/(\w+)\.layer\.css/g),
  ].map((match) => match[1]);
  for (const name of [
    "Image",
    "ThemeIcon",
    "Skeleton",
    "Tooltip",
    "Notification",
    "VisuallyHidden",
  ]) {
    assert.ok(names.includes(name), name);
  }
  assert.ok(names.indexOf("Loader") < names.indexOf("Notification"));
  assert.ok(names.indexOf("CloseButton") < names.indexOf("Notification"));
});

test("UiPreview shows the other shared components", () => {
  const { UiPreview } = loadUiModule("src/ui/preview/UiPreview.tsx");
  const html = renderUi(h(UiPreview));
  for (const node of ["8:903", "8:708", "120:5515", "145:4473", "169:7509", "169:7514"]) {
    assert.ok(html.includes(node), node);
  }
  for (const state of [
    "empty",
    "loading",
    "error",
    "loadingGrid",
    "loadingInline",
    "emptySearch",
    "emptyInline",
    "errorInline",
    "auth",
    "offline",
  ]) {
    assert.equal(html.match(new RegExp(`data-state="${state}"`, "g"))?.length >= 2, true, state);
  }
  for (const text of ["Đã xóa khỏi giỏ hàng", "Đang giao", "nền đen là lỗi fallback"]) {
    assert.ok(html.includes(text), text);
  }
});

test("Header links and locale buttons draw their own focus ring", () => {
  const css = read("src/ui/shared/CommerceHeader.module.css");
  assert.match(
    css,
    /\.barLink:focus-visible,\s*\.menuLink:focus-visible,\s*\.locale:focus-visible \{[^}]*outline: var\(--nfv-focus-ring\);/,
  );
  assert.match(css, /\n\.menuLink:focus-visible \{\s*outline-offset: -2px;/);
});

const failImages = async (document, act) => {
  for (const image of document.querySelectorAll("img")) {
    await act(async () => image.dispatchEvent(new document.defaultView.Event("error")));
  }
};

for (const [name, path, props, fallback] of [
  [
    "Thumbnail",
    "src/ui/shared/Thumbnail.tsx",
    { src: "/missing.jpg", className: "x", children: "Chưa có ảnh" },
    "Chưa có ảnh",
  ],
  [
    "RewardCard",
    "src/ui/commerce/account/RewardCard.tsx",
    {
      title: "Túi vải",
      pointsValue: "100",
      pointsUnit: "điểm",
      imageSrc: "/missing.jpg",
      imageFallbackLabel: "Quà tặng",
      available: true,
      eligibilityText: "Đủ điểm",
      redeemLabel: "Đổi quà",
      insufficientLabel: "Chưa đủ điểm",
      onRedeem() {},
    },
    "Quà tặng",
  ],
  [
    "ProductGallery",
    "src/ui/commerce/store/ProductGallery.tsx",
    {
      images: [{ src: "/missing.jpg", alt: "Cải xanh" }],
      thumbnailLabel: () => "",
      placeholder: "Chưa có ảnh",
    },
    "Chưa có ảnh",
  ],
]) {
  test(`${name} shows its placeholder when the picture fails to load`, async () => {
    const component = loadUiModule(path)[name];
    await mountUi(h(component, props), async ({ document, act }) => {
      assert.equal(document.querySelectorAll("img").length, 1);
      await failImages(document, act);
      assert.equal(document.querySelector("img"), null);
      assert.match(document.body.textContent, new RegExp(fallback));
    });
  });
}

test("a failed picture is tried again when its source changes", async () => {
  const { Thumbnail } = loadUiModule("src/ui/shared/Thumbnail.tsx");
  function Swap() {
    const [src, setSrc] = React.useState("/missing.jpg");
    return h(
      "div",
      null,
      h("button", { type: "button", onClick: () => setSrc("/found.jpg") }, "next"),
      h(Thumbnail, { src, className: "x" }, "Chưa có ảnh"),
    );
  }
  await mountUi(h(Swap), async ({ document, act }) => {
    await failImages(document, act);
    assert.equal(document.querySelector("img"), null);
    await act(async () => document.querySelector("button").click());
    assert.equal(document.querySelector("img").getAttribute("src"), "/found.jpg");
  });
});
