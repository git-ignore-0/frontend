"use client";

import { useId, useState, type ReactNode } from "react";
import { CartItem, type CartItemState } from "../../commerce/cart/CartItem";
import { QuantitySelector } from "../../commerce/cart/QuantitySelector";
import { WeightInput } from "../../commerce/cart/WeightInput";
import { nfvTokens } from "../../theme/tokens";
import { PreviewFrame } from "../PreviewFrame";
import classes from "./CartPreview.module.css";

const LABELS = { decrease: "Giảm số lượng", increase: "Tăng số lượng" };

function Cell({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className={classes.cell}>
      <span className={classes.caption}>{name}</span>
      {children}
    </div>
  );
}

function Quantity({ initial }: { initial: number }) {
  const [value, setValue] = useState(initial);
  return (
    <QuantitySelector
      value={value}
      min={1}
      max={5}
      limitMessage="Tối đa 5 sản phẩm"
      labels={LABELS}
      onChange={setValue}
    />
  );
}

function Weight({ initial, error }: { initial: string; error?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <WeightInput
      value={value}
      unitLabel="kg"
      label="Khối lượng"
      decimalSeparator=","
      error={error}
      onChange={setValue}
    />
  );
}

const ITEM_LABELS = {
  remove: "Xóa",
  reload: "Tải lại",
  reloading: "Đang xử lý…",
  imagePlaceholder: "Ảnh",
};

function UnitItem() {
  const [value, setValue] = useState(2);
  const metaId = useId();
  return (
    <CartItem
      name="Cải xanh"
      state="ready"
      metaId={metaId}
      metaText="Tối đa 20 gói"
      priceText="20.000 ₫ / gói"
      totalText={`${(value * 20000).toLocaleString("vi-VN")} ₫`}
      labels={ITEM_LABELS}
      onRemove={() => {}}
      control={
        <QuantitySelector
          value={value}
          min={1}
          max={20}
          labels={LABELS}
          describedBy={metaId}
          onChange={setValue}
        />
      }
    />
  );
}

// The total and the validity are fixed per cell: parsing belongs to the screen.
function WeightItem({ initial, state }: { initial: string; state: CartItemState }) {
  const [value, setValue] = useState(initial);
  const metaId = useId();
  return (
    <CartItem
      name="Cà chua"
      state={state}
      metaId={metaId}
      metaText="0,5 – 5 kg"
      priceText="35.000 ₫ / kg"
      totalText="17.500 ₫"
      labels={ITEM_LABELS}
      onRemove={() => {}}
      control={
        <WeightInput
          value={value}
          unitLabel="kg"
          label="Khối lượng"
          decimalSeparator=","
          invalid={state === "weightInvalid"}
          describedBy={metaId}
          onChange={setValue}
        />
      }
    />
  );
}

function StaleItem({
  state,
  message,
  reloading,
}: {
  state: CartItemState;
  message: string;
  reloading?: boolean;
}) {
  return (
    <CartItem
      name="Cải xanh"
      state={state}
      message={message}
      control={null}
      reloading={reloading}
      labels={ITEM_LABELS}
      onRemove={() => {}}
      onReload={() => {}}
    />
  );
}

function CartItems() {
  return (
    <div className={classes.stack}>
      <Row name="Unit">
        <UnitItem />
      </Row>
      <Row name="Weight">
        <WeightItem initial="0,5" state="ready" />
      </Row>
      <Row name="Changed">
        <StaleItem state="changed" message="Thông tin thay đổi" />
      </Row>
      <Row name="RefreshError">
        <StaleItem state="refreshError" message="Không tải được sản phẩm" />
      </Row>
      <Row name="RefreshError · đang tải lại">
        <StaleItem state="refreshError" message="Không tải được sản phẩm" reloading />
      </Row>
      <Row name="Unavailable">
        <StaleItem state="unavailable" message="Ngừng bán" />
      </Row>
      <Row name="WeightInvalid">
        <WeightItem initial="0,25" state="weightInvalid" />
      </Row>
    </div>
  );
}

// CartItem fills its container, so these cells stretch.
function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <span className={classes.caption}>{name}</span>
      {children}
    </div>
  );
}

export function CartPreview() {
  return (
    <>
      <PreviewFrame title="QuantitySelector" figmaNode="7:46" width="narrow">
        <div className={classes.stack}>
          <Cell name="thường">
            <Quantity initial={2} />
          </Cell>
          <Cell name="ở mức tối thiểu">
            <Quantity initial={1} />
          </Cell>
          <Cell name="AtLimit">
            <Quantity initial={5} />
          </Cell>
        </div>
      </PreviewFrame>

      <PreviewFrame title="WeightInput" figmaNode="7:57" width="narrow">
        <div className={classes.stack}>
          <Cell name="thường (trống)">
            <Weight initial="" />
          </Cell>
          <Cell name="đã nhập">
            <Weight initial="1,5" />
          </Cell>
          <Cell name="Invalid">
            <Weight initial="0,25" error="0,5 – 5 kg" />
          </Cell>
        </div>
      </PreviewFrame>

      {/* The Wide drawer that holds the rows. */}
      <PreviewFrame
        title="CartItem · Drawer Wide"
        figmaNode="7:155"
        width={nfvTokens.layout.drawer.wide}
      >
        <CartItems />
      </PreviewFrame>

      <PreviewFrame title="CartItem · Narrow" figmaNode="7:155" width="narrow">
        <CartItems />
      </PreviewFrame>
    </>
  );
}
