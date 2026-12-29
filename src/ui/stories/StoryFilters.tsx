import { UnstyledButton } from "@mantine/core";
import { LiveMessage } from "../shared/LiveMessage";
import text from "../shared/Text.module.css";
import classes from "./StoryFilters.module.css";

export type StoryFiltersProps<T extends string> = {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  /** How many stories the filter has; left out while that is not known. */
  countText?: string;
  onChange: (value: T) => void;
};

/** The filters on the line above the stories, with the count at the other end from 768 px. */
export function StoryFilters<T extends string>({
  label,
  value: chosen,
  options,
  countText,
  onChange,
}: StoryFiltersProps<T>) {
  return (
    <div className={classes.root}>
      <div className={classes.filters} role="group" aria-label={label}>
        {options.map(({ value, label }) => (
          <UnstyledButton
            key={value}
            className={`${text.body} ${classes.filter}`}
            aria-pressed={value === chosen}
            onClick={() => onChange(value)}
          >
            {label}
          </UnstyledButton>
        ))}
      </div>
      {countText && (
        <span className={`${text.caption} ${text.muted} ${classes.count}`} aria-hidden="true">
          {countText}
        </span>
      )}
      <LiveMessage>{countText}</LiveMessage>
    </div>
  );
}
