import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { cssRules } from "./helpers/css-rules.mjs";
import { click, parseHtml } from "./helpers/dom.mjs";
import {
  loadAppModule,
  loadUiModule,
  mountUi,
  React,
  renderUi,
} from "./helpers/load-ui-module.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const h = React.createElement;

const settings = { links: [{ kind: "forum", url: "https://forum.example.test/" }] };
const SCREENS = [
  ...read("src/types.ts")
    .match(/export type Screen = ([^;]+);/)[1]
    .matchAll(/"([^"]+)"/g),
].map(([, screen]) => screen);

test("header items keep real hrefs and mark Forum as external", () => {
  const { mainNavigationItems } = loadAppModule("src/data/main-navigation.ts");
  const { headerNavItems } = loadAppModule("src/data/header-navigation.ts");
  const items = headerNavItems(mainNavigationItems(settings), "vi");
  assert.deepEqual(
    items.map(({ id, href }) => [id, href]),
    [
      ["home", "/vi"],
      ["about", "/about/vi"],
      ["workshops", "/workshops/vi"],
      ["csa", "/csa/vi"],
      ["tracker", "/tracker/vi"],
      ["store", "/store/vi"],
      ["forum", "https://forum.example.test/"],
    ],
  );
  assert.deepEqual(items.at(-1), {
    id: "forum",
    label: "Diễn đàn",
    href: "https://forum.example.test/",
    external: true,
    ariaLabel: "Diễn đàn (mở trong tab mới)",
  });
  assert.equal(items[0].external, undefined);
  assert.equal(items[0].ariaLabel, undefined);
  assert.equal(
    headerNavItems(mainNavigationItems(settings), "en").at(-1).ariaLabel,
    "Forum (opens in a new tab)",
  );
});

test("toLinkItem labels only links to other sites as opening a new tab", () => {
  const { toLinkItem } = loadAppModule("src/data/link-items.ts");
  const link = { id: "a", label: "Diễn đàn", href: "https://forum.example.test/" };
  assert.deepEqual(toLinkItem(link, "vi"), link);
  assert.deepEqual(toLinkItem({ ...link, external: false }, "vi"), link);
  assert.deepEqual(toLinkItem({ ...link, external: true }, "en"), {
    ...link,
    external: true,
    ariaLabel: "Diễn đàn (opens in a new tab)",
  });
});

test("every screen is still on the legacy list", () => {
  const { legacyShellProps, LEGACY_TYPE_SCREENS } = loadAppModule("src/shell/legacy-screens.ts");
  assert.ok(SCREENS.length >= 17);
  for (const screen of SCREENS) assert.ok(LEGACY_TYPE_SCREENS.has(screen), screen);
  assert.equal(LEGACY_TYPE_SCREENS.size, SCREENS.length);
  for (const screen of SCREENS)
    assert.deepEqual(
      { ...legacyShellProps(screen) },
      { contentAs: "div", contentClassName: "nfv-legacy-type" },
      screen,
    );
});

test("a screen off the legacy list gets the shell's own main and type", () => {
  const { legacyShellProps } = loadAppModule("src/shell/legacy-screens.ts");
  // Every Screen is legacy today, so stand in with a value outside the list.
  assert.deepEqual({ ...legacyShellProps("refactored-screen") }, {});
});

