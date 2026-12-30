import assert from "node:assert/strict";
import test from "node:test";
import { loadAppModule, mountUi, React } from "./helpers/load-ui-module.mjs";

const h = React.createElement;
const OVERLAY = ".mantine-Modal-overlay, .mantine-Drawer-overlay";

const photo = (farm, id) => ({
  id,
  url: `https://example.test/${farm}/${id}`,
  alt: `${farm}-${id}`,
  width: 800,
  height: 600,
  variants: [120, 720, 1400].map((width) => ({
    width,
    height: 90,
    url: `https://example.test/${farm}/${id}/${width}`,
  })),
});
const farm = (name, { count = 12, photos = ["one", "two", "three"], ...rest } = {}) => ({
  id: name,
  name,
  location: "Ba Vì",
  description: "Rau theo mùa",
  sort_order: 1,
  signup_count: count,
  one_month_signup_count: 3,
  image: photos.length ? photo(name, photos[0]) : null,
  images: photos.map((id) => photo(name, id)),
  ...rest,
});

/** Mounts the page. `run` also gets the requests, to answer, and what each render showed. */
async function page(t, run, { narrow = false, search = "" } = {}) {
  const requests = [];
  const { fetch } = globalThis;
  t.after(() => (globalThis.fetch = fetch));
  let media = narrow;
  const listeners = new Set();
  const ui = { locale: "vi" };
  const { TrackerPage } = loadAppModule("src/screens/tracker/TrackerPage.tsx", {
    stubs: { "@/state/NFVContext": { useNFV: () => ({ ui }) } },
  });
  let setLocale;
  const frames = [];
  function App() {
    [ui.locale, setLocale] = React.useState("vi");
    React.useLayoutEffect(() => {
      frames.push([
        document.querySelector("dl").getAttribute("aria-busy"),
        document.querySelector("li h3")?.textContent,
        document.querySelector('[role="dialog"]')?.textContent,
      ]);
    });
    return h(TrackerPage);
  }
  const prepare = (window) => {
    window.matchMedia = () => ({
      get matches() {
        return media;
      },
      addEventListener: (_type, listener) => listeners.add(listener),
      removeEventListener: (_type, listener) => listeners.delete(listener),
    });
    globalThis.fetch = (url, { signal }) =>
      new Promise((resolve) => requests.push({ url, signal, resolve }));
  };
  await mountUi(
    h(App),
    async ({ document, window, act }) => {
      const wait = () => act(() => new Promise((resolve) => setTimeout(resolve, 300)));
      const button = (label) =>
        [...document.querySelectorAll("button")].find(
          (item) => item.getAttribute("aria-label") === label,
        );
      const tools = {
        document,
        requests,
        frames,
        act,
        wait,
        button,
        reply: (index, farms, ok = true) =>
          act(async () => {
            requests[index].resolve({
              ok,
              status: ok ? 200 : 502,
              json: async () => ({ data: farms }),
            });
          }),
        locale: (next) => act(async () => setLocale(next)),
        dialogs: () => [...document.querySelectorAll('[role="dialog"]')],
        /** Presses a button; `focus: false` is Safari, which leaves the focus where it was. */
        click: async (item, { focus = true } = {}) => {
          if (focus) item.focus();
          else document.activeElement.blur();
          await act(async () => item.click());
          await wait();
        },
        key: async (key) => {
          await act(async () =>
            document.activeElement.dispatchEvent(
              new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
            ),
          );
          await wait();
        },
        fail: async (image) => {
          await act(async () => image.dispatchEvent(new window.Event("error")));
          await wait();
        },
        turn: async (value) => {
          media = value;
          await act(async () => listeners.forEach((listener) => listener({ matches: value })));
          await wait();
        },
        openButton: (name) => button(`Thông tin phát triển của ${name}`),
        thumbs: () =>
          [...document.querySelectorAll("button")].filter((item) =>
            item.getAttribute("aria-label")?.startsWith("Mở ảnh nông trại"),
          ),
        viewer: () =>
          [...document.querySelectorAll('[role="dialog"]')].find((dialog) =>
            dialog.querySelector('[aria-label="Đóng trình xem ảnh"]'),
          ),
      };
      await wait();
      await run(tools);
    },
    { prepare, url: `https://nfv.test/tracker/vi${search}` },
  );
}

