"use client";

import { useState } from "react";
import { evaluate } from "mathjs";
import { FloatingPanel } from "./FloatingPanel";

/**
 * Tech spec: Desmos is partner-gated, so the documented fallback is "math.js
 * asosidagi o'z ilmiy kalkulyatorimiz" until a Desmos licence lands. Keeps
 * entered expressions for the whole module, as the spec requires.
 */

const KEYS: string[][] = [
  ["7", "8", "9", "/", "("],
  ["4", "5", "6", "*", ")"],
  ["1", "2", "3", "-", "^"],
  ["0", ".", "=", "+", "%"],
];

const FUNCTIONS = ["sqrt(", "sin(", "cos(", "tan(", "log(", "ln(", "pi", "e", "abs("];

export function Calculator({ onClose }: { onClose: () => void }) {
  const [expr, setExpr] = useState("");
  const [history, setHistory] = useState<{ expr: string; result: string }[]>([]);
  const [error, setError] = useState<string | null>(null);

  function compute() {
    if (!expr.trim()) return;
    try {
      const normalized = expr.replace(/ln\(/g, "log(").replace(/π/g, "pi");
      const result = evaluate(normalized);
      const text = typeof result === "number" ? String(Number(result.toPrecision(12))) : String(result);
      setHistory((h) => [{ expr, result: text }, ...h].slice(0, 20));
      setExpr(text);
      setError(null);
    } catch {
      setError("Ifodani hisoblab bo'lmadi");
    }
  }

  function press(key: string) {
    if (key === "=") {
      compute();
      return;
    }
    setExpr((e) => e + key);
    setError(null);
  }

  return (
    <FloatingPanel title="Kalkulyator" onClose={onClose} initialWidth={320}>
      <div className="flex flex-col gap-2 p-3">
        <input
          value={expr}
          onChange={(e) => {
            setExpr(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") compute();
          }}
          className="w-full rounded border border-gray-300 px-2 py-2 text-right font-mono text-lg"
          placeholder="0"
          aria-label="Ifoda"
        />
        {error && <p className="text-xs text-red-600">{error}</p>}

        <div className="flex flex-wrap gap-1">
          {FUNCTIONS.map((fn) => (
            <button
              key={fn}
              onClick={() => press(fn)}
              className="rounded border border-gray-200 px-2 py-1 font-mono text-xs hover:bg-gray-50"
            >
              {fn.replace("(", "")}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-5 gap-1">
          {KEYS.flat().map((key) => (
            <button
              key={key}
              onClick={() => press(key)}
              className={`h-10 rounded font-medium ${
                key === "="
                  ? "bg-brand text-white"
                  : "border border-gray-200 hover:bg-gray-50"
              }`}
            >
              {key}
            </button>
          ))}
        </div>

        <div className="flex gap-1">
          <button
            onClick={() => setExpr((e) => e.slice(0, -1))}
            className="h-9 flex-1 rounded border border-gray-200 text-sm hover:bg-gray-50"
          >
            ⌫
          </button>
          <button
            onClick={() => {
              setExpr("");
              setError(null);
            }}
            className="h-9 flex-1 rounded border border-gray-200 text-sm hover:bg-gray-50"
          >
            C
          </button>
        </div>

        {history.length > 0 && (
          <ul className="max-h-28 overflow-y-auto border-t border-gray-100 pt-2 text-xs">
            {history.map((h, i) => (
              <li key={i} className="flex justify-between gap-2 py-0.5 font-mono text-gray-600">
                <button onClick={() => setExpr(h.expr)} className="truncate text-left hover:underline">
                  {h.expr}
                </button>
                <span className="shrink-0 text-gray-900">= {h.result}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </FloatingPanel>
  );
}
