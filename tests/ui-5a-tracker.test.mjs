import assert from "node:assert/strict";
import test from "node:test";
import { parseHtml } from "./helpers/dom.mjs";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const h = React.createElement;
const { AdaptiveDialog } = loadUiModule("src/ui/shared/AdaptiveDialog.tsx");
const { FallbackImage } = loadUiModule("src/ui/shared/FallbackImage.tsx");
const { FarmCard, FarmGrid } = loadUiModule("src/ui/tracker/FarmCard.tsx");
const { FarmDetails } = loadUiModule("src/ui/tracker/FarmDetails.tsx");
const { FarmField } = loadUiModule("src/ui/tracker/FarmField.tsx");
const { MilestoneLegend } = loadUiModule("src/ui/tracker/MilestoneLegend.tsx");
const { PhotoViewer } = loadUiModule("src/ui/tracker/PhotoViewer.tsx");
const { TrackerStats } = loadUiModule("src/ui/tracker/TrackerStats.tsx");

const noop = () => {};
const settle = (act) => act(() => new Promise((resolve) => setTimeout(resolve, 300)));
const press = (act, window, target, key) =>
  act(async () =>
    target.dispatchEvent(
      new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
    ),
  );
const narrow = (window) => {
  window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
};

for (const [name, prepare] of [
  ["dialog", undefined],
  ["sheet", narrow],
]) {
  test(`AdaptiveDialog closes on Escape as a ${name} unless told not to`, async () => {
    for (const closeOnEscape of [undefined, false]) {
      let closed = 0;
      const props = {
        title: "Tiêu đề",
        closeLabel: "Đóng",
        closeOnEscape,
        onClose: () => closed++,
      };
      function Opener() {
        const [opened, setOpened] = React.useState(false);
        return h(
          "div",
          null,
          h("button", { onClick: () => setOpened(true) }, "Mở"),
          h(AdaptiveDialog, { ...props, opened }, (sheet) =>
            h("p", null, sheet ? "sheet" : "dialog"),
          ),
        );
      }
      await mountUi(
        h(Opener),
        async ({ document, window, act }) => {
          await act(async () => document.querySelector("button").click());
          await settle(act);
          assert.equal(document.querySelector('[role="dialog"] p').textContent, name);
          await press(act, window, document.body, "Escape");
          assert.equal(closed, closeOnEscape === false ? 0 : 1);
        },
        { prepare },
      );
    }
  });
}

test("AdaptiveDialog keeps its width unless it is wide", async () => {
  for (const [size, width] of [
    [undefined, "520"],
    ["wide", "980"],
  ]) {
    await mountUi(
      h(AdaptiveDialog, { opened: true, title: "T", closeLabel: "Đóng", size, onClose: noop }, () =>
        h("p"),
      ),
      async ({ document }) => {
        const root = document.querySelector('[style*="--modal-size"]');
        const rem = `${Number(width) / 16}rem`;
        assert.ok(root.style.getPropertyValue("--modal-size").includes(rem), size);
      },
    );
  }
});

test("FallbackImage reports each address that fails, and tries the next one", async () => {
  let failures = 0;
  let show;
  function Probe() {
    const [src, setSrc] = React.useState("/a.jpg");
    show = setSrc;
    return h(FallbackImage, { src, alt: "", fallback: "thay thế", onFail: () => failures++ });
  }
  await mountUi(h(Probe), async ({ document, window, act }) => {
    const fail = () =>
      act(async () => document.querySelector("img").dispatchEvent(new window.Event("error")));
    await fail();
    assert.equal(failures, 1);
    assert.equal(document.querySelector("img"), null);
    assert.match(document.body.textContent, /thay thế/);
    await act(async () => show("/b.jpg"));
    await fail();
    assert.equal(failures, 2);
  });
});

const card = (props) => ({
  name: "Đồi Xanh",
  location: "Ba Vì",
  photo: { src: "/a.jpg", alt: "Ảnh Đồi Xanh" },
  milestone: { icon: "sprout", label: "Bắt đầu" },
  sixMonths: { value: 12, goal: "/ 30", label: "gói 6 tháng" },
  oneMonth: { value: 0, label: "gói 1 tháng" },
  progress: {
    percent: 40,
    label: "Đồi Xanh: 40%",
    marks: [0, 10, 20, 30].map((value) => ({ value, at: value * 3, reached: value <= 12 })),
  },
  note: "Thêm 8 lượt",
  openLabel: "Xem chi tiết",
  openAriaLabel: "Thông tin của Đồi Xanh",
  onOpen: noop,
  ...props,
});
const grid = (props) => h(FarmGrid, { title: "Chi tiết" }, h(FarmCard, card(props)));

test("FarmCard shows its texts, one named progress bar and the marks reached", () => {
  const page = parseHtml(renderUi(grid()));
  for (const text of [
    "Đồi Xanh",
    "Ba Vì",
    "Bắt đầu",
    "12",
    "/ 30",
    "0",
    "gói 1 tháng",
    "Thêm 8 lượt",
  ])
    assert.ok(page.textContent.includes(text), text);
  const bars = page.querySelectorAll('[role="progressbar"]');
  assert.equal(bars.length, 1);
  assert.equal(bars[0].getAttribute("aria-label"), "Đồi Xanh: 40%");
  assert.equal(bars[0].getAttribute("aria-valuenow"), "40");
  const reached = [...page.querySelectorAll("[data-reached]")].map((mark) => mark.textContent);
  assert.deepEqual(reached, ["0", "10"]);
  assert.equal(page.querySelector('[role="img"]'), null);
  assert.equal(page.querySelector("ul > li h3").textContent, "Đồi Xanh");
  assert.equal(page.querySelector("section h2").textContent, "Chi tiết");
});

