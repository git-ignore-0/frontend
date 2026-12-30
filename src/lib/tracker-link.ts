// The Farm Tracker page opened on one farm: /tracker/vi?farm=<id>.
const FARM_PARAM = "farm";

export function trackerFarmHref(locale: string, farmId: string) {
  return `/tracker/${locale}?${new URLSearchParams({ [FARM_PARAM]: farmId })}`;
}

export function linkedTrackerFarm(search: string) {
  return new URLSearchParams(search).get(FARM_PARAM);
}

/** Once the farm is closed, a reload or the other language must not open it again. */
export function forgetLinkedTrackerFarm(browser: Pick<Window, "location" | "history">) {
  const { pathname, search, hash } = browser.location;
  const query = new URLSearchParams(search);
  if (!query.has(FARM_PARAM)) return;
  query.delete(FARM_PARAM);
  browser.history.replaceState(
    browser.history.state,
    "",
    `${pathname}${query.size ? `?${query}` : ""}${hash}`,
  );
}
