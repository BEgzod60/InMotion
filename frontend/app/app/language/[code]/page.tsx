"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { useParams } from "next/navigation";
import { ExamList } from "@/features/catalog/ExamList";
import { TestsHeader } from "@/features/direction/TestsHeader";
import { catalogApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";

/** One language (Tillar -> Ingliz tili): same look as a SAT section, only its tests. */
export default function LanguagePage() {
  const { t, tx } = useLanguage();
  const code = String(useParams().code ?? "");
  const languages = useAsync(() => catalogApi.languages(), []);
  const exams = useAsync(() => catalogApi.exams({ language: code, limit: 60 }), [code]);

  const language = (languages.data ?? []).find((l) => l.code === code);
  const title = language ? `${language.flag ?? ""} ${language.name}`.trim() : code.toUpperCase();

  return (
    <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-6">
      <TestsHeader icon="Languages" title={title} topics={null} backHref="/app/category/tillar" />
      <ExamList
        title={tx(language?.name) || title}
        exams={exams.data ?? []}
        loading={exams.loading}
        emptyTitle={t("tests.emptyLang")}
      />
    </div>
  );
}
