// What the Address tab keeps, saves and hands back to the checkout.
import assert from "node:assert/strict";
import { test } from "node:test";
import { signedIn } from "./helpers/account-page.mjs";
import {
  AREAS,
  CHECKOUT,
  CHECKOUT_KEY,
  deferred,
  OWNER,
  savedAddress,
  storedCheckout,
  withAddressTab,
} from "./helpers/address-tab.mjs";
import { loadAppModule } from "./helpers/load-ui-module.mjs";

const accountApi = loadAppModule("src/account/account-api.ts");
const SAVE = "Lưu địa chỉ";
const fromCheckout = (change) => ({
  search: `?tab=address&checkout=${CHECKOUT}`,
  stored: { [CHECKOUT_KEY]: storedCheckout(change) },
});
const checking = { status: "checking", session: null, error: "", lastConfirmedSubject: OWNER };

async function change(page) {
  await page.edit();
  await page.type("address", "25 Nguyễn Trãi");
}

test("the saved address shows its own recipient, not the profile's phone", async (t) => {
  await withAddressTab(t, {}, async (page) => {
    const shown = page.pane().textContent;
    assert.match(shown, /Người nhận.*0987654321.*24 Nguyễn Trãi, Phường Thanh Xuân, Hà Nội/);
    assert.doesNotMatch(shown, /0901234567|\+84/);
  });
});

test("save is offered only for a valid change; the phone's notation is not one", async (t) => {
  await withAddressTab(t, {}, async (page) => {
    await page.edit();
    assert.ok(page.button(SAVE).disabled);
    await page.submit();
    await page.type("address", "");
    assert.ok(page.button(SAVE).disabled);
    await page.submit();
    assert.equal(page.saves.length, 0);
    await page.type("address", "Nhà mới");
    assert.ok(!page.button(SAVE).disabled);
    await page.type("address", savedAddress.detail);
    assert.ok(page.button(SAVE).disabled);
  });
});

test("a save sends the reviewed fields and shows what the server answered", async (t) => {
  const saveShippingAddress = async () => ({ ...savedAddress, detail: "Địa chỉ của máy chủ" });
  await withAddressTab(t, { service: { saveShippingAddress } }, async (page) => {
    await change(page);
    await page.submit();
    const [{ provinceCode, wardCode, detail, address = detail }] = page.saves;
    assert.deepEqual([provinceCode, wardCode, address], ["01", "11", "25 Nguyễn Trãi"]);
    assert.match(page.pane().textContent, /Địa chỉ của máy chủ/);
    assert.equal(page.left(), "");
  });
});

test("only an explicit save or cancel returns to the checkout", async (t) => {
  await withAddressTab(t, fromCheckout(), async (page) => {
    assert.match(page.pane().querySelector('[role="status"]').textContent, /quay lại kiểm tra/);
    await change(page);
    assert.equal(page.left(), "");
    await page.submit();
    assert.equal(page.saves.length, 1);
    assert.equal(page.left(), `/store/checkout/vi?resume=${CHECKOUT}`);
  });
  for (const locale of ["vi", "en"]) {
    const returnTo = `/store/checkout/${locale === "vi" ? "en" : "vi"}`;
    await withAddressTab(t, { ...fromCheckout({ returnTo }), locale }, async (page) => {
      await page.edit();
      await page.press(page.button(locale === "vi" ? "Hủy" : "Cancel"));
      assert.equal(page.saves.length, 0);
      assert.equal(page.left(), `/store/checkout/${locale}?resume=${CHECKOUT}`);
      assert.ok(page.window.sessionStorage.getItem(CHECKOUT_KEY));
    });
  }
});

test("the back button returns to the checkout without editing", async (t) => {
  await withAddressTab(t, fromCheckout(), async (page) => {
    await page.press(page.button("Quay lại đặt hàng"));
    assert.equal(page.left(), `/store/checkout/vi?resume=${CHECKOUT}`);
  });
});

