/* Bảng tính nhỏ: mỗi ô là số, chữ hoặc công thức bắt đầu bằng dấu "=".
   Công thức viết như Excel: =SUM(E2:E5)*1,1 ; ngăn tham số bằng ";" hoặc ",". */

import { fmtNum, parseNum, type CalcData } from "./calc";

export const COLS = 10;
export const ROWS = 40;
export const colName = (c: number) => String.fromCharCode(65 + c);
export const cellId = (r: number, c: number) => `${colName(c)}${r + 1}`;

export type Value = number | string;
class SheetError extends Error {}

type Tok = { t: "num" | "str" | "id" | "op"; v: string; n?: number };

function tokenize(s: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const rest = s.slice(i);
    let m: RegExpMatchArray | null;
    if ((m = rest.match(/^\s+/))) {
      i += m[0].length;
    } else if ((m = rest.match(/^"([^"]*)"/))) {
      out.push({ t: "str", v: m[1] });
      i += m[0].length;
    } else if ((m = rest.match(/^\d+(?:[.,]\d+)*/))) {
      // "1,5" là số lẻ; "ROUND(1,5;0)" cũng vậy. "MAX(1,2,3)" không rõ nghĩa nên báo lỗi, dùng ";" thay thế
      const n = parseNum(m[0]);
      if (Number.isNaN(n)) throw new SheetError("#LỖI");
      out.push({ t: "num", v: m[0], n });
      i += m[0].length;
    } else if ((m = rest.match(/^\$?[A-Za-z]+\$?\d*/))) {
      out.push({ t: "id", v: m[0].replaceAll("$", "").toUpperCase() });
      i += m[0].length;
    } else if ((m = rest.match(/^(<=|>=|<>|[-+*/^%()<>=:;,&])/))) {
      out.push({ t: "op", v: m[0] });
      i += m[0].length;
    } else throw new SheetError("#LỖI");
  }
  return out;
}

const isRef = (s: string) => /^[A-Z]\d+$/.test(s);

