"use client";

import { Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AngleMode,
  CalcError,
  evaluateExpression,
  formatNumber,
} from "@/lib/calc/expression";

/**
 * Basic + scientific calculator. All state is local to this component and
 * never touches exam answers; the parent keeps it mounted while the student
 * moves between questions, so history and the current expression survive.
 */

interface HistoryItem {
  expr: string;
  result: string;
}

type Key = {
  label: string;
  /** Text appended to the expression. */
  insert?: string;
  /** Alternate label/insert while the 2nd (inverse) toggle is on. */
  alt?: { label: string; insert: string };
  action?: "equals" | "back" | "clear" | "all" | "ans";
  tone?: "num" | "op" | "fn" | "equals" | "danger";
  wide?: boolean;
};

const ROWS: Key[][] = [
  [
    { label: "sin", insert: "sin(", alt: { label: "sin⁻¹", insert: "asin(" }, tone: "fn" },
    { label: "cos", insert: "cos(", alt: { label: "cos⁻¹", insert: "acos(" }, tone: "fn" },
    { label: "tan", insert: "tan(", alt: { label: "tan⁻¹", insert: "atan(" }, tone: "fn" },
    { label: "log", insert: "log(", tone: "fn" },
    { label: "ln", insert: "ln(", tone: "fn" },
  ],
  [
    { label: "π", insert: "π", tone: "fn" },
    { label: "e", insert: "e", tone: "fn" },
    { label: "x²", insert: "^2", tone: "fn" },
    { label: "xʸ", insert: "^", tone: "fn" },
    { label: "√x", insert: "√(", tone: "fn" },
  ],
  [
    { label: "(", insert: "(", tone: "op" },
    { label: ")", insert: ")", tone: "op" },
    { label: "|x|", insert: "abs(", tone: "op" },
    { label: "%", insert: "%", tone: "op" },
    { label: "n!", insert: "!", tone: "op" },
  ],
  [
    { label: "AC", action: "all", tone: "danger" },
    { label: "C", action: "clear", tone: "danger" },
    { label: "⌫", action: "back", tone: "op" },
    { label: "Ans", action: "ans", tone: "op" },
    { label: "÷", insert: "÷", tone: "op" },
  ],
  [
    { label: "7", insert: "7" },
    { label: "8", insert: "8" },
    { label: "9", insert: "9" },
    { label: "×", insert: "×", tone: "op" },
    { label: "−", insert: "−", tone: "op" },
  ],
  [
    { label: "4", insert: "4" },
    { label: "5", insert: "5" },
    { label: "6", insert: "6" },
    { label: "+", insert: "+", tone: "op" },
    { label: "=", action: "equals", tone: "equals" },
  ],
  [
    { label: "1", insert: "1" },
    { label: "2", insert: "2" },
    { label: "3", insert: "3" },
    { label: "0", insert: "0" },
    { label: ".", insert: "." },
  ],
];

const TONE: Record<NonNullable<Key["tone"]>, string> = {
  num: "bg-[#1a2a5c] text-white hover:bg-[#233671]",
  op: "bg-[#3F2670] text-[#F5D0FE] hover:bg-[#2e437f]",
  fn: "bg-[#102049] text-[#E9D5FF] hover:bg-[#182b60]",
  equals: "bg-[#fbc84e] text-[#2a1c05] hover:bg-[#ffd877] font-bold",
  danger: "bg-[#EC4899] text-white hover:bg-[#2b7dff]",
};