/** Mounts the real app `Body` and AppShell; screens, providers and shell adapters are stand-ins. */
async function withApp({ ui = {}, status = "guest" }, run) {
  const patches = [];
  let rerender;
  const state = {
    page: "home",
    locale: "vi",
    toast: "",
    toastTone: "success",
    giftIntent: null,
    ...ui,
  };
  const part =
    (id, tag = "i") =>
    () =>
      h(tag, { id });
  const pass = ({ children }) => children;
  const { NFVClientApp } = loadAppModule("app/NFVClientApp.tsx", {
    stubs: {
      "@/state/NFVContext": {
        NFVProvider: pass,
        useNFV: () => {
          const [current, setCurrent] = React.useState(state);
          rerender = (change) => setCurrent((previous) => ({ ...previous, ...change }));
          return { ui: current, patch: (update) => patches.push(update) };
        },
      },
      "@/auth/AuthProvider": { AuthProvider: pass, useAuth: () => ({ status }) },
      "@/context/SiteSettingsContext": { SiteSettingsProvider: pass },
      "@/components/auth/AuthGate": { AuthGate: pass },
      "@/shell/SiteHeader": { SiteHeader: part("header", "header") },
      "@/shell/SiteFooter": { SiteFooter: part("footer", "footer") },
      "@/screens/home/HomePage": { HomePage: part("screen", "main") },
      "@/screens/about/AboutPage": {},
      "@/screens/workshops/WorkshopsPage": {},
      "@/screens/plants/PlantsPage": {},
      "@/screens/animals/AnimalsPage": {},
      "@/screens/tracker/TrackerPage": {},
      "@/screens/testimonials/TestimonialsPage": {},
      "@/screens/Store": {},
      "@/screens/CSAProgram": {},
      "@/screens/Account": {},
      "@/screens/AccountOrders": {},
      "@/screens/Checkout": { CartDrawer: part("cart") },
      "@/components/testimonials/StoriesWidget": { StoriesWidget: part("stories") },
      "@/components/account/ReferralFloatingAction": {
        ReferralFloatingAction: part("referral"),
      },
    },
  });
  await mountUi(h(NFVClientApp), (env) =>
    run({ ...env, patches, update: (change) => env.act(async () => rerender(change)) }),
  );
}

test("the app shell wraps every screen in one main landmark and the old type", async () => {
  await withApp({ status: "authenticated" }, async ({ document }) => {
    const app = document.querySelector(".nfv-app");
    assert.equal(app.className, "nfv-app");
    const shell = app.firstElementChild;
    const content = shell.querySelector("#screen").parentElement;
    assert.deepEqual(
      [...shell.children],
      [shell.querySelector("#header").parentElement, content, shell.querySelector("#footer")],
    );
    assert.equal(content.localName, "div");
    assert.ok(content.classList.contains("nfv-legacy-type"));
    assert.equal(document.querySelectorAll("main").length, 1);
  });
});

test("legacy overlays outside the content keep the old type; the new shell parts do not", async () => {
  await withApp({ status: "authenticated" }, async ({ document }) => {
    const shell = document.querySelector(".nfv-app").firstElementChild;
    const wrapper = document.querySelector("#cart").parentElement;
    assert.equal(wrapper.localName, "div");
    assert.equal(wrapper.className, "nfv-legacy-type");
    assert.equal(wrapper.parentElement, shell.parentElement);
    for (const id of ["cart", "stories", "referral"]) {
      assert.equal(document.getElementById(id).parentElement, wrapper, id);
    }
    assert.equal(document.querySelector('.nfv-legacy-type [role="status"]'), null);
  });
  // The wrapper is a plain div: no container, so fixed overlays stay pinned to the viewport.
  for (const file of ["00-foundation-and-store.css", "base.css", "legacy-bridge.css"]) {
    for (const { selectors, declarations } of cssRules(`app/styles/${file}`)) {
      if (!selectors.some((selector) => /\.nfv-legacy-type$/.test(selector))) continue;
      for (const property of Object.keys(declarations)) {
        assert.doesNotMatch(property, /^(container|contain|transform|filter)/, file);
      }
    }
  }
});

test("the app shows its toast in the shared region and clears it on close", async () => {
  for (const [locale, closeLabel] of [
    ["vi", "Đóng thông báo"],
    ["en", "Close notification"],
  ]) {
    await withApp(
      { ui: { locale, toast: "Saved", toastTone: "error", toastSequence: 1 } },
      async ({ document, act, patches, update }) => {
        const card = () => document.querySelector('[role="status"] [data-tone]');
        const first = card();
        assert.equal(first.getAttribute("data-tone"), "error");
        assert.match(first.textContent, /Saved/);
        await update({ toastSequence: 2 });
        assert.notEqual(card(), first, "a repeated message is a new card");
        await act(async () => card().querySelector(`button[aria-label="${closeLabel}"]`).click());
        assert.deepEqual(
          patches.map((patch) => ({ ...patch })),
          [{ toast: "" }],
        );
      },
    );
  }
});

test("the replaced shell files are gone", () => {
  for (const file of [
    "src/components/Toast.tsx",
    "src/components/navigation/MainNavigation.tsx",
    "src/components/navigation/MobileNavDrawer.tsx",
    "src/components/navigation/LocaleToggle.tsx",
    "app/styles/16-notifications.css",
  ]) {
    assert.equal(existsSync(new URL(file, root)), false, file);
  }
});

