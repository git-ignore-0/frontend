import {ACCOUNT_NAV} from '../data/account-navigation.ts';
import type {AccountTab, Locale} from '../types.ts';

type AccountLocation = {pathname: string; search?: string; hash?: string};
type AccountBrowser = {
  location: AccountLocation;
  history: {state: unknown; pushState: (state: unknown, unused: string, href: string) => void; replaceState: (state: unknown, unused: string, href: string) => void};
};

/** Whether `view` asks a tab for its history; only Gifts and Referral have one. */
export function opensHistory(tab: AccountTab | undefined, view: unknown): boolean {
  return view === 'history' && (tab === 'redeem' || tab === 'referrals');
}

/** Tabs are views of one Account document; public page navigation remains unchanged. */
export function accountRouteState(location: AccountLocation): {accountTab: AccountTab; accountHubOpen: boolean; accountHistoryOpen: boolean} | null {
  if (!/^\/account\/(vi|en)\/?$/.test(location.pathname)) return null;
  const query = new URLSearchParams(location.search ?? '');
  const tabs = query.getAll('tab'), views = query.getAll('view');
  const tab = tabs.length === 1 ? ACCOUNT_NAV.find(item => item.id === tabs[0])?.id : undefined;
  return {accountTab: tab ?? 'orders', accountHubOpen: !tab, accountHistoryOpen: opensHistory(tab, views.length === 1 ? views[0] : undefined)};
}

/** The URL of a tab, or of the hub for `null`, keeping what else `search` holds. */
export function accountTabHref(locale: Locale, tab: AccountTab | null, search = '', history = false): string {
  const query = new URLSearchParams(search);
  if (tab) query.set('tab', tab);
  else query.delete('tab');
  if (history) query.set('view', 'history');
  else query.delete('view');
  if (tab !== 'address') query.delete('checkout');
  const rest = query.toString();
  return `/account/${locale}${rest ? `?${rest}` : ''}`;
}

export function syncAccountRoute(browser: AccountBrowser, locale: Locale, tab: AccountTab | null, replace = false, history = false): void {
  const href = accountTabHref(locale, tab, browser.location.search, history);
  const current = `${browser.location.pathname}${browser.location.search ?? ''}${browser.location.hash ?? ''}`;
  if (href === current) return;
  const method = replace ? 'replaceState' : 'pushState';
  browser.history[method](browser.history.state, '', href);
}
