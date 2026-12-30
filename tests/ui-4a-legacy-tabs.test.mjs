import assert from "node:assert/strict";
import { test } from "node:test";
import { loadAppModule } from "./helpers/load-ui-module.mjs";

test("a listed tab gets the old type, a refactored one does not", () => {
  const { LEGACY_ACCOUNT_TABS, legacyAccountTabClass } = loadAppModule(
    "src/shell/legacy-screens.ts",
  );
  assert.deepEqual([...LEGACY_ACCOUNT_TABS], ["csa"]);
  assert.equal(legacyAccountTabClass("csa"), "nfv-legacy-type account-tab-csa");
  for (const tab of ["orders", "coins", "profile", "address", "rewards", "redeem", "referrals"])
    assert.equal(legacyAccountTabClass(tab), undefined);
});
