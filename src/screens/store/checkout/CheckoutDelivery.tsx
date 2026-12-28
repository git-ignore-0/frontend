import { Button } from "@mantine/core";
import type { Ref } from "react";
import { AccountApiError } from "@/account/account-api";
import {
  GUEST_BUYER_NAME_MAX_LENGTH,
  sortShippingAreas,
  type ShippingAddressField,
} from "@/account/shipping-address-model";
import { copyText } from "@/data/account-copy";
import { ADDRESS_COPY } from "@/data/address-copy";
import { CHECKOUT_COPY } from "@/data/checkout-copy";
import { PHONE_ERROR_COPY } from "@/data/phone-copy";
import { useTitleFocus } from "@/hooks/useTitleFocus";
import { formatVietnamPhone } from "@/lib/phone-number";
import { AddressEditor } from "@/screens/account/AddressEditor";
import { deliveryDayLabel, deliveryDayMonth, deliveryWeekdayLabel } from "@/store/store-delivery";
import type { Checkout } from "@/store/use-checkout";
import { CheckoutIssue, IssueButton } from "@/ui/commerce/checkout/CheckoutIssue";
import { CheckoutCard, CheckoutRecipient } from "@/ui/commerce/checkout/CheckoutLayout";
import { DeliveryDateSelector } from "@/ui/commerce/checkout/DeliveryDateSelector";
import { GuestBuyerForm } from "@/ui/commerce/checkout/GuestBuyerForm";
import text from "@/ui/shared/Text.module.css";

function Loading({ children }: { children: string }) {
  return (
    <p className={text.muted} role="status">
      {children}
    </p>
  );
}

function GuestBuyer({ checkout, formRef }: { checkout: Checkout; formRef: Ref<HTMLDivElement> }) {
  const { locale, guest, setGuest, guestReview, guestSubmitted, areas } = checkout;
  const copy = CHECKOUT_COPY[locale];
  const provinces = sortShippingAreas(areas, locale);
  // The areas cannot be judged until they are known.
  const judged = guestSubmitted && !checkout.quotePending && !checkout.loadError;
  const wrong = (field: ShippingAddressField) => judged && guestReview.missing.includes(field);
  return (
    <GuestBuyerForm
      rootRef={formRef}
      value={{ ...guest, phone: { value: guest.phone, entry: guest.phoneEntry ?? "ready" } }}
      provinces={provinces}
      wards={provinces.find(({ code }) => code === guest.provinceCode)?.wards ?? []}
      labels={{
        ...ADDRESS_COPY[locale].form,
        name: copy.name,
        namePlaceholder: copy.namePlaceholder,
        phone: copy.phone,
        phonePlaceholder: copy.phonePlaceholder,
      }}
      nameMaxLength={GUEST_BUYER_NAME_MAX_LENGTH}
      errors={{
        name: wrong("name"),
        provinceCode: wrong("provinceCode"),
        wardCode: wrong("wardCode"),
        address: wrong("address"),
      }}
      phoneErrors={PHONE_ERROR_COPY[locale]}
      phoneMissing={wrong("phone")}
      message={judged && !guestReview.complete ? copy.guestIncomplete : undefined}
      areasLoading={checkout.quotePending}
      areasError={checkout.loadError}
      disabled={checkout.busy}
      onRetryAreas={checkout.reloadAreas}
      onChange={({ phone, ...change }) =>
        setGuest((current) => ({
          ...current,
          ...change,
          ...(phone && { phone: phone.value, phoneEntry: phone.entry }),
        }))
      }
    />
  );
}

