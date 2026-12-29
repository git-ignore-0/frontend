"use client";

import { useEffect, useRef, useState } from "react";
import {
  EMPTY_SHIPPING_ADDRESS,
  reviewGuestBuyer,
  type ShippingAddressDraft,
  type SupportedShippingProvince,
} from "@/account/shipping-address-model";
import { formatVietnamPhone, normalizeVietnamPhone } from "@/lib/phone-number";
import { getShippingQuote } from "@/store/store-order-service";

const GUEST_DRAFT = "nfv_store_checkout_guest_v1";

export function forgetGuestDraft() {
  try {
    window.sessionStorage.removeItem(GUEST_DRAFT);
  } catch {}
}

type CheckoutGuestInput = {
  owner: string;
  /** The buyer is known not to be signed in, so the typed area needs a delivery fee. */
  active: boolean;
  areas: SupportedShippingProvince[];
};

/** What a guest types to receive the order, kept for the tab, and the delivery fee of that area. */
export function useCheckoutGuest({ owner, active, areas }: CheckoutGuestInput) {
  const [guest, setGuest] = useState<ShippingAddressDraft>(EMPTY_SHIPPING_ADDRESS);
  const [guestSubmitted, setGuestSubmitted] = useState(false);
  const [shipping, setShipping] = useState<number | null>(null),
    [supported, setSupported] = useState(false),
    [shippingError, setShippingError] = useState(false),
    [shippingKey, setShippingKey] = useState(""),
    [shippingVersion, setShippingVersion] = useState(0);
  const loaded = useRef(false);
  const { provinceCode, wardCode } = guest;
  const expectedShippingKey = `${owner}:${provinceCode}:${wardCode}:${shippingVersion}`;

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = window.sessionStorage.getItem(GUEST_DRAFT);
        if (saved) {
          const { phoneInput, ...draft } = JSON.parse(saved);
          const phone = typeof draft.phone === "string" ? draft.phone : "";
          // Apply legacy normalization only when restoring an older draft.
          setGuest({
            ...EMPTY_SHIPPING_ADDRESS,
            ...draft,
            phone:
              phoneInput === "local"
                ? phone
                : formatVietnamPhone(normalizeVietnamPhone(phone) || phone),
            phoneEntry: draft.phoneEntry === "composing" ? "rejected" : draft.phoneEntry,
          });
        }
      } catch {
      } finally {
        loaded.current = true;
      }
    });
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      window.sessionStorage.setItem(GUEST_DRAFT, JSON.stringify({ ...guest, phoneInput: "local" }));
    } catch {}
  }, [guest]);
  useEffect(() => {
    if (!active) return;
    let live = true;
    if (!provinceCode || !wardCode) {
      queueMicrotask(() => {
        if (live) {
          setSupported(false);
          setShipping(null);
          setShippingError(false);
        }
      });
      return () => {
        live = false;
      };
    }
    queueMicrotask(() => {
      if (live) {
        setShipping(null);
        setShippingError(false);
      }
    });
    getShippingQuote(provinceCode, wardCode)
      .then((result) => {
        if (live) {
          setSupported(result.supported);
          setShipping(result.shippingFeeVnd);
          setShippingKey(expectedShippingKey);
        }
      })
      .catch(() => {
        if (live) {
          setSupported(false);
          setShipping(null);
          setShippingError(true);
        }
      });
    return () => {
      live = false;
    };
  }, [active, provinceCode, wardCode, shippingVersion, expectedShippingKey]);

  const guestReview = reviewGuestBuyer(guest, areas);
  const guestAddress = guestReview.value
    ? {
        recipient_name: guestReview.value.name,
        phone_number: guestReview.value.phone,
        province_code: guestReview.value.provinceCode,
        ward_code: guestReview.value.wardCode,
        address: guestReview.value.address,
      }
    : undefined;

  return {
    guest,
    setGuest,
    guestReview,
    /** The reviewed details as Core takes them. */
    guestAddress,
    /** The missing details are marked from the first press on. */
    guestSubmitted,
    markGuestSubmitted: () => setGuestSubmitted(true),
    quotedShipping: shipping,
    quotedSupported: supported,
    quoteFailed: shippingError,
    /** The fee above is the one of the typed area. */
    quoteResolved: shippingKey === expectedShippingKey,
    reloadShipping: () => setShippingVersion((value) => value + 1),
  };
}
