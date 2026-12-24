// Figma ActionIcon · Retry 145:4473. For retrying a failed fetch.
import { ActionIcon, Loader, Tooltip } from "@mantine/core";
import { nfvTokens } from "../theme/tokens";
import { RefreshIcon } from "./icons";
import { busy } from "./soft-disabled";
import classes from "./RetryActionIcon.module.css";

export type RetryActionIconProps = {
  /** Accessible name and tooltip. */
  label: string;
  /** Shows a loader and ignores presses; the button keeps keyboard focus. */
  loading?: boolean;
  onClick?: () => void;
};

export function RetryActionIcon({ label, loading, onClick }: RetryActionIconProps) {
  return (
    <Tooltip label={label} events={{ hover: true, focus: true, touch: false }}>
      <ActionIcon
        className={classes.root}
        variant="outline"
        size={nfvTokens.control.compact}
        aria-label={label}
        {...busy(loading, () => onClick?.())}
      >
        {loading ? <Loader size={18} color="currentColor" /> : <RefreshIcon />}
      </ActionIcon>
    </Tooltip>
  );
}