function MemberAddress({ checkout }: { checkout: Checkout }) {
  const { locale, address, addressForm, addressState, missingContact } = checkout;
  const copy = CHECKOUT_COPY[locale];
  const unreadable = addressUnreadable(checkout) && (
    <CheckoutIssue message={copy.addressError}>
      <IssueButton disabled={checkout.busy} onClick={checkout.reloadAddress}>
        {copy.retry}
      </IssueButton>
    </CheckoutIssue>
  );
  if (addressForm)
    return (
      <>
        <CheckoutRecipient contact={contactLine(addressForm.initial)} />
        {!address && <CheckoutIssue message={copy.addressRequired} />}
        <AddressEditor {...addressForm} bare />
        {/* Below the form, so that the fields stay where they are. */}
        {unreadable}
      </>
    );
  if (addressState === "loading" && !address) return <Loading>{copy.addressLoading}</Loading>;
  if (unreadable) return unreadable;
  return (
    <>
      {address && (
        <CheckoutRecipient
          contact={contactLine(address)}
          address={[address.detail, address.ward, address.city].filter(Boolean).join(", ")}
        />
      )}
      {missingContact && (
        <CheckoutIssue
          message={copyText(
            locale,
            missingContact === "phone" ? "profile.phoneMissing" : "profile.nameMissing",
          )}
        >
          <IssueButton disabled={!checkout.addressEditingSafe} onClick={checkout.openAccount}>
            {copyText(locale, missingContact === "phone" ? "profile.addPhone" : "profile.addName")}
          </IssueButton>
        </CheckoutIssue>
      )}
    </>
  );
}

const contactLine = ({ name, phone }: { name: string; phone: string }) =>
  [name, formatVietnamPhone(phone)].filter(Boolean).join(" · ");

/** Nothing can be said of the saved address: it failed to load, or cannot be ordered with. */
const addressUnreadable = ({ address, addressState }: Checkout) =>
  addressState === "error" ||
  (addressState === "ready" && !!address && !address.shippingAddressVersion);

function DeliveryDates({ checkout }: { checkout: Checkout }) {
  const { locale, delivery } = checkout;
  const copy = CHECKOUT_COPY[locale];
  const { calendar, calendarError, invalidDate } = delivery;
  if (delivery.calendarLoading) return <Loading>{copy.datesLoading}</Loading>;
  if (calendarError) {
    const frozen =
      calendarError instanceof AccountApiError && calendarError.code === "store_membership_frozen";
    return (
      <CheckoutIssue message={frozen ? copy.membershipFrozen : copy.datesFailed}>
        <IssueButton onClick={delivery.refresh}>{copy.retry}</IssueButton>
      </CheckoutIssue>
    );
  }
  if (!calendar) return null;
  return (
    <DeliveryDateSelector
      groupLabel={copy.deliveryDate}
      dates={calendar.dates.map(({ date, freeShipping }) => ({
        value: date,
        weekday: deliveryWeekdayLabel(date, locale),
        date: deliveryDayMonth(date),
        note: freeShipping ? copy.free : undefined,
        label: [deliveryDayLabel(date, locale), date, freeShipping && copy.free]
          .filter(Boolean)
          .join(", "),
      }))}
      value={invalidDate ? undefined : delivery.date}
      error={invalidDate ? copy.dateInvalid : undefined}
      disabled={checkout.busy}
      onChange={checkout.selectDate}
    />
  );
}

/** Who receives the order, where and when. */
export function CheckoutDelivery({
  checkout,
  guestFormRef,
}: {
  checkout: Checkout;
  guestFormRef: Ref<HTMLDivElement>;
}) {
  const { locale, authenticated, address, addressForm } = checkout;
  const copy = CHECKOUT_COPY[locale];
  const titleRef = useTitleFocus(!!addressForm);
  return (
    <>
      <CheckoutCard
        title={copy.recipient}
        titleRef={titleRef}
        action={
          authenticated &&
          address &&
          !addressForm &&
          !addressUnreadable(checkout) && (
            <Button
              variant="outline"
              miw={112}
              disabled={!checkout.addressEditingSafe}
              onClick={checkout.editAddress}
            >
              {copy.editAddress}
            </Button>
          )
        }
      >
        {authenticated ? (
          <MemberAddress checkout={checkout} />
        ) : (
          <GuestBuyer checkout={checkout} formRef={guestFormRef} />
        )}
        {checkout.unsupported && <CheckoutIssue message={copy.unsupported} />}
      </CheckoutCard>
      <CheckoutCard title={copy.deliveryDate}>
        <DeliveryDates checkout={checkout} />
      </CheckoutCard>
    </>
  );
}
