import assert from "node:assert/strict";
import { test } from "node:test";
import { getFileInfo } from "prettier";

test("Prettier preserves source-sensitive fixtures without excluding new siblings", async () => {
  const ignored = async (path) =>
    (await getFileInfo(path, { ignorePath: ".prettierignore" })).ignored;
  for (const path of [
    "app/NFVClientApp.tsx",
    "app/styles/00-foundation-and-store.css",
    "app/about/[locale]/page.tsx",
  ]) {
    assert.equal(await ignored(path), true, path);
  }
  for (const path of ["app/New.tsx", "app/styles/new.css", "app/about/[locale]/new.tsx"]) {
    assert.equal(await ignored(path), false, path);
  }
});
