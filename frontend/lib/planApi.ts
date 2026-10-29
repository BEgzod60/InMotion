import { api } from "@/lib/studentApi";
import type { Plan } from "@/features/premium/plans";

/** Public read — no sign-in needed. */
export const plansApi = {
  list: () => api<Plan[]>("/plans"),
};
