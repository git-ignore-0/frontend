"use client";

// Figma sort sheet 102:5221: one radio group of full-width rows with a check slot.
import { Radio } from "@mantine/core";
import { useRef } from "react";
import selection from "../../shared/SelectedRow.module.css";
import { CheckIcon } from "../../shared/icons";
import classes from "./SortOptions.module.css";

export type SortOptionsProps = {
  options: { value: string; label: string }[];
  value: string;
  /** Accessible name of the radio group. */
  label: string;
  onChange: (value: string) => void;
  /** A row was pressed (pointer, Enter or Space). Arrow keys only call `onChange`. */
  onCommit?: (value: string) => void;
};

export function SortOptions({ options, value, label, onChange, onCommit }: SortOptionsProps) {
  // Radio.Card clicks the next row from its arrow keydown; that click is not a choice.
  const arrowing = useRef(false);
  // Tab enters at the selected row; the arrow keys of Radio.Card move and select from there.
  const tabbable = options.some((option) => option.value === value) ? value : options[0]?.value;
  return (
    <Radio.Group
      value={value}
      onChange={onChange}
      label={label}
      classNames={{ label: classes.label }}
    >
      <div className={classes.list}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Radio.Card
              key={option.value}
              className={`${classes.row} ${selection.selectable}`}
              value={option.value}
              withBorder={false}
              data-selected={selected || undefined}
              tabIndex={option.value === tabbable ? 0 : -1}
              onKeyDown={(event) => {
                arrowing.current = event.key.startsWith("Arrow");
              }}
              onClick={() => {
                if (!arrowing.current) onCommit?.(option.value);
                arrowing.current = false;
              }}
            >
              <span className={`${classes.check} ${selection.slot}`}>
                {selected && <CheckIcon size={20} strokeWidth={2} />}
              </span>
              {option.label}
            </Radio.Card>
          );
        })}
      </div>
    </Radio.Group>
  );
}
