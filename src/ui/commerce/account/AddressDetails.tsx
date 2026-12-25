// Figma "Saved shipping address" (149:4849).
import card from "../../shared/Card.module.css";
import { ErrorText } from "../../shared/ErrorText";
import text from "../../shared/Text.module.css";

export type AddressDetailsProps = {
  recipient: string;
  phone: string;
  address: string;
  /** Why the address cannot be used any more. */
  warning?: string;
};

export function AddressDetails({ recipient, phone, address, warning }: AddressDetailsProps) {
  return (
    <div className={`${card.card} ${card.large}`}>
      {recipient && <span className={text.label}>{recipient}</span>}
      {phone && <span className={text.muted}>{phone}</span>}
      <span>{address}</span>
      {warning && <ErrorText>{warning}</ErrorText>}
    </div>
  );
}
