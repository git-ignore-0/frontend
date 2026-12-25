import type { RewardEntry, Rewards } from "@/types";

/** `entries` in front of `list`, without those it already has. */
function prepend(entries: RewardEntry[], list: RewardEntry[] = []): RewardEntry[] {
  const known = new Set(list.map(({ id }) => id));
  return [...entries.filter(({ id }) => !known.has(id)), ...list];
}

export function applyRedemptionResult(
  rewards: Rewards | null,
  { balance, redemption }: { balance: number; redemption: RewardEntry },
): Rewards {
  return { ...rewards, balance, redemptions: prepend([redemption], rewards?.redemptions) };
}

/** Adds the newest points transactions, for example the one a redemption has just made. */
export function addLatestPoints(rewards: Rewards | null, latest: RewardEntry[]): Rewards | null {
  return rewards && { ...rewards, history: prepend(latest, rewards.history) };
}
