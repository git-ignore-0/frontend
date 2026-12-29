import assert from "node:assert/strict";
import { test } from "node:test";
import { signedIn, withAccount } from "./helpers/account-page.mjs";
import { cssRules, declares } from "./helpers/css-rules.mjs";
import { parseHtml } from "./helpers/dom.mjs";
import { loadUiModule, React, renderUi } from "./helpers/load-ui-module.mjs";

const profiled = (profile) => {
  const auth = signedIn();
  return {
    ...auth,
    session: { ...auth.session, profile: { ...auth.session.profile, ...profile } },
  };
};
const details = (pane) =>
  [...pane.querySelectorAll("dl > div")].map((item) => [
    item.querySelector("dt").textContent,
    item.querySelector("dd").textContent,
    item.querySelector("dd").classList.contains("muted"),
  ]);

test("the profile shows its four details", async (t) => {
  const auth = profiled({
    name: "Nguyễn Văn An",
    email: "an@example.com",
    dateOfBirth: "1995-05-12",
  });
  await withAccount(t, { url: "/account/vi?tab=profile", auth }, async (page) => {
    assert.equal(page.pane().querySelector("h2").textContent, "Hồ sơ cá nhân");
    assert.deepEqual(details(page.pane()), [
      ["Họ và tên", "Nguyễn Văn An", false],
      ["Số điện thoại", "0901234567", false],
      ["Ngày sinh", "12/05/1995", false],
      ["Email đăng nhập", "an@example.com", false],
    ]);
  });
});

test("a missing detail says so, muted, in both languages", async (t) => {
  const auth = profiled({ name: "", phone: "", email: null, dateOfBirth: null });
  for (const [locale, expected] of [
    ["vi", ["Chưa cập nhật", "Chưa cập nhật", "Chưa cập nhật", "Chưa có email"]],
    ["en", ["Not available", "Not available", "Not available", "No email address"]],
  ])
    await withAccount(t, { url: `/account/${locale}?tab=profile`, auth }, async (page) => {
      const shown = details(page.pane());
      assert.deepEqual(
        shown.map(([, value]) => value),
        expected,
      );
      assert.ok(shown.every(([, , muted]) => muted));
    });
});

test("the profile is read-only and its edit link returns to this tab", async (t) => {
  for (const [locale, label] of [
    ["vi", "Chỉnh sửa"],
    ["en", "Edit"],
  ])
    await withAccount(t, { url: `/account/${locale}?tab=profile` }, async (page) => {
      const links = page.pane().querySelectorAll("a, button, input");
      assert.equal(links.length, 1);
      assert.equal(links[0].textContent, label);
      assert.equal(
        links[0].getAttribute("href"),
        `/api/auth/account?returnTo=${encodeURIComponent(`/account/${locale}?tab=profile`)}`,
      );
    });
});

test("ProfileDetails is a description list that wraps long values and stacks when narrow", () => {
  const { ProfileDetails } = loadUiModule("src/ui/commerce/account/ProfileDetails.tsx");
  const body = parseHtml(
    renderUi(React.createElement(ProfileDetails, { items: [{ label: "Email", value: "a@b.c" }] })),
  );
  assert.ok(body.querySelector("dl.card.large.root"));
  declares(cssRules("src/ui/shared/Card.module.css"), ".card", { "overflow-wrap": "anywhere" });
  const sheet = cssRules("src/ui/commerce/account/ProfileDetails.module.css");
  assert.deepEqual(
    sheet
      .filter(({ selectors }) => selectors.includes(".root"))
      .map(({ declarations }) => declarations["grid-template-columns"]),
    ["repeat(2, minmax(0, 1fr))", "minmax(0, 1fr)"],
  );
});