test("legacy screens keep their own main landmark and the old type", () => {
  const { legacyShellProps } = loadAppModule("src/shell/legacy-screens.ts");
  const { AppShell } = loadUiModule("src/ui/shared/AppShell.tsx");
  const html = renderUi(
    h(AppShell, { header: "H", footer: "F", ...legacyShellProps("home") }, h("main", null, "S")),
  );
  const body = parseHtml(html);
  assert.equal(body.querySelectorAll("main").length, 1);
  const content = body.querySelector("main").parentElement;
  assert.equal(content.localName, "div");
  assert.equal(content.className, "main nfv-legacy-type");
  assert.equal(content.textContent, "S");
});

/** Mounts the real SiteHeader with recorded app state and callbacks. */
async function withHeader(
  { status = "guest", page = "home", locale = "vi", cart = {}, routed = false },
  run,
) {
  const calls = [];
  const ui = { page, locale, cart };
  const { SiteHeader } = loadAppModule("src/shell/SiteHeader.tsx", {
    stubs: {
      "@/state/NFVContext": {
        useNFV: () => ({
          ui,
          navigate: (screen) => calls.push(["navigate", screen]),
          patch: (update) => calls.push(["patch", update]),
        }),
      },
      "@/auth/AuthProvider": { useAuth: () => ({ status }) },
      "@/hooks/useSiteSettings": { useSiteSettings: () => settings },
      "@/lib/browser-navigation": {
        syncLocaleRoute: (_window, next) => {
          calls.push(["route", next]);
          return routed;
        },
      },
    },
  });
  await mountUi(h(SiteHeader), (env) => run({ ...env, calls }));
}

test("the header adapter keeps in-app navigation and opens Forum in a new tab", async () => {
  await withHeader(
    { page: "store", cart: { a: {}, b: {}, c: {} } },
    async ({ document, window, act, calls }) => {
      const nav = document.querySelector("header nav");
      assert.equal(nav.getAttribute("aria-label"), "Điều hướng chính");
      assert.equal(
        document.querySelector("button[aria-expanded]").getAttribute("aria-label"),
        "Mở menu",
      );
      assert.equal(nav.querySelector('a[href="/store/vi"]').getAttribute("aria-current"), "page");
      assert.ok(document.querySelector('a.nfv-brand-logo[href="/vi"]'));

      let prevented;
      await act(async () => {
        prevented = click(window, nav.querySelector('a[href="/about/vi"]'));
      });
      assert.equal(prevented, true);
      assert.deepEqual(calls.splice(0), [["navigate", "about"]]);

      const forum = nav.querySelector('a[href="https://forum.example.test/"]');
      assert.equal(forum.getAttribute("target"), "_blank");
      assert.equal(forum.getAttribute("aria-label"), "Diễn đàn (mở trong tab mới)");
      await act(async () => {
        prevented = click(window, forum);
      });
      assert.equal(prevented, false);
      assert.deepEqual(calls.splice(0), []);

      const cart = document.querySelector('button[aria-label="Mở giỏ hàng (3)"]');
      await act(async () => cart.click());
      assert.deepEqual(calls.splice(0), [["patch", { cartOpen: true }]]);
      await act(async () => document.querySelector('button[aria-label="Tài khoản"]').click());
      assert.deepEqual(calls.splice(0), [["navigate", "account"]]);
    },
  );
});

test("the header adapter takes its brand link, items and labels from the locale", async () => {
  await withHeader({ locale: "en" }, async ({ document }) => {
    assert.ok(document.querySelector('a.nfv-brand-logo[href="/en"]'));
    assert.ok(document.querySelector('header nav a[href="/about/en"]'));
    assert.equal(
      document.querySelector("header nav").getAttribute("aria-label"),
      "Main navigation",
    );
    assert.equal(
      document.querySelector("button[aria-expanded]").getAttribute("aria-label"),
      "Open menu",
    );
  });
});

test("the header adapter marks the account button on account pages only", async () => {
  for (const [page, marked] of [
    ["account", "page"],
    ["order-detail", "page"],
    ["store", null],
  ]) {
    await withHeader({ page }, async ({ document }) => {
      const account = document.querySelector('header button[aria-label="Tài khoản"]');
      assert.equal(account.getAttribute("aria-current"), marked, page);
    });
  }
});

