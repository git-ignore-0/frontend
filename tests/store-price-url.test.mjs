import assert from "node:assert/strict";
import test from "node:test";
import { loadStoreModule } from "./helpers/load-store-module.mjs";

const { parseStoreUrlState } = loadStoreModule(
  new URL("../src/store/store-request.ts", import.meta.url),
);
const parse = (search) => parseStoreUrlState(new URLSearchParams(search), "vi");
const bounds = ({ query }) => [query.priceMin, query.priceMax];

test("legacy price bands open the matching range and canonicalize", () => {
  for (const [band, range, canonical] of [
    ["low", [undefined, 24999], "price_max=24999"],
    ["mid", [25000, 35000], "price_min=25000&price_max=35000"],
    ["high", [35001, undefined], "price_min=35001"],
  ]) {
    const parsed = parse(`price=${band}`);
    assert.deepEqual(bounds(parsed), range, band);
    assert.equal(parsed.canonical.toString(), canonical, band);
  }
});

test("explicit bounds win over a legacy band", () => {
  const parsed = parse("price=low&price_min=1000");
  assert.deepEqual(bounds(parsed), [1000, undefined]);
  assert.equal(parsed.canonical.toString(), "price_min=1000");
});

test("bad bounds are dropped", () => {
  for (const search of [
    "price_min=abc",
    "price_min=-1",
    "price_max=1e9",
    "price_min=",
    "price_min=1.000.000%C4%91",
    "price_max=99000001",
    "price_min=5000&price_max=100",
    "price_min=abc&price_max=100",
    "price=toString",
  ]) {
    const parsed = parse(search);
    assert.deepEqual(bounds(parsed), [undefined, undefined], search);
    assert.equal(parsed.canonical.toString(), "", search);
  }
});

test("end values mean no bound", () => {
  const parsed = parse("price_min=0&price_max=99000000");
  assert.deepEqual(bounds(parsed), [undefined, undefined]);
  assert.equal(parsed.canonical.toString(), "");
});
