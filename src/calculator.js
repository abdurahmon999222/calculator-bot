"use strict";

const OPERATORS = new Set(["+", "-", "*", "/"]);
const MAX_EXPRESSION_LENGTH = 48;

function formatNumber(value) {
  if (!Number.isFinite(value)) {
    throw new Error("DIVISION_BY_ZERO");
  }
  const normalized = Math.abs(value) < 1e-12 ? 0 : value;
  const rounded = Number(normalized.toPrecision(12));
  return String(rounded);
}

function formatDisplay(expr) {
  return expr.replace(/\*/g, "×").replace(/\//g, "÷");
}

function tokenize(expr) {
  const tokens = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];

    if (ch === " ") {
      i += 1;
      continue;
    }

    if ((ch >= "0" && ch <= "9") || ch === ".") {
      let numStr = "";
      let dotCount = 0;
      while (i < expr.length && ((expr[i] >= "0" && expr[i] <= "9") || expr[i] === ".")) {
        if (expr[i] === ".") {
          dotCount += 1;
          if (dotCount > 1) throw new Error("INVALID_EXPRESSION");
        }
        numStr += expr[i];
        i += 1;
      }
      if (numStr === ".") throw new Error("INVALID_EXPRESSION");
      const value = Number(numStr);
      if (!Number.isFinite(value)) throw new Error("INVALID_EXPRESSION");
      tokens.push({ type: "number", value });
      continue;
    }

    if (ch === "%") {
      tokens.push({ type: "percent" });
      i += 1;
      continue;
    }

    if (OPERATORS.has(ch)) {
      tokens.push({ type: "operator", value: ch });
      i += 1;
      continue;
    }

    throw new Error("INVALID_EXPRESSION");
  }

  return tokens;
}

/**
 * Safe arithmetic evaluator supporting +, -, *, / and % (no eval).
 * Examples:
 *  - "50%"      -> 0.5
 *  - "200+10%"  -> 220
 *  - "200-10%"  -> 180
 *  - "200*10%"  -> 20
 *  - "2+3*4"    -> 14
 */
function evaluateExpression(rawExpr) {
  const expr = String(rawExpr || "")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/\s+/g, "");

  if (!expr) {
    return "0";
  }

  // Strip trailing operator if user pressed '=' right after an operator
  const cleaned = OPERATORS.has(expr[expr.length - 1]) ? expr.slice(0, -1) : expr;
  if (!cleaned) {
    return "0";
  }

  const tokens = tokenize(cleaned);
  let pos = 0;

  function peek() {
    return tokens[pos];
  }

  function consume() {
    const token = tokens[pos];
    pos += 1;
    return token;
  }

  function parsePrimary() {
    const token = peek();
    if (!token) throw new Error("INVALID_EXPRESSION");

    if (token.type === "operator" && (token.value === "+" || token.value === "-")) {
      consume();
      const val = parsePrimary();
      return { value: token.value === "-" ? -val.value : val.value, isPercent: val.isPercent };
    }

    if (token.type !== "number") {
      throw new Error("INVALID_EXPRESSION");
    }

    consume();
    let value = token.value;
    let isPercent = false;

    while (peek() && peek().type === "percent") {
      consume();
      value /= 100;
      isPercent = true;
    }

    return { value, isPercent };
  }

  function parseMulDiv() {
    let left = parsePrimary();

    while (peek() && peek().type === "operator" && (peek().value === "*" || peek().value === "/")) {
      const op = consume().value;
      const right = parsePrimary();
      if (op === "*") {
        left = { value: left.value * right.value, isPercent: false };
      } else {
        if (right.value === 0) throw new Error("DIVISION_BY_ZERO");
        left = { value: left.value / right.value, isPercent: false };
      }
    }

    return left;
  }

  function parseAddSub() {
    let left = parseMulDiv();

    while (peek() && peek().type === "operator" && (peek().value === "+" || peek().value === "-")) {
      const op = consume().value;
      const right = parseMulDiv();
      const delta = right.isPercent ? left.value * right.value : right.value;
      left = {
        value: op === "+" ? left.value + delta : left.value - delta,
        isPercent: false,
      };
    }

    return left;
  }

  const result = parseAddSub();
  if (pos !== tokens.length) {
    throw new Error("INVALID_EXPRESSION");
  }

  return formatNumber(result.value);
}

