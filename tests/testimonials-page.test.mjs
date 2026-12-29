import assert from "node:assert/strict";
import test from "node:test";
import { withApp } from "./helpers/app-shell.mjs";
import { click as pressLink } from "./helpers/dom.mjs";
import { loadAppModule, mountUi, React } from "./helpers/load-ui-module.mjs";

const h = React.createElement;

const story = (name, rest) => ({
  id: name,
  type: "farmer",
  display_name: name,
  role: "Trồng rau",
  location: "Ba Vì",
  quote: `Lời của ${name}`,
  image: {
    url: `https://example.test/${name}`,
    width: 960,
    height: 600,
    variants: [960, 480].map((width) => ({ width, url: `https://example.test/${name}/${width}` })),
  },
  ...rest,
});

/** Mounts the page or the widget. `run` gets the requests, to answer, and the navigations. */
async function mount(t, name, run, { narrow = false } = {}) {
  const requests = [];
  const navigations = [];
  const { fetch } = globalThis;
  let inView = null;
  t.after(() => {
    globalThis.fetch = fetch;
    delete globalThis.IntersectionObserver;
  });
  let setLocale;
  const ui = { locale: "vi" };
  const navigate = (page) => navigations.push(page);
  const { [name]: Part } = loadAppModule(`src/screens/testimonials/${name}.tsx`, {
    stubs: { "@/state/NFVContext": { useNFV: () => ({ ui, navigate }) } },
  });
  // Without the key the app gives them: the hooks themselves must keep the languages apart.
  function App() {
    [ui.locale, setLocale] = React.useState("vi");
    return h(Part);
  }
  const prepare = (window) => {
    window.matchMedia = () => ({
      matches: narrow,
      addEventListener() {},
      removeEventListener() {},
    });
    globalThis.fetch = (url, { signal }) =>
      new Promise((resolve, reject) => requests.push({ url, signal, resolve, reject }));
    globalThis.IntersectionObserver = class {
      constructor(callback) {
        this.callback = callback;
      }
      observe() {
        inView = this.callback;
      }
      disconnect() {
        if (inView === this.callback) inView = null;
      }
    };
  };
  await mountUi(
    h(App),
    async ({ document, window, act }) => {
      const wait = () => act(() => new Promise((resolve) => setTimeout(resolve, 300)));
      const button = (label) =>
        [...document.querySelectorAll("button")].find(
          (item) => (item.getAttribute("aria-label") ?? item.textContent) === label,
        );
      const answer = (index, body, ok = true) =>
        act(async () =>
          requests[index].resolve({ ok, status: ok ? 200 : 502, json: async () => body }),
        );
      await run({
        document,
        window,
        act,
        wait,
        requests,
        navigations,
        button,
        answer,
        /** Answers with a page of the list; `total` stories are said to exist. */
        reply: (index, names, { page = 1, total = names.length } = {}) =>
          answer(index, {
            data: names.map((name) => story(name)),
            meta: { page, page_size: 12, total },
          }),
        fail: (index) => answer(index, null, false),
        locale: (next) => act(async () => setLocale(next)),
        /** Scrolls the end of the list into view; false when nothing waits for it. */
        reach: async () => {
          if (!inView) return false;
          await act(async () => inView([{ isIntersecting: true }]));
          return true;
        },
        names: () => [...document.querySelectorAll("li h3")].map((item) => item.textContent),
        dialogs: () => [...document.querySelectorAll('[role="dialog"]')],
        /** Presses a button; `focus: false` is Safari, which leaves the focus where it was. */
        click: async (item, { focus = true } = {}) => {
          if (focus) item.focus();
          else document.activeElement.blur();
          await act(async () => item.click());
          await wait();
        },
        escape: async () => {
          await act(async () =>
            document.activeElement.dispatchEvent(
              new window.KeyboardEvent("keydown", {
                key: "Escape",
                bubbles: true,
                cancelable: true,
              }),
            ),
          );
          await wait();
        },
      });
    },
    { prepare, url: "https://nfv.test/testimonials/vi" },
  );
}
const page = (t, run, options) => mount(t, "TestimonialsPage", run, options);
const widget = (t, run, options) => mount(t, "StoriesWidget", run, options);
const read = (name) => `Đọc câu chuyện của ${name}`;
const LIST = "/api/testimonials?locale=vi";