export function createSheet(data: CalcData) {
  const cache = new Map<string, Value>();
  const busy = new Set<string>();

  function cell(id: string): Value {
    const m = id.match(/^([A-Z])(\d+)$/);
    if (!m || m[1].charCodeAt(0) - 65 >= COLS || +m[2] < 1 || +m[2] > ROWS) throw new SheetError("#Ô?");
    const hit = cache.get(id);
    if (hit !== undefined) return hit;
    if (busy.has(id)) throw new SheetError("#VÒNG");
    const raw = (data[id] ?? "").trim();
    let v: Value;
    if (raw.startsWith("=")) {
      busy.add(id);
      try {
        v = evaluate(raw.slice(1));
      } finally {
        busy.delete(id);
      }
    } else {
      const pct = raw.endsWith("%") ? parseNum(raw.slice(0, -1)) / 100 : NaN;
      const n = Number.isNaN(pct) ? parseNum(raw) : pct;
      v = Number.isNaN(n) ? raw : n;
    }
    cache.set(id, v);
    return v;
  }

  function evaluate(src: string): Value {
    const toks = tokenize(src);
    let p = 0;
    const peek = (v: string) => toks[p]?.t === "op" && toks[p].v === v;
    const eat = (v: string) => (peek(v) ? (p++, true) : false);
    const need = (v: string) => {
      if (!eat(v)) throw new SheetError("#LỖI");
    };
    const num = (v: Value): number => {
      if (typeof v === "number") return v;
      if (v === "") return 0;
      throw new SheetError("#CHỮ");
    };

    function compare(): Value {
      let a = concat();
      while (toks[p]?.t === "op" && ["=", "<>", "<", ">", "<=", ">="].includes(toks[p].v)) {
        const op = toks[p++].v;
        const b = concat();
        const [x, y] = typeof a === "string" && typeof b === "string" ? [a, b] : [num(a), num(b)];
        a = Number(op === "=" ? x === y : op === "<>" ? x !== y : op === "<" ? x < y : op === ">" ? x > y : op === "<=" ? x <= y : x >= y);
      }
      return a;
    }
    function concat(): Value {
      let a = add();
      while (eat("&")) {
        const b = add();
        a = `${typeof a === "number" ? fmtNum(a, 4) : a}${typeof b === "number" ? fmtNum(b, 4) : b}`;
      }
      return a;
    }
    function add(): Value {
      let a = mul();
      for (;;) {
        if (eat("+")) a = num(a) + num(mul());
        else if (eat("-")) a = num(a) - num(mul());
        else return a;
      }
    }
    function mul(): Value {
      let a = pow();
      for (;;) {
        if (eat("*")) a = num(a) * num(pow());
        else if (eat("/")) {
          const b = num(pow());
          if (b === 0) throw new SheetError("#CHIA0");
          a = num(a) / b;
        } else return a;
      }
    }
    function pow(): Value {
      let a = unary();
      while (eat("^")) a = num(a) ** num(unary());
      return a;
    }
    function unary(): Value {
      if (eat("-")) return -num(unary());
      if (eat("+")) return num(unary());
      let a = atom();
      while (eat("%")) a = num(a) / 100;
      return a;
    }
    function atom(): Value {
      const t = toks[p++];
      if (!t) throw new SheetError("#LỖI");
      if (t.t === "num") return t.n!;
      if (t.t === "str") return t.v;
      if (t.t === "op") {
        if (t.v !== "(") throw new SheetError("#LỖI");
        const v = compare();
        need(")");
        return v;
      }
      if (peek("(")) return call(t.v);
      if (isRef(t.v)) return cell(t.v);
      throw new SheetError("#TÊN?");
    }
    /** Một tham số: vùng ô A1:B3 trả về nhiều giá trị */
    function arg(): Value[] {
      const [a, colon, b] = [toks[p], toks[p + 1], toks[p + 2]];
      if (a?.t === "id" && isRef(a.v) && colon?.t === "op" && colon.v === ":" && b?.t === "id" && isRef(b.v)) {
        p += 3;
        const [c1, c2] = [a.v.charCodeAt(0), b.v.charCodeAt(0)].sort((x, y) => x - y);
        const [r1, r2] = [+a.v.slice(1), +b.v.slice(1)].sort((x, y) => x - y);
        if (r2 > ROWS || c2 - 65 >= COLS) throw new SheetError("#Ô?");
        const out: Value[] = [];
        for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) out.push(cell(`${String.fromCharCode(c)}${r}`));
        return out;
      }
      return [compare()];
    }
    function call(name: string): Value {
      need("(");
      if (name === "IF") {
        // Chỉ lấy lỗi của nhánh được chọn, để IF(B1=0;0;A1/B1) dùng được
        const cond = num(compare());
        const branch = (): Value | SheetError => {
          if (!eat(";") && !eat(",")) return 0;
          const start = p;
          try {
            return compare();
          } catch (e) {
            if (!(e instanceof SheetError)) throw e;
            // Nhảy qua phần còn lại của nhánh lỗi
            p = start;
            let depth = 0;
            for (; p < toks.length; p++) {
              const v = toks[p].t === "op" ? toks[p].v : "";
              if (depth === 0 && (v === ";" || v === "," || v === ")")) break;
              if (v === "(") depth++;
              if (v === ")") depth--;
            }
            return e;
          }
        };
        const yes = branch();
        const no = branch();
        need(")");
        const got = cond ? yes : no;
        if (got instanceof SheetError) throw got;
        return got;
      }
      const args: Value[][] = [];
      if (!peek(")")) do args.push(arg()); while (eat(";") || eat(","));
      need(")");
      const nums = args.flat().filter((x): x is number => typeof x === "number");
      const one = (i: number, def?: number): number => {
        if (args[i] === undefined) {
          if (def === undefined) throw new SheetError("#LỖI");
          return def;
        }
        return num(args[i][0]);
      };
      const round = (fn: (x: number) => number) => {
        const k = 10 ** one(1, 0);
        const x = one(0);
        return (Math.sign(x) * fn(Number((Math.abs(x) * k).toPrecision(14)))) / k;
      };
      switch (name) {
        case "SUM": return nums.reduce((a, b) => a + b, 0);
        case "COUNT": return nums.length;
        case "AVERAGE":
          if (!nums.length) throw new SheetError("#CHIA0");
          return nums.reduce((a, b) => a + b, 0) / nums.length;
        case "MIN": return nums.length ? Math.min(...nums) : 0;
        case "MAX": return nums.length ? Math.max(...nums) : 0;
        case "ROUND": return round(Math.round);
        case "ROUNDUP": return round(Math.ceil);
        case "ROUNDDOWN": return round(Math.floor);
        case "ABS": return Math.abs(one(0));
        case "SQRT": return Math.sqrt(one(0));
        case "POWER": return one(0) ** one(1);
        case "EXP": return Math.exp(one(0));
        case "LN": return Math.log(one(0));
        case "LOG10": case "LOG": return Math.log10(one(0));
        case "PI": return Math.PI;
        default: throw new SheetError("#TÊN?");
      }
    }

    const v = compare();
    if (p < toks.length) throw new SheetError("#LỖI");
    if (typeof v === "number" && !Number.isFinite(v)) throw new SheetError("#SỐ");
    return v;
  }

  return {
    /** Giá trị hiển thị của ô */
    show(id: string): { text: string; num: boolean; error: boolean } {
      try {
        const v = cell(id);
        const raw = (data[id] ?? "").trim();
        if (typeof v === "number") {
          if (raw.endsWith("%") && !raw.startsWith("=")) return { text: raw, num: true, error: false };
          return { text: fmtNum(v, 4), num: true, error: false };
        }
        return { text: v, num: false, error: false };
      } catch (e) {
        return { text: e instanceof SheetError ? e.message : "#LỖI", num: false, error: true };
      }
    },
  };
}

