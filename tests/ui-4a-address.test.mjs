// The address form as the customer uses it: typing, choosing, saving, losing the connection.
import assert from "node:assert/strict";
import { test } from "node:test";
import { AREAS, deferred, savedAddress, withAddressTab } from "./helpers/address-tab.mjs";

const SAVE = "Lưu địa chỉ";

test("choosing another province clears the ward", async (t) => {
  await withAddressTab(t, {}, async (page) => {
    await page.edit();
    assert.equal(page.field("ward_code").value, "Phường Thanh Xuân");
    await page.choose("province_code", "dak lak");
    assert.equal(page.code("province_code"), "66");
    assert.equal(page.code("ward_code"), "");
    assert.equal(page.field("ward_code").value, "");
    assert.ok(page.button(SAVE).disabled);
    await page.choose("ward_code", "tuy hoa");
    assert.equal(page.code("ward_code"), "22015");
    assert.ok(!page.button(SAVE).disabled);
  });
});

test("choosing the same province again keeps the ward", async (t) => {
  await withAddressTab(t, {}, async (page) => {
    await page.edit();
    await page.choose("province_code", "ha noi");
    assert.equal(page.code("ward_code"), "11");
  });
});

test("typing 'thanh xuan' finds 'Thanh Xuân', and 'dong da' finds 'Đống Đa'", async (t) => {
  await withAddressTab(t, {}, async (page) => {
    await page.edit();
    await page.type("ward_code", "thanh xuan");
    assert.deepEqual(page.options("ward_code"), ["Phường Thanh Xuân"]);
    await page.type("ward_code", "  DONG   da ");
    assert.deepEqual(page.options("ward_code"), ["Phường Đống Đa"]);
    await page.key(page.field("ward_code"), "Enter");
    assert.equal(page.code("ward_code"), "12");
  });
});

test("text that matches nothing never becomes a value", async (t) => {
  await withAddressTab(t, {}, async (page) => {
    await page.edit();
    await page.type("address", "Nhà mới");
    await page.type("ward_code", "không có thật");
    assert.equal(page.listText("ward_code"), "Không tìm thấy khu vực phù hợp");
    // Enter must not send the form with the ward chosen before.
    assert.equal(await page.key(page.field("ward_code"), "Enter"), false);
    await page.blur("ward_code");
    assert.equal(page.field("ward_code").value, "Phường Thanh Xuân");
    assert.equal(page.code("ward_code"), "11");
    assert.equal(page.saves.length, 0);
  });
});

test("the ward waits for a province, and says so", async (t) => {
  await withAddressTab(t, { address: null }, async (page) => {
    assert.match(page.pane().textContent, /Chưa có địa chỉ/);
    await page.edit();
    assert.equal(page.title(), "Thêm địa chỉ");
    assert.ok(page.field("ward_code").disabled);
    assert.equal(page.field("ward_code").placeholder, "Chọn tỉnh/thành phố trước");
    await page.choose("province_code", "Hà Nội");
    assert.ok(!page.field("ward_code").disabled);
    assert.equal(page.field("ward_code").placeholder, "Chọn xã/phường");
  });
});

test("the form asks for the location only, and limits the address to 500 characters", async (t) => {
  await withAddressTab(t, {}, async (page) => {
    await page.edit();
    const names = [...page.pane().querySelectorAll("input[name]")].map((input) => input.name);
    assert.deepEqual(names, ["province_code", "ward_code", "address"]);
    assert.equal(page.field("address").maxLength, 500);
    assert.equal(page.field("address").autocomplete, "street-address");
    const buttons = [...page.pane().querySelectorAll("form > :last-child button")];
    assert.deepEqual(
      buttons.map((button) => button.textContent),
      ["Hủy", SAVE],
    );
  });
});