test("the page loads, fails, retries past the cache and shows the stories", async (t) => {
  await page(t, async (tools) => {
    const { document, requests, reply, fail, button, click, names, navigations, act } = tools;
    assert.ok(document.querySelector('[data-state="loadingGrid"]'));
    await fail(0);
    assert.match(document.querySelector('[role="alert"]').textContent, /Chưa tải được câu chuyện/);
    await click(button("Thử lại"));
    assert.ok(document.querySelector('[data-state="loadingGrid"]'));
    await reply(1, ["Lan", "Bình"]);
    assert.deepEqual(names(), ["Lan", "Bình"]);
    assert.deepEqual(
      requests.map(({ url }) => url),
      [`${LIST}&type=all&page=1&page_size=12`, `${LIST}&type=all&page=1&page_size=12&retry=1`],
    );
    // The shell gives the `main`.
    assert.equal(document.querySelector("main"), null);
    assert.equal(document.querySelectorAll("h1").length, 1);
    assert.deepEqual(
      [...document.querySelectorAll("h2, h3")].map((item) => item.tagName),
      ["H2", "H3", "H3"],
    );
    const image = document.querySelector("li img");
    assert.equal(image.getAttribute("src"), "https://example.test/Lan/480");
    assert.equal(
      image.getAttribute("srcset"),
      "https://example.test/Lan/480 480w, https://example.test/Lan/960 960w",
    );
    const home = document.querySelector('a[href="/vi"]');
    assert.equal(home.textContent, "Trang chủ");
    let prevented;
    await act(async () => (prevented = pressLink(tools.window, home)));
    assert.equal(prevented, true);
    assert.deepEqual(navigations, ["home"]);
  });
});

test("a lost connection and an answer that is no list are errors, not a blank page", async (t) => {
  await page(t, async ({ document, act, requests, answer, button, click }) => {
    await act(async () => requests[0].reject(new Error("offline")));
    assert.ok(document.querySelector('[role="alert"]'));
    await click(button("Thử lại"));
    await answer(1, {});
    assert.ok(document.querySelector('[role="alert"]'));
  });
});

test("the first story of each filter is the large one, and the count is that of the filter", async (t) => {
  await page(t, async ({ document, reply, fail, reach, button, click }) => {
    const layouts = () => [...document.querySelectorAll("li")].map((item) => item.dataset.layout);
    const count = () => document.querySelector("[aria-live]").textContent;
    assert.equal(count(), "");
    await reply(0, ["A", "B", "C"], { total: 30 });
    assert.deepEqual(layouts(), ["feature", "card", "card"]);
    assert.equal(count(), "30 câu chuyện");
    // More stories, or a page that fails, change neither.
    await reach();
    assert.equal(count(), "30 câu chuyện");
    await fail(1);
    assert.equal(count(), "30 câu chuyện");
    await click(button("Thử lại"));
    await reply(2, ["D"], { page: 2, total: 30 });
    assert.deepEqual(layouts(), ["feature", "card", "card", "card"]);
    await click(button("Nông dân"));
    assert.equal(count(), "");
    await reply(3, ["C"]);
    assert.deepEqual(layouts(), ["feature"]);
    assert.equal(count(), "1 câu chuyện");
  });
});

test("the count follows the language, and says when a filter has no story", async (t) => {
  await page(t, async ({ document, reply, button, click, locale }) => {
    const count = () => document.querySelector("[aria-live]").textContent;
    await locale("en");
    await reply(1, ["Lan"]);
    assert.equal(count(), "1 story");
    await click(button("Farmers"));
    await reply(2, ["Lan", "Bình"]);
    assert.equal(count(), "2 stories");
    await click(button("Customers"));
    await reply(3, []);
    assert.equal(count(), "0 stories");
  });
});

test("no story is an empty state, with the filters still there", async (t) => {
  await page(t, async ({ document, reply, button }) => {
    await reply(0, []);
    assert.match(document.querySelector('[data-state="empty"]').textContent, /Không tìm thấy/);
    assert.ok(button("Nông dân"));
  });
});

test("another filter cancels the older request and never shows its stories", async (t) => {
  await page(t, async (tools) => {
    const { document, requests, reply, reach, button, click, names } = tools;
    await reply(0, ["Lan"], { total: 30 });
    await reach();
    await click(button("Khách hàng"));
    assert.deepEqual(names(), []);
    assert.equal(requests[1].signal.aborted, true);
    assert.equal(button("Khách hàng").getAttribute("aria-pressed"), "true");
    // The filter just pressed keeps the focus while its stories load.
    assert.equal(document.activeElement, button("Khách hàng"));
    await click(button("Nông dân"));
    assert.equal(requests[2].signal.aborted, true);
    await reply(1, ["Cũ"], { page: 2, total: 30 });
    await reply(2, ["Khách"]);
    assert.deepEqual(names(), []);
    assert.equal(requests[3].url, `${LIST}&type=farmer&page=1&page_size=12`);
  });
});

