/* Công cụ tính toán thiết kế: công thức thuần, không phụ thuộc giao diện.
   Hệ số mặc định là giá trị tham khảo phổ biến cho nước thải sinh hoạt; người tính luôn sửa được. */

export type CalcKind = "be" | "hoa_chat" | "bom_khi" | "bang_tinh";
export type CalcData = Record<string, string>;

export const CALC_KINDS: Record<CalcKind, { name: string; desc: string }> = {
  be: { name: "Bể xử lý nước thải", desc: "Thể tích, kích thước từng bể, lượng bùn và lượng khí cần cấp" },
  hoa_chat: { name: "Hoá chất", desc: "Lượng dùng mỗi ngày, bồn pha, bơm định lượng, chi phí" },
  bom_khi: { name: "Bơm và máy thổi khí", desc: "Cột áp, công suất, điện năng tiêu thụ" },
  bang_tinh: { name: "Bảng tính", desc: "Bảng ô trống có công thức, dán được từ Excel" },
};

/** Số kiểu Việt Nam: dấu phẩy là số lẻ, dấu chấm ngăn hàng nghìn. "0.6" hay "2.5" vẫn hiểu là số lẻ. */
export function parseNum(s: string): number {
  let t = s.trim().replace(/\s/g, "");
  if (!t) return NaN;
  if (/^[+-]?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replaceAll(".", "");
  t = t.replace(",", ".");
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN;
}

export function fmtNum(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return "";
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: digits }).format(n);
}

export interface FieldDef {
  key: string;
  label: string;
  unit?: string;
  def: string;
  /** Được phép bằng 0 */
  zero?: boolean;
  /** Giới hạn trên, ví dụ hiệu suất không quá 100% */
  max?: number;
}
export interface FieldGroup {
  title: string;
  /** Hệ số thường giữ nguyên, thu gọn trên màn hình */
  advanced?: boolean;
  fields: FieldDef[];
}
export interface Row {
  label: string;
  value: string;
  unit?: string;
  formula?: string;
  main?: boolean;
}
export interface Section {
  title: string;
  rows: Row[];
}
export interface Check {
  ok: boolean;
  text: string;
}
export type Result = { errors: string[]; sections: Section[]; checks: Check[] };

const f = (key: string, label: string, unit: string, def: string, o: Partial<FieldDef> = {}): FieldDef => ({ key, label, unit, def, ...o });

function read(groups: FieldGroup[], data: CalcData): { v: Record<string, number>; errors: string[] } {
  const v: Record<string, number> = {};
  const errors: string[] = [];
  for (const d of groups.flatMap((g) => g.fields)) {
    const n = parseNum(data[d.key] ?? d.def);
    v[d.key] = n;
    if (!Number.isFinite(n) || n < 0 || (n === 0 && !d.zero)) errors.push(`${d.label}: nhập số lớn hơn ${d.zero ? "hoặc bằng " : ""}0.`);
    else if (d.max !== undefined && n > d.max) errors.push(`${d.label}: không quá ${fmtNum(d.max)}.`);
  }
  return { v, errors };
}

const up = (n: number, step: number) => Math.ceil(n / step - 1e-9) * step;

/* ---------------- 1. Bể xử lý nước thải (thiếu khí, hiếu khí bùn hoạt tính) ---------------- */

