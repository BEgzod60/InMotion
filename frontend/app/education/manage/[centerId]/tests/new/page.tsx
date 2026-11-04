"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useToast } from "@/components/admin/AdminProviders";
import { QuestionSources } from "@/components/education/QuestionSources";
import { TestForm, emptyTest } from "@/components/education/TestForm";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { PageHeader } from "@/components/ui/PageHeader";
import { eduApi, type QuestionDraft } from "@/lib/educationApi";

export default function NewTestPage() {
  const { centerId } = useParams<{ centerId: string }>();
  const router = useRouter();
  const { t } = useLanguage();
  const toast = useToast();
  const back = `/education/manage/${centerId}/tests`;
  const [append, setAppend] = useState<{ id: number; questions: QuestionDraft[]; flagged: { index: number; reasons: string[] }[] } | null>(null);

  return (
    <div className="max-w-3xl">
      <PageHeader icon="PenLine" title={t("edu.ts.create")} description={t("edu.nt.sub")} />
      <QuestionSources
        centerId={centerId}
        onAdd={(questions, flagged, note) => {
          toast.success(note);
          setAppend((a) => ({ id: (a?.id ?? 0) + 1, questions, flagged }));
        }}
      />
      <TestForm
        initial={emptyTest()}
        append={append}
        submitLabel={t("edu.nt.saveDraft")}
        onCancel={() => router.push(back)}
        onSubmit={async (value) => {
          const created = await eduApi.createTest(centerId, value);
          toast.success(t("edu.nt.saved"));
          router.push(`${back}/${created.id}`);
        }}
      />
    </div>
  );
}