test("a failed or unsupported save keeps the draft and the checkout", async (t) => {
  for (const saveShippingAddress of [
    async () => {
      throw Error("shipping_address_busy");
    },
    async () => ({ ...savedAddress, isSupported: false }),
  ])
    await withAddressTab(
      t,
      { ...fromCheckout(), service: { saveShippingAddress } },
      async (page) => {
        await change(page);
        await page.submit();
        assert.equal(page.field("address").value, "25 Nguyễn Trãi");
        assert.equal(page.left(), "");
        assert.ok(page.window.sessionStorage.getItem(CHECKOUT_KEY));
        assert.match(page.alerts()[0], /Không thể lưu địa chỉ/);
      },
    );
});

test("a save that ends after a newer checkout began does not leave the page", async (t) => {
  const newer = storedCheckout({ id: "33333333-3333-4333-8333-333333333333" });
  await withAddressTab(t, fromCheckout(), async (page) => {
    await change(page);
    page.window.sessionStorage.setItem(CHECKOUT_KEY, JSON.stringify(newer));
    await page.submit();
    assert.equal(page.left(), "");
    assert.equal(JSON.parse(page.window.sessionStorage.getItem(CHECKOUT_KEY)).id, newer.id);
  });
});

test("an invalid checkout in the URL is removed, explained and never adopts another one", async (t) => {
  for (const id of ["malformed", "33333333-3333-4333-8333-333333333333"])
    await withAddressTab(
      t,
      { ...fromCheckout(), search: `?tab=address&checkout=${id}` },
      async (page) => {
        assert.equal(page.window.location.search, "?tab=address");
        assert.match(page.alerts()[0], /hết hạn hoặc được thay thế/);
        await page.edit();
        await page.press(page.button("Hủy"));
        assert.equal(page.left(), "");
        assert.ok(page.window.sessionStorage.getItem(CHECKOUT_KEY));
      },
    );
  await withAddressTab(t, {}, async (page) => {
    assert.equal(page.pane().querySelector('[role="status"]'), null);
    assert.deepEqual(page.alerts(), []);
  });
});

test("an unread address offers retry, not an empty address", async (t) => {
  let fail = true;
  const getShippingAddress = async () => {
    if (fail) throw Error("network");
    return savedAddress;
  };
  await withAddressTab(t, { service: { getShippingAddress } }, async (page) => {
    assert.match(page.alerts()[0], /Không thể tải thông tin/);
    assert.equal(page.button("Thêm địa chỉ"), undefined);
    fail = false;
    await page.press(page.pane().querySelector('button[aria-label="Thử lại"]'));
    assert.match(page.pane().textContent, /24 Nguyễn Trãi/);
    assert.ok(page.document.activeElement === page.pane().querySelector("h2"));
  });
});

test("the draft survives a session check, and is saved only over a confirmed address", async (t) => {
  const reads = [async () => savedAddress];
  await withAddressTab(
    t,
    { service: { getShippingAddress: () => (reads.length > 1 ? reads.pop() : reads[0])() } },
    async (page) => {
      const main = () => page.document.querySelector("main").outerHTML;
      await change(page);
      await page.setAuth(checking);
      assert.doesNotMatch(main(), /25 Nguyễn Trãi|0987654321|name="address"/);
      await page.setAuth({ ...checking, status: "error", error: "Máy chủ bận" });
      assert.doesNotMatch(main(), /25 Nguyễn Trãi|0987654321|name="address"/);

      const answer = deferred();
      reads.push(() => answer.promise);
      await page.setAuth(signedIn(OWNER));
      assert.equal(page.field("address").value, "25 Nguyễn Trãi");
      assert.ok(!page.field("address").disabled);
      assert.ok(page.button(SAVE).disabled);
      const [form, notice] = page.pane().querySelector("form").parentElement.children;
      assert.equal(form.tagName, "FORM");
      assert.equal(notice.dataset.state, "loadingInline");
      await page.submit();
      assert.equal(page.saves.length, 0);
      await page.act(async () => answer.resolve(savedAddress));
      await page.settle();
      assert.ok(!page.button(SAVE).disabled);

      await page.setAuth(signedIn("44444444-4444-4444-8444-444444444444"));
      assert.doesNotMatch(main(), /25 Nguyễn Trãi|name="address"/);
      await page.setAuth(signedIn(OWNER));
      assert.doesNotMatch(main(), /25 Nguyễn Trãi|name="address"/);
    },
  );
});

