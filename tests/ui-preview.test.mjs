import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { loadUiModule, React, renderUi } from "./helpers/load-ui-module.mjs";

const root = new URL("../", import.meta.url);

test("ui-preview is off in production unless NFV_UI_PREVIEW is 1", () => {
  const { isUiPreviewEnabled } = loadUiModule("src/ui/foundation/preview-gate.ts");
  assert.equal(isUiPreviewEnabled({ NODE_ENV: "production" }), false);
  assert.equal(isUiPreviewEnabled({ NODE_ENV: "production", NFV_UI_PREVIEW: "0" }), false);
  assert.equal(isUiPreviewEnabled({ NODE_ENV: "production", NFV_UI_PREVIEW: "1" }), true);
  assert.equal(isUiPreviewEnabled({ NODE_ENV: "development" }), true);
});

const renderFrame = (props) => {
  const { PreviewFrame } = loadUiModule("src/ui/preview/PreviewFrame.tsx");
  return renderUi(
    React.createElement(
      PreviewFrame,
      { title: "Button", figmaNode: "3:160", ...props },
      "nội dung",
    ),
  );
};

test("PreviewFrame shows the Figma node, width and Draft label", () => {
  const html = renderFrame({ width: "narrow", draft: true });
  assert.match(html, /3:160/);
  assert.match(html, />Draft</);
  assert.match(html, /width:390px/);
  assert.match(html, /nội dung/);
});

test("PreviewFrame supports wide and custom widths without a Draft label", () => {
  const wide = renderFrame({ width: "wide" });
  assert.match(wide, /width:1440px/);
  assert.doesNotMatch(wide, /Draft/);
  assert.match(renderFrame({ width: 420 }), /width:420px/);
});

// The loader stubs CSS modules, so the container is checked in the source.
test("PreviewFrame canvas is the nfv container that narrow layouts query", () => {
  const css = readFileSync(new URL("src/ui/preview/PreviewFrame.module.css", root), "utf8");
  assert.match(css, /\.canvas \{[^}]*\bcontainer: nfv \/ inline-size;/);
});

test("UiPreview lists the 1a foundation section", () => {
  const { UiPreview, previewSections } = loadUiModule("src/ui/preview/UiPreview.tsx");
  assert.deepEqual(
    Array.from(previewSections, (section) => section.id),
    ["1a", "1b", "1c", "1d", "1e", "1f", "1g"],
  );
  const html = renderUi(React.createElement(UiPreview));
  assert.match(html, /<a href="#1a">1a · Foundation<\/a>/);
  assert.match(html, /<h2[^>]*>1a · Foundation<\/h2>/);
  for (const node of ["3:48", "3:160", "3:171", "3:182", "11:640", "11:641", "26:992"]) {
    assert.ok(html.includes(node), node);
  }
});

test("UiPreview lists the 1b shared section", () => {
  const { UiPreview } = loadUiModule("src/ui/preview/UiPreview.tsx");
  const html = renderUi(React.createElement(UiPreview));
  assert.match(html, /<h2[^>]*>1b · Shared<\/h2>/);
  assert.ok(html.includes("33:1350"));
  // Wide and Narrow each show all 8 `active` values; each also shows an empty cart.
  assert.equal(html.match(/<header[^>]*data-active="/g).length, 18);
  assert.equal(html.match(/aria-label="Giỏ hàng"/g).length, 2);
  assert.match(html, /aria-label="Giỏ hàng \(2\)"/);
});

test("src/ui has no hex outside tokens", () => {
  const files = readdirSync(new URL("src/ui/", root), { recursive: true })
    .map((name) => name.replaceAll("\\", "/"))
    .filter((name) => /\.(ts|tsx|css)$/.test(name) && name !== "theme/tokens.ts");
  assert.ok(files.length > 0);
  const offenders = files.filter((name) =>
    /#[0-9a-fA-F]{3,8}\b/.test(readFileSync(new URL(`src/ui/${name}`, root), "utf8")),
  );
  assert.deepEqual(offenders, []);
});

test("eslint blocks legacy imports in src/ui and app/ui-preview", async () => {
  const eslint = new ESLint({ cwd: fileURLToPath(root) });
  const cases = [
    ["src/ui/x.tsx", "@/components/UI"],
    ["src/ui/x.tsx", "@/components/store/StorePrimitives"],
    ["src/ui/x.tsx", "@/screens/Store"],
    ["src/ui/x.tsx", "@/state/NFVContext"],
    ["app/ui-preview/x.tsx", "@/context/SiteSettingsContext"],
    ["src/ui/x.tsx", "../../components/UI"],
    ["src/ui/shared/x.tsx", "../../screens/Store"],
    ["src/ui/shared/x.tsx", "../../state/NFVContext"],
    ["src/ui/commerce/store/x.tsx", "../../../context/SiteSettingsContext"],
    ["app/ui-preview/x.tsx", "../../src/components/store/StorePrimitives"],
    ["src/ui/x.tsx", "@/components"],
    ["src/ui/x.tsx", "@/account"],
    ["src/ui/x.tsx", "@/account/session-api"],
    ["src/ui/x.tsx", "@/auth"],
    ["src/ui/x.tsx", "@/store"],
    ["src/ui/x.tsx", "@/hooks"],
    ["src/ui/x.tsx", "@/screens"],
    ["src/ui/x.tsx", "@/state"],
    ["src/ui/x.tsx", "@/context"],
    ["src/ui/x.tsx", "@/data/x"],
    ["src/ui/x.tsx", "@/config/site-brand"],
    ["src/ui/x.tsx", "@/types"],
    ["src/ui/x.tsx", "../components"],
    ["src/ui/shared/x.tsx", "../../auth/AuthProvider"],
    ["src/ui/shared/x.tsx", "../../account"],
    ["src/ui/commerce/store/x.tsx", "../../../store/x"],
    ["src/ui/commerce/store/x.tsx", "../../../hooks"],
    // From a file directly in src/ui, one level up is src/.
    ["src/ui/x.tsx", "../store/x"],
    ["src/ui/x.tsx", "../account"],
    ["src/ui/x.ts", "../account/session-api"],
  ];
  for (const [filePath, source] of cases) {
    const [result] = await eslint.lintText(`import { Button } from "${source}";\nButton;\n`, {
      filePath,
    });
    assert.ok(
      result.messages.some((message) => message.ruleId === "no-restricted-imports"),
      `${filePath} may import ${source}`,
    );
  }
});

test("eslint allows local src/ui imports", async () => {
  const eslint = new ESLint({ cwd: fileURLToPath(root) });
  for (const source of [
    "./components/Card",
    "../../theme/components",
    "../../theme/components/Card",
    "../store/ProductCard",
    "../account/AddressCard",
    "@/ui/theme/tokens",
    "@/lib/format",
  ]) {
    const [result] = await eslint.lintText(`import { Button } from "${source}";\nButton;\n`, {
      filePath: "src/ui/commerce/cart/x.tsx",
    });
    assert.deepEqual(
      result.messages.filter((message) => message.ruleId === "no-restricted-imports"),
      [],
      source,
    );
  }
});
