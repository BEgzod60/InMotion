"use client";

/**
 * Student-produced response input — tech spec: "javob maydoni 5 belgigacha
 * (manfiy son uchun 6); kasr va o'nli kasr qabul qilinadi; maydon ostida
 * 'Answer preview' — talaba kiritganini formatlangan holda ko'radi."
 */

const ALLOWED = /^-?[0-9./]*$/;

function maxLength(value: string): number {
  return value.startsWith("-") ? 6 : 5;
}

function preview(value: string): { text: string; valid: boolean } {
  if (!value) return { text: "—", valid: true };
  if (/^-?\d+\/\d+$/.test(value)) {
    const [num, den] = value.replace("-", "").split("/").map(Number);
    if (den === 0) return { text: "Maxrajda 0 bo'lishi mumkin emas", valid: false };
    const sign = value.startsWith("-") ? -1 : 1;
    const decimal = (sign * num) / den;
    return { text: `${value} = ${Number(decimal.toFixed(4))}`, valid: true };
  }
  if (/^-?\d*\.?\d*$/.test(value) && value !== "-" && value !== ".") {
    return { text: value, valid: true };
  }
  return { text: "Format noto'g'ri — son yoki kasr (masalan 3/4) kiriting", valid: false };
}

export function SprAnswer({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (value: string) => void;
}) {
  const current = value ?? "";
  const { text, valid } = preview(current);

  return (
    <div className="max-w-sm">
      <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="spr">
        Javobingiz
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
        className="w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-lg"
        placeholder="masalan 3.5 yoki 7/2"
      />
      <div className="mt-2 text-sm">
        <span className="text-gray-500">Answer preview: </span>
        <span className={valid ? "font-mono text-gray-900" : "text-red-600"}>{text}</span>
      </div>
      <p className="mt-1 text-xs text-gray-400">
        {maxLength(current)} belgigacha. Kasr (3/4) yoki o&apos;nli kasr (0.75) qabul qilinadi.
      </p>
    </div>
  );
}
