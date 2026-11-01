import type { UserOut } from "@/lib/studentApi";

export type PlanKey = "free" | "pro" | "premium";

export interface SubscriptionInfo {
  key: PlanKey;
  label: string;
  /** Tailwind classes for a small badge in this plan's colour. */
  badge: string;
}

const PLANS: Record<PlanKey, SubscriptionInfo> = {
  free: { key: "free", label: "Bepul", badge: "bg-card-hover text-muted" },
  pro: { key: "pro", label: "Pro", badge: "tint-blue" },
  premium: { key: "premium", label: "Premium", badge: "tint-amber" },
};

/**
 * The user's plan. The backend does not send one yet, so everybody is "Bepul"
 * until `UserOut.plan` ("pro" | "premium") is filled in; this is the only
 * place the UI reads it from.
 */
export function subscriptionOf(user: Pick<UserOut, "plan"> | null | undefined): SubscriptionInfo {
  const key = user?.plan === "pro" || user?.plan === "premium" ? user.plan : "free";
  return PLANS[key];
}
