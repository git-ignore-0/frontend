import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {compactSource} from "./helpers/compact-source.mjs";

const source = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const context = source("src/state/NFVContext.tsx");
const checkout = compactSource("src/store/use-checkout.ts");
const checkoutGuest = compactSource("src/store/use-checkout-guest.ts");
const checkoutAddress = compactSource("src/store/use-checkout-address.ts");
const wardHook = source("src/hooks/useWardOptions.ts");

test("Checkout keeps its existing ward lookup", () => {
  assert.match(wardHook, /useEffect\(/);
  assert.match(wardHook, /loadWards\(city\)/);
  assert.match(wardHook, /retry:\(\)=>loadWards\(city,true\)/);
});

test("Ward fetch has in-flight de-duplication and separate ready/error statuses", () => {
  assert.match(context, /wardRequests\.current\.get\(province\)/);
  assert.match(context, /wardRequests\.current\.set\(province,request\)/);
  assert.match(context, /loadedWards\.current\.add\(province\)/);
  assert.match(context, /\[province\]:"ready"/);
  assert.match(context, /\[province\]:"error"/);
  assert.doesNotMatch(context, /catch\s*\{setData\(s=>\(\{\.\.\.s,wards:\{\.\.\.s\.wards,\[province\]:\[\]/);
});

test("Checkout validates a versioned saved address and supported shipping quote before submission", () => {
  assert.match(checkoutAddress, /const addressBlocked=[^;\n]*!address\.isSupported\b/);
  assert.match(checkout, /const ready=[^;\n]*\(authenticated\?!!address\?\.updatedAt&&!!address\.shippingAddressVersion&&!addressBlocked&&!missingContact:guestReview\.complete\)/);
  assert.match(checkout, /if\(!ready\|\|addressForm\|\|!selectedDay\|\|delivery\.invalidDate\|\|delivery\.calendarError\|\|requote\)return/);
  assert.match(checkoutGuest, /getShippingQuote\(provinceCode,wardCode\)/);
});

test("Checkout uses code-based guest addresses and sends only the applied voucher", () => {
  assert.match(checkoutGuest, /province_code:guestReview\.value\.provinceCode/);
  assert.match(checkoutGuest, /ward_code:guestReview\.value\.wardCode/);
  assert.match(checkout, /coupon_code:appliedCode/);
});

test("Concurrent API actions maintain per-key busy state and reject duplicate submissions", () => {
  assert.match(context, /activeActions=useRef\(new Map<string,number>\(\)\)/);
  assert.match(context, /activeActions\.current\.get\(key\)===epoch/);
  assert.match(context, /activeActions\.current\.set\(key,epoch\)/);
  assert.match(context, /busyKeys:\[\.\.\.s\.busyKeys\.filter\(item=>item!==key\),key\]/);
  assert.match(context, /busyKeys:s\.busyKeys\.filter\(item=>item!==key\)/);
  assert.doesNotMatch(context, /busy:null/);
  assert.match(checkout, /submitting\.current/);
  assert.match(checkout, /crypto\.randomUUID\(\)/);
  assert.match(checkout, /saveCheckoutIntent\(window.sessionStorage,attempt\)/);
});

test("Checkout uses the Store quote contract and explicitly handles stale quotes", () => {
  assert.match(checkout, /buildStoreQuote/);
  assert.match(checkout, /checkoutPayload/);
  assert.match(checkout, /reason instanceof AccountApiError&&\(checkoutDefinitelyRejected\(reason\)\|\|\(firstAttempt&&reason\.status===429\)\)/);
  assert.match(checkout, /setRequote\(refreshReason\)/);
});
