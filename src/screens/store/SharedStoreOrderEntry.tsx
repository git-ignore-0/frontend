"use client";

import {useLayoutEffect, useRef, useState} from "react";
import {DataState} from "@/components/UI";
import {StoreOrderDetail, StoreOrderShareUnavailable} from "@/screens/store/StoreOrderDetail";
import type {OrderAccess} from "@/store/store-order-access";
import {parseStoreOrderShareFragment} from "@/store/store-order-share-token";
import type {Locale} from "@/types";

type ShareAccess = Extract<OrderAccess, {mode: "share"}>;

export function SharedStoreOrderEntry({locale}: {locale: Locale}) {
  const [access, setAccess] = useState<ShareAccess | null>();
  const nextEntryId = useRef(0);

  useLayoutEffect(() => {
    let current: ShareAccess | null | undefined;
    const update = (change?: HashChangeEvent) => {
      const hash = window.location.hash;
      const token = parseStoreOrderShareFragment(hash);
      if (current === null && token === null) return;
      if (current?.token === token && current.isCurrent()) {
        // An A → B → A navigation may finish before the first hashchange is delivered.
        const departed = change?.oldURL && change.newURL
          && new URL(change.oldURL).hash === hash && new URL(change.newURL).hash !== hash;
        if (!departed) return;
      }

      if (token === null) {
        current = null;
      } else {
        const entryId = ++nextEntryId.current;
        let retired = false;
        current = {mode: "share", token, entryId, isCurrent: () => {
          if (current?.entryId !== entryId || window.location.hash !== hash) retired = true;
          return !retired;
        }};
      }
      setAccess(current);
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) update();
    };

    window.addEventListener("hashchange", update);
    window.addEventListener("pageshow", restore);
    update();
    return () => {
      current = undefined;
      window.removeEventListener("hashchange", update);
      window.removeEventListener("pageshow", restore);
    };
  }, []);

  if (access === undefined) return <div className="container order-detail-page store-commerce">
    <div className="order-detail-initial-loading"><DataState kind="loading" title={locale === "vi" ? "Đang tải đơn hàng…" : "Loading order…"}/></div>
  </div>;

  if (access === null) return <StoreOrderShareUnavailable locale={locale}/>;
  return <StoreOrderDetail key={access.entryId} access={access} locale={locale}/>;
}
