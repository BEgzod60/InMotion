import type { MessageKey } from "@/lib/i18n/messages";

/** Plan feature slugs (backend: services/entitlements.FEATURES) and their labels. */
export const FEATURE_LIST = ["custom_tests", "live_exams", "ai_import", "export", "analytics", "parent_notifications"] as const;
export type FeatureSlug = (typeof FEATURE_LIST)[number];
export const FEATURE_KEY: Record<FeatureSlug, MessageKey> = {
  custom_tests: "edu.bl.f.custom_tests", live_exams: "edu.bl.f.live_exams", ai_import: "edu.bl.f.ai_import",
  export: "edu.bl.f.export", analytics: "edu.bl.f.analytics", parent_notifications: "edu.bl.f.parent_notifications",
};
