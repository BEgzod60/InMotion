import { compile, parse, EvalFunction } from "mathjs";

/**
 * Turns a typed expression into something the canvas can draw.
 *
 * Supported forms (the ones SAT students actually reach for):
 *   y = x^2 - 3        → function curve
 *   f(x) = 2x + 1      → named function curve
 *   x^2 + 2x           → bare expression, treated as y = ...
 *   x = 4              → vertical line
 *   y > 2x - 1         → shaded inequality
 *   (3, -2)            → plotted point
 *   a = 5              → parameter (gets a slider)
 */

export type GraphKind = "function" | "verticalLine" | "inequality" | "point" | "parameter";

export interface GraphItem {
  id: string;
  raw: string;
  color: string;
  visible: boolean;
  kind: GraphKind;
  error: string | null;
  /** compiled f(x) for function/inequality kinds */
  fn?: EvalFunction;
  /** for x = c */
  xValue?: number;
  /** for inequalities: which side is shaded */
  comparator?: "<" | ">" | "<=" | ">=";
  /** for points */
  point?: { x: number; y: number };
  /** for parameters: a = 5 */
  paramName?: string;
  paramValue?: number;
  /** free variables that need sliders (excluding x) */
  freeVars: string[];
}

export const COLORS = [
  "#2563eb", // blue
  "#dc2626", // red
  "#16a34a", // green
  "#ca8a04", // amber
  "#9333ea", // purple
  "#0891b2", // cyan
];

const KNOWN = new Set([
  "x",
  "y",
  "e",
  "pi",
  "PI",
  "i",
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "sqrt",
  "abs",
  "log",
  "log10",
  "log2",
  "exp",
  "min",
  "max",
  "round",
  "floor",
  "ceil",
  "sign",
  "pow",
  "nthRoot",
]);

const POINT_RE = /^\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)$/;
const INEQUALITY_RE = /^y\s*(<=|>=|<|>)\s*(.+)$/i;
const VERTICAL_RE = /^x\s*=\s*(.+)$/i;
const FUNCTION_RE = /^(?:y|f\s*\(\s*x\s*\)|g\s*\(\s*x\s*\)|h\s*\(\s*x\s*\))\s*=\s*(.+)$/i;
const PARAM_RE = /^([a-wz])\s*=\s*(-?[\d.]+)$/i;

/**
 * Rewrites calculator notation into something mathjs evaluates correctly.
 *
 * Two things matter here beyond convenience:
 *
 * 1. **log vs ln.** On every calculator `log` is base-10 and `ln` is
 *    natural — but mathjs' `log()` *is* the natural log. Passing `log(100)`
 *    through unchanged silently answers 4.605 instead of 2, which in an exam
 *    tool is worse than refusing to compute.
 * 2. **Digits inside function names.** Implicit multiplication must not
 *    split `log10(x)` into `log1*0(x)`. The lookbehind below only inserts a
 *    `*` after a number that doesn't belong to an identifier.
 */
