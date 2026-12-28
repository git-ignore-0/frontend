"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { codeRefusal, useStoreVoucher } from "@/store/use-store-voucher";
import { useNFV } from "@/state/NFVContext";
import { useAuth } from "@/auth/AuthProvider";
import { isUnauthorized } from "@/auth/auth-service";
import { siteAccountHref, siteAuthHref } from "@/auth/site-auth";
import { ORDER_DETAIL_COPY } from "@/data/order-copy";
import { STORE_COPY } from "@/data/store-copy";
import {
  readBuyAgain,
  saveBuyAgain,
  clearBuyAgain,
  updateBuyAgain,
  reviewBuyAgainProducts,
  type BuyAgainSession,
} from "@/store/buy-again-session";
import {
  capturePageSession,
  GUEST_SESSION_BINDING,
  isPageSessionCurrent,
} from "@/auth/public-session-context";
import { buyAgainMessage } from "@/store/use-buy-again";
import { useStoreSession } from "@/store/use-store-session";
import { useCheckoutDelivery } from "@/store/use-checkout-delivery";
import { accountTabHref } from "@/lib/account-navigation";
import { csaHundredths } from "@/lib/csa-units";
import { forgetShippingAreas, readShippingAreas } from "@/hooks/useSupportedShippingAreas";
import {
  EMPTY_SHIPPING_ADDRESS,
  reviewGuestBuyer,
  savedAddressDraft,
  type ShippingAddressDraft,
  type SupportedShippingProvince,
} from "@/account/shipping-address-model";
import { formatVietnamPhone, normalizeVietnamPhone } from "@/lib/phone-number";
import { buildStoreQuote, checkoutPayload, matchesCheckoutEstimate } from "@/store/store-quote";
import {
  createStoreCheckout,
  getShippingQuote,
  getStoreQuota,
  prepareBuyAgain,
  storeOrderHref,
  type BuyAgainLine,
  type StoreCheckoutQuote,
} from "@/store/store-order-service";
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
  acknowledgeCartSaleConfiguration,
  cartAfterCheckout,
  hasPendingCartWeightEdit,
  recordCartSaleConflict as recordSaleConflict,
  saleConfigurationConflict,
} from "@/store/cart-checkout";
import { AccountApiError } from "@/account/account-api";
import type { Address } from "@/types";
import {
  checkoutContinuationForRoute,
  checkoutDestination,
  checkoutHasResume,
  checkoutRequiresMember,
  checkoutRestartHref,
  checkoutResumeHref,
  clearCheckoutResume,
  clearCheckoutContinuation,
  continuationBuyAgain,
  saveCheckoutContinuation,
  updateCheckoutContinuation,
  type CheckoutContinuation,
  type StoreContinuationDraft,
} from "@/account/checkout-continuation";
import { CHECKOUT_CONTINUATION_COPY } from "@/data/checkout-continuation-copy";
import { CHECKOUT_COPY } from "@/data/checkout-copy";

function isSaleConfigurationChange(reason: unknown) {
  return reason === "sale_mode_changed" || reason === "sale_configuration_changed";
}

