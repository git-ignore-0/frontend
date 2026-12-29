"use client";

import { useState } from "react";
import { CsaPackageCard, type CsaPackageOption } from "../../commerce/csa/CsaPackageCard";
import { CsaQuota } from "../../commerce/csa/CsaQuota";
import { CsaRoundCard } from "../../commerce/csa/CsaRoundCard";
import {
  PaymentPlanSelector,
  type PaymentPlanOption,
} from "../../commerce/csa/PaymentPlanSelector";
import { PreviewFrame } from "../PreviewFrame";
import classes from "./CsaPreview.module.css";

const DURATIONS = [
  { months: 1, monthly: "1.200.000 ₫", total: "1.200.000 ₫" },
  { months: 3, monthly: "1.100.000 ₫", total: "3.300.000 ₫" },
  { months: 6, monthly: "1.000.000 ₫", total: "6.000.000 ₫" },
];

/** Option values are unique per card, as price option ids are. */
function durations(card: string): CsaPackageOption[] {
  return DURATIONS.map(({ months, monthly, total }) => ({
    value: `${card}-${months}`,
    label: `${months} tháng`,
    monthlyLabel: "Giá mỗi tháng",
    monthlyText: monthly,
    totalLabel: "Tổng gói",
    totalText: total,
  }));
}

const PACKAGE = {
  name: "Gói CSA",
  description: "Rau củ và nông sản theo tháng",
  allocationsTitle: "Quyền lợi mỗi tháng",
  allocations: [
    { label: "Rau ăn lá", value: "4 kg" },
    { label: "Trái cây", value: "2 kg" },
  ],
  durationTitle: "Chọn thời hạn",
};

/** Each frame is its own page: one group, so one choice across its cards. */
function Packages({ group, cards, initial }: { group: string; cards: string[]; initial?: string }) {
  const [selected, setSelected] = useState(initial);
  return (
    <>
      {cards.map((card) => (
        <CsaPackageCard
          {...PACKAGE}
          key={card}
          options={durations(card)}
          selectedOptionValue={selected}
          radioName={group}
          onSelectOption={setSelected}
        />
      ))}
    </>
  );
}

function PackageStates({ group }: { group: string }) {
  return (
    <>
      <Packages group={`${group}-default`} cards={[`${group}a`]} />
      <Packages group={`${group}-six`} cards={[`${group}b`]} initial={`${group}b-6`} />
      <Packages group={`${group}-one`} cards={[`${group}c`]} initial={`${group}c-1`} />
    </>
  );
}

const PLANS: (PaymentPlanOption & { payLabel: string })[] = [
  {
    value: "full",
    kind: "full",
    label: "Thanh toán một lần",
    description: "Thanh toán toàn bộ giá trị gói",
    amountText: "6.000.000 ₫",
    payLabel: "Thanh toán một lần",
  },
  {
    value: "two",
    kind: "installment",
    label: "Thanh toán 2 đợt",
    description: "Đợt đầu trong 2 đợt",
    amountText: "3.000.000 ₫",
    payLabel: "Thanh toán đợt đầu",
  },
  {
    value: "six",
    kind: "installment",
    label: "Thanh toán 6 đợt",
    description: "Đợt đầu trong 6 đợt",
    amountText: "1.000.000 ₫",
    payLabel: "Thanh toán đợt đầu",
  },
];

function Plans({
  initial = "full",
  options = PLANS,
  subtitle = "Gói CSA · 6 tháng",
  total = "6.000.000 ₫",
}: {
  initial?: string;
  options?: typeof PLANS;
  subtitle?: string;
  total?: string;
}) {
  const [value, setValue] = useState(initial);
  const chosen = options.find((option) => option.value === value) ?? options[0];
  return (
    <PaymentPlanSelector
      title="Hình thức thanh toán"
      subtitle={subtitle}
      groupLabel="Chọn đợt thanh toán"
      options={options}
      value={value}
      onChange={setValue}
      totalLabel="Tổng giá trị gói"
      totalText={total}
      payLabel={chosen.payLabel}
      payText={chosen.amountText}
      note="Số tiền trên chưa áp dụng voucher."
    />
  );
}

