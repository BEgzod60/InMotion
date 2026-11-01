"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { evaluate } from "mathjs";
import {
  COLORS,
  GraphItem,
  parseExpression,
  evaluateAt,
  normalize,
  trigScope,
} from "@/lib/graphing/engine";
import { FloatingPanel } from "./FloatingPanel";
import { GraphPanel } from "./GraphPanel";

/**
 * Graphing calculator for the Math section.
 *
 * Tech spec names Desmos, but its API is partner-licensed ("kalkulyatorlar
 * platformaga Desmos API orqali faqat hamkorlar uchun beriladi"), so this is
 * our own implementation of the same job: an expression list with live
 * colour-coded curves, pan/zoom, parameter sliders, a value table, trace
 * readout, and a scientific keypad. Swap in Desmos here once a licence
 * exists — nothing else in the exam screen depends on the internals.
 */

const KEYPAD: { label: string; insert: string }[][] = [
  [
    { label: "7", insert: "7" },
    { label: "8", insert: "8" },
    { label: "9", insert: "9" },
    { label: "÷", insert: "/" },
    { label: "(", insert: "(" },
    { label: ")", insert: ")" },
  ],
  [
    { label: "4", insert: "4" },
    { label: "5", insert: "5" },
    { label: "6", insert: "6" },
    { label: "×", insert: "*" },
    { label: "x²", insert: "^2" },
    { label: "xⁿ", insert: "^" },
  ],
  [
    { label: "1", insert: "1" },
    { label: "2", insert: "2" },
    { label: "3", insert: "3" },
    { label: "−", insert: "-" },
    { label: "√", insert: "sqrt(" },
    { label: "|x|", insert: "abs(" },
  ],
  [
    { label: "0", insert: "0" },
    { label: ".", insert: "." },
    { label: "x", insert: "x" },
    { label: "+", insert: "+" },
    { label: "π", insert: "pi" },
    { label: "e", insert: "e" },
  ],
];

const FUNCTIONS = ["sin(", "cos(", "tan(", "log(", "ln(", "exp("];

interface Row {
  id: string;
  text: string;
}

let nextId = 1;
const makeId = () => `row-${nextId++}`;

/** Slider range grows to contain whatever value was typed. */
function sliderBound(value: number | undefined): number {
  return Math.max(10, Math.ceil(Math.abs(value ?? 0)));
}

function sliderStep(value: number | undefined): number {
  return sliderBound(value) > 20 ? 1 : 0.1;
}

