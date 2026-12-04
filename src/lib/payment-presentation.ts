/** VietQR fields from a Store integer amount or a CSA whole-VND string. */
export type BankTransferQr = {
  acqId: string;
  accountNo: string;
  accountName: string;
  amount: number | string;
  addInfo: string;
};

const digits = (value: string) => value.length > 0 && !/[^0-9]/.test(value);

function validVietQrFields(qr: BankTransferQr): boolean {
  const wholeAmount = typeof qr.amount === "number"
    ? Number.isSafeInteger(qr.amount) && qr.amount > 0
    : digits(qr.amount);
  return wholeAmount
    && qr.acqId.length === 6 && digits(qr.acqId)
    && digits(qr.accountNo)
    && Boolean(qr.accountName.trim()) && Boolean(qr.addInfo.trim());
}

/** Compare wire values exactly. The consumer supplies the authoritative amount and bank details. */
export function matchesBankTransferQr(qr: BankTransferQr, snapshot: BankTransferQr): boolean {
  return qr.acqId === snapshot.acqId
    && qr.accountNo === snapshot.accountNo
    && qr.accountName === snapshot.accountName
    && qr.amount === snapshot.amount
    && qr.addInfo === snapshot.addInfo
    && validVietQrFields(qr);
}

export function vietQrImageUrl(qr: BankTransferQr | null): string {
  if (!qr || !validVietQrFields(qr)) return "";
  const query = new URLSearchParams({
    amount: String(qr.amount),
    addInfo: qr.addInfo,
    accountName: qr.accountName,
  });
  return `https://img.vietqr.io/image/${qr.acqId}-${qr.accountNo}-qr_only.png?${query}`;
}
