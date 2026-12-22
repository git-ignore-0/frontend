import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement as h, useLayoutEffect } from "react";
import { dialogs, load, model, parts, screen, trackerText, ui } from "./helpers/public-screens.mjs";

const trackerApi = load("screens/tracker/tracker-api.ts", {
  "@/lib/public-request": load("lib/public-request.ts"),
});
const csaModel = load("screens/csa/csa-packages-model.ts");
const packages = (name) => ({ data: [{ id: name, name, items: [], price_options: [] }] });
const farms = (name) => ({
  data: [
    {
      id: "same",
      name,
      location: "",
      sort_order: 1,
      signup_count: 3,
      image: { id: "one", url: "https://example.test/one", alt: name, width: 100, height: 100 },
    },
  ],
});

function setup(t, strict = false) {
  const requests = [];
  // Allow even aborted requests to settle to exercise the late-response guard.
  const fetch = (url, { signal, cache }) =>
    new Promise((resolve) => {
      requests.push({
        url,
        signal,
        cache,
        reply(body, ok = true) {
          return act(async () => resolve({ ok, status: ok ? 200 : 502, json: async () => body }));
        },
      });
    });
  const csa = load(
    "screens/csa/useCsaPackages.ts",
    { "./csa-packages-model": csaModel },
    { fetch },
  );
  const tracker = load(
    "screens/tracker/useTrackerFarms.ts",
    {
      "./tracker-model": model,
      "./tracker-api": trackerApi,
    },
    { fetch },
  );
  return { ...screen(t, strict), requests, csa, tracker };
}

for (const kind of ["CSA", "Tracker"]) {
  const isCsa = kind === "CSA";
  const data = isCsa ? packages : farms;
  function hook(t, strict = false) {
    const { render, requests, csa, tracker } = setup(t, strict);
    const useList = isCsa ? csa.useCsaPackages : tracker.useTrackerFarms;
    const updates = [];
    let retry;
    function Probe({ locale, page }) {
      const result = useList(locale, page);
      useLayoutEffect(() => {
        retry = result.retry;
        const rows = isCsa ? result.page?.data : result.farms;
        updates.push([result.state ?? result.status, rows?.[0]?.name ?? null]);
      });
      return null;
    }
    return {
      updates,
      requests,
      get retry() {
        return retry;
      },
      view: (locale, page = 1) => render(h(Probe, { locale, page })),
      unmount: () => render(null),
    };
  }

  test(kind + " resets immediately for A → B → A and ignores a late success", async (t) => {
    const r = hook(t);
    await r.view("vi");
    await r.requests[0].reply(data("old"));
    assert.deepEqual(r.updates.at(-1), ["ready", "old"]);
    await r.view("vi");
    assert.equal(r.requests.length, 1);
    r.updates.length = 0;
    await r.view("en");
    await r.view("vi");
    assert.deepEqual(r.updates, [
      ["loading", null],
      ["loading", null],
    ]);
    assert.equal(r.requests.length, 3);
    assert.ok(r.requests[1].signal.aborted);
    await r.requests[2].reply(data("current"));
    await r.requests[1].reply(data("late"));
    assert.deepEqual(r.updates.at(-1), ["ready", "current"]);
    assert.ok(r.requests.every((request) => request.cache === "no-store"));
  });

  test(
    kind +
      " retry clears ready and error data, preserves callback identity and rejects malformed data",
    async (t) => {
      const r = hook(t);
      await r.view("vi");
      const retry = r.retry;
      await r.requests[0].reply(data("old"));
      r.updates.length = 0;
      await act(retry);
      assert.deepEqual(r.updates, [["loading", null]]);
      await r.requests[1].reply({ data: [{}] });
      assert.deepEqual(r.updates.at(-1), ["error", null]);
      r.updates.length = 0;
      await act(retry);
      assert.deepEqual(r.updates, [["loading", null]]);
      assert.equal(r.retry, retry);
      assert.equal(r.requests.length, 3);
      assert.equal(
        r.requests[2].url,
        isCsa ? "/api/csa-packages?locale=vi&page=1" : "/api/tracker-farms?locale=vi&retry=2",
      );
      await r.requests[2].reply({ data: [] });
      assert.deepEqual(r.updates.at(-1), ["ready", null]);
    },
  );

  test(kind + " leaves one live request in Strict Mode and cancels on unmount", async (t) => {
    const r = hook(t, true);
    await r.view("vi");
    assert.equal(r.requests.filter((q) => !q.signal.aborted).length, 1);
    await r.view("en");
    await r.requests.at(-1).reply(data("new"));
    await r.requests[0].reply(null, false);
    assert.deepEqual(r.updates.at(-1), ["ready", "new"]);
    await r.view("vi");
    await r.unmount();
    assert.ok(r.requests.every((q) => q.signal.aborted));
  });
}

