"use client";

import { useParams } from "next/navigation";
import { DirectionHero } from "@/features/direction/DirectionHero";
import { ExamCardGrid } from "@/features/catalog/ExamCardGrid";
import { catalogApi } from "@/lib/catalogApi";
import { useAsync } from "@/lib/hooks/useAsync";

export default function LanguagePage() {
  const code = String(useParams().code ?? "");
  const languages = useAsync(() => catalogApi.languages(), []);
  const exams = useAsync(() => catalogApi.exams({ language: code, limit: 60 }), [code]);

  const language = (languages.data ?? []).find((l) => l.code === code);

  return (
    <div className="flex flex-col gap-12 lg:gap-16">
      <DirectionHero
        icon="Languages"
        title={language ? `${language.flag ?? ""} ${language.name}`.trim() : code.toUpperCase()}
        description={language?.native_name ?? "Ushbu til bo'yicha imtihonlar."}
        parent={{ slug: "tillar", name: "Tillar" }}
      />
      <ExamCardGrid
        exams={exams.data ?? []}
        loading={exams.loading}
        emptyTitle="Bu tilda test yo'q"
        emptyDescription="Admin panelda testga shu tilni belgilang va uni nashr qiling."
      />
    </div>
  );
}