export const TANK_FIELDS: FieldGroup[] = [
  {
    title: "Nước thải đầu vào",
    fields: [
      f("Q", "Lưu lượng", "m³/ngày", "100"),
      f("K", "Hệ số giờ cao điểm", "", "2,5"),
      f("BOD", "BOD₅ vào", "mg/L", "250"),
      f("COD", "COD vào", "mg/L", "450"),
      f("TSS", "TSS vào", "mg/L", "200", { zero: true }),
      f("TKN", "Tổng nitơ Kjeldahl vào", "mg/L", "50", { zero: true }),
    ],
  },
  {
    title: "Yêu cầu đầu ra",
    fields: [
      f("BODr", "BOD₅ ra", "mg/L", "30", { zero: true }),
      f("NHr", "Amoni ra (theo N)", "mg/L", "5", { zero: true }),
      f("NOr", "Nitrat ra (theo N)", "mg/L", "20"),
    ],
  },
  {
    title: "Kích thước bể",
    fields: [
      f("H", "Chiều sâu nước", "m", "3,5"),
      f("Hbv", "Chiều cao bảo vệ", "m", "0,5", { zero: true }),
      f("LW", "Tỉ lệ dài : rộng", "", "1,5"),
    ],
  },
  {
    title: "Hệ số tính toán",
    advanced: true,
    fields: [
      f("tdh", "Thời gian lưu bể điều hoà", "giờ", "8"),
      f("SRT", "Tuổi bùn hiếu khí", "ngày", "12"),
      f("MLSS", "Nồng độ bùn MLSS", "mg/L", "3500"),
      f("fv", "Tỉ lệ MLVSS/MLSS", "", "0,8", { max: 1 }),
      f("Y", "Hệ số sinh bùn Y", "gVSS/gBOD₅", "0,6"),
      f("kd", "Hệ số phân huỷ nội bào kd", "1/ngày", "0,06"),
      f("SDNR", "Tốc độ khử nitrat riêng", "gN/gVSS.ngày", "0,1"),
      f("ftr", "Phần TSS vào không phân huỷ", "", "0,3", { zero: true, max: 1 }),
      f("OTE", "Hiệu suất truyền oxy thực tế", "%", "10", { max: 100 }),
      f("kan", "Hệ số an toàn cấp khí", "", "1,2"),
      f("LA", "Tải trọng bề mặt bể lắng", "m³/m².ngày", "20"),
      f("Hl", "Chiều sâu bể lắng", "m", "3,5"),
      f("R", "Tỉ lệ tuần hoàn bùn", "%", "100", { zero: true }),
      f("tkt", "Thời gian khử trùng", "phút", "30"),
      f("Cb", "Nồng độ bùn thải", "%", "0,8", { max: 100 }),
    ],
  },
];

