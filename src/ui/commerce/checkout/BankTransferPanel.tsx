// Figma BankTransferPanel 7:414: ReadyWide and ReadyNarrow by CSS, Unavailable by `available`.
import { useId } from "react";
import { CopyActionIcon, type CopyActionIconProps } from "../../shared/CopyActionIcon";
import { FallbackImage } from "../../shared/FallbackImage";
import { StatusBadge } from "../../shared/StatusBadge";
import card from "../../shared/Card.module.css";
import text from "../../shared/Text.module.css";
import classes from "./BankTransferPanel.module.css";

export type BankTransferPanelProps = {
  /** Whether a transfer QR can be offered; the bank details are shown either way. */
  available: boolean;
  bankName: string;
  /** Shown and copied in full, never masked. */
  accountNumber: string;
  accountName: string;
  transferNote: string;
  amountText: string;
  qrSrc?: string;
  labels: {
    title: string;
    unavailable: string;
    qrAlt: string;
    qrPlaceholder: string;
    bank: string;
    accountNumber: string;
    accountName: string;
    transferNote: string;
    amount: string;
    copyAccountNumber: string;
    copiedAccountNumber: string;
    copyTransferNote: string;
    copiedTransferNote: string;
  };
} & Pick<CopyActionIconProps, "onCopied" | "onCopyError">;

export function BankTransferPanel({
  available,
  bankName,
  accountNumber,
  accountName,
  transferNote,
  amountText,
  qrSrc,
  labels,
  onCopied,
  onCopyError,
}: BankTransferPanelProps) {
  const titleId = useId();
  const row = (label: string, value: string, copy?: { label: string; copiedLabel: string }) => (
    <div className={classes.row}>
      <dt className={`${classes.term} ${text.muted}`}>{label}</dt>
      <dd className={classes.detail}>
        <span className={`${classes.value} ${text.label}`}>{value}</span>
        {copy && (
          <span className={classes.copy}>
            <CopyActionIcon {...copy} value={value} onCopied={onCopied} onCopyError={onCopyError} />
          </span>
        )}
      </dd>
    </div>
  );

  return (
    <section
      className={`${card.card} ${classes.root}`}
      data-state={available ? "ready" : "unavailable"}
      aria-labelledby={titleId}
    >
      <span id={titleId} className={classes.title}>
        {labels.title}
      </span>
      {!available && (
        <StatusBadge className={classes.badge} compact tone="warning">
          {labels.unavailable}
        </StatusBadge>
      )}
      <div className={classes.body}>
        {available && (
          <div className={classes.qr}>
            <FallbackImage
              className={classes.picture}
              src={qrSrc}
              alt={labels.qrAlt}
              fallback={
                <span className={`${text.caption} ${text.muted}`}>{labels.qrPlaceholder}</span>
              }
            />
          </div>
        )}
        <dl className={classes.list}>
          {row(labels.bank, bankName)}
          {row(labels.accountNumber, accountNumber, {
            label: labels.copyAccountNumber,
            copiedLabel: labels.copiedAccountNumber,
          })}
          {row(labels.accountName, accountName)}
          {row(labels.transferNote, transferNote, {
            label: labels.copyTransferNote,
            copiedLabel: labels.copiedTransferNote,
          })}
          {row(labels.amount, amountText)}
        </dl>
      </div>
    </section>
  );
}
