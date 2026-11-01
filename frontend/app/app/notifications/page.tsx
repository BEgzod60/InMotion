"use client";

import { ComingSoon } from "@/components/ui/ComingSoon";
import { useLanguage } from "@/components/providers/LanguageProvider";

export default function Page() {
  const { t } = useLanguage();
  return (
    <ComingSoon
      icon="Bell"
      title={t("soon.notif.t")}
      description={t("soon.notif.d")}
      missing={t("soon.notif.m")}
    />
  );
}