export function normalize(input: string): string {
  let text = input.replace(/\s+/g, " ").replace(/π/g, "pi");

  // Order matters: convert `log(` first so the `10` it introduces is then
  // protected by the identifier lookbehind, and `ln(` after so it doesn't
  // get caught by the base-10 rule.
  text = text.replace(/\blog\s*\(/g, "log10(").replace(/\bln\s*\(/g, "log(");

  return text
    // 2x → 2*x, 3(x+1) → 3*(x+1); never log1|0(
    .replace(/(?<![A-Za-z0-9_.])(\d+(?:\.\d+)?)\s*(?=[A-Za-z(])/g, "$1*")
    // (x+1)(x-1) → (x+1)*(x-1), sqrt(4)x → sqrt(4)*x
    .replace(/\)\s*(?=[\dA-Za-z(])/g, ")*")
    // x(x+1) → x*(x+1); multi-character function names are left alone
    .replace(/(?<![A-Za-z0-9_])([a-z])\s*(?=\()/g, "$1*");
}

const DEGREES_PER_RADIAN = Math.PI / 180;

/**
 * Trig overrides for degree mode. SAT geometry is written in degrees, and
 * mathjs works in radians — without this `sin(30)` quietly answers −0.988
 * instead of 0.5. Merged into the evaluation scope, where it shadows the
 * built-ins.
 */
export function trigScope(degrees: boolean): Record<string, unknown> {
  if (!degrees) return {};
  return {
    sin: (v: number) => Math.sin(v * DEGREES_PER_RADIAN),
    cos: (v: number) => Math.cos(v * DEGREES_PER_RADIAN),
    tan: (v: number) => Math.tan(v * DEGREES_PER_RADIAN),
    asin: (v: number) => Math.asin(v) / DEGREES_PER_RADIAN,
    acos: (v: number) => Math.acos(v) / DEGREES_PER_RADIAN,
    atan: (v: number) => Math.atan(v) / DEGREES_PER_RADIAN,
  };
}

function freeVariablesOf(expr: string): string[] {
  try {
    const node = parse(expr);
    const found = new Set<string>();
    node.forEach(function walk(child) {
      if (child.type === "SymbolNode") {
        const name = (child as unknown as { name: string }).name;
        if (!KNOWN.has(name)) found.add(name);
      }
      child.forEach(walk);
    });
    // the root node itself may be a bare symbol
    if (node.type === "SymbolNode") {
      const name = (node as unknown as { name: string }).name;
      if (!KNOWN.has(name)) found.add(name);
    }
    return [...found];
  } catch {
    return [];
  }
}

export function parseExpression(raw: string, id: string, color: string): GraphItem {
  const base: GraphItem = {
    id,
    raw,
    color,
    visible: true,
    kind: "function",
    error: null,
    freeVars: [],
  };

  const trimmed = raw.trim();
  if (!trimmed) return { ...base, error: null, kind: "function", fn: undefined };

  // a = 5  → slider parameter
  const paramMatch = trimmed.match(PARAM_RE);
  if (paramMatch) {
    return {
      ...base,
      kind: "parameter",
      paramName: paramMatch[1],
      paramValue: Number(paramMatch[2]),
    };
  }

  // (3, -2) → point
  const pointMatch = trimmed.match(POINT_RE);
  if (pointMatch) {
    return {
      ...base,
      kind: "point",
      point: { x: Number(pointMatch[1]), y: Number(pointMatch[2]) },
    };
  }

  // y > 2x - 1 → inequality
  const ineqMatch = trimmed.match(INEQUALITY_RE);
  if (ineqMatch) {
    const body = normalize(ineqMatch[2]);
    try {
      return {
        ...base,
        kind: "inequality",
        comparator: ineqMatch[1] as GraphItem["comparator"],
        fn: compile(body),
        freeVars: freeVariablesOf(body),
      };
    } catch {
      return { ...base, error: "Ifodani o'qib bo'lmadi" };
    }
  }

  // x = 4 → vertical line
  const vertMatch = trimmed.match(VERTICAL_RE);
  if (vertMatch) {
    try {
      const value = compile(normalize(vertMatch[1])).evaluate({});
      if (typeof value === "number" && Number.isFinite(value)) {
        return { ...base, kind: "verticalLine", xValue: value };
      }
      return { ...base, error: "x = ... uchun son kerak" };
    } catch {
      return { ...base, error: "x = ... uchun son kerak" };
    }
  }

  // y = ..., f(x) = ..., or a bare expression
  const fnMatch = trimmed.match(FUNCTION_RE);
  const body = normalize(fnMatch ? fnMatch[1] : trimmed);

  try {
    const fn = compile(body);
    // sanity check: it has to evaluate to a number somewhere
    const probe = fn.evaluate({ x: 1, ...Object.fromEntries(freeVariablesOf(body).map((v) => [v, 1])) });
    if (typeof probe !== "number") {
      return { ...base, error: "Natija son emas" };
    }
    return { ...base, kind: "function", fn, freeVars: freeVariablesOf(body) };
  } catch {
    return { ...base, error: "Ifodani o'qib bo'lmadi" };
  }
}

export function evaluateAt(
  item: GraphItem,
  x: number,
  params: Record<string, number>
): number | null {
  if (!item.fn) return null;
  try {
    const value = item.fn.evaluate({ x, ...params });
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}
