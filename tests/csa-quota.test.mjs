import assert from "node:assert/strict";
import test from "node:test";
import { loadUiModule } from "./helpers/load-ui-module.mjs";

const { csaQuotaSegments } = loadUiModule("src/lib/csa-quota.ts");
const quota = (remaining, reserved, used, total) => ({ remaining, reserved, used, total });
const plain = (value) => value && { ...value };

test("csaQuotaSegments gives fractions of the total when the values reconcile", () => {
  for (const [input, expected] of [
    [quota(12, 4, 8, 24), [0.5, 4 / 24, 8 / 24]],
    [quota(0, 4, 20, 24), [0, 4 / 24, 20 / 24]],
    [quota(24, 0, 0, 24), [1, 0, 0]],
    // Two decimals: binary float noise does not break the sum.
    [quota(0.1, 0.2, 0, 0.3), [1 / 3, 2 / 3, 0]],
    [quota(0.1 + 0.2, 0.7, 0, 1), [0.3, 0.7, 0]],
  ]) {
    const [remaining, reserved, used] = expected;
    assert.deepEqual(plain(csaQuotaSegments(input)), { remaining, reserved, used });
  }
});

test("csaQuotaSegments treats a zero quota with no parts as complete and empty", () => {
  assert.deepEqual(plain(csaQuotaSegments(quota(0, 0, 0, 0))), {
    remaining: 0,
    reserved: 0,
    used: 0,
  });
});

test("csaQuotaSegments gives null for anything that cannot be drawn", () => {
  for (const input of [
    quota(12, 4, 7, 24),
    quota(12, 4, 9, 24),
    quota(12, 4, 8.01, 24),
    quota(null, 4, 8, 24),
    quota(12, null, 8, 24),
    quota(12, 4, null, 24),
    quota(12, 4, 8, null),
    quota(-4, 8, 20, 24),
    quota(12, Number.NaN, 12, 24),
    quota(12, Infinity, 12, 24),
    quota(0, 0, 1, 0),
    quota(0, 0, 0, null),
  ]) {
    assert.equal(csaQuotaSegments(input), null, JSON.stringify(input));
  }
});
