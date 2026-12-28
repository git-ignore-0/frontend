import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {loadAppModule} from "./helpers/load-ui-module.mjs";

const source=path=>readFileSync(new URL(`../${path}`,import.meta.url),"utf8");

test("cart and checkout select complete Vietnamese or English copy from the active locale",()=>{
 const {CHECKOUT_COPY}=loadAppModule("src/data/checkout-copy.ts");
 assert.deepEqual(Object.keys(CHECKOUT_COPY.en).sort(),Object.keys(CHECKOUT_COPY.vi).sort());
 for(const file of ["CheckoutDelivery","CheckoutMessage","CheckoutNote","CheckoutProducts","CheckoutSummary"])
  assert.match(source(`src/screens/store/checkout/${file}.tsx`),/CHECKOUT_COPY\[(checkout\.)?locale\]/,file);
 assert.match(source("src/screens/store/checkout/CheckoutDelivery.tsx"),/PHONE_ERROR_COPY\[locale\]/);
 const ui=source("src/components/UI.tsx");
 assert.match(ui,/locale==="en"\?"No image":"Chưa có ảnh"/);
 assert.match(ui,/locale==="en"\?`Decrease quantity/);
});

test("the shared pagination of older lists is localized",()=>{
 const pagedList=source("src/components/account/PagedList.tsx"),footer=source("src/components/account/ListPaginationFooter.tsx");
 assert.match(pagedList,/ListPaginationFooter/);
 assert.match(footer,/locale==="en"\?"Try again":"Thử lại"/);
 assert.match(footer,/locale==="en"\?`Load more \$\{count\} items`:`Xem thêm/);
 assert.match(footer,/Could not load more items/);
});

test("English checkout localizes integration fallbacks and the submit action",()=>{
 const context=source("src/state/NFVContext.tsx");
 const {CHECKOUT_COPY}=loadAppModule("src/data/checkout-copy.ts");
 assert.match(context,/ui\.locale==="en"\?`API is not connected: \$\{method\}`:`Chưa kết nối API: \$\{method\}`/);
 assert.match(context,/ui\.locale==="en"\?"Unable to complete the action\. Please try again\.":"Không thể thực hiện\. Vui lòng thử lại\."/);
 assert.equal(CHECKOUT_COPY.en.confirm,"Place order");
});

test("adding a product to the cart uses the active locale for its toast",()=>{
 const context=source("src/state/NFVContext.tsx");
 assert.match(context,/toast:ui\.locale==="en"\?"Added to cart":"Đã thêm vào giỏ"/);
});
