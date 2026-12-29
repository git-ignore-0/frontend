import assert from "node:assert/strict";
import test from "node:test";
import { parseHtml } from "./helpers/dom.mjs";
import { loadAppModule, React, renderUi } from "./helpers/load-ui-module.mjs";

test("the referral button names the customer's referral page in both languages", () => {
  const { ReferralButton } = loadAppModule("src/shell/ReferralButton.tsx");
  for (const [locale, label] of [
    ["vi", "Giới thiệu bạn bè"],
    ["en", "Refer friends"],
  ]) {
    const link = parseHtml(renderUi(React.createElement(ReferralButton, { locale }))).querySelector(
      "a",
    );
    assert.equal(link.getAttribute("href"), `/account/${locale}?tab=referrals`);
    assert.equal(link.textContent, label);
  }
});

test("the referral button is for signed-in customers, away from private pages and open forms", () => {
  const { showsReferralButton } = loadAppModule("src/shell/referral-button.ts");
  const shows = (page, change) =>
    showsReferralButton({ page, overlayOpen: false, authenticated: true, ...change });
  for (const page of [
    "home",
    "about",
    "workshops",
    "plants",
    "animals",
    "tracker",
    "testimonials",
    "store",
    "product",
    "csa",
  ]) {
    assert.equal(shows(page), true, page);
    assert.equal(shows(page, { overlayOpen: true }), false, `${page} overlay`);
    assert.equal(shows(page, { authenticated: false }), false, `${page} guest`);
  }
  for (const page of [
    "account",
    "checkout",
    "order-detail",
    "order-share",
    "csa-round-selection",
    "csa-request",
    "success",
  ])
    assert.equal(shows(page), false, page);
});
