# Public website

## Routes and data ownership

`/` redirects to `/vi`.
Home uses `/<locale>`. Other localized pages end in `vi` or `en`.
See the [App Router](../app/) and [request locale handling](../src/lib/request-locale.ts).

| Feature                                 | Main routes                                                                                                 | Source                                                                             |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Home, About, Plants, and Animals        | `/<locale>`, `/about/<locale>`, `/plants/<locale>`, `/animals/<locale>`                                     | [Static content and translations](../src/data/)                                    |
| Workshops, Tracker, and Testimonials    | `/workshops/<locale>`, `/tracker/<locale>` (`?farm=<tracker id>` opens that farm), `/testimonials/<locale>` | [Workshop pages](../app/workshops/), [Next.js public API](../app/api/)             |
| Account and CSA round selections        | `/account/<locale>`, `/account/csa-rounds/<uuid>/<locale>`                                                  | [Account](../app/account/), [CSA selections](../src/screens/account-csa/)          |
| Store catalog, checkout, and orders     | `/store/<locale>`, `/store/checkout/<locale>`, `/store/orders/<uuid>/<locale>`                              | [Store](../app/store/), [checkout](../src/screens/Checkout.tsx)                    |
| CSA plan purchase and contract tracking | `/csa/purchase/<locale>`, `/csa/track/<locale>`                                                             | [CSA routes](../app/csa/), [plan purchase](../src/screens/csa/CsaPurchasePage.tsx) |