test("the page loads, fails, retries past the cache and shows the farms", async (t) => {
  await page(t, async ({ document, requests, reply, button, click }) => {
    assert.equal(document.querySelector("dl").getAttribute("aria-busy"), "true");
    assert.ok(document.querySelector('[data-state="loadingGrid"]'));
    await reply(0, null, false);
    assert.match(document.querySelector('[role="alert"]').textContent, /Không thể tải hành trình/);
    await click(button("Thử lại"));
    await reply(1, [farm("A", { count: 45 }), farm("B", { photos: [] })]);
    assert.deepEqual(
      requests.map(({ url }) => url),
      ["/api/tracker-farms?locale=vi", "/api/tracker-farms?locale=vi&retry=1"],
    );
    assert.deepEqual(
      [...document.querySelectorAll("dd")].map((item) => item.textContent),
      ["2", "6", "57", "1"],
    );
    const bars = [...document.querySelectorAll('[role="progressbar"]')];
    assert.deepEqual(
      bars.map((bar) => bar.getAttribute("aria-valuenow")),
      ["100", "40"],
    );
    assert.match(document.body.textContent, /A đã đạt cột mốc cao nhất Dẫn dắt cộng đồng/);
    assert.match(document.body.textContent, /Thêm 8 lượt đăng ký gói 6 tháng sẽ đưa B/);
    // The shell gives the `main`.
    assert.equal(document.querySelector("main"), null);
    assert.equal(document.querySelectorAll("h1").length, 1);
    assert.deepEqual(
      [...document.querySelectorAll("h2, h3")].map((item) => item.tagName),
      ["H2", "H2", "H3", "H3"],
    );
  });
});

test("no farm is an empty state, with real zeros", async (t) => {
  await page(t, async ({ document, reply }) => {
    await reply(0, []);
    assert.ok(document.querySelector('[data-state="empty"]'));
    assert.deepEqual(
      [...document.querySelectorAll("dd")].map((item) => item.textContent),
      ["0", "0", "0", "0"],
    );
  });
});

test("another language never shows the old figures, farm or dialogs", async (t) => {
  await page(t, async (tools) => {
    const { requests, reply, frames, locale, click, openButton, thumbs, dialogs } = tools;
    await reply(0, [farm("A")]);
    await click(openButton("A"));
    await click(thumbs()[0]);
    assert.equal(dialogs().length, 2);
    frames.length = 0;
    await locale("en");
    await locale("vi");
    assert.deepEqual(frames, [
      ["true", undefined, undefined],
      ["true", undefined, undefined],
    ]);
    // The late English answer is not taken for the Vietnamese one.
    await reply(1, [farm("Late")]);
    assert.equal(tools.document.querySelector("li h3"), null);
    await reply(2, [farm("Back")]);
    assert.equal(tools.document.querySelector("li h3").textContent, "Back");
    assert.equal(dialogs().length, 0);
    assert.equal(requests.length, 3);
  });
});

for (const narrow of [false, true]) {
  const kind = narrow ? "sheet" : "dialog";

  test(`the ${kind} closes by its button, Escape and outside, and the focus goes back`, async (t) => {
    await page(
      t,
      async ({ document, act, wait, reply, click, key, button, openButton, dialogs }) => {
        await reply(0, [farm("A"), farm("B")]);
        const opener = openButton("B");
        for (const focus of [true, false]) {
          for (const close of [
            () => click(button("Đóng thông tin nông trại")),
            () => key("Escape"),
            async () => {
              await act(async () => document.querySelector(OVERLAY).click());
              await wait();
            },
          ]) {
            await click(opener, { focus });
            assert.equal(dialogs().length, 1);
            assert.match(
              dialogs()[0].textContent,
              /Thông tin nông trại.*B.*Ba Vì.*Rau theo mùa.*3 ảnh/s,
            );
            await close();
            assert.equal(dialogs().length, 0);
            assert.equal(document.activeElement, opener);
          }
        }
      },
      { narrow },
    );
  });

  test(`Escape closes the photo first, then the ${kind}`, async (t) => {
    await page(
      t,
      async ({ document, reply, click, key, openButton, thumbs, dialogs, viewer }) => {
        await reply(0, [farm("A")]);
        await click(openButton("A"));
        for (const focus of [true, false]) {
          const thumb = thumbs()[1];
          await click(thumb, { focus });
          assert.equal(viewer().querySelector("img").alt, "A-two");
          assert.equal(viewer().querySelector("img").src, "https://example.test/A/two/1400");
          assert.match(viewer().textContent, /A · 2 \/ 3/);
          await key("Escape");
          assert.equal(viewer(), undefined);
          assert.equal(dialogs().length, 1);
          assert.equal(document.activeElement, thumb);
        }
        await key("Escape");
        assert.equal(dialogs().length, 0);
        assert.equal(document.activeElement, openButton("A"));
      },
      { narrow },
    );
  });
}

test("a second Escape while the photo fades out does not close the farm", async (t) => {
  await page(
    t,
    async ({ document, act, wait, reply, click, openButton, thumbs, dialogs, viewer }) => {
      await reply(0, [farm("A")]);
      await click(openButton("A"));
      await click(thumbs()[0]);
      const { KeyboardEvent } = document.defaultView;
      for (let press = 0; press < 2; press++)
        await act(async () =>
          document.activeElement.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
          ),
        );
      await wait();
      assert.equal(viewer(), undefined);
      assert.equal(dialogs().length, 1);
    },
  );
});

test("a press beside the photo closes the viewer only, one on the photo does not", async (t) => {
  await page(t, async ({ reply, click, openButton, thumbs, dialogs, viewer }) => {
    await reply(0, [farm("A")]);
    await click(openButton("A"));
    const thumb = thumbs()[0];
    await click(thumb);
    await click(viewer().querySelector("img"));
    assert.ok(viewer());
    await click(viewer().querySelector("img").parentElement);
    assert.equal(viewer(), undefined);
    assert.equal(dialogs().length, 1);
  });
});

