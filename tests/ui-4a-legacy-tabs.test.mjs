import assert from "node:assert/strict";
import { test } from "node:test";
import { click } from "./helpers/dom.mjs";
import { withApp } from "./helpers/app-shell.mjs";
import { loadAppModule, mountUi, React } from "./helpers/load-ui-module.mjs";

const h = React.createElement;

test("a listed tab gets the old type, a refactored one does not", () => {
  const { LEGACY_ACCOUNT_TABS, legacyAccountTabClass } = loadAppModule(
    "src/shell/legacy-screens.ts",
  );
  const tabs = ["orders", "redeem", "referrals", "csa"];
  assert.deepEqual([...LEGACY_ACCOUNT_TABS].sort(), [...tabs].sort());
  for (const tab of tabs)
    assert.equal(legacyAccountTabClass(tab), `nfv-legacy-type account-tab-${tab}`);
  for (const tab of ["profile", "address", "rewards"])
    assert.equal(legacyAccountTabClass(tab), undefined);
});

/** The real gift and referral tabs, inside the account content, over a stand-in app state. */
function accountBenefits() {
  const gift = { id: "gift", name: "Seeds", points: 5 };
  let state;
  const { BenefitsView } = loadAppModule("src/screens/AccountBenefits.tsx", {
    stubs: {
      "@/state/NFVContext": { useNFV: () => state },
      "@/account/csa-contract-pdf": {},
      "@/account/account-api": {},
      "@/auth/public-session-context": {},
      // The page in mountUi has no URL to build a referral link from.
      "@/account/referral-share": {
        buildReferralUrl: () => "https://example.test/ref",
        messageWithReferralUrl: (message) => message,
        buildReferralShareTargets: () => ({}),
      },
      "@/screens/account-csa/AccountCsaRounds": {},
      "@/screens/account-csa/AccountCsaUpcoming": {},
      "@/screens/account-csa/AccountCsaPurchaseHistory": {},
    },
  });
  function Account({ kind, active = true }) {
    const [giftIntent, setGiftIntent] = React.useState(null);
    state = {
      data: {
        rewards: { balance: 10, gifts: [gift], history: [], redemptions: [] },
        referrals: { code: "ABCDEF2345", invitees: [] },
      },
      ui: {
        locale: "en",
        giftIntent,
        busyKeys: [],
        visible: {},
        pagePending: [],
        pageErrors: {},
        accountFetchState: { rewards: "ready", referrals: "ready" },
        referrerDraft: "",
      },
      patch: (change) => "giftIntent" in change && setGiftIntent(change.giftIntent),
    };
    return h("main", { id: "account-content" }, h(BenefitsView, { kind, active }));
  }
  return Account;
}

const dialogs = [
  { name: "gift", kind: "redeem", opener: "Redeem" },
  { name: "share", kind: "referrals", opener: "Share" },
];
const findButton = (document, text) =>
  [...document.querySelectorAll("button")].find((button) => button.textContent === text);
const press = (window, key) =>
  window.document.activeElement.dispatchEvent(
    new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
  );

for (const { name, kind, opener } of dialogs) {
  test(`the ${name} dialog opens outside the account content`, async () => {
    const Account = accountBenefits();
    await withApp(
      {
        ui: { page: "account" },
        stubs: { "@/screens/Account": { Account: () => h(Account, { kind }) } },
      },
      async ({ document, window, act }) => {
        const shell = document.querySelector(".nfv-app").firstElementChild;
        const trigger = findButton(document, opener);
        trigger.focus();
        await act(async () => click(window, trigger));
        const dialog = document.querySelector('[role="dialog"]');
        assert.ok(dialog.closest("#nfv-legacy-overlays.nfv-legacy-type"));
        assert.ok(!document.getElementById("account-content").contains(dialog));
        assert.equal(shell.inert, true);
        assert.ok(dialog.contains(document.activeElement));
        await act(async () => press(window, "Escape"));
        assert.ok(!document.querySelector('[role="dialog"]'));
        assert.ok(!shell.inert);
        assert.ok(document.activeElement === trigger);
      },
    );
  });
}

for (const { name, kind, opener } of dialogs) {
  test(`the ${name} dialog leaves the overlay host when its tab is hidden`, async () => {
    const Account = accountBenefits();
    let hide;
    function Screen() {
      const [active, setActive] = React.useState(true);
      hide = () => setActive(false);
      return h(Account, { kind, active });
    }
    await withApp(
      { ui: { page: "account" }, stubs: { "@/screens/Account": { Account: Screen } } },
      async ({ document, window, act }) => {
        await act(async () => click(window, findButton(document, opener)));
        assert.ok(document.querySelector('#nfv-legacy-overlays [role="dialog"]'));
        await act(async () => hide());
        assert.ok(!document.querySelector('[role="dialog"]'));
        assert.ok(!document.querySelector(".nfv-app").firstElementChild.inert);
      },
    );
  });
}

test("a dialog renders in place when there is no overlay host", async () => {
  const { LegacyOverlayPortal } = loadAppModule("src/components/overlays/LegacyOverlayPortal.tsx");
  await mountUi(
    h("main", null, h(LegacyOverlayPortal, null, h("p", null, "In place"))),
    async ({ document }) => {
      assert.equal(document.querySelector("main > p").textContent, "In place");
    },
  );
});
