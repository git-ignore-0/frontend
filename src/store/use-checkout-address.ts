"use client";

import { useState } from "react";
import { savedAddressDraft, type ShippingAddressDraft } from "@/account/shipping-address-model";
import { useNFV } from "@/state/NFVContext";

type CheckoutAddressInput = {
  owner: string;
  authenticated: boolean;
  /** Nothing else is going on that an address change could disturb. */
  editingSafe: boolean;
};

/** The delivery address of a signed-in buyer, edited inside the checkout. */
export function useCheckoutAddress({ owner, authenticated, editingSafe }: CheckoutAddressInput) {
  const { data, ui, patch } = useNFV();
  const address = authenticated ? data.shippingAddress : null;
  /** The address being edited, kept here so that it outlives a loading or recovery screen. */
  const [addressDraft, setAddressDraft] = useState<{
    owner: string;
    value: ShippingAddressDraft;
  } | null>(null);

  const missingContact = address
    ? !address.phone.trim()
      ? "phone"
      : !address.name.trim()
        ? "name"
        : null
    : authenticated
      ? !data.profile.phone.trim()
        ? "phone"
        : !data.profile.name.trim()
          ? "name"
          : null
      : null;
  const addressBlocked =
    authenticated &&
    ui.accountFetchState.address === "ready" &&
    !missingContact &&
    (!address ||
      !address.provinceCode ||
      !address.wardCode ||
      !address.detail.trim() ||
      !address.isSupported);

  const savedAddress = savedAddressDraft(address, data.profile);
  const typedAddress = authenticated && addressDraft?.owner === owner ? addressDraft.value : null;
  // Without an address to order with, the form is open from the start.
  const addressValue = typedAddress ?? (addressBlocked ? savedAddress : null);
  const closeAddress = () => setAddressDraft(null);
  const editAddress = (value = savedAddress) => {
    if (!addressValue) patch({ error: "" });
    setAddressDraft({ owner, value });
  };
  const addressForm = addressValue && {
    value: addressValue,
    initial: savedAddress,
    isNew: !address,
    blocked: !editingSafe,
    onChange: editAddress,
    onSaved: closeAddress,
    onCancel: address && !addressBlocked ? closeAddress : undefined,
  };
  return { missingContact, addressBlocked, addressForm, editAddress };
}