test("FarmCard names the star of a leader", () => {
  const page = parseHtml(renderUi(grid({ leaderLabel: "Đã dẫn dắt" })));
  assert.equal(page.querySelector('[role="img"]').getAttribute("aria-label"), "Đã dẫn dắt");
});

test("FarmCard draws the milestone when the photo fails and gives its button to onOpen", async () => {
  const openers = [];
  await mountUi(grid({ onOpen: (opener) => openers.push(opener) }), async (page) => {
    const { document, window, act } = page;
    assert.equal(document.querySelector("img").alt, "Ảnh Đồi Xanh");
    const plants = () => document.body.textContent.split("🌱").length - 1;
    assert.equal(plants(), 1);
    await act(async () => document.querySelector("img").dispatchEvent(new window.Event("error")));
    assert.equal(document.querySelector("img"), null);
    assert.equal(plants(), 2);
    const button = document.querySelector('button[aria-label="Thông tin của Đồi Xanh"]');
    assert.equal(button.textContent, "Xem chi tiết");
    assert.ok(!button.querySelector("svg"), "the button is its text alone");
    await act(async () => button.click());
    assert.deepEqual(openers, [button]);
  });
});

test("TrackerStats shows a real 0, and is busy while a figure loads", () => {
  const stats = (value) =>
    parseHtml(
      renderUi(
        h(TrackerStats, {
          items: [{ id: "a", label: "Nông trại", value }],
          loadingLabel: "Đang tải",
        }),
      ),
    ).querySelector("dl");
  assert.equal(stats(0).getAttribute("aria-busy"), "false");
  assert.equal(stats(0).querySelector("dd").textContent, "0");
  assert.equal(stats(undefined).getAttribute("aria-busy"), "true");
  assert.equal(stats(undefined).querySelector("dd").textContent, "Đang tải");
});

test("FarmField is a named row that the keyboard can scroll, one named item per farm", () => {
  const farms = ["A", "B"].map((name) => ({
    id: name,
    name,
    icon: "people",
    iconSize: 40,
    progressLabel: `${name}: 100%`,
  }));
  const page = parseHtml(
    renderUi(h(FarmField, { title: "Cùng lớn", description: "Mô tả", label: "Khu vực", farms })),
  );
  const region = page.querySelector('[role="region"]');
  assert.equal(region.getAttribute("aria-label"), "Khu vực");
  assert.equal(region.tabIndex, 0);
  assert.deepEqual(
    [...region.querySelectorAll("li")].map((item) => item.getAttribute("aria-label")),
    ["A: 100%", "B: 100%"],
  );
  assert.equal(page.querySelector("section > div > h2").textContent, "Cùng lớn");
});

test("MilestoneLegend reads the description and the threshold after the name", () => {
  const items = [
    {
      icon: "sprout",
      minimum: 10,
      name: "Bắt đầu",
      description: "Lớn dần.",
      thresholdLabel: "10 lượt",
    },
  ];
  const page = parseHtml(renderUi(h(MilestoneLegend, { label: "Các mốc", items })));
  assert.equal(page.querySelector("ul").getAttribute("aria-label"), "Các mốc");
  assert.match(page.querySelector("li").textContent, /Bắt đầu.*Lớn dần\. 10 lượt/);
});

test("FarmDetails leaves out what the farm does not have", () => {
  const labels = {
    about: "Giới thiệu",
    photos: "Ảnh nông trại",
    count: "0 ảnh",
    viewPhoto: "Xem ảnh",
    photo: (position) => `Ảnh ${position}`,
  };
  const page = parseHtml(
    renderUi(
      h(FarmDetails, {
        name: "Vườn Mầm",
        location: "",
        description: "",
        icon: "seed",
        photos: [],
        stacked: false,
        labels,
        onPhoto: noop,
        onPhotoFail: noop,
      }),
    ),
  );
  assert.equal(page.textContent, "🌰Vườn Mầm");
  assert.equal(page.querySelector("button"), null);
});

test("PhotoViewer moves by its buttons and by the arrow keys, wherever the focus is", async () => {
  for (const single of [false, true]) {
    const steps = [];
    const viewer = h(PhotoViewer, {
      opened: true,
      title: "Đồi Xanh · 1 / 2",
      photo: { src: "/a.jpg", alt: "Ảnh" },
      single,
      labels: { close: "Đóng", previous: "Ảnh trước", next: "Ảnh sau" },
      onMove: (step) => steps.push(step),
      onFail: noop,
      onClose: noop,
    });
    await mountUi(viewer, async ({ document, window, act }) => {
      const button = (label) => document.querySelector(`button[aria-label="${label}"]`);
      // The close button is in the title row, outside the body.
      await press(act, window, button("Đóng"), "ArrowLeft");
      await press(act, window, button("Đóng"), "ArrowRight");
      if (single) {
        assert.equal(button("Ảnh sau"), null);
        assert.deepEqual(steps, []);
        return;
      }
      await act(async () => button("Ảnh trước").click());
      await act(async () => button("Ảnh sau").click());
      assert.deepEqual(steps, [-1, 1, -1, 1]);
    });
  }
});
