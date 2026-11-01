"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";


/**
 * Student-produced response input — tech spec: "javob maydoni 5 belgigacha
 * (manfiy son uchun 6); kasr va o'nli kasr qabul qilinadi; maydon ostida
 * 'Answer preview' — talaba kiritganini formatlangan holda ko'radi."
 */

const ALLOWED = /^-?[0-9./]*$/;

function maxLength(value: string): number {
  return value.startsWith("-") ? 6 : 5;
}

function preview(value: string, t: ReturnType<typeof useLanguage>["t"]): { text: string; valid: boolean } {
  if (!value) return { text: "—", valid: true };
  if (/^-?\d+\/\d+$/.test(value)) {
    const [num, den] = value.replace("-", "").split("/").map(Number);
    if (den === 0) return { text: t("ex.sprDenZero"), valid: false };
    const sign = value.startsWith("-") ? -1 : 1;
    const decimal = (sign * num) / den;
    return { text: `${value} = ${Number(decimal.toFixed(4))}`, valid: true };
  }
  if (/^-?\d*\.?\d*$/.test(value) && value !== "-" && value !== ".") {
    return { text: value, valid: true };
  }
  return { text: t("ex.sprFormat"), valid: false };
}

export function SprAnswer({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (value: string) => void;
}) {
  const { t } = useLanguage();
  const current = value ?? "";
  const { text, valid } = preview(current, t);

  return (
    <div className="max-w-sm">
      <label className="mb-1 block text-sm font-medium text-ink" htmlFor="spr">
        {t("ex.yourAnswer")}
      </label>
      <input
        id="spr"
        value={current}
        inputMode="decimal"
        autoComplete="off"
        onChange={(e) => {
          const next = e.target.value.trim();
          if (!ALLOWED.test(next)) return;
          if (next.length > maxLength(next)) return;
          onChange(next);
        }}
        className="w-full rounded-xl border border-line bg-card px-4 py-3 font-mono text-xl text-ink placeholder:text-muted/70 focus:border-primary focus:outline-none"
        placeholder={t("ex.sprHint")}
      />
      <div className="mt-2 text-sm">
        <span className="text-muted">Answer preview: </span>
        <span className={valid ? "font-mono text-ink" : "text-red-400"}>{text}</span>
      </div>
      <p className="mt-1 text-xs text-muted">
        {maxLength(current)} belgigacha. Kasr (3/4) yoki o&apos;nli kasr (0.75) qabul qilinadi.
      </p>
    </div>
  );
}