const GUEST_DRAFT = "nfv_store_checkout_guest_v1";
function matchesShippingAddress(quote: StoreCheckoutQuote, address: Address | null) {
  if (
    !address?.shippingAddressVersion ||
    address.shippingAddressVersion !== quote.shippingAddressVersion ||
    !address.updatedAt ||
    !quote.shippingAddressUpdatedAt
  )
    return false;
  const left = address.updatedAt,
    right = quote.shippingAddressUpdatedAt;
  // Normalize equivalent offsets without dropping the backend's microseconds.
  const fraction = (value: string) =>
    (/\.(\d{1,6})(?:Z|[+-]\d{2}:\d{2})$/.exec(value)?.[1] ?? "").padEnd(6, "0");
  return Date.parse(left) === Date.parse(right) && fraction(left) === fraction(right);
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
    [guest, setGuest] = useState<ShippingAddressDraft>(EMPTY_SHIPPING_ADDRESS),
    [quota, setQuota] = useState<{
      active: boolean;
      products: { productId: string; availableUnits: number }[];
    }>({ active: false, products: [] });
  const [quotedShipping, setShipping] = useState<number | null>(null),
    [quotedSupported, setSupported] = useState(false),
    [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState(false),
    [quoteFailed, setShippingError] = useState(false),
    [error, setError] = useState(""),
    [requote, setRequote] = useState<string | null>(null),
    [busy, setBusy] = useState(false);
  const [quoteLoad, setQuoteLoad] = useState({ key: "", session: auth.session });
  const [shippingKey, setShippingKey] = useState(""),
    [requoteState, setRequoteState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const previousOwner = useRef(owner),
    lifecycle = useRef(0),
    requoteRequest = useRef(0);
  const [loadVersion, setLoadVersion] = useState(0),
    [shippingVersion, setShippingVersion] = useState(0);
  const [resumeVersion, setResumeVersion] = useState(0),
    [resumeProblem, setResumeProblem] = useState(false);
  const checkoutCompleted = useRef(false),
    submitting = useRef(false),
    intent = useRef<StoreCheckoutIntent | null>(null),
    guestLoaded = useRef(false),
    address = authenticated ? data.shippingAddress : null,
    addressState = ui.accountFetchState.address,
    { provinceCode, wardCode } = guest;
  const loadKey = `${owner}:${ui.locale}:${loadVersion}`,
    expectedShippingKey = `${owner}:${provinceCode}:${wardCode}:${shippingVersion}`,
    quotePending = loading || quoteLoad.key !== loadKey || quoteLoad.session !== auth.session,
    // A saved address comes with its delivery fee. Only a guest's area needs a quote.
    savedFee = address?.shippingFeeVnd ?? null,
    shipping = authenticated ? (savedFee === null ? null : Number(savedFee)) : quotedShipping,
    supported = authenticated ? !!address?.isSupported : quotedSupported,
    shippingError = !authenticated && quoteFailed,
    shippingResolved = authenticated || shippingKey === expectedShippingKey,
    shippingKnown = shippingResolved && shipping !== null;

  const [guestSubmitted, setGuestSubmitted] = useState(false);
  /** The address being edited, kept here so that it outlives a loading or recovery screen. */
  const [addressDraft, setAddressDraft] = useState<{
    owner: string;
    value: ShippingAddressDraft;
  } | null>(null);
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
  const [recoveryTotal, setRecoveryTotal] = useState<number | null>(null),
    [reauthOwner, setReauthOwner] = useState<string | null>(null);
  const [buyAgainMode, setBuyAgainMode] = useState(false),
    [sourceInitialized, setSourceInitialized] = useState(false);
  const [buyAgainSession, setBuyAgainSession] = useState<BuyAgainSession | null>(null),
    [buyAgainRows, setBuyAgainRows] = useState<BuyAgainLine[]>([]),
    [sourceKey, setSourceKey] = useState(""),
    [sourceError, setSourceError] = useState(""),
    [sourceVersion, setSourceVersion] = useState(0);
  const [sourceMissing, setSourceMissing] = useState(false);
  const [buyAgainCSA, setBuyAgainCSA] = useState<Record<string, boolean>>({});
  const buyAgainScope = useRef("");
  const sourceRequest = useRef(0);
  const sourceCurrent =
    buyAgainSession?.owner === owner && sourceKey === `${owner}:${ui.locale}:${sourceVersion}`;
  const sourceRows = sourceCurrent ? buyAgainRows : [];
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
        guestLoaded.current = true;
      }
    });
  }, []);
  useEffect(() => {
    if (!guestLoaded.current) return;
    try {
      window.sessionStorage.setItem(GUEST_DRAFT, JSON.stringify({ ...guest, phoneInput: "local" }));
    } catch {}
  }, [guest]);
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
        const nextQuota = await storeRequest(
          () => getStoreQuota(ui.locale),
          () => rememberSignIn(intent.current),
        );
        if (live) setQuota(nextQuota);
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
  }, [authPending, authenticated, auth.session, ui.locale, loadKey, storeRequest, rememberSignIn]);
  useEffect(() => {
    if (authPending || authenticated) return;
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
  }, [authPending, authenticated, provinceCode, wardCode, shippingVersion, expectedShippingKey]);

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
    setRecoveryTotal(intent.current?.payload.expected_total_vnd ?? null);
  }, [owner, authPending, auth.status, auth.session, ui.locale, patch, buyAgainMode]);
  // Replaying the exact saved request also works when prices, address or cart changed after reload.
  useEffect(() => {
    if (authPending) return;
    intent.current = null;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRecovering(false);
    setRecoveryDate(null);
    setRecoveryTotal(null);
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
      setRecoveryTotal(intent.current?.payload.expected_total_vnd ?? null);
    } catch {
      setIntentError(true);
    }
    setIntentOwner(owner);
  }, [authPending, owner, intentVersion]);
  useEffect(() => {
    if (authPending) return;
    let live = true;
    const load = async () => {
      if (live) setSourceInitialized(true);
      try {
        const saved = readCheckoutIntent(window.sessionStorage, owner);
        const mode = saved ? !!saved.buyAgain : buyAgainRequested;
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
          ui.locale,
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
        const rows = await storeRequest(() => prepareBuyAgain(session.orderId, ui.locale));
        if (!live || sequence !== sourceRequest.current) return;
        const reviewed = updateBuyAgain(window.sessionStorage, session, (current) =>
          reviewBuyAgainProducts(current, rows),
        );
        if (!reviewed) {
          setSourceMissing(true);
          return;
        }
        setBuyAgainSession(reviewed);
        setBuyAgainRows(rows);
        setSourceError(buyAgainMessage(rows, ui.locale, reviewed.products));
        setSourceKey(`${owner}:${ui.locale}:${sourceVersion}`);
      } catch {
        if (live) setSourceError(CHECKOUT_COPY[ui.locale].productsCheckFailed);
      }
    };
    void load();
    return () => {
      live = false;
    };
  }, [
    authPending,
    auth.session,
    owner,
    authenticated,
    ui.locale,
    sourceVersion,
    storeRequest,
    buyAgainRequested,
    intentVersion,
    resumeVersion,
  ]);
  const quote = buildStoreQuote({
    products,
    quantities,
    useQuota,
    quota: quota.products,
    hasActiveCsa: authenticated && quota.active && !quotePending,
  });
  const guestReview = reviewGuestBuyer(guest, areas),
    guestValid = guestReview.complete;
  const tooManyProducts = Object.keys(quantities).length > STORE_MAX_ORDER_LINES;
  const pendingWeightEdit =
    !buyAgainMode && hasPendingCartWeightEdit(ui.cart, ui.cartWeightDrafts ?? {});
  const cartReady =
    !pendingWeightEdit &&
    !tooManyProducts &&
    (buyAgainMode
      ? sourceInitialized &&
        sourceCurrent &&
        !sourceError &&
        buyAgainRows.length > 0 &&
        buyAgainRows.every(
          (line) =>
            line.reason === null &&
            line.product?.sale_configuration_fingerprint &&
            !buyAgainSession?.products?.[line.productId]?.saleConfigurationReview &&
            buyAgainSession?.products?.[line.productId]?.saleConfigurationFingerprint ===
              line.product.sale_configuration_fingerprint &&
            isStorePurchaseQuantity(line.quantity, storePurchaseBounds(line.product)),
        )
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
    addressState === "ready" &&
    !missingContact &&
    (!address ||
      !address.provinceCode ||
      !address.wardCode ||
      !address.detail.trim() ||
      !address.isSupported);
  const addressEditingSafe =
    authenticated &&
    addressState === "ready" &&
    (!address || !!address.shippingAddressVersion) &&
    accountSessionKey === owner &&
    intentOwner === owner &&
    !intentError &&
    !recovering &&
    pendingOwner === null &&
    (!reauthOwner || reauthOwner === owner) &&
    !busy &&
    !resumeProblem &&
    sourceInitialized &&
    cartHydrated &&
    (buyAgainMode ? sourceCurrent : Object.keys(ui.cart).length > 0);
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
    blocked: !addressEditingSafe,
    onChange: editAddress,
    onSaved: closeAddress,
    onCancel: address && !addressBlocked ? closeAddress : undefined,
  };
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
      : guestValid);

  const quoteSessionScope = auth.session?.binding ?? owner;
  const guestAddress = guestReview.value
    ? {
        recipient_name: guestReview.value.name,
        phone_number: guestReview.value.phone,
        province_code: guestReview.value.provinceCode,
        ward_code: guestReview.value.wardCode,
        address: guestReview.value.address,
      }
    : undefined;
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
    if (buyAgainMode && session) {
      try {
        const next = updateBuyAgain(window.sessionStorage, session, (current) => {
          const products = current.products ?? {};
          return { ...current, products: recordSaleConflict(products, conflict, products) };
        });
        if (next) setBuyAgainSession(next);
        else setSourceMissing(true);
      } catch {
        setIntentError(true);
        throw Error("buy_again_storage_failed");
      }
    } else recordCartSaleConflict(conflict, snapshot);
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
    context: JSON.stringify({ address, quota, products, source: buyAgainSession, sourceKey }),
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
  const continuation = useRef<CheckoutContinuation | null>(null),
    continuationOwner = useRef("");
  const [continuationReady, setContinuationReady] = useState("");
  const [resumePreview, setResumePreview] = useState(false);
  // The note belongs to one buyer and one order, so another buyer or a buy-again order starts empty.
  const [noteDraft, setNoteDraft] = useState({ scope: "", text: "" }),
    noteScope = `${owner}:${buyAgainMode ? (buyAgainSession?.sessionId ?? "") : ""}`,
    orderNote = noteDraft.scope === noteScope ? noteDraft.text : "";
  const checkoutHref = `/store/checkout/${ui.locale}${buyAgainMode || buyAgainRequested ? "?source=buy-again" : ""}`;
  useEffect(() => {
    const returned = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      continuationOwner.current = "";
      setContinuationReady("");
      setResumeVersion((value) => value + 1);
    };
    window.addEventListener("pageshow", returned);
    return () => window.removeEventListener("pageshow", returned);
  }, []);
  useEffect(() => {
    if (
      !authenticated ||
      authPending ||
      intentOwner !== owner ||
      (!recovering && pendingOwner !== owner)
    )
      return;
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
  }, [authenticated, authPending, intentOwner, owner, recovering, pendingOwner, currentHref]);
  useEffect(() => {
    if (
      !authenticated ||
      authPending ||
      accountSessionKey !== owner ||
      intentOwner !== owner ||
      !sourceInitialized ||
      (buyAgainRequested && !buyAgainMode) ||
      intentError ||
      recovering ||
      pendingOwner !== null ||
      !checkoutHasResume(currentHref)
    )
      return;
    const key = JSON.stringify([owner, currentHref, resumeVersion]);
    if (continuationOwner.current === key) return;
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
        continuationOwner.current = key;
        continuation.current = null;
        if (
          !saved ||
          saved.draft.kind !== "store" ||
          saved.draft.mode !== (buyAgainMode ? "buy-again" : "cart") ||
          (buyAgainMode && saved.draft.buyAgainSessionId !== buyAgainSession?.sessionId)
        ) {
          setContinuationReady("");
          setResumeProblem(true);
          setError(CHECKOUT_CONTINUATION_COPY[ui.locale].expired);
          clearCheckoutResume(window);
          return;
        }
        continuation.current = saved;
        setContinuationReady(saved.id);
        if (buyAgainMode) setBuyAgainCSA(saved.draft.quota);
        else patch({ applyCSA: saved.draft.quota });
        delivery.select(saved.draft.deliveryDate);
        setResumePreview(true);
      } catch {
        setResumeProblem(true);
        setError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);
      }
    });
    return () => {
      active = false;
    };
    // Restore once per verified owner/source. Existing cart, quota and calendar checks validate selections.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    authenticated,
    authPending,
    accountSessionKey,
    owner,
    intentOwner,
    sourceInitialized,
    buyAgainMode,
    buyAgainRequested,
    sourceCurrent,
    sourceMissing,
    sourceError,
    buyAgainSession?.sessionId,
    intentError,
    recovering,
    pendingOwner,
    currentHref,
    resumeVersion,
    ui.locale,
    patch,
  ]);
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
  useEffect(() => {
    const saved = continuation.current;
    if (
      !authenticated ||
      authPending ||
      !saved ||
      saved.id !== continuationReady ||
      saved.owner !== owner ||
      accountSessionKey !== owner ||
      intentOwner !== owner ||
      intentError ||
      recovering ||
      pendingOwner !== null
    )
      return;
    let active = true;
    queueMicrotask(() => {
      if (active)
        try {
          if (
            !updateCheckoutContinuation(
              window.sessionStorage,
              saved,
              JSON.parse(editableDraftKey) as StoreContinuationDraft,
              checkoutHref,
            )
          ) {
            continuation.current = null;
            setContinuationReady("");
            setResumeProblem(true);
            setError(CHECKOUT_CONTINUATION_COPY[ui.locale].expired);
            clearCheckoutResume(window);
          }
        } catch {
          setError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);
        }
    });
    return () => {
      active = false;
    };
  }, [
    authenticated,
    authPending,
    owner,
    accountSessionKey,
    intentOwner,
    intentError,
    recovering,
    pendingOwner,
    editableDraftKey,
    continuationReady,
    ui.locale,
    checkoutHref,
  ]);
  const validateEditableContinuation = () => {
    const href = window.location.pathname + window.location.search;
    if (!checkoutHasResume(href)) return true;
    try {
      const boundary = currentCheckout.current;
      if (
        boundary?.auth.status === "authenticated" &&
        boundary.auth.session?.subject === owner &&
        boundary.owner === owner &&
        continuation.current &&
        checkoutContinuationForRoute(window.sessionStorage, owner, href)?.id ===
          continuation.current.id
      )
        return true;
      continuation.current = null;
      setContinuationReady("");
      setResumeProblem(true);
      setError(CHECKOUT_CONTINUATION_COPY[ui.locale].expired);
      clearCheckoutResume(window);
    } catch {
      setResumeProblem(true);
      setError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);
    }
    return false;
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
    try {
      const saved = saveCheckoutContinuation(
        window.sessionStorage,
        {
          owner,
          returnTo: checkoutHref,
          draft: JSON.parse(boundary.editableDraftKey) as StoreContinuationDraft,
        },
        crypto.randomUUID(),
      );
      const resumeHref = checkoutResumeHref(saved);
      continuation.current = saved;
      setContinuationReady(saved.id);
      continuationOwner.current = JSON.stringify([owner, resumeHref, resumeVersion]);
      window.history.replaceState(window.history.state, "", resumeHref);
      window.location.assign(siteAccountHref(ui.locale, resumeHref));
    } catch {
      setError(CHECKOUT_CONTINUATION_COPY[ui.locale].storageError);
    }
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
  const displayQuote = itemQuote
    ? (() => {
        const lines = quote.lines.map((line) => {
          const expected = itemQuote.lines.find(
            (item) => item.product_id === line.product.id.toLowerCase(),
          )!;
          return {
            ...line,
            product: {
              ...line.product,
              retail_price_vnd: expected.expected_unit_price_vnd,
              available_quantity: expected.expected_available_quantity,
            },
            quantity: expected.quantity,
            useQuota: expected.use_quota,
            quotaQuantity: expected.expected_quota_quantity,
            quotaUnits:
              (expected.expected_quota_quantity *
                csaHundredths(line.product.csa_quota_group?.cost ?? 0)) /
              100,
            cashQuantity: expected.quantity - expected.expected_quota_quantity,
            cashSubtotalVnd: expected.cash_subtotal_vnd,
          };
        });
        const quotaValueVnd = lines.reduce(
          (sum, line) => sum + line.quotaQuantity * line.product.retail_price_vnd,
          0,
        );
        return {
          ...quote,
          lines,
          goodsValueVnd: BigInt(itemQuote.subtotalVnd) + BigInt(quotaValueVnd),
          quotaValueVnd,
          cashSubtotalVnd: itemQuote.subtotalVnd,
        };
      })()
    : quote;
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
    setShippingVersion((value) => value + 1);
    const sourceSequence = ++sourceRequest.current;
    const current = () => request === lifecycle.current && sequence === requoteRequest.current;
    try {
      const refreshAreas =
        reason === "shipping_area_unsupported" || reason === "shipping_address_changed";
      // The address form, which may open next, must not offer a refused area.
      if (refreshAreas) forgetShippingAreas();
      const [nextQuota, refreshed, nextAreas] = await Promise.all([
        authenticated
          ? storeRequest(
              () => getStoreQuota(ui.locale),
              () => rememberSignIn(intent.current),
            )
          : Promise.resolve({ active: false, products: [] }),
        buyAgainMode
          ? storeRequest(async () => {
              if (!buyAgainSession) throw Error("missing_buy_again");
              return prepareBuyAgain(buyAgainSession.orderId, ui.locale);
            })
          : refreshCheckoutProducts(Object.keys(ui.cart), current).then(() => null),
        refreshAreas && !authenticated ? readShippingAreas(ui.locale) : Promise.resolve(null),
        authenticated ? refreshResource("address") : Promise.resolve(),
      ]);
      if (!current()) return;
      setQuota(nextQuota);
      if (nextAreas) setAreas(nextAreas);
      if (refreshed) {
        if (sourceSequence !== sourceRequest.current) return;
        if (!buyAgainSession) throw Error("missing_buy_again");
        const reviewed = updateBuyAgain(window.sessionStorage, buyAgainSession, (session) =>
          reviewBuyAgainProducts(session, refreshed),
        );
        if (!reviewed) {
          setSourceMissing(true);
          return;
        }
        setBuyAgainSession(reviewed);
        setBuyAgainRows(refreshed);
        setSourceError(buyAgainMessage(refreshed, ui.locale, reviewed.products));
        setSourceKey(`${owner}:${ui.locale}:${sourceVersion}`);
      }
      if (refreshAreas && !authenticated) setGuestSubmitted(true);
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
        setGuestSubmitted(true);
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
        try {
          if (continuation.current)
            clearCheckoutContinuation(window.sessionStorage, continuation.current);
        } catch {
          /* The submitted intent remains authoritative. */
        }
        continuation.current = null;
        setContinuationReady("");
        // Persisting the submitted request consumes editable resume before any response or effect.
        try {
          if (checkoutHasResume(window.location.pathname + window.location.search))
            clearCheckoutResume(window);
        } catch {
          /* Official recovery still owns the persisted request. */
        }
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
      if (!attempt.buyAgain)
        try {
          window.sessionStorage.removeItem(GUEST_DRAFT);
        } catch {}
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
        setRecoveryTotal(attempt.payload.expected_total_vnd);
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
  const shippingPending = !shippingResolved && !!provinceCode && !!wardCode && !shippingError;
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
    if (busy || recovering || !buyAgainSession) return;
    try {
      const next = updateBuyAgain(window.sessionStorage, buyAgainSession, (current) => {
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
      if (next) setBuyAgainSession(next);
      else setSourceMissing(true);
    } catch {
      setIntentError(true);
    }
  };

  const unsupported = authenticated
    ? !!address && !supported
    : !quotePending &&
      shippingResolved &&
      !!provinceCode &&
      !!wardCode &&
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
    recoveryTotal,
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
    retrySource: () => setSourceVersion((value) => value + 1),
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
    reloadShipping: () => setShippingVersion((value) => value + 1),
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
