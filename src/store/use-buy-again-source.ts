"use client";

import { useEffect, useRef, useState } from "react";
import {
  checkoutContinuationForRoute,
  checkoutHasResume,
  continuationBuyAgain,
} from "@/account/checkout-continuation";
import type { useAuth } from "@/auth/AuthProvider";
import { CHECKOUT_COPY } from "@/data/checkout-copy";
import {
  readBuyAgain,
  reviewBuyAgainProducts,
  saveBuyAgain,
  updateBuyAgain,
  type BuyAgainSession,
} from "@/store/buy-again-session";
import {
  acknowledgeCartSaleConfiguration,
  recordCartSaleConflict,
  type SaleConfigurationConflict,
} from "@/store/cart-checkout";
import { readCheckoutIntent } from "@/store/checkout-intent";
import { isStorePurchaseQuantity, storePurchaseBounds } from "@/store/store-limits";
import type { StoreProductCard } from "@/store/store-model";
import { prepareBuyAgain, type BuyAgainLine } from "@/store/store-order-service";
import { buyAgainMessage } from "@/store/use-buy-again";
import type { useStoreSession } from "@/store/use-store-session";
import type { Locale } from "@/types";

type BuyAgainSourceInput = {
  owner: string;
  authenticated: boolean;
  authPending: boolean;
  session: ReturnType<typeof useAuth>["session"];
  locale: Locale;
  /** The address asks for the products of an earlier order. */
  requested: boolean;
  /** Change when the pending order, or the choices to resume, must be read again. */
  intentVersion: number;
  resumeVersion: number;
  run: ReturnType<typeof useStoreSession>;
  onStorageError: () => void;
};

