const RETRY_NONCE = /^(?:[1-9]\d{0,3}|10000)$/;
const IMF_FIXDATE = /^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/;
const RFC850_DATE = /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), (\d{2})-([A-Z][a-z]{2})-(\d{2}) (\d{2}:\d{2}:\d{2}) GMT$/;
const ASCTIME_DATE = /^([A-Z][a-z]{2}) ([A-Z][a-z]{2}) ([ \d]\d) (\d{2}:\d{2}:\d{2}) (\d{4})$/;

/** Missing retry uses the normal cache; malformed retry input rejects the request. */
export function parseRetryCacheBypass(searchParams: URLSearchParams): boolean | null {
  const retry = searchParams.get("retry");
  if (retry === null) return false;
  return RETRY_NONCE.test(retry) ? true : null;
}

export function readRetryAfterMs(value: string | null, now = Date.now()): number | undefined {
  if (value === null) return undefined;
  if (/^\d+$/.test(value)) return Math.min(Number(value) * 1000, Number.MAX_SAFE_INTEGER);
  let date = value;
  if (!IMF_FIXDATE.test(value)) {
    const rfc850 = RFC850_DATE.exec(value);
    const asctime = ASCTIME_DATE.exec(value);
    if (rfc850) {
      const [, weekday, day, month, shortYear, time] = rfc850;
      // A two-digit HTTP year can be at most 50 years in the future.
      const limit = new Date(now);
      const limitYear = limit.getUTCFullYear() + 50;
      const year = limitYear - ((limitYear - Number(shortYear)) % 100 + 100) % 100;
      date = `${weekday.slice(0, 3)}, ${day} ${month} ${year} ${time} GMT`;
      if (Date.parse(date) > limit.setUTCFullYear(limitYear)) date = `${weekday.slice(0, 3)}, ${day} ${month} ${year - 100} ${time} GMT`;
    } else if (asctime) {
      const [, weekday, month, day, time, year] = asctime;
      date = `${weekday}, ${day.trim().padStart(2, "0")} ${month} ${year} ${time} GMT`;
    } else return undefined;
  }
  const timestamp = Date.parse(date);
  if (new Date(timestamp).toUTCString() !== date) return undefined;
  return Math.max(0, timestamp - now);
}
