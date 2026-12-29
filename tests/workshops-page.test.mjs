import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { withApp } from "./helpers/app-shell.mjs";
import { parseHtml } from "./helpers/dom.mjs";
import { loadAppModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const h = React.createElement;
const requireFromRoot = createRequire(new URL("../package.json", import.meta.url));

const workshop = (slug, props) => ({
  id: `11111111-1111-4111-8111-${slug
    .split("")
    .reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7)
    .toString()
    .slice(-12)
    .padStart(12, "0")}`,
  slug,
  title: slug,
  summary: `Tóm tắt ${slug}`,
  start_at: "2026-11-12T10:00:00+07:00",
  end_at: "2026-11-12T11:00:00+07:00",
  event_timezone: "Asia/Ho_Chi_Minh",
  status: "upcoming",
  requested_locale: "vi",
  content_locale: "vi",
  default_locale: "vi",
  available_locales: ["vi"],
  is_fallback: false,
  registration_url: null,
  ...props,
});
const english = {
  content_locale: "en",
  default_locale: "en",
  available_locales: ["en"],
  is_fallback: true,
};

/** Mounts the list inside the real app shell, with the requests to answer. */
async function list(t, run) {
  const requests = [];
  const { fetch } = globalThis;
  t.after(() => (globalThis.fetch = fetch));
  const prepare = () => {
    globalThis.fetch = (url, { signal }) =>
      new Promise((resolve) => requests.push({ url, signal, resolve }));
  };
  await withApp(
    {
      ui: { page: "workshops" },
      real: ["@/screens/workshops/WorkshopsPage"],
      mount: { prepare, url: "https://nfv.test/workshops/vi" },
    },
    async ({ document, act, update }) => {
      await run({
        document,
        requests,
        act,
        locale: (locale) => update({ locale }),
        reply: (index, body, ok = true) =>
          act(async () =>
            requests[index].resolve({ ok, status: ok ? 200 : 502, json: async () => body }),
          ),
        sections: () => [...document.querySelectorAll("main section")],
        cards: () => [...document.querySelectorAll("main h3")].map((item) => item.textContent),
      });
    },
  );
}

test("the list loads, then shows both sections under one title in the shell's main", async (t) => {
  await list(t, async ({ document, requests, reply, sections, cards }) => {
    assert.ok(document.querySelector('[data-state="loading"]'));
    assert.equal(document.querySelector('[role="status"]').textContent, "Đang tải workshop…");
    assert.equal(requests[0].url, "/api/workshops?locale=vi");
    await reply(0, {
      upcoming: [workshop("dat-song"), workshop("u-phan", { status: "ongoing" })],
      past: [workshop("da-qua", { status: "completed" })],
    });
    assert.equal(document.querySelectorAll("main").length, 1);
    assert.ok(!document.querySelector(".nfv-legacy-type main, main.nfv-legacy-type"));
    assert.deepEqual(
      [...document.querySelectorAll("h1")].map((item) => item.textContent),
      ["Workshop"],
    );
    const [upcoming, past] = sections();
    assert.equal(upcoming.querySelector("h2").textContent, "Lịch workshop");
    assert.ok(upcoming.textContent.includes("2 buổi"));
    assert.equal(past.querySelector("h2").textContent, "Đã tổ chức");
    assert.ok(past.textContent.includes("1 buổi"));
    assert.deepEqual(cards(), ["dat-song", "u-phan", "da-qua"]);
    assert.deepEqual(
      ["Sắp diễn ra", "Đang diễn ra", "Đã diễn ra"].map(
        (label) => document.querySelector("main").textContent.split(label).length - 1,
      ),
      [1, 1, 1],
    );
    const button = upcoming.querySelector('a[aria-label="Xem chi tiết: dat-song"]');
    assert.equal(button.getAttribute("href"), "/workshops/dat-song/vi");
  });
});

test("an empty section says what will come, beside a full one or alone", async (t) => {
  const empties = (document) =>
    [...document.querySelectorAll('[data-state="emptyInline"]')].map((item) => item.textContent);
  const soon = "Chưa có workshop mới được công bố.Lịch mới sẽ được đăng ở đây.";
  const past = "Chưa có workshop đã tổ chức.Workshop sẽ hiện ở đây sau khi kết thúc.";
  await list(t, async ({ document, reply, cards }) => {
    await reply(0, { upcoming: [], past: [workshop("da-qua", { status: "completed" })] });
    assert.deepEqual(empties(document), [soon]);
    assert.deepEqual(cards(), ["da-qua"]);
  });
  await list(t, async ({ document, reply }) => {
    await reply(0, { upcoming: [], past: [] });
    assert.deepEqual(empties(document), [soon, past]);
  });
});

test("a failed or malformed list says so and is asked for again past the cache", async (t) => {
  await list(t, async ({ document, requests, reply, act, cards }) => {
    const retry = () => act(async () => document.querySelector('[aria-label="Thử lại"]').click());
    const alert = () => document.querySelector('[role="alert"]')?.textContent;
    await reply(0, null, false);
    assert.equal(alert(), "Chưa tải được danh sách workshopVui lòng thử lại.");
    await retry();
    assert.ok(document.querySelector('[data-state="loading"]'));
    await reply(1, { upcoming: [{ id: "broken" }], past: [] });
    assert.ok(alert());
    await retry();
    await reply(2, { upcoming: [workshop("dat-song")], past: [] });
    assert.deepEqual(cards(), ["dat-song"]);
    assert.deepEqual(
      requests.map(({ url }) => url),
      [
        "/api/workshops?locale=vi",
        "/api/workshops?locale=vi&retry=1",
        "/api/workshops?locale=vi&retry=2",
      ],
    );
  });
});

test("another language never shows the cards of the first one", async (t) => {
  await list(t, async ({ document, requests, reply, locale, cards }) => {
    await reply(0, { upcoming: [workshop("dat-song")], past: [] });
    await locale("en");
    assert.deepEqual(cards(), []);
    assert.ok(document.querySelector('[data-state="loading"]'));
    assert.equal(document.querySelector("h1").textContent, "Workshops");
    // Back before the English list came: the Vietnamese one stays until its new answer.
    await locale("vi");
    assert.ok(requests[1].signal.aborted);
    await reply(1, { upcoming: [workshop("late", { requested_locale: "en" })], past: [] });
    assert.deepEqual(cards(), ["dat-song"]);
    await reply(2, { upcoming: [workshop("moi")], past: [] });
    assert.deepEqual(cards(), ["moi"]);
  });
});

const { workshopCard } = loadAppModule("src/screens/workshops/workshop-view.ts");

test("the card names the month and keeps the day of the event's own time zone", () => {
  const start = { start_at: "2026-11-30T20:00:00Z", end_at: "2026-12-02T20:00:00Z" };
  const hanoi = workshop("x", start);
  assert.deepEqual(
    { ...workshopCard(hanoi, "vi").date },
    {
      dateTime: start.start_at,
      day: "01",
      month: "Th 12",
      label: "01/12/2026 · 03:00 – 03/12/2026 · 03:00",
    },
  );
  assert.equal(workshopCard(hanoi, "en").date.month, "Dec");
  const { day, month } = workshopCard({ ...hanoi, event_timezone: "America/New_York" }, "en").date;
  assert.deepEqual([day, month], ["30", "Nov"]);
});

test("the card marks a workshop that only exists in the other language", () => {
  const own = workshopCard(workshop("x"), "vi");
  assert.equal(own.lang, undefined);
  assert.equal(own.note, undefined);
  const other = workshopCard(workshop("x", english), "vi");
  assert.equal(other.lang, "en");
  assert.equal(other.note, "Nội dung này hiện chỉ có bằng tiếng Anh.");
});

const BODY = {
  type: "doc",
  content: [
    { type: "blockquote", content: [{ type: "text", text: "Trích dẫn" }] },
    { type: "image", attrs: { src: "/media/soil.webp", alt: "Đất" } },
  ],
};
const { WorkshopDetail } = loadAppModule("src/screens/workshops/WorkshopDetail.tsx");
const detail = (props, locale = "vi") =>
  parseHtml(
    renderUi(h(WorkshopDetail, { workshop: workshop("x", { body: BODY, ...props }), locale })),
  );
const REGISTER = "https://example.com/register";

test("the detail page shows the workshop, its facts and its quotes and pictures", () => {
  const page = detail({ title: "Đất sống", summary: "Quan sát đất" });
  assert.ok(!page.querySelector("main"));
  assert.equal(page.querySelector("h1").textContent, "Đất sống");
  assert.equal(page.querySelector("h1 + p").textContent, "Quan sát đất");
  const back = page.querySelector("a");
  assert.equal(back.getAttribute("href"), "/workshops/vi");
  assert.equal(back.textContent, "Quay lại");
  const facts = page.querySelector("aside");
  assert.equal(facts.getAttribute("aria-label"), "Thông tin workshop");
  assert.deepEqual(
    [...facts.querySelectorAll("dd")].map((item) => item.textContent),
    ["Sắp diễn ra", "12/11/2026 · 10:00–11:00"],
  );
  assert.equal(facts.querySelector("time").getAttribute("datetime"), "2026-11-12T10:00:00+07:00");
  assert.ok(page.querySelector("article blockquote"));
  assert.equal(page.querySelector("article img").getAttribute("src"), "/media/soil.webp");
});

test("registration is offered only for an upcoming workshop that has a page for it", () => {
  const link = (props, locale) => detail(props, locale).querySelector("aside a");
  const open = link({ registration_url: REGISTER });
  assert.equal(open.getAttribute("href"), REGISTER);
  assert.equal(open.getAttribute("aria-label"), "Đăng ký workshop (mở trong tab mới)");
  assert.equal(
    link({ registration_url: REGISTER, requested_locale: "en" }, "en").getAttribute("aria-label"),
    "Register for workshop (opens in a new tab)",
  );
  assert.ok(!link());
  for (const status of ["ongoing", "completed"])
    assert.ok(!link({ registration_url: REGISTER, status }), status);
});

test("a workshop in the other language says so and links to its own page", () => {
  assert.ok(!detail().querySelector("[lang]"));
  const page = detail(english);
  assert.ok(page.textContent.includes("Nội dung này hiện chỉ có bằng tiếng Anh."));
  const link = [...page.querySelectorAll("a")].find((item) => item.textContent === "Đọc bản gốc");
  assert.equal(link.getAttribute("href"), "/workshops/x/en");
  assert.equal(page.querySelector("h1").getAttribute("lang"), "en");
  assert.equal(page.querySelector("article").getAttribute("lang"), "en");
});

const { workshopJsonLd } = loadAppModule("src/lib/workshop-json-ld.ts");

test("the structured data cannot close its script and only uses a status schema.org has", () => {
  const text = workshopJsonLd(workshop("x", { title: "</script><b>" }));
  assert.ok(!text.includes("<"));
  assert.equal(JSON.parse(text).name, "</script><b>");
  for (const status of ["upcoming", "ongoing", "completed"]) {
    const data = JSON.parse(workshopJsonLd(workshop("x", { status, registration_url: REGISTER })));
    assert.equal(data.eventStatus, "https://schema.org/EventScheduled");
    assert.equal(data.offers?.url, status === "upcoming" ? REGISTER : undefined, status);
    assert.equal(data.startDate, "2026-11-12T10:00:00+07:00");
  }
});

/** The detail route over the real reader; `answer` stands in for the content API. */
function route(answer) {
  const calls = [];
  const stubs = {
    "server-only": {},
    // React's own `cache` works only while a server renders a request.
    react: {
      ...React,
      cache: (read) => {
        const results = new Map();
        return (...args) => {
          const key = JSON.stringify(args);
          if (!results.has(key)) results.set(key, read(...args));
          return results.get(key);
        };
      },
    },
    "next/navigation": {
      notFound: () => {
        throw new Error("notFound");
      },
    },
    "../../../NFVApp": { NFVApp: ({ children }) => children },
    "@/lib/public-metadata": { workshopPageMetadata: ({ title }, locale) => ({ title, locale }) },
  };
  const page = loadAppModule("app/workshops/[segment]/[locale]/page.tsx", { stubs });
  const props = (search = {}, locale = "vi") => ({
    params: Promise.resolve({ segment: "x", locale }),
    searchParams: Promise.resolve(search),
  });
  const run = async (action) => {
    const { fetch } = globalThis;
    const origin = process.env.CONTENT_API_ORIGIN;
    process.env.CONTENT_API_ORIGIN = "https://api.test";
    globalThis.fetch = async (url, init) => {
      calls.push({ url, init });
      return answer();
    };
    try {
      return await action();
    } finally {
      globalThis.fetch = fetch;
      if (origin === undefined) delete process.env.CONTENT_API_ORIGIN;
      else process.env.CONTENT_API_ORIGIN = origin;
    }
  };
  return {
    calls,
    metadata: (...args) => run(() => page.generateMetadata(props(...args))),
    page: (...args) => run(() => page.default(props(...args))),
  };
}
const answer = (status, data) => () => ({
  ok: status === 200,
  status,
  json: async () => ({ data }),
});
const detailed = workshop("x", { body: BODY });

test("the detail route reads the workshop once, in the shell's own main", async () => {
  const { calls, metadata, page } = route(answer(200, detailed));
  assert.deepEqual({ ...(await metadata()) }, { title: "x", locale: "vi" });
  const app = await page();
  assert.equal(calls.length, 1);
  assert.equal(app.props.childScreen, "workshops");
  assert.equal(app.props.initialPage, "workshops");
  const script = parseHtml(renderUi(app)).querySelector('script[type="application/ld+json"]');
  assert.equal(JSON.parse(script.textContent)["@type"], "Event");
});

test("the detail route tells a missing workshop from a failed one", async () => {
  const missing = route(answer(404));
  assert.deepEqual({ ...(await missing.metadata()) }, {});
  await assert.rejects(missing.page(), /notFound/);
  await assert.rejects(route(answer(200, detailed)).page({}, "fr"), /notFound/);
  // Metadata that throws would hide the page's error screen.
  const failed = route(answer(503));
  assert.deepEqual({ ...(await failed.metadata()) }, {});
  await assert.rejects(failed.page(), /503/);
});

test("a retry of the detail page passes the cache; any other query does not", async () => {
  for (const [search, fresh] of [
    [{}, false],
    [{ retry: "1" }, true],
    [{ retry: "x" }, false],
    [{ retry: ["1", "2"] }, false],
    [{ fbclid: "abc" }, false],
  ]) {
    const { calls, page } = route(answer(200, detailed));
    await page(search);
    assert.equal(calls[0].init.cache === "no-store", fresh, JSON.stringify(search));
  }
});

test("the detail error page explains, retries and leads back to the list", async () => {
  for (const [locale, title, retry, back] of [
    ["vi", "Chưa tải được workshop này", "Thử lại", "Quay lại"],
    ["en", "Unable to load this workshop", "Try again", "Back"],
  ]) {
    const replaced = [];
    const { default: WorkshopError } = loadAppModule("app/workshops/[segment]/[locale]/error.tsx", {
      stubs: {
        "next/navigation": {
          usePathname: () => `/workshops/x/${locale}`,
          useSearchParams: () => new URLSearchParams("retry=1"),
          useRouter: () => ({ replace: (href) => replaced.push(href) }),
        },
      },
    });
    await mountUi(h(WorkshopError, { reset() {} }), async ({ document, act }) => {
      // It replaces the app shell too, so it brings the only main.
      assert.equal(document.querySelectorAll("main").length, 1);
      assert.ok(document.querySelector('[role="alert"]').textContent.startsWith(title));
      const link = document.querySelector("main a");
      assert.equal(link.textContent, back);
      assert.equal(link.getAttribute("href"), `/workshops/${locale}`);
      await act(async () => document.querySelector(`[aria-label="${retry}"]`).click());
      assert.deepEqual(replaced, [`/workshops/x/${locale}?retry=2`]);
    });
  }
});

// Next clears an error by itself only when the path changes, and a retry changes the query alone.
test("a retry that succeeds replaces the error page of a workshop and of a product", async () => {
  const { ErrorBoundary } = requireFromRoot("next/dist/client/components/error-boundary.js");
  for (const [path, file] of [
    ["/workshops/x/vi", "app/workshops/[segment]/[locale]/error.tsx"],
    ["/store/x/vi", "app/store/[segment]/[locale]/error.tsx"],
  ]) {
    let search;
    let navigate;
    const { default: errorComponent } = loadAppModule(file, {
      stubs: {
        "next/navigation": {
          usePathname: () => path,
          useSearchParams: () => new URLSearchParams(search),
          useRouter: () => ({ replace: (href) => navigate(href.split("?")[1]) }),
        },
      },
    });
    function Page() {
      if (search !== "retry=2") throw new Error("The content API is down");
      return h("p", { id: "page" });
    }
    function Route() {
      [search, navigate] = React.useState("");
      return h(ErrorBoundary, { errorComponent }, h(Page));
    }
    const { error } = console;
    console.error = () => {};
    try {
      await mountUi(h(Route), async ({ document, act }) => {
        const retry = () => act(async () => document.querySelector("main button").click());
        await retry();
        assert.ok(document.querySelector('[role="alert"]'), "the first retry fails again");
        assert.equal(search, "retry=1");
        await retry();
        assert.ok(document.querySelector("#page"), path);
        assert.ok(!document.querySelector('[role="alert"]'));
      });
    } finally {
      console.error = error;
    }
  }
});

test("no floating stories control covers the Workshop pages", async () => {
  const stubs = { "@/screens/workshops/WorkshopsPage": { WorkshopsPage: () => null } };
  await withApp({ ui: { page: "home" }, stubs }, async ({ document, update }) => {
    assert.ok(document.querySelector("#stories"));
    await update({ page: "workshops" });
    assert.ok(!document.querySelector("#stories"));
  });
});