test("a double press on save sends one request, and fields are locked while saving", async (t) => {
  const answer = deferred();
  await withAddressTab(
    t,
    { service: { saveShippingAddress: () => answer.promise } },
    async (page) => {
      await page.edit();
      await page.type("address", "25 Nguyễn Trãi");
      await page.submit(2);
      assert.equal(page.saves.length, 1);
      for (const name of ["province_code", "ward_code", "address"])
        assert.ok(page.field(name).disabled, name);
      assert.ok(page.button("Hủy").disabled);
      assert.ok(page.button(SAVE).disabled);
      await page.submit();
      assert.equal(page.saves.length, 1);
      await page.act(async () => answer.resolve(savedAddress));
      await page.settle();
      assert.equal(page.title(), "Địa chỉ");
    },
  );
});

test("a failed areas request offers retry and keeps the typed address", async (t) => {
  let fail = true;
  const getSupportedShippingAreas = async () => {
    if (fail) throw Error("network");
    return AREAS;
  };
  await withAddressTab(t, { service: { getSupportedShippingAreas } }, async (page) => {
    await page.edit();
    assert.deepEqual(page.alerts(), ["Không tải được khu vực giao hàng."]);
    assert.ok(page.field("province_code").disabled);
    await page.type("address", "Số 9");
    assert.ok(page.button(SAVE).disabled);
    await page.submit();
    assert.equal(page.saves.length, 0);
    fail = false;
    await page.press(page.pane().querySelector('button[aria-label="Thử lại"]'));
    assert.deepEqual(page.alerts(), []);
    assert.equal(page.field("address").value, "Số 9");
    assert.equal(page.field("province_code").value, "Hà Nội");
    assert.equal(page.field("ward_code").value, "Phường Thanh Xuân");
    assert.ok(!page.button(SAVE).disabled);
  });
});

test("a failed save keeps the form and shows the error, and a later mistake is marked", async (t) => {
  let fail = true;
  const saveShippingAddress = async () => {
    if (fail) throw Error("shipping_address_busy");
    return savedAddress;
  };
  await withAddressTab(t, { service: { saveShippingAddress } }, async (page) => {
    await page.edit();
    await page.type("address", "Số 9");
    await page.submit();
    assert.equal(page.title(), "Chỉnh sửa địa chỉ");
    assert.equal(page.field("address").value, "Số 9");
    assert.deepEqual(page.alerts(), ["Không thể lưu địa chỉ. Vui lòng kiểm tra và thử lại."]);
    await page.type("address", "  ");
    assert.deepEqual(page.alerts(), ["Vui lòng điền đầy đủ thông tin hợp lệ."]);
    assert.equal(page.field("address").getAttribute("aria-invalid"), "true");
    assert.notEqual(page.field("ward_code").getAttribute("aria-invalid"), "true");
    fail = false;
    await page.type("address", "Số 9");
    await page.submit();
    assert.equal(page.title(), "Địa chỉ");
    assert.deepEqual(page.alerts(), []);
  });
});

test("the focus follows into the form and back, and is never lost", async (t) => {
  await withAddressTab(t, {}, async (page) => {
    const onTitle = () => page.hasFocus(page.pane().querySelector("h2"));
    assert.ok(!onTitle());
    await page.edit();
    assert.ok(onTitle());
    await page.press(page.button("Hủy"));
    assert.equal(page.title(), "Địa chỉ");
    assert.ok(onTitle());
  });
});

test("an unsupported area warns and must be chosen again", async (t) => {
  const address = { ...savedAddress, isSupported: false };
  await withAddressTab(t, { address }, async (page) => {
    assert.match(page.alerts()[0], /không còn được hỗ trợ/);
    await page.edit();
    assert.equal(page.code("province_code"), "");
    assert.equal(page.field("address").value, savedAddress.detail);
    assert.ok(page.button(SAVE).disabled);
  });
});

test("the English form is in English", async (t) => {
  await withAddressTab(t, { locale: "en" }, async (page) => {
    assert.equal(page.title(), "Address");
    await page.edit();
    assert.equal(page.title(), "Edit address");
    assert.deepEqual(
      [...page.pane().querySelectorAll("label")].map((label) => label.textContent),
      ["Province / city *", "Ward / commune *", "Detailed address *"],
    );
    assert.ok(page.button("Save address") && page.button("Cancel"));
  });
});
