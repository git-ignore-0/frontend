// The Address tab on the real account page, over a stand-in address service.
import { signedIn, withAccount } from "./account-page.mjs";
import { loadAppModule } from "./load-ui-module.mjs";

export const OWNER = "11111111-1111-4111-8111-111111111111";
export const CHECKOUT = "22222222-2222-4222-8222-222222222222";
export const CHECKOUT_KEY = "nfv_checkout_continuation_v1";

const ward = (code, name) => ({ code, name, shippingFeeVnd: "0" });
export const AREAS = [
  {
    code: "01",
    name: "Hà Nội",
    wards: [ward("11", "Phường Thanh Xuân"), ward("12", "Phường Đống Đa")],
  },
  { code: "66", name: "Đắk Lắk", wards: [ward("22015", "Phường Tuy Hoà")] },
];

export const savedAddress = {
  id: "address-1",
  name: "Người nhận",
  phone: "+84987654321",
  city: "Hà Nội",
  ward: "Phường Thanh Xuân",
  detail: "24 Nguyễn Trãi",
  provinceCode: "01",
  wardCode: "11",
  isSupported: true,
  isDefault: true,
};

export const storedCheckout = (change) => ({
  version: 1,
  id: CHECKOUT,
  owner: OWNER,
  createdAt: Date.now(),
  returnTo: "/store/checkout/vi",
  draft: { kind: "store", mode: "cart", buyAgainSessionId: null, deliveryDate: "", quota: {} },
  ...change,
});

/** A promise settled by the test. */
export function deferred() {
  let resolve, reject;
  const promise = new Promise((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

/**
 * @param options `address` is the saved address. `service` replaces calls of the address service.
 *   The rest goes to `withAccount`. Leaving for the checkout only changes the hash, which `left`
 *   reads: jsdom cannot open another page.
 */
export async function withAddressTab(
  t,
  { address = savedAddress, service = {}, locale = "vi", search = "?tab=address", ...options },
  run,
) {
  const saves = [];
  const continuation = loadAppModule("src/account/checkout-continuation.ts");
  await withAccount(
    t,
    {
      url: `/account/${locale}${search}`,
      auth: signedIn(OWNER),
      ...options,
      stubs: {
        ...options.stubs,
        "@/account/checkout-continuation": {
          ...continuation,
          checkoutResumeHref: (value) => `#${continuation.checkoutResumeHref(value)}`,
        },
        "@/account/shipping-service": {
          getShippingAddress: async () => address,
          getSupportedShippingAreas: async () => AREAS,
          ...service,
          saveShippingAddress: async (value) => {
            saves.push(value);
            return service.saveShippingAddress ? service.saveShippingAddress(value) : savedAddress;
          },
        },
      },
    },
    async (page) => {
      const { document, window, act, press } = page;
      const button = (text) =>
        [...page.pane().querySelectorAll("button")].find(
          (item) => item.textContent.trim() === text,
        );
      const field = (name) =>
        page.pane().querySelector(`input[name="${name}"]:not([type="hidden"])`) ??
        // Mantine gives a Select's name to its hidden input, which follows the visible one.
        page
          .pane()
          .querySelector(`input[type="hidden"][name="${name}"]`)
          ?.parentElement.querySelectorAll('input:not([type="hidden"])')[
          name === "ward_code" ? 1 : 0
        ];
      const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
      const key = async (input, name) => {
        let kept;
        await act(async () => {
          const event = new window.KeyboardEvent("keydown", {
            key: name,
            code: name,
            bubbles: true,
            cancelable: true,
          });
          input.dispatchEvent(event);
          kept = !event.defaultPrevented;
        });
        await settle();
        return kept;
      };
      const type = async (name, text) => {
        const input = field(name);
        const { set } = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value");
        await act(async () => {
          input.focus();
          set.call(input, text);
          input.dispatchEvent(new window.Event("input", { bubbles: true }));
        });
        await settle();
      };
      await run({
        ...page,
        saves,
        button,
        field,
        type,
        key,
        settle,
        /** Types into a list and takes the first match. */
        choose: async (name, text) => {
          await type(name, text);
          await key(field(name), "Enter");
        },
        code: (name) => document.querySelector(`input[type="hidden"][name="${name}"]`).value,
        /** The options of the open list, or `null` when it is closed. */
        options: (name) => {
          const list = document.getElementById(field(name).getAttribute("aria-controls"));
          return (
            list && [...list.querySelectorAll('[role="option"]')].map((item) => item.textContent)
          );
        },
        listText: (name) =>
          document.getElementById(field(name).getAttribute("aria-controls"))?.textContent,
        blur: async (name) => {
          await act(async () => field(name).blur());
          await settle();
        },
        /** Submits the form `times` times before the page can react. */
        submit: async (times = 1) => {
          const form = page.pane().querySelector("form");
          await act(async () => {
            for (let time = 0; time < times; time += 1)
              form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
          });
          await settle();
        },
        edit: () => press(button("Chỉnh sửa") ?? button("Thêm địa chỉ") ?? button("Edit")),
        title: () => page.pane().querySelector("h2").textContent,
        alerts: () =>
          [...page.pane().querySelectorAll('[role="alert"]')].map((item) => item.textContent),
        left: () => window.location.hash.slice(1),
      });
    },
  );
}