/** Vùng ô đang có dữ liệu: số hàng và số cột tính từ A1 */
export function usedRange(data: CalcData): { rows: number; cols: number } {
  let rows = 0;
  let cols = 0;
  for (const [k, v] of Object.entries(data)) {
    const m = k.match(/^([A-Z])(\d+)$/);
    if (!m || !v.trim()) continue;
    rows = Math.max(rows, +m[2]);
    cols = Math.max(cols, m[1].charCodeAt(0) - 64);
  }
  return { rows: Math.min(rows, ROWS), cols: Math.min(cols, COLS) };
}

/** Mẫu bảng khối lượng: hạng mục, đơn vị, khối lượng, đơn giá, thành tiền, VAT */
export function quoteSheet(items: [string, string, string, string][] = [["", "", "", ""]], lines = 8): CalcData {
  const out: CalcData = {};
  ["Hạng mục", "Đơn vị", "Khối lượng", "Đơn giá", "Thành tiền"].forEach((h, c) => (out[cellId(0, c)] = h));
  for (let i = 0; i < lines; i++) {
    const r = i + 1;
    items[i]?.forEach((x, c) => x && (out[cellId(r, c)] = x));
    out[cellId(r, 4)] = `=C${r + 1}*D${r + 1}`;
  }
  const last = lines + 1;
  out[`A${last + 1}`] = "Cộng";
  out[`E${last + 1}`] = `=SUM(E2:E${last})`;
  out[`A${last + 2}`] = "Thuế VAT";
  out[`D${last + 2}`] = "10%";
  out[`E${last + 2}`] = `=ROUND(E${last + 1}*D${last + 2};0)`;
  out[`A${last + 3}`] = "Tổng cộng";
  out[`E${last + 3}`] = `=E${last + 1}+E${last + 2}`;
  return out;
}
