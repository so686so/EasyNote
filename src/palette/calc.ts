// SPEC-006: arithmetic typed into the palette. A small parser of its own; nothing is
// evaluated as code.

export type CalcResult = { ok: true; text: string } | { ok: false; reason: "invalid" | "zero" };

/** SPEC-006 3.1: text that starts with a digit or an opening bracket is taken as a sum. */
export const looksLikeCalc = (text: string) => /^[\d(]/.test(text);

class DivisionByZero extends Error {}

/** 12 significant digits hide binary noise (0.1 + 0.2), and no exponent for everyday sizes. */
function format(value: number): string {
  const rounded = Number(value.toPrecision(12));
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

export function calculate(expression: string): CalcResult {
  // Blanks and thousands commas mean nothing; a closing "=" may be typed out of habit.
  const text = expression.replace(/[\s,]/g, "").replace(/=$/, "");
  let at = 0;

  const primary = (): number => {
    if (text[at] === "(") {
      at++;
      const value = sum();
      if (text[at] !== ")") throw new SyntaxError();
      at++;
      return value;
    }
    const number = /^(\d+\.?\d*|\.\d+)/.exec(text.slice(at));
    if (!number) throw new SyntaxError();
    at += number[0].length;
    return Number(number[0]);
  };
  const unary = (): number => {
    if (text[at] === "-") {
      at++;
      return -unary();
    }
    if (text[at] === "+") {
      at++;
      return unary();
    }
    return primary();
  };
  const product = (): number => {
    let value = unary();
    for (;;) {
      const sign = text[at];
      if (sign === "*" || sign === "×" || sign === "x" || sign === "X") {
        at++;
        value *= unary();
      } else if (sign === "/" || sign === "÷") {
        at++;
        const by = unary();
        if (by === 0) throw new DivisionByZero();
        value /= by;
      } else return value;
    }
  };
  function sum(): number {
    let value = product();
    for (;;) {
      if (text[at] === "+") {
        at++;
        value += product();
      } else if (text[at] === "-") {
        at++;
        value -= product();
      } else return value;
    }
  }

  try {
    const value = sum();
    if (at !== text.length || !Number.isFinite(value)) return { ok: false, reason: "invalid" };
    return { ok: true, text: format(value) };
  } catch (error) {
    return { ok: false, reason: error instanceof DivisionByZero ? "zero" : "invalid" };
  }
}
