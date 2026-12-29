"use client";

import { Button, Group, Stack } from "@mantine/core";
import { useEffect, useState } from "react";
import {
  accountCheckoutContinuation,
  accountCheckoutReturnTo,
  checkoutResumeHref,
  clearAccountCheckout,
  type CheckoutContinuation,
} from "@/account/checkout-continuation";
import { savedAddressDraft, type ShippingAddressDraft } from "@/account/shipping-address-model";
import { ACCOUNT_STATE_COPY } from "@/data/account-state-copy";
import { ADDRESS_COPY } from "@/data/address-copy";
import { CHECKOUT_CONTINUATION_COPY } from "@/data/checkout-continuation-copy";
import { useTitleFocus } from "@/hooks/useTitleFocus";
import { formatAddress } from "@/lib/format";
import { formatVietnamPhone } from "@/lib/phone-number";
import { AddressEditor, SAVE_ADDRESS_KEY } from "@/screens/account/AddressEditor";
import { useNFV } from "@/state/NFVContext";
import { AddressDetails } from "@/ui/commerce/account/AddressDetails";
import { DataState } from "@/ui/shared/DataState";
import { ErrorText } from "@/ui/shared/ErrorText";
import { SectionHeading } from "@/ui/shared/SectionHeading";

/** The checkout named in the URL that sent the customer here, and the way back to it. */
function useCheckoutReturn(active: boolean) {
  const { data, ui, accountSessionKey: owner } = useNFV();
  const { locale } = ui;
  const copy = CHECKOUT_CONTINUATION_COPY[locale];
  const [continuation, setContinuation] = useState<CheckoutContinuation | null>(null);
  const [error, setError] = useState("");
  const [returnVersion, setReturnVersion] = useState(0);
  const search = typeof window !== "undefined" ? window.location.search : "";

  // A page restored by the browser's Back must read the stored checkout again.
  useEffect(() => {
    const resume = (event: PageTransitionEvent) => {
      if (event.persisted) setReturnVersion((value) => value + 1);
    };
    window.addEventListener("pageshow", resume);
    return () => window.removeEventListener("pageshow", resume);
  }, []);

  useEffect(() => {
    if (!active || !data.authenticated || !owner) return;
    let current = true;
    queueMicrotask(() => {
      if (!current) return;
      try {
        const { search } = window.location;
        const value = accountCheckoutContinuation(window.sessionStorage, owner, locale, search);
        setContinuation(value);
        if (new URLSearchParams(search).has("checkout") && !value) {
          setError(copy.expired);
          clearAccountCheckout(window);
        }
      } catch {
        setContinuation(null);
        setError(copy.storageError);
        clearAccountCheckout(window);
      }
    });
    return () => {
      current = false;
    };
  }, [active, data.authenticated, owner, locale, search, returnVersion, copy]);

  const pending =
    active &&
    data.authenticated &&
    continuation?.owner === owner &&
    accountCheckoutReturnTo(locale, search) &&
    new URLSearchParams(search).get("checkout") === continuation.id
      ? continuation
      : null;

  function goBack() {
    if (!pending) return;
    try {
      const { pathname, search } = window.location;
      if (pathname !== `/account/${locale}`) return;
      const current = accountCheckoutContinuation(window.sessionStorage, owner, locale, search);
      if (current?.id === pending.id) window.location.assign(checkoutResumeHref(current));
      else {
        setContinuation(null);
        setError(copy.expired);
        clearAccountCheckout(window);
      }
    } catch {
      setError(copy.storageError);
    }
  }

  return { copy, pending: pending !== null, error, goBack };
}

type AddressTabProps = {
  /** The address being edited. The account page owns it, so it outlives this tab. */
  draft: ShippingAddressDraft | null;
  onDraftChange: (draft: ShippingAddressDraft | null) => void;
  /** False behind another tab and behind the narrow hub. */
  active?: boolean;
};

/** The customer's delivery address: the saved one, or the form to add or change it. */
export function AddressTab({ draft, onDraftChange, active = true }: AddressTabProps) {
  const { data, ui, patch, refreshResource } = useNFV();
  const copy = ADDRESS_COPY[ui.locale];
  const stateCopy = ACCOUNT_STATE_COPY[ui.locale];
  const checkout = useCheckoutReturn(active);
  const address = data.shippingAddress;
  const status = ui.accountFetchState.address;
  const settled = status !== "loading" && status !== "error";
  const editing = draft !== null;
  const usable = address?.isSupported !== false;
  const initial = savedAddressDraft(address, data.profile);
  const titleRef = useTitleFocus(editing, active);

  function edit() {
    onDraftChange(initial);
    patch({ error: "" });
  }

  function close() {
    onDraftChange(null);
    checkout.goBack();
  }

  let notice = null;
  if (status === "loading") {
    notice = <DataState state={editing ? "loadingInline" : "loading"} title={stateCopy.loading} />;
  } else if (status === "error") {
    notice = (
      <DataState
        state={editing ? "errorInline" : "error"}
        title={stateCopy.errorTitle}
        description={stateCopy.errorBody}
        actionLabel={stateCopy.retry}
        onAction={() => {
          // The button goes away with the error, so the focus moves to the title.
          titleRef.current?.focus({ preventScroll: true });
          void refreshResource("address");
        }}
      />
    );
  }

  let content = null;
  if (draft) {
    content = (
      <AddressEditor
        value={draft}
        initial={initial}
        isNew={!address}
        blocked={!settled}
        onChange={onDraftChange}
        onSaved={close}
        onCancel={() => {
          patch({ error: "" });
          close();
        }}
      />
    );
  } else if (settled) {
    content = address ? (
      <AddressDetails
        recipient={address.name}
        phone={formatVietnamPhone(address.phone)}
        address={formatAddress(address)}
        warning={usable ? undefined : copy.unsupported}
      />
    ) : (
      <DataState state="empty" title={copy.empty} description={copy.emptyBody} />
    );
  }

  let title = copy.title;
  if (editing) title = address ? copy.editTitle : copy.addTitle;
  return (
    <>
      <SectionHeading
        title={title}
        titleRef={titleRef}
        action={
          settled && !editing ? (
            <Button
              variant={address ? "outline" : "filled"}
              miw={address ? 100 : 126}
              onClick={edit}
            >
              {address ? copy.edit : copy.add}
            </Button>
          ) : null
        }
      />
      <Stack gap="lg">
        {checkout.pending && (
          <Group gap="sm">
            <span role="status">{checkout.copy.context}</span>
            <Button
              variant="outline"
              size="compact"
              disabled={ui.busyKeys.includes(SAVE_ADDRESS_KEY)}
              onClick={checkout.goBack}
            >
              {checkout.copy.back}
            </Button>
          </Group>
        )}
        {checkout.error && <ErrorText>{checkout.error}</ErrorText>}
        {content}
        {/* Below the form, so that the fields stay where they are. */}
        {notice}
      </Stack>
    </>
  );
}
