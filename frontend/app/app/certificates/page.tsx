"use client";

import { ComingSoon } from "@/components/ui/ComingSoon";
import { useLanguage } from "@/components/providers/LanguageProvider";

export default function Page() {
  const { t } = useLanguage();
  return (
    <ComingSoon
      icon="Award"
      title={t("soon.cert.t")}
      description={t("soon.cert.d")}
      missing={t("soon.cert.m")}
    />
  );
}
