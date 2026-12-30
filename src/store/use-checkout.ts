"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { codeRefusal, useStoreVoucher } from "@/store/use-store-voucher";
import { useNFV } from "@/state/NFVContext";
import { useAuth } from "@/auth/AuthProvider";
import { isUnauthorized } from "@/auth/auth-service";
import { siteAuthHref } from "@/auth/site-auth";
import { ORDER_DETAIL_COPY } from "@/data/order-copy";
import { STORE_COPY } from "@/data/store-copy";
import { clearBuyAgain } from "@/store/buy-again-session";
import {
  capturePageSession,
  GUEST_SESSION_BINDING,
  isPageSessionCurrent,
} from "@/auth/public-session-context";
import { useStoreSession } from "@/store/use-store-session";
import { useBuyAgainSource } from "@/store/use-buy-again-source";
import { useCheckoutAddress } from "@/store/use-checkout-address";
import { useCheckoutContinuation } from "@/store/use-checkout-continuation";
import { useCheckoutDelivery } from "@/store/use-checkout-delivery";
import { forgetGuestDraft, useCheckoutGuest } from "@/store/use-checkout-guest";
import { matchesShippingAddress, pricedStoreQuote } from "@/store/checkout-quote";
import { accountTabHref } from "@/lib/account-navigation";
import { forgetShippingAreas, readShippingAreas } from "@/hooks/useSupportedShippingAreas";
import { getCoinBalance } from "@/account/coins-service";
import type { SupportedShippingProvince } from "@/account/shipping-address-model";
import { buildStoreQuote, checkoutPayload, matchesCheckoutEstimate } from "@/store/store-quote";
import { createStoreCheckout, getStoreQuota, storeOrderHref } from "@/store/store-order-service";
import { rememberPlacedOrder } from "@/store/placed-order";
import {
  readCheckoutIntent,
  pendingCheckoutOwner,
  saveCheckoutIntent,
  clearCheckoutIntent,
  checkoutSignInOwner,
  requireCheckoutSignIn,
  clearCheckoutSignIn,
  checkoutDefinitelyRejected,
  checkoutRequoteReason,
  type StoreCheckoutIntent,
} from "@/store/checkout-intent";
import {
  isStorePurchaseQuantity,
  orderNoteTooLong,
  storePurchaseBounds,
  STORE_MAX_ORDER_LINES,
} from "@/store/store-limits";
import { STORE_COMMERCE_VERSION, STORE_SALE_CONFIGURATION_VERSION } from "@/store/store-contract";
import type { StoreProductCard } from "@/store/store-model";
import {
  cartAfterCheckout,
  hasPendingCartWeightEdit,
  saleConfigurationConflict,
} from "@/store/cart-checkout";
import { AccountApiError } from "@/account/account-api";
import {
  checkoutDestination,
  checkoutHasResume,
  checkoutRequiresMember,
  checkoutRestartHref,
  clearCheckoutResume,
  type StoreContinuationDraft,
} from "@/account/checkout-continuation";
import { CHECKOUT_COPY } from "@/data/checkout-copy";

function isSaleConfigurationChange(reason: unknown) {
  return reason === "sale_mode_changed" || reason === "sale_configuration_changed";
}

type CheckoutScreen =
  | {
      kind:
        | "loading"
        | "authError"
        | "guestOrderPending"
        | "resumeProblem"
        | "emptyCart"
        | "recovering"
        | "buyAgainMissing"
        | "ready";
    }
  | { kind: "signIn"; reason: "submittedOrder" | "expired" };

type SentPayment = { totalVnd: number; coins: number };

/** What the buyer agreed to in a request whose answer never came. */
const sentPayment = (attempt: StoreCheckoutIntent | null): SentPayment | null =>
  attempt && {
    totalVnd: attempt.payload.expected_total_vnd,
    coins: attempt.payload.expected_coins_used ?? 0,
  };

