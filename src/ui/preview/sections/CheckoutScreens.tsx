"use client";

import { Button } from "@mantine/core";
import { useState } from "react";
import {
  CheckoutCard,
  CheckoutLayout,
  CheckoutRecipient,
} from "../../commerce/checkout/CheckoutLayout";
import { PaymentOption } from "../../commerce/checkout/PaymentOption";
import { DeliveryDateSelector } from "../../commerce/checkout/DeliveryDateSelector";
import { GuestBuyerForm, type GuestBuyerValue } from "../../commerce/checkout/GuestBuyerForm";
import { OrderNoteField } from "../../commerce/checkout/OrderNoteField";
import { ProductRow } from "../../commerce/checkout/ProductRow";
import { VoucherField } from "../../commerce/checkout/VoucherField";
import { OrderProducts, OrderRows, type OrderRow } from "../../commerce/order/OrderDetail";
import text from "../../shared/Text.module.css";
import { ADDRESS_LABELS, PROVINCES } from "./address-samples";

export type CheckoutCase = "member" | "guest" | "guestMissing" | "csa" | "companion" | "invalid";

const WEEKDAYS = ["T6", "T7", "CN", "T2", "T3", "T4", "T5", "T6"];

/** `""` chooses none. */
const FIRST_DATE: Partial<Record<CheckoutCase, string>> = { invalid: "", companion: "18" };

function Dates({ kind }: { kind: CheckoutCase }) {
  const [value, setValue] = useState(FIRST_DATE[kind] ?? "12");
  const invalid = kind === "invalid" && !value;
  return (
    <DeliveryDateSelector
      groupLabel="Ngày giao dự kiến"
      dates={WEEKDAYS.map((weekday, index) => {
        const day = String(11 + index);
        const note = kind === "companion" && day === "18" ? "Miễn phí" : undefined;
        return {
          value: day,
          weekday,
          date: `${day}/12`,
          note,
          label: [`${weekday} ${day}/12`, note].filter(Boolean).join(", "),
        };
      })}
      value={value || undefined}
      error={invalid ? "Ngày đã chọn không còn hợp lệ. Vui lòng chọn lại." : undefined}
      onChange={setValue}
    />
  );
}

function Guest({ missing }: { missing: boolean }) {
  const [value, setValue] = useState<GuestBuyerValue>({
    name: missing ? "" : "Nguyễn Văn An",
    phone: { value: missing ? "" : "0901234567", entry: "ready" },
    provinceCode: "01",
    wardCode: missing ? "" : "11",
    address: "24 đường Nguyễn Trãi",
  });
  return (
    <GuestBuyerForm
      value={value}
      provinces={PROVINCES}
      wards={PROVINCES.find(({ code }) => code === value.provinceCode)?.wards ?? []}
      labels={{
        ...ADDRESS_LABELS,
        name: "Họ và tên *",
        namePlaceholder: "Họ và tên",
        phone: "Số điện thoại *",
        phonePlaceholder: "Số điện thoại",
      }}
      nameMaxLength={100}
      errors={{ name: missing && !value.name, wardCode: missing && !value.wardCode }}
      phoneErrors={{ invalid: "Số điện thoại không hợp lệ", required: "Nhập số điện thoại" }}
      phoneMissing={missing}
      message={missing ? "Vui lòng điền đủ thông tin nhận hàng." : undefined}
      onChange={(change) => setValue((current) => ({ ...current, ...change }))}
      onRetryAreas={() => {}}
    />
  );
}

function Note() {
  const [note, setNote] = useState("");
  return (
    <CheckoutCard title="Ghi chú đơn hàng">
      <OrderNoteField
        label="Ghi chú đơn hàng"
        value={note}
        countText={`${note.length}/120`}
        error={note.length > 120 ? "Ghi chú không được vượt quá 120 ký tự." : undefined}
        onChange={setNote}
      />
    </CheckoutCard>
  );
}