test("a filter chosen again shows what it had, and reads only what is missing", async (t) => {
  await page(t, async (tools) => {
    const { requests, reply, fail, reach, button, click, names } = tools;
    const urls = (from) => requests.slice(from).map(({ url }) => url.split("&type=")[1]);
    await reply(0, ["A"], { total: 13 });
    await click(button("Nông dân"));
    await reply(1, ["F"]);
    await click(button("Tất cả"));
    assert.deepEqual(names(), ["A"]);
    assert.equal(requests.length, 2);
    // Left while its second page was on the way: that page is read again.
    await reach();
    await click(button("Nông dân"));
    assert.deepEqual(names(), ["F"]);
    await click(button("Tất cả"));
    assert.deepEqual(names(), ["A"]);
    assert.deepEqual(urls(2), ["all&page=2&page_size=12", "all&page=2&page_size=12"]);
    await reply(3, ["B"], { page: 2, total: 13 });
    assert.deepEqual(names(), ["A", "B"]);
    // A failure from the last time is not shown again: the filter tries once more.
    await click(button("Khách hàng"));
    await fail(4);
    await click(button("Tất cả"));
    await click(button("Khách hàng"));
    assert.deepEqual(urls(4), [
      "customer&page=1&page_size=12",
      "customer&page=1&page_size=12&retry=1",
    ]);
  });
});

test("the list loads on while scrolling, without repeats, and keeps what it has on a failure", async (t) => {
  await page(t, async (tools) => {
    const { document, requests, reply, fail, reach, button, click, names } = tools;
    await reply(0, ["A", "B"], { total: 30 });
    assert.equal(await reach(), true);
    assert.match(document.body.textContent, /Đang tải thêm…/);
    assert.equal(await reach(), false, "one request at a time");
    await fail(1);
    assert.match(document.body.textContent, /Không tải được thêm câu chuyện\./);
    assert.deepEqual(names(), ["A", "B"]);
    assert.equal(await reach(), false, "a failure waits for the reader");
    await click(button("Thử lại"));
    // A story published meanwhile pushed B onto the second page.
    await reply(2, ["B", "C"], { page: 2, total: 30 });
    assert.deepEqual(names(), ["A", "B", "C"]);
    await reach();
    await reply(3, ["D"], { page: 3, total: 30 });
    assert.deepEqual(names(), ["A", "B", "C", "D"]);
    assert.equal(await reach(), false, "the end");
    assert.deepEqual(
      requests.slice(1).map(({ url }) => url.split("type=all")[1]),
      ["&page=2&page_size=12", "&page=2&page_size=12&retry=1", "&page=3&page_size=12"],
    );
  });
});

test("another language never shows an old story, nor a late one", async (t) => {
  await page(t, async ({ document, requests, reply, locale, names }) => {
    await reply(0, ["Lan"]);
    await locale("en");
    assert.deepEqual(names(), []);
    assert.equal(document.querySelector("h1").textContent, "Stories from farms and tables");
    await locale("vi");
    assert.equal(requests[1].signal.aborted, true);
    await reply(1, ["Late"]);
    assert.deepEqual(names(), ["Lan"]);
    assert.equal(requests.length, 2);
  });
});

for (const narrow of [false, true]) {
  const kind = narrow ? "sheet" : "dialog";

  test(`the story opens in a ${kind} at once, loads, fails, retries and gives the focus back`, async (t) => {
    await page(
      t,
      async (tools) => {
        const { document, requests, reply, fail, answer, button, click, escape, dialogs } = tools;
        await reply(0, ["Lan", "Bình"]);
        const opener = button(read("Bình"));
        await click(opener);
        const dialog = dialogs()[0];
        assert.match(
          dialog.textContent,
          /Câu chuyện cộng đồng.*Bình.*Trồng rau · Ba Vì.*Lời của Bình/s,
        );
        assert.ok(dialog.querySelector('[data-state="loadingInline"]'));
        assert.equal(dialog.querySelector("[data-stacked]") !== null, narrow);
        assert.equal(dialog.querySelector("img").alt, "Ảnh của Bình");
        await fail(1);
        assert.match(dialog.textContent, /Lời của Bình.*Chưa tải được câu chuyện đầy đủ/s);
        await click(button("Thử lại"));
        // The pressed button is gone; the focus is still in the dialog.
        assert.equal(document.activeElement, dialogs()[0]);
        await answer(2, { data: story("Bình", { full_story: "Dòng một\nDòng hai" }) });
        assert.match(dialogs()[0].textContent, /Dòng một\nDòng hai/);
        assert.deepEqual(
          requests.slice(1).map(({ url }) => url),
          [
            "/api/testimonials/B%C3%ACnh?locale=vi",
            "/api/testimonials/B%C3%ACnh?locale=vi&retry=1",
          ],
        );
        await escape();
        assert.deepEqual(dialogs(), []);
        assert.equal(document.activeElement, opener);
        // Safari gives no focus to a pressed button, so nothing remembers it but the page.
        await click(opener, { focus: false });
        await click(button("Đóng chi tiết câu chuyện"));
        assert.equal(document.activeElement, opener);
      },
      { narrow },
    );
  });
}

