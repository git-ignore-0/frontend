import assert from "node:assert/strict";
import { test } from "node:test";
import { loadAppModule } from "./helpers/load-ui-module.mjs";

test("a listed tab gets the old type, a refactored one does not", () => {
  const { LEGACY_ACCOUNT_TABS, legacyAccountTabClass } = loadAppModule(
    "src/shell/legacy-screens.ts",
  );
  const tabs = ["orders", "csa"];
  assert.deepEqual([...LEGACY_ACCOUNT_TABS].sort(), [...tabs].sort());
  for (const tab of tabs)
    assert.equal(legacyAccountTabClass(tab), `nfv-legacy-type account-tab-${tab}`);
  for (const tab of ["profile", "address", "rewards", "redeem", "referrals"])
    assert.equal(legacyAccountTabClass(tab), undefined);
});
