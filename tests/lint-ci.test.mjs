import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { unexpectedErrors } from "../scripts/lint-ci.mjs";

const root = "/repo";
const error = {
  severity: 2,
  ruleId: "react-hooks/set-state-in-effect",
  message: "error",
  line: 21,
};
const result = (file, messages) => ({ filePath: path.join(root, file), messages });

test("CI rejects every occurrence of the former hook errors", () => {
  const files = [
    "src/components/overlays/useOverlayDialog.ts",
    "src/screens/csa/useCsaPackages.ts",
    "src/screens/tracker/TrackerDialogs.tsx",
    "src/screens/tracker/TrackerPage.tsx",
    "src/screens/tracker/TrackerParts.tsx",
    "src/screens/tracker/useTrackerFarms.ts",
  ];
  for (const file of files) {
    const issue = file.includes("useOverlayDialog")
      ? { ...error, ruleId: "react-hooks/refs" }
      : error;
    assert.equal(unexpectedErrors([result(file, [issue, issue])], root).length, 2, file);
  }
});

test("CI rejects new rules and parse errors while preserving warning severity", () => {
  const errors = unexpectedErrors(
    [
      result("app/[locale]/page.tsx", [
        { ...error, ruleId: "new-rule" },
        { ...error, ruleId: null, fatal: true },
        { ...error, severity: 1 },
      ]),
    ],
    root,
  );
  assert.equal(errors.length, 2);
  assert.match(errors[0], /new-rule/);
  assert.match(errors[1], /parse/);
  assert.deepEqual(unexpectedErrors([], root), []);
});
