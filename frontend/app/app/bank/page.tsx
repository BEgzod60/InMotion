"use client";

import { ComingSoon } from "@/components/ui/ComingSoon";
import { useLanguage } from "@/components/providers/LanguageProvider";

export default function Page() {
  const { t } = useLanguage();
  return (
    <ComingSoon
      icon="Library"
      title={t("soon.bank.t")}
      description={t("soon.bank.d")}
      missing={t("soon.bank.m")}
    />
  );
}
