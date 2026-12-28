"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { AccountApiError } from "@/account/account-api";
import {
  reviewShippingAddress,
  sortShippingAreas,
  type ShippingAddressDraft,
} from "@/account/shipping-address-model";
import { ADDRESS_COPY } from "@/data/address-copy";
import { useSupportedShippingAreas } from "@/hooks/useSupportedShippingAreas";
import { useNFV } from "@/state/NFVContext";
import type { Address } from "@/types";
import { AddressForm } from "@/ui/commerce/account/AddressForm";

export const SAVE_ADDRESS_KEY = "save:address";
const AREA_REFUSED = "shipping_area_unsupported";

type AddressEditorProps = {
  value: ShippingAddressDraft;
  /** The saved address, to tell whether `value` changes anything. */
  initial: ShippingAddressDraft;
  isNew: boolean;
  /** The saved address is not confirmed, so nothing may be saved over it. */
  blocked: boolean;
  onChange: (value: ShippingAddressDraft) => void;
  onSaved: () => void;
  /** Left out where there is no usable address to go back to. */
  onCancel?: () => void;
  /** Inside a card of the parent. */
  bare?: boolean;
};

/** The form that saves the customer's one address to the account. */
export function AddressEditor({
  value,
  initial,
  isNew,
  blocked,
  onChange,
  onSaved,
  onCancel,
  bare,
}: AddressEditorProps) {
  const { ui, setData, act, call, accountSessionKey } = useNFV();
  const { locale } = ui;
  const copy = ADDRESS_COPY[locale];
  const { areas, loading, error, retry } = useSupportedShippingAreas(locale);
  const [submitted, setSubmitted] = useState(false);
  const [sent, setSent] = useState<ShippingAddressDraft | null>(null);
  const busy = ui.busyKeys.includes(SAVE_ADDRESS_KEY);
  const provinces = sortShippingAreas(areas, locale);
  const review = reviewShippingAddress(value, areas, { requireContact: false });
  const changed =
    isNew ||
    value.provinceCode !== initial.provinceCode ||
    value.wardCode !== initial.wardCode ||
    value.address !== initial.address;
  const wards = provinces.find(({ code }) => code === value.provinceCode)?.wards ?? [];
  // The fields cannot be judged until the areas are known.
  const invalid = submitted && !loading && !error && !review.complete;
  const wrong = (field: "provinceCode" | "wardCode" | "address") =>
    invalid && review.missing.includes(field);

  // `act` drops the result of a save when the locale or session changes meanwhile. The address read
  // again then tells that it was saved.
  const confirmed =
    !busy &&
    !blocked &&
    sent !== null &&
    sent.provinceCode === initial.provinceCode &&
    sent.wardCode === initial.wardCode &&
    sent.address === initial.address;
  const closeConfirmed = useEffectEvent(onSaved);
  useEffect(() => {
    if (confirmed) closeConfirmed();
  }, [confirmed]);

  function save() {
    setSubmitted(true);
    const reviewed = review.value;
    const province = areas.find(({ code }) => code === reviewed?.provinceCode);
    const ward = province?.wards.find(({ code }) => code === reviewed?.wardCode);
    if (blocked || !changed || !reviewed || !province || !ward) return;
    const address: Address = {
      name: reviewed.name,
      phone: reviewed.phone,
      city: province.name,
      ward: ward.name,
      detail: reviewed.address,
      provinceCode: province.code,
      wardCode: ward.code,
      isSupported: true,
      isDefault: true,
    };
    setSent(reviewed);
    void act(
      SAVE_ADDRESS_KEY,
      async () => {
        try {
          const saved = await call<Address>("saveShippingAddress", address);
          if (
            !saved.isSupported ||
            !saved.provinceCode?.trim() ||
            !saved.wardCode?.trim() ||
            !saved.detail.trim()
          )
            throw new AccountApiError(AREA_REFUSED, 409);
          return saved;
        } catch (failure) {
          // The list still offers an area that Core no longer delivers to.
          if (failure instanceof AccountApiError && failure.code === AREA_REFUSED) retry();
          throw failure;
        }
      },
      copy.saved,
      (saved) => {
        if (!saved) return;
        setData((state) => ({ ...state, shippingAddress: saved }));
        onSaved();
      },
      accountSessionKey,
    );
  }

  return (
    <AddressForm
      value={value}
      provinces={provinces}
      wards={wards}
      labels={copy.form}
      errors={{
        provinceCode: wrong("provinceCode"),
        wardCode: wrong("wardCode"),
        address: wrong("address"),
      }}
      areasLoading={loading}
      areasError={error}
      busy={busy}
      canSave={!blocked && changed && review.complete}
      message={invalid ? copy.invalid : ui.error ? copy.saveError : undefined}
      onChange={(change) => {
        setSent(null);
        onChange({ ...value, ...change });
      }}
      onRetryAreas={retry}
      onSubmit={save}
      onCancel={onCancel}
      bare={bare}
    />
  );
}