test("CSA pagination hides the previous page and retries the requested page after failure", async (t) => {
  const { render, requests, csa, click, find } = setup(t);
  const { CsaPackages } = load("screens/csa/CsaPackages.tsx", {
    "./useCsaPackages": csa,
    "./csa-packages-model": csaModel,
    "@/components/UI": ui,
    "./CsaSectionHeading": load("screens/csa/CsaSectionHeading.tsx"),
    "@/lib/csa-navigation": load("lib/csa-navigation.ts"),
  });
  const frames = [];
  await render(
    h(CsaPackages, { locale: "vi", copy: load("data/csa-content.ts").CSA_COPY.vi }),
    () => frames.push(find("article h3")?.textContent),
  );
  await requests[0].reply({ ...packages("First"), meta: { page: 1, page_size: 1, total: 2 } });
  assert.equal(find("article h3").textContent, "First");
  frames.length = 0;
  await click(find("nav button:last-child"));
  assert.deepEqual(frames, [undefined]);
  assert.ok(find('[aria-busy="true"]'));
  await requests[1].reply(null, false);
  await click(find('[role="alert"] button'));
  assert.deepEqual(
    requests.map((r) => r.url),
    [1, 2, 2].map((p) => "/api/csa-packages?locale=vi&page=" + p),
  );
  await requests[2].reply(packages("Second"));
  assert.equal(find("article h3").textContent, "Second");
});

function setupTrackerPage(t) {
  const { render, requests, tracker, click, find } = setup(t);
  const context = { ui: { locale: "vi" } };
  const { TrackerPage } = load("screens/tracker/TrackerPage.tsx", {
    "@/state/NFVContext": { useNFV: () => context },
    "./tracker-copy": trackerText,
    "./tracker-model": model,
    "./useTrackerFarms": tracker,
    "./TrackerParts": parts,
    "./TrackerDialogs": dialogs,
  });
  const frames = [];
  const view = (locale) => {
    context.ui = { locale };
    return render(h(TrackerPage), () =>
      frames.push([
        find(".tracker-stats").getAttribute("aria-busy"),
        find(".tracker-farm-grid h3")?.textContent,
        find(".farmer-dialog__name")?.textContent,
        find(".image-lightbox img")?.alt,
      ]),
    );
  };
  return { view, requests, click, find, frames };
}

test("TrackerPage opens both native dialogs outside the shell containing the header", async (t) => {
  const { view, requests, click, find } = setupTrackerPage(t);
  await view("vi");
  await requests[0].reply(farms("VI"));
  await click(find(".tracker-detail-button"));
  await click(find(".farmer-gallery__thumb"));
  const page = find("main.nfv-tracker");
  assert.ok(page.querySelector(":scope > .tracker-shell > header.tracker-header"));
  assert.ok(page.querySelector(":scope > dialog.farmer-dialog[open]"));
  assert.ok(page.querySelector(":scope > dialog.image-lightbox[open]"));
  assert.equal(page.querySelector("header dialog"), null);
});

test("Tracker changes language with no stale stats, farm or lightbox and preserves retry cache bypass", async (t) => {
  const { view, requests, click, find, frames } = setupTrackerPage(t);
  await view("vi");
  await requests[0].reply(null, false);
  await click(find('[role="alert"] button.nfv-button'));
  await requests[1].reply(farms("VI"));
  await click(find(".tracker-detail-button.nfv-button"));
  await click(find(".farmer-gallery__thumb"));
  assert.deepEqual(frames.at(-1), ["false", "VI", "VI", "VI"]);
  assert.equal(requests.length, 2);
  frames.length = 0;
  await view("en");
  await view("vi");
  const empty = ["true", undefined, undefined, undefined];
  assert.deepEqual(frames, [empty, empty]);
  assert.deepEqual(
    requests.map((q) => q.url),
    ["vi", "vi&retry=1", "en&retry=1", "vi&retry=1"].map((q) => "/api/tracker-farms?locale=" + q),
  );
  await requests[3].reply(farms("Back"));
  assert.deepEqual(frames.at(-1), ["false", "Back", undefined, undefined]);
  assert.equal(find("dialog[open]"), null);
});
