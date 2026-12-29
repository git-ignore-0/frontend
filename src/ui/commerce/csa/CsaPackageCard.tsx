// Figma CsaPackageCard 7:302. The duration radios are the only control: cards given the same
// `radioName` form one native group, so one package and duration is chosen on the whole page.
import { Radio } from "@mantine/core";
import { useId } from "react";
import card from "../../shared/Card.module.css";
import text from "../../shared/Text.module.css";
import classes from "./CsaPackageCard.module.css";
import box from "./OptionBox.module.css";

export type CsaPackageOption = {
  /** Unique across every card sharing `radioName`. */
  value: string;
  label: string;
  monthlyLabel: string;
  monthlyText: string;
  totalLabel: string;
  totalText: string;
};

export type CsaPackageCardProps = {
  name: string;
  description?: string;
  allocationsTitle: string;
  allocations: { label: string; value: string }[];
  durationTitle: string;
  options: CsaPackageOption[];
  /** The card is selected when this is one of its options. */
  selectedOptionValue?: string;
  radioName: string;
  onSelectOption: (value: string) => void;
};

export function CsaPackageCard({
  name,
  description,
  allocationsTitle,
  allocations,
  durationTitle,
  options,
  selectedOptionValue,
  radioName,
  onSelectOption,
}: CsaPackageCardProps) {
  const id = useId();
  const nameId = `${id}name`;
  const durationId = `${id}duration`;
  const selected = options.some((option) => option.value === selectedOptionValue);
  return (
    <section
      className={`${card.card} ${classes.root}`}
      data-state={selected ? "selected" : "default"}
      aria-labelledby={nameId}
    >
      <div className={classes.header}>
        <div className={classes.title}>
          <span id={nameId} className={text.heading}>
            {name}
          </span>
          {description && <span className={`${text.caption} ${text.muted}`}>{description}</span>}
        </div>
        <Radio.Indicator className={classes.indicator} checked={selected} aria-hidden="true" />
      </div>
      <span className={text.label}>{allocationsTitle}</span>
      <dl className={classes.allocations}>
        {allocations.map((allocation, index) => (
          <div key={index} className={classes.allocation}>
            <dt className={text.muted}>{allocation.label}</dt>
            <dd className={text.label}>{allocation.value}</dd>
          </div>
        ))}
      </dl>
      <div className={card.divider} aria-hidden="true" />
      <span id={durationId} className={text.label}>
        {durationTitle}
      </span>
      <div className={classes.durations} role="group" aria-labelledby={`${nameId} ${durationId}`}>
        {options.map((option, index) => {
          const labelId = `${id}option${index}`;
          const pricesId = `${labelId}prices`;
          const checked = option.value === selectedOptionValue;
          return (
            <label
              key={option.value}
              className={`${box.option} ${classes.option}`}
              data-checked={checked || undefined}
            >
              <span className={classes.choice}>
                <Radio
                  name={radioName}
                  value={option.value}
                  checked={checked}
                  onChange={() => onSelectOption(option.value)}
                  // Names the package too: two cards offer the same durations.
                  aria-labelledby={`${nameId} ${labelId}`}
                  aria-describedby={pricesId}
                />
                <span id={labelId} className={`${box.accent} ${text.label}`}>
                  {option.label}
                </span>
              </span>
              <span id={pricesId} className={classes.prices}>
                <span className={classes.price}>
                  <span className={`${text.caption} ${text.muted}`}>{option.monthlyLabel}</span>
                  <span className={`${box.accent} ${text.label}`}>{option.monthlyText}</span>
                </span>
                <span className={classes.price}>
                  <span className={`${text.caption} ${text.muted}`}>{option.totalLabel}</span>
                  <span className={`${box.accent} ${text.label}`}>{option.totalText}</span>
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </section>
  );
}
