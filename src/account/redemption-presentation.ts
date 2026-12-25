type StatusView = { copyKey: string; tone: "success" | "warning" | "error" };

const STATUSES: Record<string, StatusView> = {
  pending: { copyKey: "rewards.statusPending", tone: "warning" },
  contacted: { copyKey: "rewards.statusContacted", tone: "warning" },
  completed: { copyKey: "rewards.statusDone", tone: "success" },
  rejected: { copyKey: "rewards.statusRejected", tone: "error" },
};

export function redemptionStatus(status = ""): StatusView {
  return STATUSES[status] ?? STATUSES.pending;
}

export function redemptionErrorCopyKey(code: string): string {
  if (code === "insufficient_points") return "rewards.errorInsufficient";
  if (code === "reward_inactive" || code === "reward_not_found") return "rewards.errorUnavailable";
  if (code === "idempotency_conflict") return "rewards.errorConflict";
  return "rewards.errorRetry";
}