test("a save that ends after the account changed shows nothing to the new owner", async (t) => {
  const answer = deferred();
  let address = savedAddress;
  await withAddressTab(
    t,
    {
      ...fromCheckout(),
      service: {
        getShippingAddress: async () => address,
        saveShippingAddress: () => answer.promise,
      },
    },
    async (page) => {
      await change(page);
      await page.submit();
      address = { ...savedAddress, name: "Người khác", detail: "Nhà khác" };
      await page.setAuth(signedIn("44444444-4444-4444-8444-444444444444"));
      await page.act(async () => answer.resolve({ ...savedAddress, detail: "Riêng tư" }));
      await page.settle();
      assert.match(page.pane().textContent, /Người khác.*Nhà khác/);
      assert.doesNotMatch(page.document.body.textContent, /Riêng tư|Đã cập nhật địa chỉ/);
      assert.equal(page.left(), "");
    },
  );
});

test("a save that ends after the session was read again closes the form once the address is confirmed", async (t) => {
  for (const saved of [true, false]) {
    const answer = deferred();
    let address = savedAddress;
    await withAddressTab(
      t,
      {
        service: {
          getShippingAddress: async () => address,
          saveShippingAddress: () => answer.promise,
        },
      },
      async (page) => {
        await page.edit();
        await page.type("address", "25 Nguyễn Trãi ");
        await page.submit();
        await page.setAuth(signedIn(OWNER));
        assert.ok(page.field("address").disabled);
        await page.act(async () => {
          if (!saved) return answer.reject(Error("network"));
          address = { ...savedAddress, detail: "25 Nguyễn Trãi" };
          answer.resolve(address);
        });
        await page.settle();
        if (saved) {
          assert.equal(page.title(), "Địa chỉ");
          assert.match(page.pane().textContent, /25 Nguyễn Trãi/);
        } else {
          assert.equal(page.field("address").value, "25 Nguyễn Trãi ");
          assert.ok(!page.button(SAVE).disabled);
        }
      },
    );
  }
});

test("an area refused while saving is read again and is not offered any more", async (t) => {
  let reads = 0;
  const [province] = AREAS;
  const service = {
    getSupportedShippingAreas: async () =>
      ++reads === 1
        ? AREAS
        : [{ ...province, wards: province.wards.filter(({ code }) => code !== "11") }],
    saveShippingAddress: async () => {
      throw new accountApi.AccountApiError("shipping_area_unsupported", 400);
    },
  };
  const stubs = { "@/account/account-api": accountApi };
  await withAddressTab(t, { service, stubs }, async (page) => {
    await change(page);
    await page.submit();
    await page.settle();
    assert.equal(reads, 2);
    assert.equal(page.field("address").value, "25 Nguyễn Trãi");
    assert.equal(page.field("ward_code").value, "");
    assert.ok(page.button(SAVE).disabled);
  });
});

test("opening the form again soon does not read the areas again; a failed read is not kept", async (t) => {
  let reads = 0;
  const getSupportedShippingAreas = async () => {
    if (++reads === 1) throw Error("network");
    return AREAS;
  };
  await withAddressTab(t, { service: { getSupportedShippingAreas } }, async (page) => {
    for (const expected of [1, 2, 2]) {
      await page.edit();
      await page.settle();
      assert.equal(reads, expected);
      await page.press(page.button("Hủy"));
    }
    const { now } = Date;
    try {
      Date.now = () => now() + 61_000;
      await page.edit();
      await page.settle();
      assert.equal(reads, 3);
    } finally {
      Date.now = now;
    }
  });
});
