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

test("migrated Tracker, Workshop, CSA, Testimonials and lint files stay covered by Prettier", async () => {
  for (const file of [
    "src/screens/tracker/FarmDialogs.tsx",
    "src/screens/tracker/tracker-copy.ts",
    "src/screens/workshops/WorkshopsPage.tsx",
    "src/screens/workshops/useWorkshops.ts",
    "src/data/workshop-copy.ts",
    "src/screens/csa/useCsaPackages.ts",
    "app/api/testimonials/featured/route.ts",
    "app/api/testimonials/route.ts",
    "app/api/testimonials/validation.ts",
    "src/data/testimonials-copy.ts",
    "src/lib/testimonials-service.ts",
    "src/lib/testimonials.ts",
    "src/screens/testimonials/TestimonialsPage.tsx",
    "tests/testimonials-port.test.mjs",
    "tests/tracker-page.test.mjs",
    "tests/ui-5a-tracker.test.mjs",
    "tests/workshops-page.test.mjs",
    "tests/ui-5b-workshops.test.mjs",
    "tests/lint-ci.test.mjs",
  ]) {
    const info = await getFileInfo(file, { ignorePath: ".prettierignore" });
    assert.equal(info.ignored, false, file);
  }
});