// Whole tokens that Backspace should remove in one press.
const TOKEN_TAIL = /(asin\(|acos\(|atan\(|sin\(|cos\(|tan\(|log\(|ln\(|abs\(|√\()$/;

const isOperator = (s: string) => /^[+\-−×÷^%!]$/.test(s);

/** Close any brackets the student left open: "2*(3+4" → "2*(3+4)". */
function autoClose(expr: string): string {
  const open = (expr.match(/\(/g) ?? []).length - (expr.match(/\)/g) ?? []).length;
  return open > 0 ? expr + ")".repeat(open) : expr;
}

export function ScientificCalculator({ active }: { active: boolean }) {
  const [expr, setExpr] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<AngleMode>("deg");
  const [inverse, setInverse] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [justEvaluated, setJustEvaluated] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const ans = useRef("0");

  // Pull focus in when the tab/panel becomes visible so typing works at once.
  useEffect(() => {
    if (active) root.current?.focus({ preventScroll: true });
  }, [active]);

  const preview = useMemo(() => {
    if (!expr || justEvaluated) return null;
    try {
      const closed = autoClose(expr);
      // Skip a preview that would just echo what is typed ("12").
      if (/^[\d.]+$/.test(closed)) return null;
      return formatNumber(evaluateExpression(closed, mode));
    } catch {
      return null;
    }
  }, [expr, justEvaluated, mode]);

  function append(text: string) {
    setError(null);
    if (justEvaluated) {
      // Operators continue from the answer; anything else starts fresh.
      setExpr(isOperator(text) ? ans.current + text : text);
      setResult(null);
      setJustEvaluated(false);
      return;
    }
    setExpr((e) => e + text);
  }

  function evaluate() {
    if (!expr.trim()) return;
    try {
      const closed = autoClose(expr);
      const value = formatNumber(evaluateExpression(closed, mode));
      ans.current = value;
      setResult(value);
      setError(null);
      setJustEvaluated(true);
      setHistory((h) => [{ expr: closed, result: value }, ...h].slice(0, 50));
    } catch (e) {
      setResult(null);
      setJustEvaluated(false);
      setError(e instanceof CalcError ? e.message : "Hisoblab bo'lmadi");
    }
  }

  function backspace() {
    setError(null);
    if (justEvaluated) {
      setJustEvaluated(false);
      setResult(null);
    }
    setExpr((e) => (TOKEN_TAIL.test(e) ? e.replace(TOKEN_TAIL, "") : e.slice(0, -1)));
  }

  function press(key: Key) {
    switch (key.action) {
      case "equals":
        return evaluate();
      case "back":
        return backspace();
      case "clear": // C — clears what is being typed, keeps the last answer
        setExpr("");
        setResult(null);
        setError(null);
        setJustEvaluated(false);
        return;
      case "all": // AC — also forgets Ans and resets the 2nd toggle
        setExpr("");
        setResult(null);
        setError(null);
        setJustEvaluated(false);
        setInverse(false);
        ans.current = "0";
        return;
      case "ans":
        return append(ans.current);
    }
    const chosen = inverse && key.alt ? key.alt : key;
    if (chosen.insert) append(chosen.insert);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    let handled = true;
    if (/^[0-9.]$/.test(k)) append(k);
    else if (k === ",") append(".");
    else if (k === "+" || k === "-" || k === "(" || k === ")" || k === "%" || k === "^" || k === "!")
      append(k);
    else if (k === "*") append("×");
    else if (k === "/") append("÷");
    else if (k === "Enter" || k === "=") evaluate();
    else if (k === "Backspace") backspace();
    else if (k === "Escape") press({ label: "C", action: "clear" });
    else if (/^[a-zA-Z]$/.test(k)) append(k.toLowerCase());
    else handled = false;
    if (handled) {
      e.preventDefault();
      e.stopPropagation(); // exam shortcuts must not see calculator typing
    }
  }

  return (
    <div
      ref={root}
      tabIndex={0}
      onKeyDown={onKeyDown}
      aria-label="Ilmiy kalkulyator"
      className="flex flex-col gap-3 p-3 outline-none md:flex-row"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2.5 md:max-w-[320px]">
        {/* display */}
        <div className="rounded-xl bg-[#050d26] px-3 py-2 text-right ring-1 ring-[#4C1D95]">
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <div className="flex gap-1">
              {(["deg", "rad"] as AngleMode[]).map((m) => (
                <button
                  key={m}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setMode(m)}
                  aria-pressed={mode === m}
                  className={`rounded px-1.5 py-0.5 uppercase ${
                    mode === m ? "bg-[#EC4899] text-white" : "text-[#C4B5FD] hover:bg-white/10"
                  }`}
                >
                  {m}
                </button>
              ))}
              <button
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setInverse((v) => !v)}
                aria-pressed={inverse}
                className={`rounded px-1.5 py-0.5 ${
                  inverse ? "bg-[#fbc84e] text-[#2a1c05]" : "text-[#C4B5FD] hover:bg-white/10"
                }`}
              >
                2nd
              </button>
            </div>
          </div>
          <div
            className="mt-1 min-h-[28px] overflow-x-auto whitespace-nowrap font-mono text-lg text-[#F5D0FE]"
            data-testid="calc-expr"
          >
            {expr || "0"}
          </div>
          <div
            className={`min-h-[34px] truncate font-mono text-2xl font-bold ${
              error ? "text-base text-[#ff9b9b]" : "text-white"
            }`}
            aria-live="polite"
            data-testid="calc-result"
          >
            {error ?? (result !== null ? `= ${result}` : preview ? <span className="text-[#9A7BB8]">{preview}</span> : "")}
          </div>
        </div>

        {/* keypad */}
        <div className="grid grid-cols-5 gap-1.5">
          {ROWS.flat().map((key) => {
            const shown = inverse && key.alt ? key.alt.label : key.label;
            return (
              <button
                key={key.label}
                // Keep focus on the calculator so keyboard typing continues.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => press(key)}
                className={`h-10 rounded-lg text-sm font-semibold transition active:scale-95 ${
                  TONE[key.tone ?? "num"]
                }`}
              >
                {shown}
              </button>
            );
          })}
        </div>
      </div>

      {/* history */}
      <div className="flex min-h-[120px] min-w-0 flex-1 flex-col rounded-xl bg-[#100618] p-2 ring-1 ring-[#4C1D95] md:max-h-[420px]">
        <div className="mb-1 flex items-center justify-between px-1 text-[11px] font-semibold uppercase tracking-wide text-[#C4B5FD]">
          Tarix
          {history.length > 0 && (
            <button
              onClick={() => setHistory([])}
              aria-label="Tarixni tozalash"
              className="rounded p-1 hover:bg-white/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
          {history.length === 0 && (
            <p className="px-1 py-3 text-xs text-[#9A7BB8]">Hisoblashlar shu yerda saqlanadi.</p>
          )}
          {history.map((item, i) => (
            <button
              key={`${item.expr}-${i}`}
              onClick={() => {
                // Tap an old line to reuse its result.
                append(item.result);
                root.current?.focus();
              }}
              className="block w-full rounded-lg px-2 py-1.5 text-right hover:bg-white/5"
            >
              <span className="block truncate font-mono text-xs text-[#C4B5FD]">{item.expr}</span>
              <span className="block truncate font-mono text-sm font-semibold text-white">
                = {item.result}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
