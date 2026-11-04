"use client";

import { inputCls } from "@/components/education/ui";
import { useLanguage } from "@/components/providers/LanguageProvider";
import type { LinkStatus, Relationship } from "@/lib/educationApi";
import type { MessageKey } from "@/lib/i18n/messages";

const RELATIONS: Relationship[] = ["mother", "father", "guardian", "other"];
const TONE: Record<LinkStatus, string> = {
  pending: "tint-amber", verification_required: "tint-amber", active: "tint-green", revoked: "tint-violet", rejected: "tint-pink",
};

export function LinkBadge({ status }: { status: LinkStatus }) {
  const { t } = useLanguage();
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[status]}`}>{t(`edu.lk.${status}` as MessageKey)}</span>;
}

export function relationLabel(t: (k: MessageKey) => string, r: Relationship) {
  return t(`edu.rel.${r}` as MessageKey);
}

export function RelationSelect({ value, onChange }: { value: Relationship; onChange: (r: Relationship) => void }) {
  const { t } = useLanguage();
  return (
    <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value as Relationship)}>
      {RELATIONS.map((r) => <option key={r} value={r}>{relationLabel(t, r)}</option>)}
    </select>
  );
}