Django Core owns identity, dynamic content, pricing, inventory, quotas, and transaction status.
The frontend displays data, keeps track of the user's current selections, and sends requests through Next.js.
See the [Backend documentation](https://github.com/git-ignore-0/backend/blob/dev/docs/backend.md).

## Referral links

[Shared invitations](../app/share/ref/) at `/share/ref/<code>?locale=vi|en` serve Open Graph metadata.
An HTML refresh sends the visitor to [the referral route](../app/ref/), which redirects to the localized homepage.
For guests, the latest correctly formatted code is stored in an HttpOnly cookie for 30 days.
Dismissing [the invitation banner](../src/screens/home/ReferralBanner.tsx) hides it without clearing that code.
[Registration](../app/api/auth/register/) sends the code to Core for validation.
A successful sign-in or registration clears the matching invitation.
Signed-in visitors can open the referrals tab from the banner to review the invitation.

## Sign-in and BFF

- `/api/auth/*` uses OAuth Authorization Code with PKCE and the scope `profile email`.
  Next.js stores access and refresh tokens in an encrypted HttpOnly cookie.
  The website session is independent of Core, CMS, and Flarum sessions.
  See the [auth routes](../app/api/auth/) and [session management](../src/auth/server/session.ts).
- `/api/account/*` and `/api/store-orders/*` define the allowed resources, methods, and authorization for each route.
  Mutations check Origin and `X-NFV-Public-Request: 1`.
  Private responses use `Cache-Control: private, no-store`.
  See the [Account BFF](../src/account/bff-path.ts) and [Store BFF](../src/store/order-bff.ts).
- Account and Store bind requests to the session or guest context.
  The client discards responses for a session that has changed. The website reads profiles from `/api/v1/me`, and users edit them in Core.
  Returning to the browser tab checks the session behind the page. Private pages hide only when the cookies show another session or the browser restores an old page.
  An unchanged session keeps the page. The points, gifts, referrals and address on screen are then read again without a loading state, and data of other tabs is read again when they next open. The xu are read again each time their tab opens, as orders add and spend them.
  See the [session context](../src/auth/public-session-context.ts) and [Account profile](../src/screens/account/ProfileTab.tsx).
- The account's "Xu của tôi" tab (`/account/<locale>?tab=coins`) only shows the coins: Core owns the balance, and 1 xu pays 1 VND. The tab builds each line's text from the `kind` and the order code, and gives a `kind` it does not know a general name. A line opens its order at `/store/orders/<id>/<locale>?from=coins`, so the way back leads to the coins; a deleted order has no `order.id`, so its line opens nothing. Deploy the Backend with `GET /api/v1/coins` first.
  See the [tab](../src/screens/account/CoinsTab.tsx) and its [service](../src/account/coins-service.ts).

## Content, caching, and static assets

- Next.js reads site settings, Workshops, Tracker, and Testimonials from `CONTENT_API_ORIGIN`.
  When a translation is unavailable, use the `content_locale` returned by Core. Detail pages handle missing records and load failures separately.
  See the [content routes](../app/api/) and [Workshop reader](../src/lib/workshop-server.ts).
- Cached content readers use a TTL of 300 seconds in production.
  Core expires cache entries by tag with an HMAC-signed `POST /api/revalidate`.
  See the [revalidation route](../app/api/revalidate/route.ts) and [tag list](../src/lib/revalidate-request.ts).
- The frontend serves logos and editorial images from `/images/`. Core supplies dynamic images.
  Metadata, the sitemap, and share URLs use the public origin.
  See the [local images](../public/images/), [absolute URL configuration](../src/config/site-brand.ts), and [sitemap](../app/sitemap.ts).

## Store

- Products may have an optional subtitle, independent of the short description. Catalog cards show it below the name (up to two lines); product detail shows the full text below the heading and before the price. Empty subtitles are hidden. Name and subtitle use the same resolved translation. The [product parser](../src/store/store-model.ts) accepts old responses and saved cart products without the field as an empty subtitle, and validates present subtitles as strings of at most 150 Unicode code points. See the [Backend contract](https://github.com/git-ignore-0/backend/blob/dev/docs/backend.md#product-subtitles).
- The cart drawer checks each line again when it opens and keeps the buyer's quantity. A line whose price, stock or sale terms changed, or whose quantity no longer fits the stock, asks for Reload: that takes the new details and moves the quantity to the nearest one the product allows. A line now sold another way, out of stock or discontinued can only be removed. Checkout waits while lines are checked and stays blocked above 50 lines or with any line that needs attention.
  See the [cart view](../src/store/cart-drawer-view.ts) and [cart drawer](../src/screens/store/CartDrawer.tsx).
- The catalog and orders use Commerce Contract 2.
  At checkout, the frontend gets a fresh quote from Core to confirm prices, inventory, quotas, the address, the delivery date, and fees before placing the order. Store orders have no payment choice: checkout states that the customer pays on delivery, in cash or by bank transfer. A signed-in buyer may type one discount code; guests see the field disabled with a sign-in link. The code is priced only by Core's quote, so the total stays `—` until that quote arrives. A code refused by the quote or the checkout (including the 429 throttle on a key never sent before) is explained under the field and dropped from the request, and the order can be placed without it. After an unknown checkout outcome, a 429 keeps the saved key and payload. If the replay requires a new quote, checkout restores the code for that buyer and requests a fresh discount before a new order. Order detail shows only current amounts in the payment summary. When preparation changes the order total, the Products section compares the original and final totals. See [discount field](../src/ui/commerce/checkout/VoucherField.tsx).
  See the [contract](../src/store/store-contract.ts), [quote](../src/store/store-quote.ts), [checkout logic](../src/store/use-checkout.ts) (with the [guest](../src/store/use-checkout-guest.ts), [address](../src/store/use-checkout-address.ts), [buy again](../src/store/use-buy-again-source.ts) and [resume](../src/store/use-checkout-continuation.ts) parts), and [checkout screen](../src/screens/Checkout.tsx).
- When only a guest's own details are missing, Place order stays pressable: a press marks the missing fields, focuses the first one, and sends nothing. While no delivery date is chosen, or anything else blocks the order, the button is disabled.
- A signed-in customer edits the delivery address inside the "Giao đến" card, with the same [form](../src/screens/account/AddressEditor.tsx) as the Account address tab. Saving updates the account's one address, and the order is priced for it; the date, note and discount code stay. The form is open from the start when the saved address is missing or cannot be delivered to. Place order is disabled until the address is saved or the change is cancelled. Only an account without a name or phone number is still sent to the account page. The CSA purchase flow still sends the customer to the Account address tab and back.
- A placed order opens its own page in place of the checkout, so Back does not return to an empty one. The checkout [hands over](../src/store/placed-order.ts) the order Core answered, for one minute and in memory only: the page shows it without another read and says once that it was placed. After a document load the page reads the order as usual, without that message.
- A signed-in buyer with xu pays with them by default, as many as the total allows, and can untick them. The balance is read together with the CSA quota. The request carries `expected_coins_used` only when some are used; Core answers `coins_changed` when the balance no longer gives that number, and the buyer accepts the new amount before ordering again. An order shows `coins_used` and `amount_due_vnd`; while Core still has a fully covered order as `unconfirmed`, the site says “Đã trả đủ bằng xu”. Deploy the Backend first. See [CheckoutSummary](../src/screens/store/checkout/CheckoutSummary.tsx) and the [order view](../src/screens/store/OrderDetailView.tsx).
- If the outcome of order placement is uncertain, keep the intent and idempotency key to reconcile the order or retry the original request unchanged. See [Checkout intent](../src/store/checkout-intent.ts).
- The checkout order note (`customer_note`, up to 120 characters) has its own card after the products, never sent to the price quote, kept only in the form and the pending intent, and starts empty for another buyer or a buy-again order. It is shown read-only in the order detail for the verified buyer; Core never returns it in lists or share links. See [note field](../src/ui/commerce/checkout/OrderNoteField.tsx) and [limits](../src/store/store-limits.ts).
- Account orders, guest orders, order lookup, and Share Link each have their own access rules. A guest who looked an order up can cancel it while it is `pending_review` (`lookup/cancel`, bound to the lookup cookie); a Share Link only reads.
  Share Link reads the token from the URL fragment and passes it in the BFF request body.
  See [order read access](../src/store/store-order-access.ts), [Share Link](../src/screens/store/SharedStoreOrderEntry.tsx), and [proxy configuration](development.md#local-development).
- Every order payload carries `placed_at` (the order date), `source` (`customer`, `admin` or `csa_round`), `allowed_actions`, the `ordered_*` figures for the order and each line, and the `confirmed_at`, `prepared_at` and `shipping_at` timestamps; the [parser](../src/store/store-order-model.ts) rejects a payload without them. `payment_method` (`bank_transfer`, `cash` or null) is set once the Admin records the payment, or to `coins` by Core when xu cover the whole order. The statuses are `pending_review`, `preparing`, `pending_delivery`, `shipping`, `delivered`, `completed`, `cancelled` and `returned`; one [mapping](../src/store/store-order-presentation.ts) holds their labels and badge colours. Once NFV finalizes an order, a changed line shows its ordered figure beside the final one, a changed total shows as `ordered → current`, and the cancellation reason is shown. `payment_status` is `not_required`, `unconfirmed`, `received` or `refunded` (a cancelled order whose money went back; the method stays shown). While Core sends `payment_qr` (the order is `pending_delivery`, `shipping` or `delivered`, unpaid, and an account is set up) the detail page shows the bank details and VietQR with the order code as transfer content, for the owner, a guest lookup and Share Link alike; the parser rejects a QR on a paid order or one that does not match `amount_due_vnd`. Orders show no deadline countdown, transfer report or refund request; the customer may pay as soon as the order is ready, or after delivery. The cancel button appears only when `allowed_actions` contains `cancel` (a customer's `pending_review` order); Share Link is read-only. The order list and detail label Admin-created orders "Admin tạo", and the account order filter offers every status. The list [loads on by itself](../src/hooks/useOrdersList.ts) while scrolling, keeps an answer for a minute, refreshes when it comes back into view, and restores its filter and pages after a reload. In the account an order opens [below the list](../src/screens/account/AccountLevels.tsx), beside the account menu, at `/store/orders/<uuid>/<locale>` without loading a document; the list stays mounted, shows a newer state of the order just seen at once, and reads again in the background only when that order changed. The [same screen](../src/screens/store/StoreOrderDetail.tsx) stands on its own for a guest, a lookup and a Share Link. Cancelling asks once; a return is requested in a dialog.
- The buyer returns one product or several from the page of a completed order, while Core lists `request_return` (owner only, 48 hours from completion). The [dialog](../src/screens/store/ReturnRequest.tsx) takes the products with their quantities, a reason and 1 to 3 photos, sent as multipart with `lines` as JSON. A partial return keeps the order `completed` with `partially_returned: true`; the timeline says “Đã trả một phần”. Only the owner receives `return_request`. It fills the “Trả hàng” [card](../src/screens/store/ReturnStatus.tsx) below the status: what was sent while the shop has not answered, what each product gave once accepted, or the reason of a refusal with the contact of the shop. The page reads the order again every 30 seconds while a return waits. The list shows the same in a one-line [note](../src/store/store-order-presentation.ts). Deploy the Backend first: one without `lines` refuses the request.

## CSA

- Customers sign in to buy a plan, review their profile and address, and accept the terms.
  The server then creates one open purchase request for the account, holds any voucher, and the customer is sent to the request page.
  The purchase page only buys: when the account already has an open request it shows a dialog that links to that request instead.
  See the [CSA purchase API](../src/account/csa-service.ts) and [plan purchase page](../src/screens/csa/CsaPurchasePage.tsx).
- The request page (`/account/csa-requests/<code>/<locale>`) shows the bank details and QR, "I have transferred" and cancellation while the request is pending, and the outcome afterwards.
  My CSA lists every purchase request, open or closed, in its collapsed "Lịch sử mua" section; upcoming plans there are only scheduled memberships.
  No purchase state is kept in the browser: the account is the single source. Only the checkout draft (package, voucher and step) lives in `sessionStorage` so a customer can leave to edit their address and come back.
  See the [request page](../src/screens/account-csa/CsaRequestPage.tsx) and [purchase history](../src/screens/account-csa/AccountCsaPurchaseHistory.tsx).
- CSA selection requests include the round revision.
  If a conflict occurs, reload the data so users can review their selections. A draft belongs to the open CSA round.
  See the [selection API](../src/account/csa-rounds-service.ts) and [saving and confirming selections](../src/screens/account-csa/csa-round-submit.ts).

## Checks after changes

- Run the [frontend checks](development.md#checks) and select tests by route and domain in the [test suite](../tests/).
- During manual acceptance, review changes to OAuth, session switching across tabs, payments, or PDF downloads in a browser.