export function GraphingCalculator({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<Row[]>([{ id: makeId(), text: "" }]);
  const [sliders, setSliders] = useState<Record<string, number>>({});
  const [activeRow, setActiveRow] = useState<string | null>(null);
  const [tab, setTab] = useState<"graph" | "table">("graph");
  const [tableSource, setTableSource] = useState<string | null>(null);
  const [tableStart, setTableStart] = useState(-5);
  const [tableStep, setTableStep] = useState(1);
  const [degrees, setDegrees] = useState(false);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const items: GraphItem[] = useMemo(
    () => rows.map((row, i) => parseExpression(row.text, row.id, COLORS[i % COLORS.length])),
    [rows]
  );

  // Parameters come from two places: explicit `a = 5` rows, and free
  // variables appearing in a curve (Desmos offers a slider for those too).
  const params = useMemo(() => {
    const values: Record<string, number> = {};
    for (const item of items) {
      if (item.kind === "parameter" && item.paramName) {
        values[item.paramName] = item.paramValue ?? 0;
      }
    }
    for (const item of items) {
      for (const name of item.freeVars) {
        if (!(name in values)) values[name] = sliders[name] ?? 1;
      }
    }
    // Trig overrides ride along in the same scope object.
    return { ...values, ...trigScope(degrees) } as Record<string, number>;
  }, [degrees, items, sliders]);

  const sliderNames = useMemo(() => {
    const explicit = new Set(
      items.filter((i) => i.kind === "parameter").map((i) => i.paramName as string)
    );
    const names = new Set<string>();
    for (const item of items) {
      for (const name of item.freeVars) {
        if (!explicit.has(name)) names.add(name);
      }
    }
    return [...names];
  }, [items]);

  const plottable = items.filter((i) => i.kind === "function" && !i.error && i.fn);

  useEffect(() => {
    if (tableSource && !plottable.some((i) => i.id === tableSource)) setTableSource(null);
    if (!tableSource && plottable.length > 0) setTableSource(plottable[0].id);
  }, [plottable, tableSource]);

  function updateRow(id: string, text: string) {
    setRows((prev) => {
      const next = prev.map((r) => (r.id === id ? { ...r, text } : r));
      // Keep one empty row at the end, like Desmos' expression list.
      if (next[next.length - 1].text.trim() !== "") next.push({ id: makeId(), text: "" });
      return next;
    });
  }

  function removeRow(id: string) {
    setRows((prev) => {
      const next = prev.filter((r) => r.id !== id);
      return next.length > 0 ? next : [{ id: makeId(), text: "" }];
    });
  }

  function insert(fragment: string) {
    const id = activeRow ?? rows[rows.length - 1].id;
    const input = inputs.current[id];
    const row = rows.find((r) => r.id === id);
    if (!row) return;

    const start = input?.selectionStart ?? row.text.length;
    const end = input?.selectionEnd ?? row.text.length;
    const text = row.text.slice(0, start) + fragment + row.text.slice(end);
    updateRow(id, text);

    window.setTimeout(() => {
      const el = inputs.current[id];
      if (el) {
        el.focus();
        const caret = start + fragment.length;
        el.setSelectionRange(caret, caret);
      }
    }, 0);
  }

  const tableItem = items.find((i) => i.id === tableSource);
  const tableRows = useMemo(() => {
    if (!tableItem?.fn) return [];
    return Array.from({ length: 11 }, (_, i) => {
      const x = tableStart + i * tableStep;
      return { x, y: evaluateAt(tableItem, x, params) };
    });
  }, [params, tableItem, tableStart, tableStep]);

  return (
    <FloatingPanel
      title="Grafik kalkulyator"
      onClose={onClose}
      initialWidth={620}
      initialHeight={460}
      resizable
    >
      <div className="flex h-full min-h-0 flex-col md:flex-row">
        {/* expression list */}
        <div className="flex w-full shrink-0 flex-col border-b border-gray-200 md:w-60 md:border-b-0 md:border-r">
          <div className="flex-1 overflow-y-auto">
            {rows.map((row, i) => {
              const item = items[i];
              return (
                <div
                  key={row.id}
                  className="group flex items-start gap-1.5 border-b border-gray-100 px-2 py-1.5"
                >
                  <span
                    className="mt-1.5 h-3 w-3 shrink-0 rounded-full border"
                    style={{
                      backgroundColor: item.error || !row.text ? "transparent" : item.color,
                      // An empty row is grey, not the next palette colour —
                      // a red ring there reads as an error.
                      borderColor: !row.text.trim()
                        ? "#d1d5db"
                        : item.error
                          ? "#dc2626"
                          : item.color,
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <input
                      ref={(el) => {
                        inputs.current[row.id] = el;
                      }}
                      value={row.text}
                      onChange={(e) => updateRow(row.id, e.target.value)}
                      onFocus={() => setActiveRow(row.id)}
                      placeholder={i === 0 ? "y = x^2 - 3" : "ifoda kiriting"}
                      className="w-full bg-transparent font-mono text-sm outline-none placeholder:text-gray-300"
                      spellCheck={false}
                    />
                    {item.error && row.text.trim() !== "" && (
                      <p className="text-[11px] text-red-600">{item.error}</p>
                    )}
                    {item.kind === "parameter" && item.paramName && (
                      <input
                        type="range"
                        // Bounds follow the typed value: `a = 25` must not be
                        // silently clamped back to 10 by the input element.
                        min={-sliderBound(item.paramValue)}
                        max={sliderBound(item.paramValue)}
                        step={sliderStep(item.paramValue)}
                        value={item.paramValue ?? 0}
                        onChange={(e) =>
                          updateRow(row.id, `${item.paramName} = ${e.target.value}`)
                        }
                        className="mt-1 w-full accent-brand"
                      />
                    )}
                  </div>
                  {row.text.trim() !== "" && (
                    <button
                      onClick={() => removeRow(row.id)}
                      className="mt-0.5 text-xs text-gray-300 hover:text-red-600"
                      aria-label="O'chirish"
                    >
                      ✕
                    </button>
                  )}
                </div>
              );
            })}

            {sliderNames.map((name) => (
              <div key={name} className="border-b border-gray-100 px-2 py-1.5">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span>{name}</span>
                  <span className="text-gray-500">
                    {(sliders[name] ?? 1).toFixed(1)}
                  </span>
                </div>
                <input
                  type="range"
                  min={-sliderBound(sliders[name])}
                  max={sliderBound(sliders[name])}
                  step={sliderStep(sliders[name])}
                  value={sliders[name] ?? 1}
                  onChange={(e) =>
                    setSliders((s) => ({ ...s, [name]: Number(e.target.value) }))
                  }
                  className="w-full accent-brand"
                />
              </div>
            ))}
          </div>

          <QuickEvaluate degrees={degrees} />
        </div>

        {/* graph / table */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center border-b border-gray-200 text-sm">
            {(["graph", "table"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-3 py-1.5 ${
                  tab === t ? "border-b-2 border-brand font-medium text-brand" : "text-gray-500"
                }`}
              >
                {t === "graph" ? "Grafik" : "Jadval"}
              </button>
            ))}

            {/* SAT geometry is written in degrees; mathjs works in radians. */}
            <button
              onClick={() => setDegrees((d) => !d)}
              className="ml-auto mr-2 rounded border border-gray-300 px-2 py-0.5 text-xs text-gray-700 hover:bg-gray-50"
              title="Burchak birligini almashtirish"
            >
              {degrees ? "DEG" : "RAD"}
            </button>
          </div>

          <div className="min-h-0 flex-1">
            {tab === "graph" ? (
              <GraphPanel items={items} params={params} />
            ) : (
              <div className="h-full overflow-y-auto p-3">
                {plottable.length === 0 ? (
                  <p className="text-sm text-gray-400">
                    Avval funksiya kiriting (masalan <code>y = 2x + 1</code>).
                  </p>
                ) : (
                  <>
                    <div className="mb-3 flex flex-wrap items-end gap-2 text-sm">
                      <label className="flex flex-col">
                        <span className="text-xs text-gray-500">Funksiya</span>
                        <select
                          value={tableSource ?? ""}
                          onChange={(e) => setTableSource(e.target.value)}
                          className="rounded border border-gray-300 px-2 py-1 font-mono text-xs"
                        >
                          {plottable.map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.raw}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col">
                        <span className="text-xs text-gray-500">x boshlanishi</span>
                        <input
                          type="number"
                          value={tableStart}
                          onChange={(e) => setTableStart(Number(e.target.value))}
                          className="w-20 rounded border border-gray-300 px-2 py-1 text-xs"
                        />
                      </label>
                      <label className="flex flex-col">
                        <span className="text-xs text-gray-500">qadam</span>
                        <input
                          type="number"
                          value={tableStep}
                          step={0.5}
                          onChange={(e) => setTableStep(Number(e.target.value) || 1)}
                          className="w-20 rounded border border-gray-300 px-2 py-1 text-xs"
                        />
                      </label>
                    </div>
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-gray-500">
                          <th className="py-1 font-medium">x</th>
                          <th className="py-1 font-medium">y</th>
                        </tr>
                      </thead>
                      <tbody className="font-mono">
                        {tableRows.map((r) => (
                          <tr key={r.x} className="border-b border-gray-100">
                            <td className="py-1">{Number(r.x.toFixed(4))}</td>
                            <td className="py-1">
                              {r.y === null ? (
                                <span className="text-gray-400">aniqlanmagan</span>
                              ) : (
                                Number(r.y.toFixed(4))
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}
              </div>
            )}
          </div>

          {/* keypad */}
          <div className="shrink-0 border-t border-gray-200 p-2">
            <div className="mb-1 flex flex-wrap gap-1">
              {FUNCTIONS.map((fn) => (
                <button
                  key={fn}
                  onClick={() => insert(fn)}
                  className="rounded border border-gray-200 px-2 py-0.5 font-mono text-[11px] hover:bg-gray-50"
                >
                  {fn.replace("(", "")}
                </button>
              ))}
              <button
                onClick={() => insert("y = ")}
                className="rounded border border-gray-200 px-2 py-0.5 font-mono text-[11px] hover:bg-gray-50"
              >
                y=
              </button>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {KEYPAD.flat().map((key) => (
                <button
                  key={key.label}
                  onClick={() => insert(key.insert)}
                  className="h-8 rounded border border-gray-200 text-sm hover:bg-gray-50"
                >
                  {key.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </FloatingPanel>
  );
}

/** Plain arithmetic, for when a student just needs a number. */
function QuickEvaluate({ degrees }: { degrees: boolean }) {
  const [expr, setExpr] = useState("");
  const [result, setResult] = useState<string | null>(null);

  function compute() {
    if (!expr.trim()) return;
    try {
      // Same normalisation as the graph, so `log` means base-10 here too.
      const value = evaluate(normalize(expr), { ...trigScope(degrees) });
      setResult(
        typeof value === "number" ? String(Number(value.toPrecision(12))) : String(value)
      );
    } catch {
      setResult("xato");
    }
  }

  return (
    <div className="shrink-0 border-t border-gray-200 p-2">
      <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-gray-400">
        Hisoblash
      </div>
      <div className="flex gap-1">
        <input
          value={expr}
          onChange={(e) => {
            setExpr(e.target.value);
            setResult(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") compute();
          }}
          placeholder="12 * (3 + 4)"
          className="min-w-0 flex-1 rounded border border-gray-300 px-2 py-1 text-right font-mono text-sm"
        />
        <button
          onClick={compute}
          className="shrink-0 rounded bg-brand px-2 text-sm text-white"
        >
          =
        </button>
      </div>
      {result !== null && (
        <div className="mt-1 text-right font-mono text-sm text-gray-900">{result}</div>
      )}
    </div>
  );
}
