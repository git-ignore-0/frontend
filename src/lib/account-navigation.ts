import {ACCOUNT_NAV} from '../data/account-navigation.ts';
import type {AccountSubView, AccountTab, Locale} from '../types.ts';

type AccountLocation = {pathname: string; search?: string; hash?: string};
type AccountBrowser = {
  location: AccountLocation;
  history: {state: unknown; pushState: (state: unknown, unused: string, href: string) => void; replaceState: (state: unknown, unused: string, href: string) => void};
};
export type AccountRoute = {accountTab: AccountTab; accountHubOpen: boolean; accountSubView: AccountSubView | null};

const ORDER_PATH = /^\/store\/orders\/([0-9a-f-]+)\/(?:vi|en)\/?$/i;

/** The view below a tab that `view` asks for; only Gifts and Referral have a history. */
export function accountHistoryView(tab: AccountTab | undefined, view: unknown): AccountSubView | null {
  return view === 'history' && (tab === 'redeem' || tab === 'referrals') ? {kind: 'history'} : null;
}

/** The tabs besides Orders that open an order. The address of the order names them in `from`. */
const ORDER_OPENERS: ReadonlyArray<unknown> = ['csa', 'coins'] satisfies AccountTab[];
const opensOrders = (tab: unknown): tab is AccountTab => ORDER_OPENERS.includes(tab);

/** An order opens below the orders, or below the tab it was opened from. */
export function accountOrderRoute(orderId: string, from: unknown): AccountRoute {
  return {accountTab: opensOrders(from) ? from : 'orders', accountHubOpen: false, accountSubView: {kind: 'order', orderId}};
}

export function accountOrderHref(locale: Locale, orderId: string, tab?: AccountTab): string {
  return `/store/orders/${orderId}/${locale}${opensOrders(tab) ? `?from=${tab}` : ''}`;
}

/** Tabs and the views below them are views of one Account document; public page navigation remains unchanged. */
export function accountRouteState(location: AccountLocation): AccountRoute | null {
  const query = new URLSearchParams(location.search ?? '');
  const orderId = ORDER_PATH.exec(location.pathname)?.[1];
  if (orderId) return accountOrderRoute(orderId, query.get('from'));
  if (!/^\/account\/(vi|en)\/?$/.test(location.pathname)) return null;
  const tabs = query.getAll('tab'), views = query.getAll('view');
  const tab = tabs.length === 1 ? ACCOUNT_NAV.find(item => item.id === tabs[0])?.id : undefined;
  return {accountTab: tab ?? 'orders', accountHubOpen: !tab, accountSubView: accountHistoryView(tab, views.length === 1 ? views[0] : undefined)};
}

/** The URL of a tab, of the hub for `null` or of a view below the tab, keeping what else `search` holds. */
export function accountTabHref(locale: Locale, tab: AccountTab | null, search = '', subView: AccountSubView | null = null): string {
  if (tab && subView?.kind === 'order') return accountOrderHref(locale, subView.orderId, tab);
  const query = new URLSearchParams(search);
  if (tab) query.set('tab', tab);
  else query.delete('tab');
  if (subView) query.set('view', 'history');
  else query.delete('view');
  query.delete('from');
  if (tab !== 'address') query.delete('checkout');
  const rest = query.toString();
  return `/account/${locale}${rest ? `?${rest}` : ''}`;
}

/** Shows a view in the address bar without loading a document. */
export function syncAccountRoute(browser: AccountBrowser, locale: Locale, tab: AccountTab | null, subView: AccountSubView | null = null): void {
  const href = accountTabHref(locale, tab, browser.location.search, subView);
  const current = `${browser.location.pathname}${browser.location.search ?? ''}${browser.location.hash ?? ''}`;
  if (href === current) return;
  browser.history.pushState(browser.history.state, '', href);
}
