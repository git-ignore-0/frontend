import assert from "node:assert/strict";
import test from "node:test";
import {loadStoreModule} from "./helpers/load-store-module.mjs";

const token = "0123456789abcdef".repeat(4);
const {isStoreOrderShareToken, parseStoreOrderShareFragment} = loadStoreModule(new URL("../src/store/store-order-share-token.ts",import.meta.url));

test("only a canonical lowercase hexadecimal Share Token passes validation", () => {
  assert.equal(isStoreOrderShareToken(token), true);
  const invalid = [
    undefined, null, false, 123, 1n, Symbol(), {}, [token], new String(token), () => token,
    token.slice(1), `${token}0`, token.toUpperCase(), ` ${token.slice(1)}`, `${token.slice(1)} `,
    `${token.slice(1)}\n`, `${token}\n`, `${token.slice(1)}g`,
  ];
  for (const value of invalid) assert.equal(isStoreOrderShareToken(value), false);
});

test("a Share fragment must contain exactly one raw canonical token", () => {
  assert.equal(parseStoreOrderShareFragment(`#token=${token}`), token);
  const invalid = [
    "", "#", "#token=", `#${token}`, `token=${token}`, `?token=${token}`, `#Token=${token}`,
    `#token=${token}&token=${token}`, `#token=${token}&extra=1`, `#extra=1&token=${token}`,
    `#token=%30${token.slice(1)}`, `#token=${token.toUpperCase()}`, `#token=${token.slice(1)}`,
    `#token=${token}0`, `#token= ${token}`, `#token=${token} `, `#token=${token}\n`,
  ];
  for (const fragment of invalid) assert.equal(parseStoreOrderShareFragment(fragment), null);
});
