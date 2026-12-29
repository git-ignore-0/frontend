"use client";

import { Button } from "@mantine/core";
import { useId, useState, type ReactNode } from "react";
import { money } from "@/lib/format";
import { CartDrawer, CartList, type CartDrawerProps } from "../../commerce/cart/CartDrawer";
import { CartItem, type CartItemState } from "../../commerce/cart/CartItem";
import { QuantitySelector } from "../../commerce/cart/QuantitySelector";
import { WeightInput } from "../../commerce/cart/WeightInput";
import { SidePanelMessage } from "../../shared/SidePanel";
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

function UnitItem({ locked }: { locked?: boolean }) {
  const [value, setValue] = useState(2);
  const metaId = useId();
  return (
    <CartItem
      name="Cải xanh"
      state="ready"
      metaId={metaId}
      metaText="Tối đa 20 gói"
      priceText="20.000đ / gói"
      totalText={money(value * 20000)}
      labels={ITEM_LABELS}
      locked={locked}
      onRemove={() => {}}
      control={
        <QuantitySelector
          value={value}
          min={1}
          max={20}
          labels={LABELS}
          locked={locked}
          describedBy={metaId}
          onChange={setValue}
        />
      }
    />
  );
}

// The total and the validity are fixed per cell: parsing belongs to the screen.
function WeightItem({
  initial,
  state,
  locked,
}: {
  initial: string;
  state: CartItemState;
  locked?: boolean;
}) {
  const [value, setValue] = useState(initial);
  const metaId = useId();
  return (
    <CartItem
      name="Cà chua"
      state={state}
      metaId={metaId}
      metaText="0,5 – 5 kg"
      priceText="35.000đ / kg"
      totalText="17.500đ"
      labels={ITEM_LABELS}
      locked={locked}
      onRemove={() => {}}
      control={
        <WeightInput
          value={value}
          unitLabel="kg"
          label="Khối lượng"
          decimalSeparator=","
          invalid={state === "weightInvalid"}
          locked={locked}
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

const DRAWER_LABELS = {
  close: "Đóng giỏ hàng",
  subtotal: "Tiền hàng",
  checkout: "Tiến hành đặt hàng",
  checking: "Đang kiểm tra…",
  processing: "Đang xử lý…",
  continue: "Tiếp tục mua sắm",
};

type DrawerSample = Pick<CartDrawerProps, "title" | "children" | "subtotalText" | "checkout"> & {
  statusText?: string;
};

const readyLines = (locked?: boolean) => [
  <UnitItem key="unit" locked={locked} />,
  <WeightItem key="weight" initial="0,5" state="ready" locked={locked} />,
];

// The ten Figma states of Cart / States 58:2294; the drawer switches to full width below 768.
const DRAWER_SAMPLES: Record<string, DrawerSample> = {
  "Giỏ hợp lệ": {
    title: "Giỏ hàng (2)",
    subtotalText: "57.500đ",
    checkout: "ready",
    children: <CartList>{readyLines()}</CartList>,
  },
  "Giỏ trống": {
    title: "Giỏ hàng (0)",
    subtotalText: "0đ",
    checkout: "blocked",
    children: (
      <SidePanelMessage
        state="empty"
        title="Giỏ hàng trống"
        description="Chọn nông sản để thêm vào giỏ hàng."
      />
    ),
  },
  "Đang tải giỏ": {
    title: "Giỏ hàng",
    subtotalText: "—",
    checkout: "blocked",
    children: <SidePanelMessage state="loading" title="Đang tải giỏ hàng…" />,
  },
  "Đang kiểm tra sản phẩm": {
    title: "Giỏ hàng (2)",
    subtotalText: "57.500đ",
    checkout: "checking",
    children: <CartList>{readyLines(true)}</CartList>,
  },
  "Thông tin thay đổi": {
    title: "Giỏ hàng (2)",
    subtotalText: "—",
    checkout: "blocked",
    children: (
      <CartList>
        {[
          <StaleItem key="changed" state="changed" message="Thông tin thay đổi" />,
          <UnitItem key="unit" />,
        ]}
      </CartList>
    ),
  },
  "Hết hàng / ngừng bán": {
    title: "Giỏ hàng (3)",
    subtotalText: "—",
    checkout: "blocked",
    children: (
      <CartList>
        {[
          <StaleItem key="out" state="unavailable" message="Hết hàng" />,
          <StaleItem key="gone" state="unavailable" message="Ngừng bán" />,
          // The longest reason, to see it wrap in the fixed row.
          <StaleItem
            key="mode"
            state="unavailable"
            message="Phương thức bán đã thay đổi. Vui lòng xóa sản phẩm và chọn lại."
          />,
        ]}
      </CartList>
    ),
  },
  "Lỗi kiểm tra sản phẩm": {
    title: "Giỏ hàng (2)",
    subtotalText: "—",
    checkout: "blocked",
    children: (
      <CartList>
        {[
          <StaleItem key="error" state="refreshError" message="Không tải được sản phẩm" />,
          <UnitItem key="unit" />,
        ]}
      </CartList>
    ),
  },
  "Khối lượng chưa hợp lệ": {
    title: "Giỏ hàng (2)",
    subtotalText: "—",
    checkout: "blocked",
    children: (
      <CartList>
        {[
          <UnitItem key="unit" />,
          <WeightItem key="weight" initial="0,25" state="weightInvalid" />,
        ]}
      </CartList>
    ),
  },
  "Quá 50 sản phẩm": {
    title: "Giỏ hàng (51)",
    subtotalText: "2.040.000đ",
    statusText: "Tối đa 50 sản phẩm · Xóa bớt",
    checkout: "blocked",
    children: (
      <CartList>
        {Array.from({ length: 51 }, (_, index) => (
          <UnitItem key={index} />
        ))}
      </CartList>
    ),
  },
  "Giỏ bị khóa khi xử lý checkout": {
    title: "Giỏ hàng (2)",
    subtotalText: "57.500đ",
    checkout: "processing",
    children: <CartList>{readyLines(true)}</CartList>,
  },
};

function CartDrawerSamples() {
  const [opened, setOpened] = useState<string | null>(null);
  const sample = opened ? DRAWER_SAMPLES[opened] : DRAWER_SAMPLES["Giỏ hợp lệ"];
  const close = () => setOpened(null);
  return (
    <div className={classes.buttons}>
      {Object.keys(DRAWER_SAMPLES).map((name) => (
        <Button key={name} variant="default" onClick={() => setOpened(name)}>
          {name}
        </Button>
      ))}
      <CartDrawer
        opened={opened !== null}
        {...sample}
        labels={DRAWER_LABELS}
        onClose={close}
        onCheckout={close}
        onContinue={close}
      />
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

      <PreviewFrame title="Cart drawer · 10 trạng thái" figmaNode="133:5623" width="narrow">
        <CartDrawerSamples />
      </PreviewFrame>
    </>
  );
}
