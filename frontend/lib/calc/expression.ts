/**
 * Safe arithmetic expression evaluator for the exam calculator.
 *
 * A small hand-written recursive-descent parser: it only ever builds numbers
 * from a fixed grammar, so there is no code execution path (no `eval`, no
 * `Function`). Grammar, lowest to highest precedence:
 *
 *   sum     := product (("+" | "-") product)*
 *   product := unary (("*" | "/" | implicit) unary)*
 *   unary   := ("-" | "+") unary | power
 *   power   := postfix ("^" unary)?          right-associative, -2^2 = -4
 *   postfix := primary ("%" | "!")*
 *   primary := number | const | func "(" sum ")" | "(" sum ")" | "|" sum "|"
 */

export type AngleMode = "deg" | "rad";

export class CalcError extends Error {}

const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };

const toRad = (x: number, mode: AngleMode) => (mode === "deg" ? (x * Math.PI) / 180 : x);
const fromRad = (x: number, mode: AngleMode) => (mode === "deg" ? (x * 180) / Math.PI : x);

/** Snap float noise like sin(180°) = 1.2e-16 or cos(90°) to exactly 0. */
const clean = (x: number) => (Math.abs(x) < 1e-12 ? 0 : x);

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) throw new CalcError("Faktorial faqat butun, manfiy bo'lmagan son uchun");
  if (n > 170) throw new CalcError("Natija juda katta");
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

type Fn = (x: number, mode: AngleMode) => number;

const FUNCTIONS: Record<string, Fn> = {
  sin: (x, m) => clean(Math.sin(toRad(x, m))),
  cos: (x, m) => clean(Math.cos(toRad(x, m))),
  tan: (x, m) => {
    const rad = toRad(x, m);
    if (Math.abs(Math.cos(rad)) < 1e-12) throw new CalcError("tan bu burchakda aniqlanmagan");
    return clean(Math.tan(rad));
  },
  asin: (x, m) => {
    if (x < -1 || x > 1) throw new CalcError("arcsin faqat [-1, 1] oralig'ida aniqlangan");
    return fromRad(Math.asin(x), m);
  },
  acos: (x, m) => {
    if (x < -1 || x > 1) throw new CalcError("arccos faqat [-1, 1] oralig'ida aniqlangan");
    return fromRad(Math.acos(x), m);
  },
  atan: (x, m) => fromRad(Math.atan(x), m),
  log: (x) => {
    if (x <= 0) throw new CalcError("log faqat musbat son uchun aniqlangan");
    return Math.log10(x);
  },
  ln: (x) => {
    if (x <= 0) throw new CalcError("ln faqat musbat son uchun aniqlangan");
    return Math.log(x);
  },
  sqrt: (x) => {
    if (x < 0) throw new CalcError("Manfiy sondan ildiz olib bo'lmaydi");
    return Math.sqrt(x);
  },
  abs: (x) => Math.abs(x),
};

// Aliases people type on a keyboard.
const ALIASES: Record<string, string> = {
  arcsin: "asin",
  arccos: "acos",
  arctan: "atan",
  "√": "sqrt",
};

type Token =
  | { t: "num"; v: number }
  | { t: "id"; v: string }
  | { t: "op"; v: string };

function tokenize(src: string): Token[] {
  const text = src
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/[−–]/g, "-")
    .replace(/π/g, "pi")
    .replace(/√/g, "sqrt")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3");
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      i++;
    } else if (/[0-9.]/.test(ch)) {
      const m = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(text.slice(i));
      if (!m) throw new CalcError("Noto'g'ri son");
      // "2e" must stay 2 × e, so only take an exponent when digits follow.
      tokens.push({ t: "num", v: Number(m[0]) });
      i += m[0].length;
    } else if (/[a-z]/i.test(ch)) {
      const m = /^[a-z]+/i.exec(text.slice(i))!;
      tokens.push({ t: "id", v: m[0].toLowerCase() });
      i += m[0].length;
    } else if ("+-*/^%!()|".includes(ch)) {
      tokens.push({ t: "op", v: ch });
      i++;
    } else {
      throw new CalcError(`Noma'lum belgi: "${ch}"`);
    }
  }
  return tokens;
}