test("an answer without a story is an error, not an endless wait", async (t) => {
  await page(t, async ({ reply, answer, button, click, dialogs }) => {
    await reply(0, ["Lan"]);
    await click(button(read("Lan")));
    await answer(1, {});
    assert.match(dialogs()[0].textContent, /Chưa tải được câu chuyện đầy đủ/);
  });
});

test("a story opened again is there at once, without another request", async (t) => {
  await page(t, async ({ requests, reply, answer, button, click, escape, dialogs }) => {
    await reply(0, ["Lan", "Bình"]);
    await click(button(read("Lan")));
    await answer(1, { data: story("Lan", { full_story: "Của Lan" }) });
    await escape();
    await click(button(read("Bình")));
    await answer(2, { data: story("Bình", { full_story: "Của Bình" }) });
    await escape();
    await click(button(read("Lan")));
    assert.match(dialogs()[0].textContent, /Của Lan/);
    assert.equal(requests.length, 3);
  });
});

test("closing a story cancels its request, and the next one never shows the last text", async (t) => {
  await page(t, async ({ requests, reply, answer, button, click, escape, dialogs }) => {
    await reply(0, ["Lan", "Bình"]);
    await click(button(read("Lan")));
    await escape();
    assert.equal(requests[1].signal.aborted, true);
    await click(button(read("Bình")));
    await answer(1, { data: story("Lan", { full_story: "Của Lan" }) });
    assert.doesNotMatch(dialogs()[0].textContent, /Của Lan/);
    await answer(2, { data: story("Bình", { full_story: "Của Bình" }) });
    assert.match(dialogs()[0].textContent, /Của Bình/);
  });
});

test("the drawer reads its stories when first opened and keeps them", async (t) => {
  await widget(t, async (tools) => {
    const { document, window, act, requests, answer, button, click, escape, dialogs, names } =
      tools;
    assert.equal(requests.length, 0);
    const launcher = button("Lời chứng");
    assert.equal(launcher.getAttribute("aria-expanded"), "false");
    await click(launcher);
    assert.equal(launcher.getAttribute("aria-expanded"), "true");
    assert.match(dialogs()[0].textContent, /Những câu chuyện.*Các câu chuyện nổi bật/s);
    assert.ok(dialogs()[0].querySelector('[data-state="loading"]'));
    await answer(0, { data: ["Lan", "Bình", "Cúc"].map((name) => story(name)) });
    assert.deepEqual(names(), ["Lan", "Bình", "Cúc"]);
    assert.deepEqual(
      [...document.querySelectorAll("li")].map((item) => item.dataset.layout),
      ["card", "row", "row"],
    );
    assert.deepEqual(
      [...document.querySelectorAll("li img")].map((image) => image.getAttribute("sizes")),
      ["420px", "72px", "72px"],
    );
    await escape();
    assert.deepEqual(dialogs(), []);
    assert.equal(document.activeElement, launcher);
    await click(launcher, { focus: false });
    assert.deepEqual(names(), ["Lan", "Bình", "Cúc"]);
    assert.deepEqual(
      requests.map(({ url }) => url),
      ["/api/testimonials/featured?locale=vi"],
    );
    const all = document.querySelector('a[href="/testimonials/vi"]');
    let prevented;
    await act(async () => (prevented = pressLink(window, all, { ctrlKey: true })));
    assert.equal(prevented, false, "a new tab is the browser's");
    assert.deepEqual(tools.navigations, []);
    await act(async () => (prevented = pressLink(window, all)));
    assert.equal(prevented, true);
    assert.deepEqual(tools.navigations, ["testimonials"]);
    await tools.wait();
    assert.deepEqual(dialogs(), []);
    assert.equal(document.activeElement, launcher);
  });
});