function Voucher({ guest }: { guest: boolean }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  return (
    <VoucherField
      value={code}
      labels={{
        field: "Mã giảm giá",
        placeholder: "Nhập mã giảm giá",
        apply: "Áp dụng",
        clear: "Bỏ mã",
      }}
      disabled={guest}
      canApply
      error={error}
      signIn={guest ? { label: "Đăng nhập để dùng mã giảm giá.", href: "#sign-in" } : undefined}
      onChange={(value) => {
        setCode(value);
        setError(undefined);
      }}
      onClear={() => {
        setCode("");
        setError(undefined);
      }}
      onApply={() => setError("Mã giảm giá không hợp lệ.")}
    />
  );
}

const TOTALS: Partial<Record<CheckoutCase, string>> = {
  csa: "95.000đ",
  companion: "75.000đ",
  invalid: "—",
};

function rows(kind: CheckoutCase): OrderRow[] {
  const shipping: Partial<OrderRow> =
    kind === "companion"
      ? { value: "Miễn phí", caption: "Giao kèm đợt CSA" }
      : { value: kind === "invalid" ? "—" : "20.000đ" };
  return [
    { label: "Tiền hàng", value: "155.000đ" },
    ...(kind === "csa" || kind === "companion"
      ? [{ label: "CSA thanh toán", value: "−80.000đ" }]
      : []),
    { label: "Phí giao hàng", value: "", ...shipping },
    { label: "Tổng đơn hàng", value: TOTALS[kind] ?? "175.000đ", kind: "total", divided: true },
  ];
}

/** The whole checkout in one of the cases Figma draws, with the note and the code it does not. */
export function CheckoutScreen({ kind }: { kind: CheckoutCase }) {
  const guest = kind === "guest" || kind === "guestMissing";
  const [csa, setCsa] = useState(true);
  return (
    <CheckoutLayout
      title="Đặt nông sản"
      back={{ label: "Cửa hàng", href: "/store/vi", onClick: (event) => event.preventDefault() }}
      main={
        <>
          <CheckoutCard
            title="Giao đến"
            action={
              !guest && (
                <Button variant="outline" miw={112}>
                  Sửa địa chỉ
                </Button>
              )
            }
          >
            {guest ? (
              <Guest missing={kind === "guestMissing"} />
            ) : (
              <CheckoutRecipient
                contact="Nguyễn Văn An · 0901234567"
                address="24 đường Nguyễn Trãi, phường Thanh Xuân, Hà Nội"
              />
            )}
          </CheckoutCard>
          <CheckoutCard title="Ngày giao dự kiến">
            <Dates kind={kind} />
          </CheckoutCard>
          <CheckoutCard title="Sản phẩm" close>
            <OrderProducts>
              <li>
                <ProductRow
                  name="Cải xanh"
                  imageSrc="/ui-preview/gallery-1.jpg"
                  quantityText="3 × 500 g"
                  amountText="120.000đ"
                />
                {(kind === "csa" || kind === "companion") && (
                  <PaymentOption
                    label={csa ? "Dùng 2 điểm CSA · còn trả 40.000đ" : "Dùng quyền lợi CSA"}
                    checked={csa}
                    onChange={setCsa}
                  />
                )}
              </li>
              <li>
                <ProductRow
                  name="Cà chua"
                  imageSrc="/ui-preview/gallery-2.jpg"
                  quantityText="1 × 1 kg"
                  amountText="35.000đ"
                />
              </li>
            </OrderProducts>
          </CheckoutCard>
          <Note />
        </>
      }
      side={
        <CheckoutCard title="Đơn hàng của bạn">
          <Voucher guest={guest} />
          <OrderRows rows={rows(kind)} />
          <p className={text.muted}>Thanh toán khi nhận hàng (tiền mặt hoặc chuyển khoản).</p>
          <Button fullWidth disabled={kind === "invalid"}>
            Đặt hàng
          </Button>
        </CheckoutCard>
      }
    />
  );
}
