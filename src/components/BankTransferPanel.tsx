"use client";

/* eslint-disable @next/next/no-img-element -- Validated VietQR payment snapshot. */
import {useCallback, useLayoutEffect, useRef, useState} from "react";
import {useNFV} from "@/state/NFVContext";
import {Icon} from "@/components/UI";
import {vietQrImageUrl, type BankTransferPresentation} from "@/lib/payment-presentation";

type QrLabels = {alt: string; fallback: string};
type BankTransferLabels = {
  bank: string;
  account: string;
  name: string;
  content: string;
  amount: string;
  copyAccount: string;
  copyContent: string;
  copied: string;
  qrAlt: string;
  qrFailed: string;
};

function QrFallback({message}: {message: string}) {
  return (
    <div className="csa-qr-frame csa-qr-unavailable" role="status">
      <Icon name="alert" size={25}/>
      <span>{message}</span>
    </div>
  );
}

function PaymentQrImage({url, alt, fallback}: QrLabels & {url: string}) {
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const settle = useCallback((result: "ready" | "failed") => {
    setStatus(current => current === "loading" ? result : current);
  }, []);
  const attachImage = useCallback((image: HTMLImageElement | null) => {
    // Cached images can finish before React attaches the event handlers.
    if (image?.complete) settle(image.naturalWidth > 0 ? "ready" : "failed");
  }, [settle]);
  if (status === "failed") return <QrFallback message={fallback}/>;

  const loading = status === "loading";
  return (
    <div className="csa-qr-frame" aria-busy={loading}>
      <div className="csa-qr-image" data-loading={loading}>
        <img
          ref={attachImage}
          className="csa-qr-code"
          src={url}
          width={220}
          height={220}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          draggable={false}
          onLoad={() => settle("ready")}
          onError={() => settle("failed")}
        />
        <img className="csa-qr-logo" src="/images/logo-mark.png" alt="" aria-hidden="true" loading="lazy"/>
      </div>
    </div>
  );
}

type BankTransferViewOptions = {
  total?: {label: string; value: string};
  labels: BankTransferLabels;
  busy?: boolean;
  appearance?: "csa" | "store";
  isViewCurrent?: () => boolean;
};

type CopyField = "account" | "content";

function BankTransferDetails({
  bankName, accountNumber, accountName, transferContent, amount, total, labels, busy, appearance, isViewCurrent,
}: BankTransferViewOptions & Pick<BankTransferPresentation<string>,
  "bankName" | "accountNumber" | "accountName" | "transferContent" | "amount"
>) {
  const {copyToClipboard} = useNFV();
  const [copied, setCopied] = useState<CopyField | null>(null);
  const sequence = useRef(0);

  useLayoutEffect(() => () => {sequence.current += 1;}, []);

  async function copy(kind: CopyField, value: string) {
    if (busy || !value.trim() || isViewCurrent?.() === false) return;
    const operation = ++sequence.current;
    const isCurrent = () => operation === sequence.current && isViewCurrent?.() !== false;
    setCopied(null);
    if (await copyToClipboard(value, isCurrent) && isCurrent()) setCopied(kind);
  }

  function copyButton(kind: CopyField, value: string) {
    const label = kind === "account" ? labels.copyAccount : labels.copyContent;
    return (
      <button
        type="button"
        className={appearance === "store" ? "icon-btn" : "csa-copy-button"}
        aria-label={label}
        title={copied === kind ? labels.copied : label}
        disabled={Boolean(busy) || !value.trim()}
        onClick={() => void copy(kind, value)}
      >
        <Icon name={copied === kind ? "check" : "copy"} size={15}/>
      </button>
    );
  }

  return (
    <div className="csa-payment-information">
      {/* A Store order already shows its total right above, and the QR amount is validated to equal it. */}
      {appearance !== "store" && <div className="csa-payment-primary"><span>{labels.amount}</span><strong>{amount}</strong></div>}
      {total && <div className="csa-payment-total"><span>{total.label}</span><strong>{total.value}</strong></div>}
      <dl className="csa-transfer-details">
        <div className="csa-transfer-row"><dt>{labels.bank}</dt><dd><strong>{bankName}</strong></dd></div>
        <div className="csa-transfer-row">
          <dt>{labels.account}</dt><dd><strong>{accountNumber}</strong>{copyButton("account", accountNumber)}</dd>
        </div>
        <div className="csa-transfer-row"><dt>{labels.name}</dt><dd><strong>{accountName}</strong></dd></div>
        <div className="csa-transfer-row">
          <dt>{labels.content}</dt><dd><strong>{transferContent}</strong>{copyButton("content", transferContent)}</dd>
        </div>
      </dl>
    </div>
  );
}

export function BankTransferPanel<Amount extends number | string>({
  payment, formatAmount, ...view
}: BankTransferViewOptions & {payment: BankTransferPresentation<Amount>; formatAmount: (amount: Amount) => string}) {
  const {bankBin, bankName, accountNumber, accountName, transferContent, amount} = payment;
  const detailsKey = JSON.stringify([bankBin, bankName, accountNumber, accountName, transferContent, amount]);
  const url = vietQrImageUrl(payment);
  return (
    <div className="bank-transfer">
      <div className="csa-qr-area">
        <div className="csa-qr-panel">
          {url
            ? <PaymentQrImage key={url} url={url} alt={view.labels.qrAlt} fallback={view.labels.qrFailed}/>
            : <QrFallback message={view.labels.qrFailed}/>}
        </div>
        <BankTransferDetails key={detailsKey} {...view} bankName={bankName} accountNumber={accountNumber}
          accountName={accountName} transferContent={transferContent} amount={formatAmount(amount)}/>
      </div>
    </div>
  );
}