class Parser {
  private pos = 0;
  private absDepth = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly mode: AngleMode
  ) {}

  parse(): number {
    if (this.tokens.length === 0) throw new CalcError("Ifoda bo'sh");
    const value = this.sum();
    if (this.pos < this.tokens.length) throw new CalcError("Ifoda noto'g'ri tugagan");
    return value;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private isOp(v: string): boolean {
    const tok = this.peek();
    return tok?.t === "op" && tok.v === v;
  }

  private sum(): number {
    let left = this.product();
    while (this.isOp("+") || this.isOp("-")) {
      const op = (this.tokens[this.pos++] as { v: string }).v;
      const right = this.product();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  /** True when the next token starts a new factor, enabling `2(3)`, `2pi`, `3sin(x)`. */
  private startsFactor(): boolean {
    const tok = this.peek();
    if (!tok) return false;
    if (tok.t === "num" || tok.t === "id") return true;
    // "|" opens a factor only when no |…| is waiting to be closed.
    return tok.v === "(" || (tok.v === "|" && this.absDepth === 0);
  }

  private product(): number {
    let left = this.unary();
    for (;;) {
      if (this.isOp("*") || this.isOp("/")) {
        const op = (this.tokens[this.pos++] as { v: string }).v;
        const right = this.unary();
        if (op === "/") {
          if (right === 0) throw new CalcError("Nolga bo'lib bo'lmaydi");
          left /= right;
        } else {
          left *= right;
        }
      } else if (this.startsFactor()) {
        left *= this.unary();
      } else {
        return left;
      }
    }
  }

  private unary(): number {
    if (this.isOp("-")) {
      this.pos++;
      return -this.unary();
    }
    if (this.isOp("+")) {
      this.pos++;
      return this.unary();
    }
    return this.power();
  }

  private power(): number {
    const base = this.postfix();
    if (this.isOp("^")) {
      this.pos++;
      const exp = this.unary();
      if (base === 0 && exp < 0) throw new CalcError("Nolga bo'lib bo'lmaydi");
      const result = Math.pow(base, exp);
      if (Number.isNaN(result)) throw new CalcError("Natija haqiqiy son emas");
      return result;
    }
    return base;
  }

  private postfix(): number {
    let value = this.primary();
    for (;;) {
      if (this.isOp("%")) {
        this.pos++;
        value /= 100;
      } else if (this.isOp("!")) {
        this.pos++;
        value = factorial(value);
      } else {
        return value;
      }
    }
  }

  private primary(): number {
    const tok = this.peek();
    if (!tok) throw new CalcError("Ifoda to'liq emas");
    this.pos++;

    if (tok.t === "num") return tok.v;

    if (tok.t === "id") {
      const name = ALIASES[tok.v] ?? tok.v;
      if (name in CONSTANTS) return CONSTANTS[name];
      const fn = FUNCTIONS[name];
      if (!fn) throw new CalcError(`Noma'lum funksiya: ${tok.v}`);
      // `sin 30` without brackets is allowed; `sin(30)` is the normal form.
      const arg = this.isOp("(") ? this.group() : this.power();
      return fn(arg, this.mode);
    }

    if (tok.v === "(") {
      this.pos--;
      return this.group();
    }
    if (tok.v === "|") {
      this.absDepth++;
      const inner = this.sum();
      this.absDepth--;
      if (!this.isOp("|")) throw new CalcError("Modul belgisi yopilmagan");
      this.pos++;
      return Math.abs(inner);
    }
    throw new CalcError("Ifoda noto'g'ri");
  }

  private group(): number {
    this.pos++; // "("
    const saved = this.absDepth;
    this.absDepth = 0; // brackets re-open the scope where "|" starts a factor
    const value = this.sum();
    this.absDepth = saved;
    if (!this.isOp(")")) throw new CalcError("Qavs yopilmagan");
    this.pos++;
    return value;
  }
}

export function evaluateExpression(src: string, mode: AngleMode = "deg"): number {
  const value = new Parser(tokenize(src), mode).parse();
  if (!Number.isFinite(value)) throw new CalcError("Natija juda katta yoki aniqlanmagan");
  return value;
}

/** 12 significant digits, no float noise (0.1+0.2 → 0.3), exponent form when huge/tiny. */
export function formatNumber(value: number): string {
  const rounded = Number(value.toPrecision(12));
  if (rounded !== 0 && (Math.abs(rounded) >= 1e12 || Math.abs(rounded) < 1e-9)) {
    return rounded.toExponential().replace("e+", "e");
  }
  return String(rounded);
}