/** Where the products come from: the cart, or an earlier order that is bought again. */
export function useBuyAgainSource({
  owner,
  authenticated,
  authPending,
  session: authSession,
  locale,
  requested,
  intentVersion,
  resumeVersion,
  run,
  onStorageError,
}: BuyAgainSourceInput) {
  const [buyAgainMode, setBuyAgainMode] = useState(false),
    [sourceInitialized, setSourceInitialized] = useState(false);
  const [buyAgainSession, setBuyAgainSession] = useState<BuyAgainSession | null>(null),
    [buyAgainRows, setBuyAgainRows] = useState<BuyAgainLine[]>([]),
    [sourceKey, setSourceKey] = useState(""),
    [sourceError, setSourceError] = useState(""),
    [sourceVersion, setSourceVersion] = useState(0),
    [sourceMissing, setSourceMissing] = useState(false);
  const [buyAgainCSA, setBuyAgainCSA] = useState<Record<string, boolean>>({});
  const buyAgainScope = useRef(""),
    sourceRequest = useRef(0);
  const expectedKey = `${owner}:${locale}:${sourceVersion}`,
    sourceCurrent = buyAgainSession?.owner === owner && sourceKey === expectedKey,
    sourceRows = sourceCurrent ? buyAgainRows : [];

  /** Shows the rows Core answered. `false` when the stored session is gone. */
  const showRows = (session: BuyAgainSession, rows: BuyAgainLine[]) => {
    const reviewed = updateBuyAgain(window.sessionStorage, session, (current) =>
      reviewBuyAgainProducts(current, rows),
    );
    if (!reviewed) {
      setSourceMissing(true);
      return false;
    }
    setBuyAgainSession(reviewed);
    setBuyAgainRows(rows);
    setSourceError(buyAgainMessage(rows, locale, reviewed.products));
    setSourceKey(expectedKey);
    return true;
  };

  useEffect(() => {
    if (authPending) return;
    let live = true;
    const load = async () => {
      if (live) setSourceInitialized(true);
      try {
        const saved = readCheckoutIntent(window.sessionStorage, owner);
        const mode = saved ? !!saved.buyAgain : requested;
        if (!live) return;
        setBuyAgainMode(mode);
        setSourceMissing(false);
        setSourceError("");
        const stored = mode ? readBuyAgain(window.sessionStorage, owner) : null;
        let session = mode
          ? saved?.buyAgain
            ? stored?.orderId === saved.buyAgain.orderId &&
              stored.sessionId === saved.buyAgain.sessionId
              ? stored
              : { owner, ...saved.buyAgain }
            : stored
          : null;
        if (session && !stored) saveBuyAgain(window.sessionStorage, session);
        if (mode && authenticated && !saved) {
          const href = window.location.pathname + window.location.search;
          const resumed = checkoutContinuationForRoute(window.sessionStorage, owner, href);
          if (checkoutHasResume(href)) {
            if (!resumed) {
              setSourceMissing(true);
              return;
            }
            const existing = session;
            session = continuationBuyAgain(resumed, existing);
            if (!session) {
              setSourceMissing(true);
              return;
            }
            if (!existing) saveBuyAgain(window.sessionStorage, session);
          }
        }
        const scope = JSON.stringify([
          owner,
          locale,
          sourceVersion,
          intentVersion,
          session?.sessionId,
        ]);
        if (scope !== buyAgainScope.current) {
          buyAgainScope.current = scope;
          setBuyAgainCSA({});
        }
        if (!mode) return;
        setBuyAgainSession(session);
        setBuyAgainRows([]);
        setSourceKey("");
        if (!authenticated || !session) {
          setSourceMissing(true);
          return;
        }
        const sequence = ++sourceRequest.current;
        const { orderId } = session;
        const rows = await run(() => prepareBuyAgain(orderId, locale));
        if (!live || sequence !== sourceRequest.current) return;
        showRows(session, rows);
      } catch {
        if (live) setSourceError(CHECKOUT_COPY[locale].productsCheckFailed);
      }
    };
    void load();
    return () => {
      live = false;
    };
    // `showRows` only reads the owner, locale and version listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    authPending,
    authSession,
    owner,
    authenticated,
    locale,
    sourceVersion,
    run,
    requested,
    intentVersion,
    resumeVersion,
  ]);

  /** Reads the products again. The answer is shown by the function it returns, `false` if it no longer may. */
  const refreshSource = async () => {
    const sequence = ++sourceRequest.current;
    const session = buyAgainSession;
    if (!session) throw Error("missing_buy_again");
    const rows = await run(() => prepareBuyAgain(session.orderId, locale));
    return () => sequence === sourceRequest.current && showRows(session, rows);
  };

  const change = (
    session: BuyAgainSession,
    update: (current: BuyAgainSession) => BuyAgainSession,
  ) => {
    const next = updateBuyAgain(window.sessionStorage, session, update);
    if (next) setBuyAgainSession(next);
    else setSourceMissing(true);
  };
  const recordSourceConflict = (session: BuyAgainSession, conflict: SaleConfigurationConflict) => {
    try {
      change(session, (current) => {
        const products = current.products ?? {};
        return { ...current, products: recordCartSaleConflict(products, conflict, products) };
      });
    } catch {
      onStorageError();
      throw Error("buy_again_storage_failed");
    }
  };
  const acknowledgeBuyAgain = (product: StoreProductCard) => {
    if (!buyAgainSession) return;
    try {
      change(buyAgainSession, (current) => {
        const entry = current.products?.[product.id];
        if (!entry) return current;
        const accepted = acknowledgeCartSaleConfiguration(
          entry,
          product.sale_configuration_fingerprint,
        );
        return accepted === entry
          ? current
          : { ...current, products: { ...current.products, [product.id]: accepted } };
      });
    } catch {
      onStorageError();
    }
  };

  /** Every product can be ordered as it was reviewed. */
  const sourceReady =
    sourceInitialized &&
    sourceCurrent &&
    !sourceError &&
    sourceRows.length > 0 &&
    sourceRows.every((line) => {
      const reviewed = buyAgainSession.products?.[line.productId];
      return (
        line.reason === null &&
        line.product?.sale_configuration_fingerprint &&
        !reviewed?.saleConfigurationReview &&
        reviewed?.saleConfigurationFingerprint === line.product.sale_configuration_fingerprint &&
        isStorePurchaseQuantity(line.quantity, storePurchaseBounds(line.product))
      );
    });

  return {
    buyAgainMode,
    sourceInitialized,
    buyAgainSession,
    sourceRows,
    sourceKey,
    sourceCurrent,
    sourceReady,
    sourceError,
    sourceMissing,
    buyAgainCSA,
    setBuyAgainCSA,
    retrySource: () => setSourceVersion((value) => value + 1),
    refreshSource,
    recordSourceConflict,
    acknowledgeBuyAgain,
  };
}
