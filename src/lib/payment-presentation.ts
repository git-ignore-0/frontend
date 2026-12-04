/** VietQR fields from a Store integer amount or a CSA whole-VND string. */
export type BankTransferQr = {
  acqId: string;
  accountNo: string;
  accountName: string;
  amount: number | string;
  addInfo: string;
};

type BankTransferSnapshot<Amount extends number | string> = {
  bankBin: string;
  accountNumber: string;
  accountName: string;
  transferContent: string;
  amount: Amount;
};

export type BankTransferPresentation<Amount extends number | string> = BankTransferSnapshot<Amount> & {
  bankName: string;
  qr: BankTransferQr | null;
};

const digits = (value: string) => value.length > 0 && !/[^0-9]/.test(value);

function validVietQrFields(qr: BankTransferQr): boolean {
  const wholeAmount = typeof qr.amount === "number"
    ? Number.isSafeInteger(qr.amount) && qr.amount > 0
    : digits(qr.amount) && /[1-9]/.test(qr.amount);
  return wholeAmount
    && qr.acqId.length === 6 && digits(qr.acqId)
    && digits(qr.accountNo)
    && Boolean(qr.accountName.trim()) && Boolean(qr.addInfo.trim());
}

/** Compare the QR payload to the authoritative transfer fields without converting wire values. */
export function matchesBankTransferQr(qr: BankTransferQr, snapshot: BankTransferSnapshot<number | string>): boolean {
  return qr.acqId === snapshot.bankBin
    && qr.accountNo === snapshot.accountNumber
    && qr.accountName === snapshot.accountName
    && qr.amount === snapshot.amount
    && qr.addInfo === snapshot.transferContent
    && validVietQrFields(qr);
}

export function vietQrImageUrl({qr, ...snapshot}: BankTransferPresentation<number | string>): string {
  if (!qr || !matchesBankTransferQr(qr, snapshot)) return "";
  const query = new URLSearchParams({
    amount: String(qr.amount),
    addInfo: qr.addInfo,
    accountName: qr.accountName,
  });
  return `https://img.vietqr.io/image/${qr.acqId}-${qr.accountNo}-qr_only.png?${query}`;
}