export function calcTank(data: CalcData): Result {
  const { v, errors } = read(TANK_FIELDS, data);
  if (!errors.length && v.BODr >= v.BOD) errors.push("BOD₅ ra phải nhỏ hơn BOD₅ vào.");
  if (!errors.length && v.COD < v.BOD) errors.push("COD vào phải lớn hơn hoặc bằng BOD₅ vào.");
  if (errors.length) return { errors, sections: [], checks: [] };

  const X = v.MLSS * v.fv; // mgVSS/L
  const Qh = v.Q / 24;
  const dBOD = (v.Q * (v.BOD - v.BODr)) / 1000; // kg/ngày

  const Vdh = Qh * v.tdh;
  const Yobs = v.Y / (1 + v.kd * v.SRT);
  const Vhk = (v.SRT * v.Q * v.Y * (v.BOD - v.BODr)) / (X * (1 + v.kd * v.SRT));
  const Px = Yobs * dBOD; // kgVSS/ngày

  // Nitơ: phần vào sinh khối 12%, phần còn lại sau amoni đầu ra được nitrat hoá
  const NOx = Math.max(0, v.TKN - v.NHr - (0.12 * Px * 1000) / v.Q); // mg/L
  const Ndn = Math.max(0, NOx - v.NOr); // mg/L cần khử
  const Vtk = (v.Q * Ndn) / (v.SDNR * X);
  const IR = Ndn > 0 ? Math.max(0, NOx / v.NOr - 1 - v.R / 100) : 0;

  const O2 = 1.47 * dBOD - 1.42 * Px + (4.57 * v.Q * NOx) / 1000 - (2.86 * v.Q * Ndn) / 1000;
  const air = (O2 * v.kan) / (1.2 * 0.232 * (v.OTE / 100)) / 1440; // m³/phút

  const A = v.Q / v.LA;
  const Vl = A * v.Hl;
  const SLR = ((Qh * (1 + v.R / 100)) * v.MLSS) / 1000 / A; // kg/m².giờ
  const Vkt = (Qh * v.K * v.tkt) / 60;

  const sludge = Px / v.fv + (v.Q * v.TSS * v.ftr) / 1000; // kgTS/ngày
  const Vb = sludge / ((v.Cb / 100) * 1000);

  const box = (V: number): Row => {
    const W = up(Math.sqrt(V / v.H / v.LW), 0.1);
    const L = up(V / v.H / W, 0.1);
    return { label: "Kích thước dài × rộng × cao", value: `${fmtNum(L, 1)} × ${fmtNum(W, 1)} × ${fmtNum(v.H + v.Hbv, 1)}`, unit: "m", formula: `Sâu nước ${fmtNum(v.H)} m, cộng ${fmtNum(v.Hbv)} m bảo vệ` };
  };
  const vol = (V: number, formula: string): Row => ({ label: "Thể tích hữu ích", value: fmtNum(V, 1), unit: "m³", formula, main: true });
  const r = (label: string, n: number, unit: string, formula: string, d = 2): Row => ({ label, value: fmtNum(n, d), unit, formula });

  const sections: Section[] = [
    { title: "Bể điều hoà", rows: [vol(Vdh, "V = Q/24 × t"), box(Vdh)] },
    {
      title: "Bể thiếu khí",
      rows: Ndn > 0
        ? [
            vol(Vtk, "V = Q × N khử / (SDNR × MLVSS)"),
            box(Vtk),
            r("Nitơ cần khử", Ndn, "mg/L", "N khử = NOx − nitrat ra"),
            r("Tuần hoàn nước chứa nitrat", IR * 100, "% Q", "IR = NOx / nitrat ra − 1 − R", 0),
          ]
        : [{ label: "Không cần bể thiếu khí", value: "0", unit: "m³", formula: "Nitrat tạo ra không vượt nitrat đầu ra", main: true }],
    },
    {
      title: "Bể hiếu khí",
      rows: [
        vol(Vhk, "V = θc × Q × Y × (S₀ − S) / [X × (1 + kd × θc)]"),
        box(Vhk),
        r("Thời gian lưu nước", (Vhk / v.Q) * 24, "giờ", "HRT = V / Q × 24", 1),
        r("Nhu cầu oxy", O2, "kg/ngày", "1,47 × BOD khử − 1,42 × Px + 4,57 × NOx − 2,86 × N khử", 1),
        { ...r("Lượng khí cần cấp", air, "m³/phút", "Oxy × an toàn / (1,2 × 0,232 × hiệu suất) / 1440"), main: true },
      ],
    },
    {
      title: "Bể lắng",
      rows: [
        { ...r("Diện tích bề mặt", A, "m²", "A = Q / tải trọng bề mặt"), main: true },
        r("Đường kính nếu làm bể tròn", up(Math.sqrt((4 * A) / Math.PI), 0.1), "m", "D = √(4A/π)", 1),
        r("Thể tích", Vl, "m³", "V = A × chiều sâu", 1),
      ],
    },
    { title: "Bể khử trùng", rows: [vol(Vkt, "V = Q/24 × K × t"), box(Vkt)] },
    {
      title: "Bùn thải",
      rows: [
        { ...r("Bùn khô", sludge, "kg/ngày", "Px / tỉ lệ VSS + TSS không phân huỷ", 1), main: true },
        r("Thể tích bùn", Vb, "m³/ngày", `Ở nồng độ ${fmtNum(v.Cb)}%`),
      ],
    },
  ];

  const bodCod = v.BOD / v.COD;
  const FM = (v.Q * v.BOD) / (X * Vhk);
  const checks: Check[] = [
    { ok: bodCod >= 0.5, text: `BOD₅/COD = ${fmtNum(bodCod)}${bodCod >= 0.5 ? ", phù hợp xử lý sinh học" : ", thấp hơn 0,5, nên xem xét tiền xử lý hoá lý"}` },
    { ok: FM >= 0.05 && FM <= 0.4, text: `F/M = ${fmtNum(FM)} mỗi ngày (thường 0,05 đến 0,4)` },
    { ok: SLR <= 6, text: `Tải trọng bùn bể lắng = ${fmtNum(SLR)} kg/m².giờ (thường không quá 6)` },
  ];
  if (Ndn > 0) {
    const cn = (v.BOD - v.BODr) / Ndn;
    checks.push({ ok: cn >= 4, text: `BOD₅ khử / N khử = ${fmtNum(cn, 1)}${cn >= 4 ? ", đủ cacbon để khử nitrat" : ", thấp hơn 4, có thể phải bổ sung cacbon"}` });
  }
  return { errors: [], sections, checks };
}

/* ---------------- 2. Hoá chất ---------------- */

export const CHEM_FIELDS: FieldGroup[] = [
  {
    title: "Vận hành",
    fields: [
      f("Q", "Lưu lượng nước thải", "m³/ngày", "100"),
      f("h", "Số giờ châm mỗi ngày", "giờ", "20", { max: 24 }),
      f("d", "Bồn pha dùng trong", "ngày", "1"),
      f("n", "Số ngày vận hành", "ngày/tháng", "30", { max: 31 }),
    ],
  },
];

export const CHEM_COLS = [
  { key: "ten", label: "Hoá chất" },
  { key: "lieu", label: "Liều dùng", unit: "mg/L" },
  { key: "tinh", label: "Độ tinh khiết", unit: "%" },
  { key: "pha", label: "Nồng độ pha", unit: "%" },
  { key: "gia", label: "Đơn giá", unit: "đ/kg" },
] as const;

export const CHEM_MAX = 8;
const CHEM_DEF = [
  ["PAC", "100", "100", "10", ""],
  ["Polymer", "2", "100", "0,1", ""],
  ["NaOH", "30", "98", "10", ""],
  ["Clorin Ca(OCl)₂", "5", "70", "5", ""],
];

