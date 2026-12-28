"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccountApiError } from "@/account/account-api";
import { copyText } from "@/data/account-copy";
import { ORDER_DETAIL_COPY, ORDER_LOOKUP_COPY } from "@/data/order-copy";
import { accountTabHref } from "@/lib/account-navigation";
import { normalizeEditablePhone, type EditablePhone } from "@/lib/phone-number";
import { PageUpgrade } from "@/screens/store/PageUpgrade";
import { StoreOrderDetail } from "@/screens/store/StoreOrderDetail";
import { useNFV } from "@/state/NFVContext";
import { isStoreContractUpgrade } from "@/store/store-contract";
import type { StoreOrder } from "@/store/store-order-model";
import { currentLookupStoreOrder, lookupStoreOrder } from "@/store/store-order-service";
import {
  GuestCard,
  GuestPage,
  ORDER_REFERENCE_ID,
  OrderLookupForm,
} from "@/ui/commerce/order/OrderLookupForm";
import text from "@/ui/shared/Text.module.css";

type LookupEntry = { entryId: number; orderId: string; initialOrder?: StoreOrder };
type Problem = "failed" | "notFound" | "limited" | "session" | "upgrade";

const formatReference = (value: string) => value.toUpperCase();

function problemOf(reason: unknown): Problem {
  if (isStoreContractUpgrade(reason)) return "upgrade";
  const status = reason instanceof AccountApiError ? reason.status : 0;
  return status === 429 ? "limited" : status === 404 ? "notFound" : "failed";
}

function focusLookupTarget(node: HTMLElement) {
  node.focus({ preventScroll: true });
  node.scrollIntoView({ block: "nearest", inline: "nearest" });
}

/**
 * Looks up one order without an account, below `children`. It brings back the order looked up last;
 * with `restores`, only when it is that one.
 */
export function OrderLookup({
  restores = null,
  children,
}: {
  restores?: string | null;
  children?: ReactNode;
}) {
  const { locale } = useNFV().ui;
  const copy = ORDER_LOOKUP_COPY[locale];
  const [reference, setReference] = useState("");
  const [phone, setPhone] = useState<EditablePhone>({ value: "", entry: "ready" });
  const [entry, setEntry] = useState<LookupEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const normalizedPhone = normalizeEditablePhone(phone, "historical-lookup");
  const code = formatReference(reference.trim());
  const sequence = useRef(0);
  const submitting = useRef(false);
  const restoration = useRef<AbortController | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const nextFocus = useRef<"detail" | "form" | "retired" | null>(null);

  useEffect(() => {
    const request = ++sequence.current;
    const controller = new AbortController();
    restoration.current = controller;
    void currentLookupStoreOrder(controller.signal)
      .then((value) => {
        if (request !== sequence.current || !value) return;
        if (restores && value.id.toLowerCase() !== restores.toLowerCase()) return;
        const page = pageRef.current;
        if (page?.contains(page.ownerDocument.activeElement)) nextFocus.current = "detail";
        setEntry({ entryId: request, orderId: value.id, initialOrder: value });
      })
      .catch((reason) => {
        if (request === sequence.current && isStoreContractUpgrade(reason)) setProblem("upgrade");
      })
      .finally(() => {
        if (restoration.current === controller) restoration.current = null;
      });
    return () => {
      sequence.current += 1;
      controller.abort();
    };
  }, [restores]);

  async function submit() {
    if (!code || !normalizedPhone || submitting.current) return;
    const request = ++sequence.current;
    submitting.current = true;
    setBusy(true);
    setProblem(null);
    setEntry(null);
    restoration.current?.abort();
    try {
      const value = await lookupStoreOrder(code, normalizedPhone);
      if (request === sequence.current) {
        nextFocus.current = "detail";
        setEntry({ entryId: request, orderId: value.id, initialOrder: value });
      }
    } catch (reason) {
      if (request === sequence.current) setProblem(problemOf(reason));
    } finally {
      if (request === sequence.current) {
        submitting.current = false;
        setBusy(false);
      }
    }
  }

  if (entry) {
    const { entryId, orderId, initialOrder } = entry;
    const leave = (retired: boolean, restoreFocus: boolean) => {
      if (sequence.current !== entryId) return;
      nextFocus.current = restoreFocus ? (retired ? "retired" : "form") : null;
      sequence.current += 1;
      setEntry(null);
      if (retired) setProblem("session");
    };
    return (
      <StoreOrderDetail
        key={entryId}
        access={{ mode: "lookup", orderId, entryId }}
        locale={locale}
        initialOrder={initialOrder}
        onInitialOrderConsumed={() =>
          setEntry((current) =>
            current?.entryId === entryId && current.initialOrder ? { entryId, orderId } : current,
          )
        }
        onRetired={(ownedFocus) => leave(true, ownedFocus)}
        back={{
          label: ORDER_DETAIL_COPY[locale].lookUpAnother,
          href: accountTabHref(locale, null),
          onClick: (event) => {
            event.preventDefault();
            leave(false, true);
          },
        }}
        headingRef={(node) => {
          if (!node || nextFocus.current !== "detail") return;
          nextFocus.current = null;
          focusLookupTarget(node);
        }}
      />
    );
  }

  /** Coming back from an order, the focus goes to the order code. */
  const receiveFocus = (form: HTMLFormElement | null) => {
    const focus = nextFocus.current;
    if (!form || (focus !== "form" && focus !== "retired")) return;
    nextFocus.current = null;
    if (focus === "retired") {
      const { activeElement, body } = form.ownerDocument;
      if (activeElement !== body || form.closest("[inert]")) return;
    }
    const input = form.querySelector<HTMLInputElement>(`#${ORDER_REFERENCE_ID}`);
    if (input) focusLookupTarget(input);
  };

  return (
    <GuestPage title={copyText(locale, "account.title")} rootRef={pageRef}>
      {children}
      <GuestCard title={copy.title}>
        <p className={text.muted}>{copy.body}</p>
        <OrderLookupForm
          formRef={receiveFocus}
          reference={reference}
          formatReference={formatReference}
          onReferenceChange={setReference}
          phone={phone}
          onPhoneChange={setPhone}
          ready={!!code && !!normalizedPhone}
          busy={busy}
          error={problem && problem !== "upgrade" ? copy[problem] : undefined}
          labels={copy.form}
          onSubmit={submit}
        />
      </GuestCard>
      {problem === "upgrade" && <PageUpgrade locale={locale} inline />}
    </GuestPage>
  );
}
