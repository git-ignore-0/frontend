// Figma PaymentPlanSelector 7:321: the payment plans of the chosen duration as one radio group.
import { Radio, VisuallyHidden } from "@mantine/core";
import { useId } from "react";
import card from "../../shared/Card.module.css";
import text from "../../shared/Text.module.css";
import classes from "./PaymentPlanSelector.module.css";
import box from "./OptionBox.module.css";

export type PaymentPlanOption = {
  value: string;
  kind: "full" | "installment";
  label: string;
  description: string;
  /** What is paid first under this plan. */
  amountText: string;
};

export type PaymentPlanSelectorProps = {
  title: string;
  subtitle?: string;
  /** Accessible name of the radio group. */
  groupLabel: string;
  options: PaymentPlanOption[];
  value: string;
  onChange: (value: string) => void;
  totalLabel: string;
  totalText: string;
  payLabel: string;
  payText: string;
  note?: string;
};

export function PaymentPlanSelector({
  title,
  subtitle,
  groupLabel,
  options,
  value,
  onChange,
  totalLabel,
  totalText,
  payLabel,
  payText,
  note,
}: PaymentPlanSelectorProps) {
  const id = useId();
  const titleId = `${id}title`;
  const state =
    options.length === 1
      ? "single"
      : (options.find((option) => option.value === value)?.kind ?? "full");
  return (
    <section
      className={`${card.card} ${classes.root}`}
      data-state={state}
      aria-labelledby={titleId}
    >
      <span id={titleId} className={text.heading}>
        {title}
      </span>
      {subtitle && <span className={`${text.caption} ${text.muted}`}>{subtitle}</span>}
      <Radio.Group
        value={value}
        onChange={onChange}
        // For screen readers only; Figma draws just the card title.
        label={<VisuallyHidden component="span">{groupLabel}</VisuallyHidden>}
      >
        <div className={classes.options}>
          {options.map((option, index) => {
            const labelId = `${id}option${index}`;
            const amountId = `${labelId}amount`;
            const descriptionId = `${labelId}description`;
            return (
              <label
                key={option.value}
                className={`${box.option} ${classes.option}`}
                data-checked={option.value === value || undefined}
              >
                <Radio
                  value={option.value}
                  aria-labelledby={labelId}
                  aria-describedby={`${amountId} ${descriptionId}`}
                />
                <span className={classes.details}>
                  <span className={classes.line}>
                    <span id={labelId} className={`${box.accent} ${text.label}`}>
                      {option.label}
                    </span>
                    <span id={amountId} className={`${box.accent} ${text.label}`}>
                      {option.amountText}
                    </span>
                  </span>
                  <span id={descriptionId} className={`${text.caption} ${text.muted}`}>
                    {option.description}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </Radio.Group>
      <div className={card.divider} aria-hidden="true" />
      <dl className={classes.summary}>
        <div className={classes.line}>
          <dt className={text.muted}>{totalLabel}</dt>
          <dd className={text.label}>{totalText}</dd>
        </div>
        <div className={classes.line}>
          <dt className={text.label}>{payLabel}</dt>
          <dd className={`${text.heading} ${classes.pay}`}>{payText}</dd>
        </div>
      </dl>
      {note && <span className={`${text.caption} ${text.muted}`}>{note}</span>}
    </section>
  );
}
