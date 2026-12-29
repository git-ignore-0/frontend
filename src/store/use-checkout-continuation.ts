"use client";

import { useEffect, useRef, useState } from "react";
import {
  checkoutContinuationForRoute,
  checkoutHasResume,
  checkoutResumeHref,
  clearCheckoutContinuation,
  clearCheckoutResume,
  saveCheckoutContinuation,
  updateCheckoutContinuation,
  type CheckoutContinuation,
  type StoreContinuationDraft,
} from "@/account/checkout-continuation";
import { siteAccountHref } from "@/auth/site-auth";
import { CHECKOUT_CONTINUATION_COPY } from "@/data/checkout-continuation-copy";
import type { useBuyAgainSource } from "@/store/use-buy-again-source";
import type { Locale } from "@/types";

type CheckoutContinuationInput = {
  owner: string;
  locale: Locale;
  currentHref: string;
  checkoutHref: string;
  /** The signed-in owner is confirmed and has no submitted order. */
  editable: boolean;
  /** The owner has a submitted order, which replaces any choices to resume. */
  submitted: boolean;
  buyAgainRequested: boolean;
  source: ReturnType<typeof useBuyAgainSource>;
  /** The choices on screen, as JSON. */
  draftKey: string;
  resumeVersion: number;
  /** The browser restored the page, so the choices are read again. */
  onReturn: () => void;
  onRestore: (draft: StoreContinuationDraft) => void;
  onError: (message: string) => void;
  /** The choices cannot be resumed. */
  onProblem: (message: string) => void;
};

/** Keeps a signed-in buyer's choices while they leave to complete their account. */
export function useCheckoutContinuation({
  owner,
  locale,
  currentHref,
  checkoutHref,
  editable,
  submitted,
  buyAgainRequested,
  source,
  draftKey,
  resumeVersion,
  onReturn,
  onRestore,
  onError,
  onProblem,
}: CheckoutContinuationInput) {
  const {
    buyAgainMode,
    buyAgainSession,
    sourceInitialized,
    sourceCurrent,
    sourceMissing,
    sourceError,
  } = source;
  const copy = CHECKOUT_CONTINUATION_COPY[locale];
  const continuation = useRef<CheckoutContinuation | null>(null),
    restoredKey = useRef("");
  const [continuationReady, setContinuationReady] = useState("");
  const keep = (saved: CheckoutContinuation | null) => {
    continuation.current = saved;
    setContinuationReady(saved?.id ?? "");
  };
  const expire = () => {
    keep(null);
    onProblem(copy.expired);
    clearCheckoutResume(window);
  };

  useEffect(() => {
    const returned = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      restoredKey.current = "";
      setContinuationReady("");
      onReturn();
    };
    window.addEventListener("pageshow", returned);
    return () => window.removeEventListener("pageshow", returned);
    // `onReturn` only sets state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!submitted) return;
    try {
      const saved = checkoutContinuationForRoute(window.sessionStorage, owner, currentHref);
      if (saved) clearCheckoutContinuation(window.sessionStorage, saved);
      if (checkoutHasResume(currentHref)) clearCheckoutResume(window);
    } catch {
      /* Editable storage must never replace or block submitted-request recovery. */
    }
    continuation.current = null;
    let active = true;
    queueMicrotask(() => {
      if (active) setContinuationReady("");
    });
    return () => {
      active = false;
    };
  }, [submitted, owner, currentHref]);
  useEffect(() => {
    if (
      !editable ||
      !sourceInitialized ||
      (buyAgainRequested && !buyAgainMode) ||
      !checkoutHasResume(currentHref)
    )
      return;
    const key = JSON.stringify([owner, currentHref, resumeVersion]);
    if (restoredKey.current === key) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const saved = checkoutContinuationForRoute(window.sessionStorage, owner, currentHref);
        if (
          saved?.draft.kind === "store" &&
          buyAgainMode &&
          !sourceCurrent &&
          !sourceMissing &&
          !sourceError
        )
          return;
        restoredKey.current = key;
        continuation.current = null;
        if (
          !saved ||
          saved.draft.kind !== "store" ||
          saved.draft.mode !== (buyAgainMode ? "buy-again" : "cart") ||
          (buyAgainMode && saved.draft.buyAgainSessionId !== buyAgainSession?.sessionId)
        ) {
          expire();
          return;
        }
        keep(saved);
        onRestore(saved.draft);
      } catch {
        onProblem(copy.storageError);
      }
    });
    return () => {
      active = false;
    };
    // Restore once per verified owner/source. Existing cart, quota and calendar checks validate selections.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    editable,
    owner,
    sourceInitialized,
    buyAgainMode,
    buyAgainRequested,
    sourceCurrent,
    sourceMissing,
    sourceError,
    buyAgainSession?.sessionId,
    currentHref,
    resumeVersion,
    locale,
  ]);
  useEffect(() => {
    const saved = continuation.current;
    if (!editable || !saved || saved.id !== continuationReady || saved.owner !== owner) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const draft = JSON.parse(draftKey) as StoreContinuationDraft;
        if (!updateCheckoutContinuation(window.sessionStorage, saved, draft, checkoutHref))
          expire();
      } catch {
        onError(copy.storageError);
      }
    });
    return () => {
      active = false;
    };
    // The callbacks only set state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable, owner, draftKey, continuationReady, locale, checkoutHref]);

  return {
    /** Whether the choices this page resumed are still its own. `confirmed`: the owner still is. */
    validate(confirmed: boolean) {
      const href = window.location.pathname + window.location.search;
      if (!checkoutHasResume(href)) return true;
      try {
        if (
          confirmed &&
          continuation.current &&
          checkoutContinuationForRoute(window.sessionStorage, owner, href)?.id ===
            continuation.current.id
        )
          return true;
        expire();
      } catch {
        onProblem(copy.storageError);
      }
      return false;
    },
    /** Leaves for the account, which comes back to the same choices. */
    leave(draft: StoreContinuationDraft) {
      try {
        const saved = saveCheckoutContinuation(
          window.sessionStorage,
          { owner, returnTo: checkoutHref, draft },
          crypto.randomUUID(),
        );
        const resumeHref = checkoutResumeHref(saved);
        keep(saved);
        restoredKey.current = JSON.stringify([owner, resumeHref, resumeVersion]);
        window.history.replaceState(window.history.state, "", resumeHref);
        window.location.assign(siteAccountHref(locale, resumeHref));
      } catch {
        onError(copy.storageError);
      }
    },
    /** A submitted order consumes the choices before any response or effect. */
    consume() {
      try {
        if (continuation.current)
          clearCheckoutContinuation(window.sessionStorage, continuation.current);
      } catch {
        /* The submitted intent remains authoritative. */
      }
      keep(null);
      try {
        if (checkoutHasResume(window.location.pathname + window.location.search))
          clearCheckoutResume(window);
      } catch {
        /* Official recovery still owns the persisted request. */
      }
    },
  };
}