test("the header adapter switches locale through the route, else through state", async () => {
  for (const routed of [true, false]) {
    await withHeader({ routed }, async ({ document, act, calls }) => {
      const [vi, en] = document.querySelectorAll("header button[lang]");
      await act(async () => vi.click());
      assert.deepEqual(calls.splice(0), [], "the current locale is a no-op");
      await act(async () => en.click());
      assert.deepEqual(
        calls.splice(0),
        routed
          ? [["route", "en"]]
          : [
              ["route", "en"],
              ["patch", { locale: "en" }],
            ],
      );
    });
  }
});

test("the header menu lists Account when signed in and the sign-in links for guests", async () => {
  const menu = async (status) => {
    let found;
    await withHeader({ status }, async ({ document, act }) => {
      await act(async () => document.querySelector("button[aria-expanded]").click());
      const drawer = document.querySelector('[role="dialog"]');
      found = {
        account: !!drawer.querySelector('a[href="/account/vi"]'),
        guest: drawer.querySelectorAll(".nfv-legacy-type .nfv-auth-actions--drawer a").length,
      };
    });
    return found;
  };
  assert.deepEqual(await menu("authenticated"), { account: true, guest: 0 });
  assert.deepEqual(await menu("guest"), { account: false, guest: 2 });
  assert.deepEqual(await menu("expired"), { account: false, guest: 2 });
  assert.deepEqual(await menu("checking"), { account: false, guest: 0 });
});

test("the shell copy keeps the header, footer and toast names per locale", () => {
  const { SHELL_COPY } = loadAppModule("src/data/shell-copy.ts");
  const { vi, en } = SHELL_COPY;
  assert.deepEqual(
    [
      vi.header.navigation,
      vi.header.openMenu,
      vi.footer.links,
      vi.footer.socials,
      vi.closeNotification,
    ],
    ["Điều hướng chính", "Mở menu", "Liên kết cuối trang", "Mạng xã hội", "Đóng thông báo"],
  );
  assert.deepEqual(
    [
      en.header.navigation,
      en.header.openMenu,
      en.footer.links,
      en.footer.socials,
      en.closeNotification,
    ],
    ["Main navigation", "Open menu", "Footer navigation", "Social media", "Close notification"],
  );
});

test("the footer adapter maps site settings onto CommerceFooter", () => {
  const { SiteFooter } = loadAppModule("src/shell/SiteFooter.tsx", {
    stubs: {
      "@/state/NFVContext": { useNFV: () => ({ ui: { locale: "vi" } }) },
      "@/hooks/useSiteSettings": {
        useSiteSettings: () => ({
          email: "hello@example.test",
          is_email_enabled: true,
          phone_display: "0971519185",
          is_phone_enabled: true,
          links: [...settings.links, { kind: "facebook", url: "https://facebook.example.test/" }],
        }),
      },
    },
  });
  const body = parseHtml(renderUi(h(SiteFooter)));
  const footer = body.querySelector("footer");
  assert.ok(footer.querySelector("section#site-contact"));
  for (const [href, text] of [
    ["mailto:hello@example.test", "hello@example.test"],
    ["tel:+84971519185", "0971519185"],
  ]) {
    assert.equal(footer.querySelector(`a[href="${href}"]`).textContent, text);
  }
  for (const [href, name] of [
    ["https://facebook.example.test/", "Facebook"],
    ["https://forum.example.test/", "Diễn đàn"],
  ]) {
    const link = footer.querySelector(`a[href="${href}"]`);
    assert.equal(link.textContent, name);
    assert.equal(link.getAttribute("target"), "_blank");
    assert.equal(link.getAttribute("rel"), "noopener noreferrer");
    assert.equal(link.getAttribute("aria-label"), `${name} (mở trong tab mới)`);
  }
  assert.ok(footer.querySelector('nav[aria-label="Liên kết cuối trang"] a[href="/about/vi"]'));
  assert.ok(footer.querySelector('nav[aria-label="Mạng xã hội"]'));
  const data = body.ownerDocument.querySelector('script[type="application/ld+json"]');
  assert.equal(JSON.parse(data.textContent)["@type"], "Organization");
  const year = new Date().getFullYear();
  assert.ok(footer.textContent.includes(`© ${year} Natural Farming Vietnam.`));
});