export function useCheckout() {
  const storeRequest = useStoreSession(),
    searchParams = useSearchParams(),
    buyAgainRequested = searchParams.get("source") === "buy-again";
  const {
      data,
      ui,
      storeAvailability,
      patch,
      setUI,
      refreshCheckoutProducts,
      recordCartSaleConflict,
      refreshResource,
      cartHydrated,
      accountSessionKey,
      retryCartProduct,
      acknowledgeCartProduct,
      updateCart,
    } = useNFV(),
    router = useRouter(),
    copy = CHECKOUT_COPY[ui.locale],
    auth = useAuth();
  const authenticated = auth.status === "authenticated",
    authReady = auth.status === "guest" || authenticated;
  const currentHref =
    typeof window !== "undefined"
      ? window.location.pathname + window.location.search
      : `/store/checkout/${ui.locale}?${searchParams}`;
  const pageSession = auth.status === "guest" ? capturePageSession() : null;
  const memberRequired = checkoutRequiresMember(
    auth.status,
    currentHref,
    !!pageSession && pageSession.binding !== GUEST_SESSION_BINDING,
  );
  const authPending = auth.status === "checking" || auth.status === "error";
  const currentCheckout = useRef<{
    auth: typeof auth;
    owner: string;
    resumeProblem: boolean;
    addressEditingSafe: boolean;
    tripScope: string;
    editableDraftKey: string;
  } | null>(null);

  const owner = authPending
    ? (auth.lastConfirmedSubject ?? "guest")
    : authenticated
      ? (auth.session?.subject ?? "")
      : "guest";
  const [areas, setAreas] = useState<SupportedShippingProvince[]>([]),
    [quota, setQuota] = useState<{
      active: boolean;
      products: { productId: string; availableUnits: number }[];
    }>({ active: false, products: [] });
  const [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState(false),
    [error, setError] = useState(""),
    [requote, setRequote] = useState<string | null>(null),
    [busy, setBusy] = useState(false);
  const [quoteLoad, setQuoteLoad] = useState({ key: "", session: auth.session });
  const [requoteState, setRequoteState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const previousOwner = useRef(owner),
    lifecycle = useRef(0),
    requoteRequest = useRef(0);
  const [loadVersion, setLoadVersion] = useState(0);
  const [resumeVersion, setResumeVersion] = useState(0),
    [resumeProblem, setResumeProblem] = useState(false);
  const checkoutCompleted = useRef(false),
    submitting = useRef(false),
    intent = useRef<StoreCheckoutIntent | null>(null),
    address = authenticated ? data.shippingAddress : null,
    addressState = ui.accountFetchState.address;
  const {
    guest,
    setGuest,
    guestReview,
    guestAddress,
    guestSubmitted,
    markGuestSubmitted,
    quotedShipping,
    quotedSupported,
    quoteFailed,
    quoteResolved,
    reloadShipping,
  } = useCheckoutGuest({ owner, active: !authPending && !authenticated, areas });
  const loadKey = `${owner}:${ui.locale}:${loadVersion}`,
    quotePending = loading || quoteLoad.key !== loadKey || quoteLoad.session !== auth.session,
    // A saved address comes with its delivery fee. Only a guest's area needs a quote.
    savedFee = address?.shippingFeeVnd ?? null,
    shipping = authenticated ? (savedFee === null ? null : Number(savedFee)) : quotedShipping,
    supported = authenticated ? !!address?.isSupported : quotedSupported,
    shippingError = !authenticated && quoteFailed,
    shippingResolved = authenticated || quoteResolved,
    shippingKnown = shippingResolved && shipping !== null;

  const [intentOwner, setIntentOwner] = useState(""),
    [recovering, setRecovering] = useState(false),
    [intentError, setIntentError] = useState(false),
    [intentVersion, setIntentVersion] = useState(0);
  const [pendingOwner, setPendingOwner] = useState<string | null>(null);
  useLayoutEffect(() => {
    patch({ checkoutLocked: busy || recovering || intentError });
    return () => patch({ checkoutLocked: false });
  }, [busy, recovering, intentError, patch]);
  const [recoveryDate, setRecoveryDate] = useState<string | null>(null);
  const [recoveryPayment, setRecoveryPayment] = useState<SentPayment | null>(null),
    [reauthOwner, setReauthOwner] = useState<string | null>(null);
  // Both belong to one account, so another one starts from its own balance, used by default.
  const [coins, setCoins] = useState({ owner: "", balance: 0 }),
    [coinsDeclinedBy, setCoinsDeclinedBy] = useState("");
  const source = useBuyAgainSource({
    owner,
    authenticated,
    authPending,
    session: auth.session,
    locale: ui.locale,
    requested: buyAgainRequested,
    intentVersion,
    resumeVersion,
    run: storeRequest,
    onStorageError: () => setIntentError(true),
  });
  const {
    buyAgainMode,
    sourceInitialized,
    buyAgainSession,
    sourceRows,
    sourceCurrent,
    sourceError,
    sourceMissing,
    buyAgainCSA,
    setBuyAgainCSA,
  } = source;
  const quantities = buyAgainMode
    ? Object.fromEntries(sourceRows.map((line) => [line.productId, line.quantity]))
    : Object.fromEntries(Object.entries(ui.cart).map(([id, line]) => [id, line.quantity]));
  const useQuota = buyAgainMode ? buyAgainCSA : ui.applyCSA;
  const heldQuota = useRef<{ owner: string; selection: typeof ui.applyCSA } | null>(null);
  useLayoutEffect(() => {
    // NFV clears account data on an error. Keep this checkout's draft until the owner is known.
    if (auth.status === "error" && owner !== "guest" && !heldQuota.current)
      heldQuota.current = { owner, selection: ui.applyCSA };
    if (authPending) return;
    const draft = heldQuota.current;
    heldQuota.current = null;
    if (authenticated && draft?.owner === owner && draft.selection !== ui.applyCSA)
      patch({ applyCSA: draft.selection });
  }, [auth.status, authPending, authenticated, owner, ui.applyCSA, patch]);
  const products = buyAgainMode
    ? sourceRows.flatMap((line) => (line.product ? [line.product] : []))
    : Object.entries(ui.cart).flatMap(([id, line]) => {
        const product = data.storeProducts[id];
        return product &&
          ui.cartProductState[id] !== "sale_mode_changed" &&
          (product.sale_mode ?? "unit") === line.saleMode
          ? [product]
          : [];
      });
  const rememberSignIn = useCallback((attempt: StoreCheckoutIntent | null) => {
    if (!attempt || attempt.owner === "guest") return;
    try {
      requireCheckoutSignIn(window.sessionStorage, attempt.owner);
      setReauthOwner(attempt.owner);
    } catch {
      setIntentError(true);
    }
  }, []);

  /** What the signed-in buyer may pay with besides money. */
  const readBalances = useCallback(
    () =>
      storeRequest(
        () => Promise.all([getStoreQuota(ui.locale), getCoinBalance()]),
        () => rememberSignIn(intent.current),
      ),
    [storeRequest, rememberSignIn, ui.locale],
  );

  useEffect(() => {
    if (authPending) return;
    const session = auth.session;
    let live = true;
    queueMicrotask(() => {
      if (live) {
        setLoading(true);
        setLoadError(false);
      }
    });
    // A member's address already names its area, and a guest has no quota.
    const read = async () => {
      if (authenticated) {
        const [nextQuota, balance] = await readBalances();
        if (live) {
          setQuota(nextQuota);
          setCoins({ owner, balance });
        }
      } else {
        const nextAreas = await readShippingAreas(ui.locale);
        if (live) {
          setAreas(nextAreas);
          setQuota({ active: false, products: [] });
        }
      }
    };
    read()
      .catch(() => {
        if (live) setLoadError(true);
      })
      .finally(() => {
        if (live) {
          setQuoteLoad({ key: loadKey, session });
          setLoading(false);
        }
      });
    return () => {
      live = false;
    };
  }, [authPending, authenticated, auth.session, owner, ui.locale, loadKey, readBalances]);

  // Session/locale changes invalidate pending work but never reopen a completed checkout.
  useLayoutEffect(
    () => () => {
      lifecycle.current += 1;
    },
    [owner, auth.status, auth.session, ui.locale, buyAgainMode],
  );
  useEffect(() => {
    if (!authPending && previousOwner.current !== owner) {
      previousOwner.current = owner;
      if (!buyAgainMode) patch({ applyCSA: {} });
    }
    submitting.current = checkoutCompleted.current;
    setBusy(checkoutCompleted.current);
    setRequote(null);
    setRequoteState("idle");
    setError("");
    setRecovering(!!intent.current);
    setRecoveryDate(intent.current?.payload.delivery_date ?? null);
    setRecoveryPayment(sentPayment(intent.current));
  }, [owner, authPending, auth.status, auth.session, ui.locale, patch, buyAgainMode]);
  // Replaying the exact saved request also works when prices, address or cart changed after reload.
  useEffect(() => {
    if (authPending) return;
    intent.current = null;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRecovering(false);
    setRecoveryDate(null);
    setRecoveryPayment(null);
    setIntentError(false);
    setPendingOwner(null);
    setReauthOwner(null);
    try {
      const pending = pendingCheckoutOwner(window.sessionStorage, owner);
      setPendingOwner(pending);
      setReauthOwner(checkoutSignInOwner(window.sessionStorage));
      intent.current =
        pending !== null && pending !== owner
          ? null
          : readCheckoutIntent(window.sessionStorage, owner);
      setRecovering(!!intent.current);
      setRecoveryDate(intent.current?.payload.delivery_date ?? null);
      setRecoveryPayment(sentPayment(intent.current));
    } catch {
      setIntentError(true);
    }
    setIntentOwner(owner);
  }, [authPending, owner, intentVersion]);
  const quote = buildStoreQuote({
    products,
    quantities,
    useQuota,
    quota: quota.products,
    hasActiveCsa: authenticated && quota.active && !quotePending,
  });
  const tooManyProducts = Object.keys(quantities).length > STORE_MAX_ORDER_LINES;
  const pendingWeightEdit =
    !buyAgainMode && hasPendingCartWeightEdit(ui.cart, ui.cartWeightDrafts ?? {});
  const cartReady =
    !pendingWeightEdit &&
    !tooManyProducts &&
    (buyAgainMode
      ? source.sourceReady
      : cartHydrated &&
        products.length === Object.keys(ui.cart).length &&
        products.every((product) => {
          const id = product.id,
            verified = storeAvailability[id];
          return (
            ui.cartProductState[id] === "ready" &&
            !ui.cartProductNotice[id] &&
            !!product.sale_configuration_fingerprint &&
            ui.cart[id].saleConfigurationFingerprint === product.sale_configuration_fingerprint &&
            isStorePurchaseQuantity(ui.cart[id].quantity, storePurchaseBounds(product, verified))
          );
        }));
  /** The signed-in owner is confirmed, and no submitted order is in the way of a change. */
  const editable =
    authenticated &&
    accountSessionKey === owner &&
    intentOwner === owner &&
    !intentError &&
    !recovering &&
    pendingOwner === null;
  const quoteFinal =
    accountSessionKey === owner &&
    (!authenticated || addressState === "ready") &&
    !quotePending &&
    !loadError &&
    !shippingError &&
    supported &&
    shippingKnown &&
    cartReady &&
    requoteState !== "loading" &&
    requoteState !== "error";
  const addressEditingSafe =
    editable &&
    addressState === "ready" &&
    (!address || !!address.shippingAddressVersion) &&
    (!reauthOwner || reauthOwner === owner) &&
    !busy &&
    !resumeProblem &&
    sourceInitialized &&
    cartHydrated &&
    (buyAgainMode ? sourceCurrent : Object.keys(ui.cart).length > 0);
  const { missingContact, addressBlocked, addressForm, editAddress } = useCheckoutAddress({
    owner,
    authenticated,
    editingSafe: addressEditingSafe,
  });
  // What a captured press must still find to leave for the account.
  const tripScope = JSON.stringify([
    owner,
    auth.session?.binding,
    ui.locale,
    currentHref,
    buyAgainMode,
    buyAgainSession?.sessionId,
    buyAgainSession?.orderId,
    resumeVersion,
  ]);
  const ready =
    quoteFinal &&
    accountSessionKey === owner &&
    (authenticated
      ? !!address?.updatedAt &&
        !!address.shippingAddressVersion &&
        !addressBlocked &&
        !missingContact
      : guestReview.complete);

  const quoteSessionScope = auth.session?.binding ?? owner;
  const saleReviewPending = isSaleConfigurationChange(requote);
  const recordSaleConfigurationConflict = (
    failure: unknown,
    lines: ReadonlyArray<{ product_id: string }>,
    snapshot = ui.cart,
    session = buyAgainSession,
  ) => {
    if (!(failure instanceof AccountApiError)) return null;
    const conflict = saleConfigurationConflict(failure, lines);
    if (!conflict) return null;
    if (buyAgainMode && session) source.recordSourceConflict(session, conflict);
    else recordCartSaleConflict(conflict, snapshot);
    return conflict;
  };
  const code = useStoreVoucher(owner, authenticated),
    appliedCode = code.applied;
  const delivery = useCheckoutDelivery({
    buyer: owner,
    session: auth.session,
    sessionScope: quoteSessionScope,
    locale: ui.locale,
    enabled:
      authReady &&
      (!memberRequired || pendingOwner === "guest") &&
      !resumeProblem &&
      intentOwner === owner &&
      accountSessionKey === owner &&
      !recovering &&
      !intentError &&
      (pendingOwner === null || pendingOwner === owner),
    ready: ready && !saleReviewPending,
    locked: busy || recovering || pendingOwner !== null,
    request: {
      locale: ui.locale,
      lines: quote.lines.map((line) => ({
        product_id: line.product.id,
        sale_mode: line.product.sale_mode ?? "unit",
        quantity: line.quantity,
        use_quota: line.useQuota,
        expected_sale_configuration_fingerprint: buyAgainMode
          ? buyAgainSession?.products?.[line.product.id]?.saleConfigurationFingerprint
          : ui.cart[line.product.id]?.saleConfigurationFingerprint,
      })),
      ...(authenticated ? {} : { guest: guestAddress }),
      ...(appliedCode ? { coupon_code: appliedCode } : {}),
    },
    context: JSON.stringify({
      address,
      quota,
      products,
      source: buyAgainSession,
      sourceKey: source.sourceKey,
    }),
    onQuoteConflict: (failure, request) => {
      const conflict = recordSaleConfigurationConflict(failure, request.lines);
      if (!conflict) return;
      handledQuoteError.current = failure;
      setRequote(conflict.kind);
      setError(requoteMessage(conflict.kind));
      void refreshRequote(conflict.kind);
    },
    run: storeRequest,
  });
  const requestDeliveryQuote = delivery.requestQuote;
  const quoteErrorCode = delivery.error instanceof AccountApiError ? delivery.error.code : null;
  const basketQuoteError =
    quoteErrorCode === "commerce_weight_disabled"
      ? STORE_COPY[ui.locale].weightDisabled
      : quoteErrorCode === "store_order_amount_out_of_range"
        ? STORE_COPY[ui.locale].amountOutOfRange
        : null;
  const [resumePreview, setResumePreview] = useState(false);
  // The note belongs to one buyer and one order, so another buyer or a buy-again order starts empty.
  const [noteDraft, setNoteDraft] = useState({ scope: "", text: "" }),
    noteScope = `${owner}:${buyAgainMode ? (buyAgainSession?.sessionId ?? "") : ""}`,
    orderNote = noteDraft.scope === noteScope ? noteDraft.text : "";
  const checkoutHref = `/store/checkout/${ui.locale}${buyAgainMode || buyAgainRequested ? "?source=buy-again" : ""}`;
  const editableDraft: StoreContinuationDraft = {
    kind: "store",
    mode: buyAgainMode ? "buy-again" : "cart",
    buyAgainSessionId: buyAgainMode ? (buyAgainSession?.sessionId ?? null) : null,
    ...(buyAgainMode && buyAgainSession ? { buyAgainOrderId: buyAgainSession.orderId } : {}),
    deliveryDate: delivery.date,
    quota: useQuota,
  };
  const editableDraftKey = JSON.stringify(editableDraft);
  useLayoutEffect(() => {
    currentCheckout.current = {
      auth,
      owner: accountSessionKey,
      resumeProblem,
      addressEditingSafe,
      tripScope,
      editableDraftKey,
    };
    return () => {
      currentCheckout.current = null;
    };
  }, [auth, accountSessionKey, resumeProblem, addressEditingSafe, tripScope, editableDraftKey]);
  const continuation = useCheckoutContinuation({
    owner,
    locale: ui.locale,
    currentHref,
    checkoutHref,
    editable,
    submitted: authenticated && intentOwner === owner && (recovering || pendingOwner === owner),
    buyAgainRequested,
    source,
    draftKey: editableDraftKey,
    resumeVersion,
    onReturn: () => setResumeVersion((value) => value + 1),
    onRestore: (draft) => {
      if (buyAgainMode) setBuyAgainCSA(draft.quota);
      else patch({ applyCSA: draft.quota });
      delivery.select(draft.deliveryDate);
      setResumePreview(true);
    },
    onError: setError,
    onProblem: (message) => {
      setResumeProblem(true);
      setError(message);
    },
  });
  const validateEditableContinuation = () => {
    const boundary = currentCheckout.current;
    return continuation.validate(
      boundary?.auth.status === "authenticated" &&
        boundary.auth.session?.subject === owner &&
        boundary.owner === owner,
    );
  };
  /** Leaves to complete the account's name or phone number, and comes back with the same choices. */
  const openAccount = () => {
    const boundary = currentCheckout.current;
    if (
      !boundary?.addressEditingSafe ||
      boundary.auth.status !== "authenticated" ||
      boundary.auth.session?.subject !== owner ||
      boundary.owner !== owner ||
      boundary.tripScope !== tripScope ||
      window.location.pathname + window.location.search !== currentHref ||
      submitting.current ||
      intent.current ||
      checkoutCompleted.current
    )
      return;
    const binding = boundary.auth.session.binding,
      page = capturePageSession();
    if (binding && (binding !== page?.binding || !isPageSessionCurrent(page))) return;
    try {
      if (pendingCheckoutOwner(window.sessionStorage, owner) !== null) {
        setIntentVersion((value) => value + 1);
        return;
      }
    } catch {
      setIntentError(true);
      return;
    }
    if (!validateEditableContinuation()) return;
    continuation.leave(JSON.parse(boundary.editableDraftKey) as StoreContinuationDraft);
  };
  const requestVerifiedQuote = useCallback(async () => {
    const request = lifecycle.current;
    const fresh = await requestDeliveryQuote();
    if (request !== lifecycle.current) return null;
    if (!fresh || !authenticated || matchesShippingAddress(fresh, address)) return fresh;
    const sequence = ++requoteRequest.current;
    setRequote("shipping_address_changed");
    setRequoteState("loading");
    setError(copy.addressRequote);
    try {
      await refreshResource("address");
      if (request === lifecycle.current && sequence === requoteRequest.current)
        setRequoteState("ready");
    } catch {
      if (request === lifecycle.current && sequence === requoteRequest.current)
        setRequoteState("error");
    }
    return null;
  }, [requestDeliveryQuote, authenticated, address, copy.addressRequote, refreshResource]);
  const serverQuote =
    delivery.quote && (!authenticated || matchesShippingAddress(delivery.quote, address))
      ? delivery.quote
      : null;
  const previousQuote =
    delivery.previousQuote &&
    (!authenticated || matchesShippingAddress(delivery.previousQuote, address))
      ? delivery.previousQuote
      : null;
  const itemQuote = serverQuote ?? previousQuote;
  const displayQuote = itemQuote ? pricedStoreQuote(quote, itemQuote) : quote;
  const selectedDay = delivery.calendar?.dates.find((day) => day.date === delivery.date);
  const localShipping =
    selectedDay && shippingKnown && !delivery.invalidDate
      ? selectedDay.freeShipping
        ? 0
        : shipping
      : null;
  const displayShipping = serverQuote?.shippingFeeVnd ?? localShipping;
  // Only Core can price a code, so nothing is estimated while one is waiting for its quote.
  const displayDiscount = serverQuote?.discountVnd ?? 0,
    codePending = !!appliedCode && !serverQuote;
  // Hide estimates outside the wire range while leaving Core's read-only quote available.
  const subtotalOutOfRange = !Number.isSafeInteger(displayQuote.cashSubtotalVnd);
  const estimatedTotal =
    subtotalOutOfRange || displayShipping === null
      ? null
      : displayQuote.cashSubtotalVnd + displayShipping;
  const displayTotal = ready
    ? (serverQuote?.totalVnd ??
      (!appliedCode && Number.isSafeInteger(estimatedTotal) ? estimatedTotal : null))
    : null;
  const coinsBalance = authenticated && coins.owner === owner ? coins.balance : 0,
    useCoins = coinsDeclinedBy !== owner,
    /** What xu can pay of this order; without a total yet, the whole balance. */
    coinsUsable = displayTotal === null ? coinsBalance : Math.min(coinsBalance, displayTotal),
    coinsUsed = useCoins ? coinsUsable : 0;
  const amountOutOfRange =
    subtotalOutOfRange || (estimatedTotal !== null && !Number.isSafeInteger(estimatedTotal));
  const freeCompanion = serverQuote
    ? serverQuote.shippingDiscountReason === "csa_companion_delivery"
    : !!selectedDay?.freeShipping;
  // A refresh changes the quote key. Wait for review before quoting the same basket again.
  const canPreview =
    authenticated &&
    ready &&
    !addressForm &&
    !requote &&
    !!selectedDay &&
    !delivery.invalidDate &&
    !delivery.calendarError &&
    !busy &&
    !recovering &&
    !intentError &&
    pendingOwner === null;
  const needsPreview = resumePreview || (!!appliedCode && !delivery.quote && !delivery.error);
  useEffect(() => {
    if (!canPreview || !needsPreview || delivery.quoteLoading) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      if (resumePreview) setResumePreview(false);
      void requestVerifiedQuote().catch(() => {});
    });
    return () => {
      active = false;
    };
  }, [canPreview, needsPreview, resumePreview, delivery.quoteLoading, requestVerifiedQuote]);
  const retryQuote = () => void requestVerifiedQuote().catch(() => {});
  const refreshRequote = async (reason = requote) => {
    const request = lifecycle.current,
      sequence = ++requoteRequest.current;
    setRequoteState("loading");
    reloadShipping();
    const current = () => request === lifecycle.current && sequence === requoteRequest.current;
    try {
      const refreshAreas =
        reason === "shipping_area_unsupported" || reason === "shipping_address_changed";
      // The address form, which may open next, must not offer a refused area.
      if (refreshAreas) forgetShippingAreas();
      const [[nextQuota, balance], showSource, nextAreas] = await Promise.all([
        authenticated
          ? readBalances()
          : Promise.resolve<Awaited<ReturnType<typeof readBalances>>>([
              { active: false, products: [] },
              0,
            ]),
        buyAgainMode
          ? source.refreshSource()
          : refreshCheckoutProducts(Object.keys(ui.cart), current).then(() => null),
        refreshAreas && !authenticated ? readShippingAreas(ui.locale) : Promise.resolve(null),
        authenticated ? refreshResource("address") : Promise.resolve(),
      ]);
      if (!current()) return;
      setQuota(nextQuota);
      setCoins({ owner, balance });
      if (nextAreas) setAreas(nextAreas);
      if (showSource && !showSource()) return;
      if (refreshAreas && !authenticated) markGuestSubmitted();
      setRequoteState("ready");
    } catch {
      if (current()) setRequoteState("error");
    }
  };
  const requoteMessage = (reason: unknown) =>
    reason === "sale_mode_changed"
      ? STORE_COPY[ui.locale].saleModeChanged
      : reason === "sale_configuration_changed"
        ? copy.saleConfigurationChanged
        : reason === "delivery_date_invalid"
          ? copy.dateInvalid
          : reason === "price_changed"
            ? copy.priceRequote
            : reason === "stock_changed"
              ? copy.stockRequote
              : reason === "quota_changed"
                ? copy.quotaRequote
                : reason === "shipping_address_changed"
                  ? copy.addressRequote
                  : reason === "total_changed"
                    ? copy.totalRequote
                    : reason === "coins_changed"
                      ? copy.coinsRequote
                      : copy.changed;
  const handledQuoteError = useRef<unknown>(null);
  useEffect(() => {
    let active = true;
    if (!delivery.error || delivery.error === handledQuoteError.current) return;
    queueMicrotask(() => {
      if (!active) return;
      handledQuoteError.current = delivery.error;
      const failure = delivery.error,
        refusal = appliedCode ? codeRefusal(failure) : null;
      if (refusal) {
        code.refuse(refusal);
        return;
      }
      if (failure instanceof AccountApiError) {
        const reason = checkoutRequoteReason(failure);
        if (reason && reason !== "delivery_date_invalid") {
          setRequote(reason);
          setError(requoteMessage(reason));
          void refreshRequote(reason);
        }
      }
    });
    return () => {
      active = false;
    };
    // Recovery owns the current failed quote; resource refresh does not re-handle it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [delivery.error]);
  const submit = async () => {
    const boundary = currentCheckout.current;
    if (!boundary || (boundary.resumeProblem && !intent.current)) return;
    const currentAuth = boundary.auth,
      currentOwner =
        currentAuth.status === "authenticated"
          ? currentAuth.session?.subject
          : currentAuth.status === "guest"
            ? "guest"
            : null;
    const binding = currentAuth.status === "guest" ? capturePageSession() : null;
    if (
      currentOwner !== owner ||
      boundary.owner !== owner ||
      (checkoutRequiresMember(
        currentAuth.status,
        window.location.pathname + window.location.search,
        !!binding && binding.binding !== GUEST_SESSION_BINDING,
      ) &&
        intent.current?.owner !== "guest")
    )
      return;
    if ((memberRequired && intent.current?.owner !== "guest") || (resumeProblem && !intent.current))
      return;
    if (!intent.current && !validateEditableContinuation()) return;
    if (
      !authReady ||
      checkoutCompleted.current ||
      submitting.current ||
      intentOwner !== owner ||
      intentError ||
      (pendingOwner !== null && pendingOwner !== owner)
    )
      return;
    if (!intent.current && orderNoteTooLong(orderNote)) return;
    if (!intent.current) {
      if (!authenticated) {
        markGuestSubmitted();
        if (!guestReview.complete) return;
      }
      if (codePending) return;
      if (
        !ready ||
        addressForm ||
        !selectedDay ||
        delivery.invalidDate ||
        delivery.calendarError ||
        requote
      )
        return;
    }
    const request = lifecycle.current;
    let attempt = intent.current;
    const firstAttempt = !attempt;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      if (!attempt) {
        const fresh = await requestVerifiedQuote();
        if (request !== lifecycle.current) return;
        if (!fresh) {
          // The order changed while it was priced. Keep a more precise message if there is one.
          setError((current) => current || copy.changed);
          return;
        }
        if (
          displayShipping === null ||
          displayTotal === null ||
          !matchesCheckoutEstimate(fresh, {
            quote: displayQuote,
            deliveryDate: delivery.date,
            shippingFeeVnd: displayShipping,
            discountVnd: displayDiscount,
            totalVnd: displayTotal,
          })
        ) {
          setRequote("changed");
          setRequoteState("ready");
          setError(copy.changed);
          return;
        }
        const payload = checkoutPayload({
          quote: fresh,
          locale: ui.locale,
          guest: authenticated ? undefined : guestAddress,
          idempotencyKey: crypto.randomUUID(),
          customerNote: orderNote,
          coinsUsed,
        });
        attempt = {
          owner,
          payload,
          contractVersion: STORE_COMMERCE_VERSION,
          saleConfigurationVersion: STORE_SALE_CONFIGURATION_VERSION,
          ...(buyAgainMode && buyAgainSession
            ? {
                buyAgain: {
                  orderId: buyAgainSession.orderId,
                  sessionId: buyAgainSession.sessionId,
                },
              }
            : {}),
        };
        try {
          saveCheckoutIntent(window.sessionStorage, attempt);
        } catch {
          setIntentError(true);
          return;
        }
        intent.current = attempt;
        setPendingOwner(owner);
        continuation.consume();
      }
      const submitted = attempt;
      const order = await storeRequest(
        () =>
          createStoreCheckout(
            submitted.payload,
            submitted.contractVersion ?? 1,
            submitted.saleConfigurationVersion,
          ),
        () => rememberSignIn(submitted),
      );
      if (request !== lifecycle.current) return;
      // A successful checkout is terminal until navigation unmounts this screen.
      checkoutCompleted.current = true;
      setPlaced(true);
      try {
        clearCheckoutIntent(window.sessionStorage, attempt.owner);
        clearCheckoutSignIn(window.sessionStorage, attempt.owner);
        setReauthOwner(null);
        setPendingOwner(null);
      } catch {
        /* A retained request will replay the same Backend order. */
      }
      intent.current = null;
      setRecovering(false);
      if (checkoutHasResume(window.location.pathname + window.location.search))
        clearCheckoutResume(window);
      if (attempt.buyAgain) {
        try {
          clearBuyAgain(window.sessionStorage, attempt.owner, attempt.buyAgain.sessionId);
        } catch {}
      } else setUI((state) => ({ ...state, ...cartAfterCheckout(state, submitted.payload.lines) }));
      if (!attempt.buyAgain) forgetGuestDraft();
      rememberPlacedOrder(order, attempt.owner);
      // Back must not return to a checkout whose basket is gone.
      router.replace(storeOrderHref(order));
    } catch (reason) {
      if (request !== lifecycle.current) return;
      if (isUnauthorized(reason) || !attempt) return;
      // The throttle answers before Core reads the request, so only a key never sent before is surely unused.
      if (
        reason instanceof AccountApiError &&
        (checkoutDefinitelyRejected(reason) || (firstAttempt && reason.status === 429))
      ) {
        const snapshot = Object.fromEntries(
          Object.entries(ui.cart).filter(([id, line]) =>
            attempt!.payload.lines.some(
              (sent) =>
                sent.product_id === id &&
                (sent.sale_mode ?? "unit") === line.saleMode &&
                sent.expected_sale_configuration_fingerprint === line.saleConfigurationFingerprint,
            ),
          ),
        );
        try {
          recordSaleConfigurationConflict(
            reason,
            attempt.payload.lines,
            snapshot,
            attempt.buyAgain ? { owner: attempt.owner, ...attempt.buyAgain } : null,
          );
        } catch {
          return;
        }
        try {
          clearCheckoutIntent(window.sessionStorage, attempt.owner);
          clearCheckoutSignIn(window.sessionStorage, attempt.owner);
          setReauthOwner(null);
          setPendingOwner(null);
          intent.current = null;
          setRecovering(false);
        } catch {
          setIntentError(true);
          return;
        }
        const refreshReason = checkoutRequoteReason(reason),
          refusal = attempt.payload.coupon_code ? codeRefusal(reason) : null;
        delivery.refresh();
        const submittedCode = attempt.payload.coupon_code;
        if (refusal) {
          code.refuse(refusal, submittedCode);
          return;
        }
        // A restored intent owns the code until Core definitively rejects the old key.
        if (!firstAttempt && authenticated && attempt.owner === owner && submittedCode)
          code.restore(submittedCode);
        if (refreshReason) {
          setRequote(refreshReason);
          setError(requoteMessage(refreshReason));
          await refreshRequote(refreshReason);
        } else
          setError(
            reason.code === "store_membership_frozen"
              ? copy.membershipFrozen
              : reason.code === "commerce_weight_disabled"
                ? STORE_COPY[ui.locale].weightDisabled
                : reason.code === "store_order_amount_out_of_range"
                  ? STORE_COPY[ui.locale].amountOutOfRange
                  : copy.failed,
          );
      } else {
        setRecoveryDate(attempt.payload.delivery_date ?? null);
        setRecoveryPayment(sentPayment(attempt));
        setRecovering(true);
        setError("");
      }
    } finally {
      if (request === lifecycle.current && !checkoutCompleted.current) {
        submitting.current = false;
        setBusy(false);
      }
    }
  };

  // Presentation only: the existing readiness/submit rules remain authoritative.
  const screenIdentity = `${owner}:${ui.locale}`;
  const basePending =
    !sourceInitialized ||
    !cartHydrated ||
    auth.status === "checking" ||
    accountSessionKey !== owner ||
    intentOwner !== owner;
  const productsPending =
    !buyAgainMode && Object.keys(ui.cart).some((id) => ui.cartProductState[id] === "loading");
  const sourcePending = buyAgainMode && !sourceCurrent && !sourceError && !sourceMissing;
  const shippingPending =
    !shippingResolved && !!guest.provinceCode && !!guest.wardCode && !shippingError;
  const resourcesPending =
    quotePending ||
    (authenticated && addressState === "loading") ||
    delivery.calendarLoading ||
    productsPending ||
    sourcePending ||
    shippingPending;
  const resourceFailed =
    loadError ||
    shippingError ||
    (authenticated && addressState === "error") ||
    !!delivery.calendarError ||
    !!sourceError ||
    (!buyAgainMode &&
      Object.keys(ui.cart).some((id) =>
        ["error", "unavailable", "sale_mode_changed"].includes(ui.cartProductState[id]),
      ));
  const [presentation, setPresentation] = useState({ identity: screenIdentity, shown: false });
  if (
    presentation.identity !== screenIdentity ||
    (!basePending && (!resourcesPending || resourceFailed) && !presentation.shown)
  ) {
    setPresentation({
      identity: screenIdentity,
      shown: !basePending && (!resourcesPending || resourceFailed),
    });
  }
  const initialPending =
    resourcesPending &&
    !resourceFailed &&
    (presentation.identity !== screenIdentity || !presentation.shown);
  const updating = resourcesPending || requoteState === "loading";
  // Which screen to draw. The first that applies wins.
  const requiredMemberOwner =
    pendingOwner !== "guest" ? (pendingOwner ?? reauthOwner) : reauthOwner;
  const screen = (): CheckoutScreen => {
    // The basket is already empty while the order page opens.
    if (placed) return { kind: "loading" };
    if (auth.status === "error") return { kind: "authError" };
    if (
      auth.status !== "checking" &&
      auth.status !== "guest" &&
      intentOwner === owner &&
      pendingOwner === "guest"
    )
      return { kind: "guestOrderPending" };
    if (
      (memberRequired && pendingOwner !== "guest") ||
      (auth.status !== "checking" && requiredMemberOwner !== null && owner !== requiredMemberOwner)
    )
      return {
        kind: "signIn",
        reason: requiredMemberOwner !== null ? "submittedOrder" : "expired",
      };
    if (basePending) return { kind: "loading" };
    if (resumeProblem && !recovering && !intentError) return { kind: "resumeProblem" };
    if (
      !buyAgainMode &&
      !Object.keys(ui.cart).length &&
      !recovering &&
      intentOwner === owner &&
      !intentError
    )
      return { kind: "emptyCart" };
    if (recovering) return { kind: "recovering" };
    if (buyAgainMode && sourceMissing && !intentError) return { kind: "buyAgainMissing" };
    if (initialPending && !intentError && !addressForm) return { kind: "loading" };
    return { kind: "ready" };
  };

  const storeHref = `/store/${ui.locale}`,
    ordersHref = accountTabHref(ui.locale, "orders");
  // Until the source is known, the address tells which one it will be.
  const back = (sourceInitialized ? buyAgainMode : buyAgainRequested)
    ? { label: copy.orders, href: ordersHref }
    : { label: ORDER_DETAIL_COPY[ui.locale].backToStore, href: storeHref };
  const goToStore = () => router.push(storeHref);
  const goToOrders = () => router.replace(ordersHref);
  const openCart = () => patch({ cartOpen: true });
  const restart = () => {
    clearCheckoutResume(window);
    setResumeProblem(false);
    setError("");
  };
  const selectDate = (date: string) => {
    delivery.select(date);
    setError(requote ? copy.changed : "");
  };
  const acceptQuote = () => {
    setRequote(null);
    setError("");
  };
  const applyCsa = (id: string, checked: boolean) =>
    buyAgainMode
      ? setBuyAgainCSA({ ...buyAgainCSA, [id]: checked })
      : patch({ applyCSA: { ...ui.applyCSA, [id]: checked } });
  const removeProduct = (id: string) => updateCart(id, -ui.cart[id].quantity);
  const acknowledgeBuyAgain = (product: StoreProductCard) => {
    if (!busy && !recovering) source.acknowledgeBuyAgain(product);
  };

  const unsupported = authenticated
    ? !!address && !supported
    : !quotePending &&
      shippingResolved &&
      !!guest.provinceCode &&
      !!guest.wardCode &&
      !supported &&
      !shippingError;
  // Only the guest's own details are left to fill in, so the button stays pressable: a press marks
  // what is missing, and submit() stops there.
  const onlyGuestDetailsMissing =
    auth.status === "guest" &&
    accountSessionKey === owner &&
    !guestReview.complete &&
    cartReady &&
    !quotePending &&
    !loadError &&
    !shippingError &&
    !unsupported &&
    requoteState !== "loading" &&
    requoteState !== "error";
  // A failure left by another page would show in the address form.
  useEffect(() => {
    patch({ error: "" });
  }, [patch]);
  const [guestPresses, setGuestPresses] = useState(0);
  const [placed, setPlaced] = useState(false);
  const confirm = () => {
    if (onlyGuestDetailsMissing) setGuestPresses((presses) => presses + 1);
    return submit();
  };

  return {
    locale: ui.locale,
    screen: screen(),
    authenticated,
    auth,
    busy,
    recovering,
    error,
    updating,
    signInHref: siteAuthHref(
      "login",
      ui.locale,
      checkoutDestination(currentHref) ?? checkoutRestartHref(currentHref) ?? checkoutHref,
    ),
    voucherSignInHref:
      auth.status === "guest" ? siteAuthHref("login", ui.locale, checkoutHref) : undefined,
    intentError,
    intentPending: intentOwner !== owner,
    retryIntent: () => setIntentVersion((value) => value + 1),
    recoveryDate,
    recoveryPayment,
    restart,
    back,
    storeHref,
    ordersHref,
    goToStore,
    goToOrders,
    openCart,
    buyAgainMode,
    buyAgainSession,
    sourceError:
      buyAgainSession?.owner === owner ? sourceError : sourceError && copy.productsCheckFailed,
    retrySource: source.retrySource,
    amountOutOfRange,
    tooManyProducts,
    address,
    addressState,
    addressForm,
    editAddress: () => editAddress(),
    addressEditingSafe,
    missingContact,
    reloadAddress: () => void refreshResource("address"),
    openAccount,
    guest,
    setGuest,
    guestReview,
    guestSubmitted,
    areas,
    quotePending,
    loadError,
    reloadAreas: () => setLoadVersion((value) => value + 1),
    delivery,
    selectDate,
    orderNote,
    setOrderNote: (text: string) => setNoteDraft({ scope: noteScope, text }),
    cart: ui.cart,
    cartWeightDrafts: ui.cartWeightDrafts,
    cartProductState: ui.cartProductState,
    cartProductNotice: ui.cartProductNotice,
    storeAvailability,
    products,
    displayQuote,
    quota,
    useQuota,
    applyCsa,
    removeProduct,
    retryCartProduct,
    acknowledgeCartProduct,
    acknowledgeBuyAgain,
    unsupported,
    shippingError,
    reloadShipping,
    basketQuoteError,
    quoteErrorCode,
    quoteError: !!delivery.error && !requote && !(appliedCode && codeRefusal(delivery.error)),
    retryQuote,
    requote,
    requoteState,
    refreshRequote,
    acceptQuote,
    canAcceptQuote: !busy && requoteState === "ready" && ready,
    pendingWeightEdit,
    displayShipping,
    displayDiscount,
    displayTotal,
    coinsUsable,
    useCoins,
    setUseCoins: (use: boolean) => setCoinsDeclinedBy(use ? "" : owner),
    freeCompanion,
    code,
    applying: !!appliedCode && delivery.quoteLoading,
    canApplyCode: canPreview && !delivery.quoteLoading,
    guestPresses,
    confirmDisabled:
      busy ||
      !!addressForm ||
      orderNoteTooLong(orderNote) ||
      !(ready || onlyGuestDetailsMissing) ||
      !selectedDay ||
      delivery.invalidDate ||
      !!delivery.calendarError ||
      intentError ||
      intentOwner !== owner ||
      !!requote ||
      codePending ||
      (pendingOwner !== null && pendingOwner !== owner),
    confirm,
    submit,
  };
}

export type Checkout = ReturnType<typeof useCheckout>;
