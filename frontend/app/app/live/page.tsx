"use client";

import { ComingSoon } from "@/components/ui/ComingSoon";
import { useLanguage } from "@/components/providers/LanguageProvider";

export default function Page() {
  const { t } = useLanguage();
  return (
    <ComingSoon
      icon="Video"
      title={t("soon.live.t")}
      description={t("soon.live.d")}
      missing={t("soon.live.m")}
    />
  );
}
