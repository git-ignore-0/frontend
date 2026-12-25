// Figma Filtered 101:4278: the applied filters as removable chips, then one button for all.
import { Button } from "@mantine/core";
import { CloseIcon } from "../../shared/icons";
import classes from "./AppliedFilters.module.css";

export type AppliedFiltersProps = {
  items: { id: string; label: string; removeLabel: string }[];
  clearLabel: string;
  onRemove: (id: string) => void;
  onClear: () => void;
};

export function AppliedFilters({ items, clearLabel, onRemove, onClear }: AppliedFiltersProps) {
  if (items.length === 0) return null;
  return (
    <div className={classes.root}>
      {items.map(({ id, label, removeLabel }) => (
        <Button
          key={id}
          className={classes.chip}
          variant="outline"
          size="compact"
          rightSection={<CloseIcon />}
          aria-label={removeLabel}
          onClick={(event) => {
            // The pressed chip goes away; without this the focus falls to the page.
            (event.currentTarget.nextElementSibling as HTMLElement | null)?.focus();
            onRemove(id);
          }}
        >
          {label}
        </Button>
      ))}
      <Button variant="subtle" size="compact" onClick={onClear}>
        {clearLabel}
      </Button>
    </div>
  );
}