test("the drawer says when it has no story or could not read them", async (t) => {
  await widget(t, async ({ document, requests, answer, fail, button, click, dialogs }) => {
    await click(button("Lời chứng"));
    await fail(0);
    assert.match(document.querySelector('[role="alert"]').textContent, /Chưa tải được câu chuyện/);
    assert.ok(document.querySelector('a[href="/testimonials/vi"]'));
    await click(button("Thử lại"));
    assert.equal(document.activeElement, dialogs()[0]);
    assert.equal(requests[1].url, "/api/testimonials/featured?locale=vi&retry=1");
    await answer(1, { data: [] });
    assert.ok(document.querySelector('[data-state="empty"]'));
  });
});

test("the drawer tries again when it is opened after a failure", async (t) => {
  await widget(t, async ({ document, requests, fail, button, click, escape }) => {
    await click(button("Lời chứng"));
    await fail(0);
    await escape();
    await click(button("Lời chứng"));
    assert.ok(document.querySelector('[data-state="loading"]'));
    assert.equal(requests[1].url, "/api/testimonials/featured?locale=vi&retry=1");
  });
});

for (const narrow of [false, true])
  test(`Escape closes the story, then the drawer, one at a time (${narrow ? "sheet" : "dialog"})`, async (t) => {
    await widget(
      t,
      async (tools) => {
        const { document, window, act, wait, answer, button, click, escape, dialogs } = tools;
        const launcher = button("Lời chứng");
        await click(launcher);
        await answer(0, { data: ["Lan", "Bình"].map((name) => story(name)) });
        for (const focus of [true, false]) {
          const opener = button(read("Bình"));
          await click(opener, { focus });
          assert.equal(dialogs().length, 2);
          // Twice at once: the second must not reach the drawer while the story fades out.
          for (let press = 0; press < 2; press++)
            await act(async () =>
              document.activeElement.dispatchEvent(
                new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
              ),
            );
          await wait();
          assert.equal(dialogs().length, 1);
          assert.equal(document.activeElement, opener);
        }
        assert.ok(document.body.hasAttribute("data-scroll-locked"));
        await escape();
        assert.deepEqual(dialogs(), []);
        assert.equal(document.activeElement, launcher);
        assert.equal(document.body.hasAttribute("data-scroll-locked"), false);
      },
      { narrow },
    );
  });

const ALL_PAGES = [
  "home",
  "about",
  "workshops",
  "plants",
  "animals",
  "tracker",
  "testimonials",
  "store",
  "csa",
  "checkout",
  "account",
];

test("the two floating buttons stand beside the shell, each on its own pages", async () => {
  const Screen = () => h("p", null, "Màn");
  const screens = {
    "@/screens/home/HomePage": { HomePage: Screen },
    "@/screens/about/AboutPage": { AboutPage: Screen },
    "@/screens/workshops/WorkshopsPage": { WorkshopsPage: Screen },
    "@/screens/plants/PlantsPage": { PlantsPage: Screen },
    "@/screens/animals/AnimalsPage": { AnimalsPage: Screen },
    "@/screens/tracker/TrackerPage": { TrackerPage: Screen },
    "@/screens/testimonials/TestimonialsPage": { TestimonialsPage: Screen },
    "@/screens/Store": { Store: Screen },
    "@/screens/CSAProgram": { CSAProgram: Screen },
    "@/screens/Checkout": { Checkout: Screen },
    "@/screens/Account": { Account: Screen },
  };
  const real = ["@/screens/testimonials/StoriesWidget", "@/shell/ReferralButton"];
  const shown = async (options, run) => {
    await withApp({ stubs: screens, real, ...options }, async (env) => {
      const app = env.document.querySelector(".nfv-app");
      const own = (selector) =>
        [...env.document.querySelectorAll(selector)].filter((node) => node.parentElement === app);
      await run({ ...env, own });
    });
  };
  for (const status of ["authenticated", "guest"])
    await shown({ status }, async ({ document, update, own }) => {
      for (const page of ALL_PAGES) {
        await update({ page });
        const stories = ["home", "about", "plants", "animals", "tracker"].includes(page);
        const referral = status === "authenticated" && !["checkout", "account"].includes(page);
        assert.equal(own('button[aria-haspopup="dialog"]').length, stories ? 1 : 0, page);
        const [link, ...others] = own('a[href="/account/vi?tab=referrals"]');
        assert.equal(Boolean(link), referral, `${status} ${page}`);
        assert.deepEqual(others, []);
        // The CSA page has a floating button of its own below.
        if (link) assert.equal(link.hasAttribute("data-raised"), page === "csa", page);
      }
      for (const node of document.querySelectorAll(".nfv-app > *"))
        assert.equal(node.classList.contains("nfv-legacy-type"), false);
    });
  // A page of a route, such as one product, has no stories.
  await shown({ props: { children: h("p") } }, async ({ own }) =>
    assert.equal(own('button[aria-haspopup="dialog"]').length, 0),
  );
});