function getLastNumberRange(expr) {
  let end = expr.length;
  let start = end;
  while (start > 0 && ((expr[start - 1] >= "0" && expr[start - 1] <= "9") || expr[start - 1] === ".")) {
    start -= 1;
  }
  return { start, end };
}

function createInitialState() {
  return {
    expression: "0",
    error: null,
    justEvaluated: false,
    lastCalculation: null,
  };
}

function applyAction(prevState, action) {
  const state = { ...createInitialState(), ...prevState };
  state.error = null;

  if (action === "C") {
    return createInitialState();
  }

  if (action === "DEL") {
    if (state.justEvaluated || state.expression.length <= 1) {
      return { ...state, expression: "0", justEvaluated: false };
    }
    const next = state.expression.slice(0, -1);
    return { ...state, expression: next || "0" };
  }

  if (action === "EQ") {
    const raw = state.expression;
    try {
      const result = evaluateExpression(raw);
      return {
        expression: result,
        error: null,
        justEvaluated: true,
        lastCalculation: `${formatDisplay(raw)} = ${result}`,
      };
    } catch (err) {
      const msg =
        err.message === "DIVISION_BY_ZERO"
          ? "0 ga bo'lib bo'lmaydi!"
          : "Noto'g'ri ifoda!";
      return {
        ...state,
        error: msg,
        justEvaluated: true,
      };
    }
  }

  if (action === "SIGN") {
    if (state.expression === "0") return state;
    if (state.expression.startsWith("-") && !/[+\-*/]/.test(state.expression.slice(1))) {
      return { ...state, expression: state.expression.slice(1), justEvaluated: false };
    }
    const { start, end } = getLastNumberRange(state.expression);
    if (start === end) return state;

    const before = state.expression.slice(0, start);
    const num = state.expression.slice(start, end);

    if (before === "-") {
      return { ...state, expression: num, justEvaluated: false };
    }
    if (before === "") {
      return { ...state, expression: `-${num}`, justEvaluated: false };
    }
    if (before.endsWith("+-") || before.endsWith("*-") || before.endsWith("/-")) {
      return { ...state, expression: `${before.slice(0, -1)}${num}`, justEvaluated: false };
    }
    if (before.endsWith("-")) {
      return { ...state, expression: `${before.slice(0, -1)}+${num}`, justEvaluated: false };
    }
    if (before.endsWith("+")) {
      return { ...state, expression: `${before.slice(0, -1)}-${num}`, justEvaluated: false };
    }
    return { ...state, expression: `${before}-${num}`, justEvaluated: false };
  }

  if (action === "%") {
    const last = state.expression[state.expression.length - 1];
    if ((last >= "0" && last <= "9") && state.expression.length < MAX_EXPRESSION_LENGTH) {
      return { ...state, expression: `${state.expression}%`, justEvaluated: false };
    }
    return state;
  }

  if (OPERATORS.has(action)) {
    const last = state.expression[state.expression.length - 1];
    if (OPERATORS.has(last)) {
      return {
        ...state,
        expression: `${state.expression.slice(0, -1)}${action}`,
        justEvaluated: false,
      };
    }
    if (state.expression.length >= MAX_EXPRESSION_LENGTH) return state;
    return {
      ...state,
      expression: `${state.expression}${action}`,
      justEvaluated: false,
    };
  }

  if (action === ".") {
    const base = state.justEvaluated ? "0" : state.expression;
    const { start, end } = getLastNumberRange(base);
    const currentNum = base.slice(start, end);
    if (currentNum.includes(".")) return state;
    if (base.length >= MAX_EXPRESSION_LENGTH) return state;
    const last = base[base.length - 1];
    if (last === "%") return state;
    const next = OPERATORS.has(last) ? `${base}0.` : `${base}.`;
    return { ...state, expression: next, justEvaluated: false };
  }

  if (/^[0-9]$/.test(action)) {
    let base = state.justEvaluated ? "0" : state.expression;
    if (base.length >= MAX_EXPRESSION_LENGTH) return state;
    if (base[base.length - 1] === "%") return state;

    const { start, end } = getLastNumberRange(base);
    const currentNum = base.slice(start, end);

    if (currentNum === "0") {
      base = `${base.slice(0, start)}${action}`;
    } else {
      base = `${base}${action}`;
    }
    return { ...state, expression: base, justEvaluated: false };
  }

  return state;
}

module.exports = {
  createInitialState,
  applyAction,
  evaluateExpression,
  formatDisplay,
};