function PlanStates() {
  return (
    <>
      <Plans />
      <Plans initial="two" />
      <Plans
        options={[{ ...PLANS[0], amountText: "1.200.000 ₫" }]}
        subtitle="Gói CSA · 1 tháng"
        total="1.200.000 ₫"
      />
    </>
  );
}

function Rounds() {
  const round = {
    title: "Đợt giao 15/12",
    deadlineText: "Hạn chọn: 14/12 · 18:00",
    onAction: () => {},
  };
  return (
    <>
      <CsaRoundCard
        {...round}
        status="open"
        statusLabel="Đang mở chọn hàng"
        actionLabel="Chọn hàng"
      />
      <CsaRoundCard
        {...round}
        status="readOnly"
        statusLabel="Đã xác nhận"
        actionLabel="Xem chi tiết"
      />
      <CsaRoundCard
        {...round}
        status="reselect"
        statusLabel="Được chọn lại"
        actionLabel="Chọn lại"
      />
    </>
  );
}

const QUOTA = {
  groupLabel: "Rau củ",
  cycleText: "24 kg / kỳ",
  total: 24,
  format: (value: number) => value.toLocaleString("vi-VN"),
  labels: {
    remaining: "Còn có thể đặt",
    reserved: "Đang đặt hàng",
    used: "Đã sử dụng",
    incomplete: "Chưa đủ dữ liệu để hiển thị tỷ lệ",
  },
};

function QuotaStates() {
  return (
    <>
      <CsaQuota {...QUOTA} remaining={12} reserved={4} used={8} />
      <CsaQuota {...QUOTA} remaining={0} reserved={4} used={20} />
      <CsaQuota {...QUOTA} remaining={24} reserved={0} used={0} />
      <CsaQuota {...QUOTA} remaining={12} reserved={null} used={null} />
    </>
  );
}

export function CsaPreview() {
  return (
    <>
      <PreviewFrame title="CsaPackageCard" figmaNode="7:302" width={1120} draft>
        <div className={classes.row}>
          <PackageStates group="wide" />
        </div>
      </PreviewFrame>

      <PreviewFrame title="CsaPackageCard · Narrow" figmaNode="7:302" width="narrow" draft>
        <div className={classes.stack}>
          <PackageStates group="narrow" />
        </div>
      </PreviewFrame>

      <PreviewFrame title="CsaPackageCard · chọn chung" figmaNode="7:302" width={768} draft>
        <div className={classes.pair}>
          <Packages group="shared" cards={["first", "second"]} initial="first-3" />
        </div>
      </PreviewFrame>

      <PreviewFrame title="PaymentPlanSelector" figmaNode="7:321" width={1120} draft>
        <div className={classes.row}>
          <PlanStates />
        </div>
      </PreviewFrame>

      <PreviewFrame title="PaymentPlanSelector · Narrow" figmaNode="7:321" width="narrow" draft>
        <div className={classes.stack}>
          <PlanStates />
        </div>
      </PreviewFrame>

      <PreviewFrame title="CsaRoundCard" figmaNode="7:375" width={1120} draft>
        <div className={classes.row}>
          <Rounds />
        </div>
      </PreviewFrame>

      <PreviewFrame title="CsaRoundCard · Narrow" figmaNode="7:375" width="narrow" draft>
        <div className={classes.stack}>
          <Rounds />
        </div>
      </PreviewFrame>

      <PreviewFrame title="CsaQuota · AvailableWide" figmaNode="7:353" width={498} draft>
        <CsaQuota {...QUOTA} remaining={12} reserved={4} used={8} />
      </PreviewFrame>

      <PreviewFrame title="CsaQuota" figmaNode="7:353" width={1120} draft>
        <div className={classes.row}>
          <QuotaStates />
        </div>
      </PreviewFrame>

      <PreviewFrame title="CsaQuota · Narrow" figmaNode="7:353" width="narrow" draft>
        <div className={classes.stack}>
          <QuotaStates />
        </div>
      </PreviewFrame>
    </>
  );
}
