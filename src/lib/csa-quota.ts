export type CsaQuotaValues = {
  remaining: number | null;
  reserved: number | null;
  used: number | null;
  total: number | null;
};

export type CsaQuotaSegments = { remaining: number; reserved: number; used: number };

/** A quota amount in hundredths, the precision Core uses; null when unknown or negative. */
export function hundredths(value: number | null): number | null {
  return value !== null && Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
}

/**
 * The share of each part in the total, or null unless all four values are known and the three parts
 * add up to the total. A total of zero gives all zero shares.
 */
export function csaQuotaSegments(values: CsaQuotaValues): CsaQuotaSegments | null {
  const remaining = hundredths(values.remaining);
  const reserved = hundredths(values.reserved);
  const used = hundredths(values.used);
  const total = hundredths(values.total);
  if (remaining === null || reserved === null || used === null || total === null) return null;
  if (remaining + reserved + used !== total) return null;
  if (total === 0) return { remaining: 0, reserved: 0, used: 0 };
  return { remaining: remaining / total, reserved: reserved / total, used: used / total };
}