test("the photos wrap round by keys and buttons", async (t) => {
  await page(t, async ({ reply, click, key, button, openButton, viewer }) => {
    await reply(0, [farm("A")]);
    await click(openButton("A"));
    await click(button("Xem ảnh"));
    const shown = () => viewer().querySelector("img").alt;
    assert.equal(shown(), "A-one");
    await key("ArrowLeft");
    assert.equal(shown(), "A-three");
    await key("ArrowRight");
    assert.equal(shown(), "A-one");
    await click(button("Ảnh trước"));
    assert.equal(shown(), "A-three");
  });
});

test("an earlier photo that fails late keeps the one shown and corrects its number", async (t) => {
  await page(t, async ({ reply, click, fail, key, openButton, thumbs, viewer }) => {
    await reply(0, [farm("A")]);
    await click(openButton("A"));
    await click(thumbs()[1]);
    await fail(thumbs()[0].querySelector("img"));
    assert.equal(viewer().querySelector("img").alt, "A-two");
    assert.match(viewer().textContent, /A · 1 \/ 2/);
    await key("ArrowRight");
    assert.equal(viewer().querySelector("img").alt, "A-three");
  });
});

test("a photo that fails while shown closes the viewer only, and is tried again next time", async (t) => {
  await page(t, async (tools) => {
    const { document, reply, click, fail, key, openButton, thumbs, dialogs, viewer } = tools;
    await reply(0, [farm("A")]);
    await click(openButton("A"));
    await click(thumbs()[1]);
    await fail(viewer().querySelector("img"));
    assert.equal(viewer(), undefined);
    assert.equal(thumbs().length, 2);
    // Its button is gone: the focus stays in the dialog, so Escape and Tab still work there.
    assert.equal(document.activeElement, dialogs()[0]);
    await key("Escape");
    assert.equal(dialogs().length, 0);
    await click(openButton("A"));
    assert.equal(thumbs().length, 3);
  });
});

test("when every photo fails the milestone takes their place", async (t) => {
  await page(t, async ({ reply, click, fail, button, openButton, thumbs, dialogs }) => {
    await reply(0, [farm("A", { photos: ["one"] })]);
    await click(openButton("A"));
    await fail(thumbs()[0].querySelector("img"));
    assert.equal(button("Xem ảnh"), undefined);
    assert.equal(thumbs().length, 0);
    assert.match(dialogs()[0].textContent, /🌱/);
    assert.doesNotMatch(dialogs()[0].textContent, /Ảnh nông trại/);
  });
});

test("the keyboard reaches the text of a farm without photos, to scroll it", async (t) => {
  await page(t, async ({ document, reply, click, fail, key, openButton, thumbs, dialogs }) => {
    await reply(0, [farm("A", { photos: [] }), farm("B", { photos: ["one"] })]);
    const text = () => dialogs()[0].querySelector('[role="group"]');
    await click(openButton("A"));
    await key("Tab");
    assert.ok(text());
    assert.equal(document.activeElement, text());
    assert.equal(text().getAttribute("aria-label"), "A");
    await key("Escape");
    // The photos of a farm are stops of their own, until the last one fails.
    await click(openButton("B"));
    assert.equal(text(), null);
    await fail(thumbs()[0].querySelector("img"));
    assert.ok(text());
  });
});

test("turning the phone keeps the farm on screen, and the next one opens in the new shape", async (t) => {
  await page(
    t,
    async ({ reply, click, key, turn, openButton, dialogs }) => {
      await reply(0, [farm("A"), farm("B")]);
      await click(openButton("A"));
      const stacked = () => dialogs()[0].querySelector("[data-stacked]") !== null;
      assert.equal(stacked(), true);
      await turn(false);
      assert.equal(stacked(), true);
      assert.match(dialogs()[0].textContent, /Rau theo mùa/);
      await key("Escape");
      await click(openButton("B"));
      assert.equal(stacked(), false);
    },
    { narrow: true },
  );
});

test("a link opens its farm once, and closing it cleans the address", async (t) => {
  await page(
    t,
    async ({ document, reply, wait, key, locale, dialogs }) => {
      assert.equal(dialogs().length, 0);
      await reply(0, [farm("A"), farm("B")]);
      await wait();
      assert.match(dialogs()[0].textContent, /Thông tin nông trại.*B/s);
      await key("Escape");
      assert.equal(dialogs().length, 0);
      assert.equal(document.defaultView.location.search, "?from=store");
      await locale("en");
      await reply(1, [farm("A"), farm("B")]);
      await wait();
      assert.equal(dialogs().length, 0);
    },
    { search: "?from=store&farm=B" },
  );
});

test("a link to a farm the Tracker no longer lists just shows the page", async (t) => {
  await page(
    t,
    async ({ reply, wait, click, openButton, dialogs }) => {
      await reply(0, [farm("A")]);
      await wait();
      assert.equal(dialogs().length, 0);
      await click(openButton("A"));
      assert.equal(dialogs().length, 1);
    },
    { search: "?farm=gone" },
  );
});