export function chemDefaults(): CalcData {
  const out: CalcData = { rows: String(CHEM_DEF.length) };
  CHEM_DEF.forEach((r, i) => CHEM_COLS.forEach((c, j) => (out[`c${i}_${c.key}`] = r[j])));
  return out;
}

export function chemRows(data: CalcData): number {
  const n = Number(data.rows);
  return Number.isInteger(n) ? Math.min(CHEM_MAX, Math.max(1, n)) : 1;
}

export function calcChem(data: CalcData): Result {
  const { v, errors } = read(CHEM_FIELDS, data);
  const sections: Section[] = [];
  let cost = 0;
  let missing = 0;
  for (let i = 0; i < chemRows(data); i++) {
    const g = (k: string) => data[`c${i}_${k}`] ?? "";
    const name = g("ten").trim() || `Hoá chất ${i + 1}`;
    const [dose, pure, sol] = [parseNum(g("lieu")), parseNum(g("tinh")), parseNum(g("pha"))];
    if (!(dose > 0)) errors.push(`${name}: nhập liều dùng lớn hơn 0.`);
    if (!(pure > 0 && pure <= 100)) errors.push(`${name}: độ tinh khiết từ trên 0 đến 100%.`);
    if (!(sol > 0 && sol <= 100)) errors.push(`${name}: nồng độ pha từ trên 0 đến 100%.`);
    const price = g("gia").trim() ? parseNum(g("gia")) : undefined;
    if (price !== undefined && !(price >= 0)) errors.push(`${name}: đơn giá chưa đúng.`);
    if (errors.length) continue;

    const kg = (v.Q * dose) / 1000 / (pure / 100);
    const lit = kg / (sol / 100); // coi 1 lít dung dịch loãng nặng 1 kg
    if (price === undefined) missing++;
    else cost += kg * price * v.n;
    sections.push({
      title: name,
      rows: [
        { label: "Lượng dùng", value: fmtNum(kg), unit: "kg/ngày", formula: "Q × liều / 1000 / độ tinh khiết", main: true },
        { label: "Dung dịch pha", value: fmtNum(lit, 1), unit: "lít/ngày", formula: "Lượng dùng / nồng độ pha (1 lít ≈ 1 kg)" },
        { label: "Bơm định lượng", value: fmtNum(lit / v.h, 1), unit: "lít/giờ", formula: "Dung dịch / số giờ châm" },
        { label: "Bồn pha", value: fmtNum(lit * v.d, 0), unit: "lít", formula: "Dung dịch × số ngày dùng" },
        ...(price === undefined ? [] : [{ label: "Chi phí", value: fmtNum(kg * price * v.n, 0), unit: "đ/tháng", formula: "Lượng dùng × đơn giá × số ngày" }]),
      ],
    });
  }
  if (errors.length) return { errors, sections: [], checks: [] };
  if (cost > 0) {
    sections.unshift({
      title: "Tổng chi phí hoá chất",
      rows: [
        { label: "Mỗi tháng", value: fmtNum(cost, 0), unit: "đ", formula: "Cộng các hoá chất có đơn giá", main: true },
        { label: "Mỗi m³ nước thải", value: fmtNum(cost / (v.Q * v.n), 0), unit: "đ/m³", formula: "Chi phí tháng / (Q × số ngày)" },
      ],
    });
  }
  return { errors: [], sections, checks: missing ? [{ ok: false, text: `${missing} hoá chất chưa có đơn giá nên chưa tính vào chi phí` }] : [] };
}

/* ---------------- 3. Bơm và máy thổi khí ---------------- */

export const PUMP_FIELDS: FieldGroup[] = [
  {
    title: "Bơm nước",
    fields: [
      f("Qb", "Lưu lượng bơm", "m³/giờ", "10"),
      f("Hh", "Chênh cao cần bơm", "m", "6", { zero: true }),
      f("L", "Chiều dài ống đẩy", "m", "50", { zero: true }),
      f("D", "Đường kính trong của ống", "mm", "63"),
      f("hb", "Số giờ chạy", "giờ/ngày", "10", { max: 24 }),
    ],
  },
  {
    title: "Máy thổi khí",
    fields: [
      f("Qk", "Lưu lượng khí", "m³/phút", "2,5"),
      f("Hk", "Độ sâu đặt đĩa phân phối khí", "m", "3,3"),
      f("dH", "Tổn thất ống và đĩa", "m nước", "0,7", { zero: true }),
      f("hk", "Số giờ chạy", "giờ/ngày", "24", { max: 24 }),
    ],
  },
  {
    title: "Hệ số tính toán",
    advanced: true,
    fields: [
      f("C", "Hệ số Hazen-Williams", "", "140"),
      f("Z", "Tổng hệ số tổn thất cục bộ", "", "8", { zero: true }),
      f("eb", "Hiệu suất bơm", "%", "60", { max: 100 }),
      f("ek", "Hiệu suất máy thổi khí", "%", "60", { max: 100 }),
      f("T", "Nhiệt độ không khí vào", "°C", "35", { zero: true }),
      f("kat", "Hệ số dự phòng động cơ", "", "1,2"),
      f("gd", "Giá điện", "đ/kWh", "0", { zero: true }),
    ],
  },
];

const MOTORS = [0.37, 0.55, 0.75, 1.1, 1.5, 2.2, 3, 4, 5.5, 7.5, 11, 15, 18.5, 22, 30, 37, 45, 55, 75, 90, 110, 132, 160, 200];
const motor = (kw: number) => MOTORS.find((m) => m >= kw);

export function calcPump(data: CalcData): Result {
  const { v, errors } = read(PUMP_FIELDS, data);
  if (errors.length) return { errors, sections: [], checks: [] };
  const q = v.Qb / 3600;
  const D = v.D / 1000;
  const vel = q / ((Math.PI * D * D) / 4);
  const hf = (10.67 * v.L * q ** 1.852) / (v.C ** 1.852 * D ** 4.87);
  const hc = (v.Z * vel * vel) / (2 * 9.81);
  const H = v.Hh + hf + hc;
  const Pb = (1000 * 9.81 * q * H) / (v.eb / 100) / 1000;

  const dp = v.Hk + v.dH; // m nước
  const p1 = 1.01325;
  const p2 = p1 + dp * 0.0980665;
  const w = (v.Qk / 60) * 1.2; // kg/s
  const Pk = ((w * 8.314 * (273.15 + v.T)) / (29.7 * 0.283 * (v.ek / 100))) * ((p2 / p1) ** 0.283 - 1);

  const kwh = Pb * v.hb + Pk * v.hk;
  const m = (p: number): Row => {
    const s = motor(p * v.kat);
    return { label: "Động cơ nên chọn", value: s ? fmtNum(s) : "Trên 200", unit: "kW", formula: `Cỡ chuẩn kế trên ${fmtNum(p * v.kat)} kW`, main: true };
  };
  const r = (label: string, n: number, unit: string, formula: string, d = 2): Row => ({ label, value: fmtNum(n, d), unit, formula });
  return {
    errors: [],
    sections: [
      {
        title: "Bơm nước",
        rows: [
          { ...r("Cột áp", H, "m", "H = chênh cao + tổn thất dọc đường + cục bộ", 1), main: true },
          r("Tổn thất dọc đường", hf, "m", "10,67 × L × Q^1,852 / (C^1,852 × D^4,87)"),
          r("Tổn thất cục bộ", hc, "m", "Σζ × v² / 2g"),
          r("Vận tốc trong ống", vel, "m/s", "v = Q / A"),
          r("Công suất trên trục", Pb, "kW", "ρ × g × Q × H / η"),
          m(Pb),
        ],
      },
      {
        title: "Máy thổi khí",
        rows: [
          { ...r("Áp suất làm việc", dp, "m nước", "Độ sâu đĩa + tổn thất", 1), main: true },
          r("Công suất trên trục", Pk, "kW", "w × R × T / (29,7 × 0,283 × e) × [(p₂/p₁)^0,283 − 1]"),
          m(Pk),
        ],
      },
      {
        title: "Điện năng",
        rows: [
          { ...r("Điện tiêu thụ", kwh, "kWh/ngày", "Công suất trên trục × số giờ chạy", 1), main: true },
          ...(v.gd > 0 ? [r("Tiền điện", kwh * 30 * v.gd, "đ/tháng", "Điện mỗi ngày × 30 × giá điện", 0)] : []),
        ],
      },
    ],
    checks: [{ ok: vel >= 0.7 && vel <= 2.5, text: `Vận tốc trong ống ${fmtNum(vel)} m/s (thường 0,7 đến 2,5)` }],
  };
}

export function defaultsOf(groups: FieldGroup[]): CalcData {
  return Object.fromEntries(groups.flatMap((g) => g.fields.map((x) => [x.key, x.def])));
}

export function calcDefaults(kind: CalcKind): CalcData {
  if (kind === "be") return defaultsOf(TANK_FIELDS);
  if (kind === "hoa_chat") return { ...defaultsOf(CHEM_FIELDS), ...chemDefaults() };
  if (kind === "bom_khi") return defaultsOf(PUMP_FIELDS);
  return {};
}
