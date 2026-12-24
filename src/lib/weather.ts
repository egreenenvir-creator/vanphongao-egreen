import { addDays, dayOf, nowHM, todayISO } from "./time";

/* Dự báo của Viện Khí tượng Na Uy (MET Norway), dữ liệu mở theo giấy phép CC BY 4.0.
   Trình duyệt gọi thẳng, không gửi kèm thông tin người dùng. */

export const PLACES: Record<string, { name: string; lat: number; lon: number }> = {
  hcm: { name: "TP. Hồ Chí Minh", lat: 10.78, lon: 106.7 },
  "thu-dau-mot": { name: "Thủ Dầu Một", lat: 10.98, lon: 106.65 },
  "bien-hoa": { name: "Biên Hoà", lat: 10.95, lon: 106.82 },
  "vung-tau": { name: "Vũng Tàu", lat: 10.35, lon: 107.08 },
  "tay-ninh": { name: "Tây Ninh", lat: 11.31, lon: 106.1 },
  "tan-an": { name: "Tân An", lat: 10.54, lon: 106.41 },
  "my-tho": { name: "Mỹ Tho", lat: 10.36, lon: 106.36 },
  "can-tho": { name: "Cần Thơ", lat: 10.03, lon: 105.78 },
  "rach-gia": { name: "Rạch Giá", lat: 10.01, lon: 105.08 },
  "ca-mau": { name: "Cà Mau", lat: 9.18, lon: 105.15 },
  "da-lat": { name: "Đà Lạt", lat: 11.94, lon: 108.44 },
  "buon-ma-thuot": { name: "Buôn Ma Thuột", lat: 12.67, lon: 108.04 },
  "nha-trang": { name: "Nha Trang", lat: 12.24, lon: 109.19 },
  "quy-nhon": { name: "Quy Nhơn", lat: 13.78, lon: 109.22 },
  "quang-ngai": { name: "Quảng Ngãi", lat: 15.12, lon: 108.8 },
  "da-nang": { name: "Đà Nẵng", lat: 16.05, lon: 108.21 },
  hue: { name: "Huế", lat: 16.46, lon: 107.59 },
  vinh: { name: "Vinh", lat: 18.68, lon: 105.68 },
  "thanh-hoa": { name: "Thanh Hoá", lat: 19.81, lon: 105.78 },
  "ha-noi": { name: "Hà Nội", lat: 21.03, lon: 105.84 },
  "bac-ninh": { name: "Bắc Ninh", lat: 21.18, lon: 106.07 },
  "hai-phong": { name: "Hải Phòng", lat: 20.85, lon: 106.68 },
  "ha-long": { name: "Hạ Long", lat: 20.95, lon: 107.08 },
};

export type Sky = "sun" | "partly" | "cloud" | "fog" | "rain" | "storm";

interface Period {
  summary?: { symbol_code?: string };
  details?: { precipitation_amount?: number };
}
export interface MetForecast {
  properties: {
    timeseries: {
      time: string;
      data: { instant: { details: { air_temperature?: number } }; next_1_hours?: Period; next_6_hours?: Period };
    }[];
  };
}

export interface Weather {
  now: { temp: number; sky: Sky; text: string };
  /** Giờ sắp mưa trong 12 giờ tới, ví dụ "15:00"; "" là đang mưa */
  rainAt?: string;
  days: { date: string; min: number; max: number; rain: number; sky: Sky; text: string }[];
}

function describe(code = ""): { sky: Sky; text: string } {
  const c = code.replace(/_.*/, "");
  if (c.includes("thunder")) return { sky: "storm", text: "Có dông" };
  if (c.includes("rain") || c.includes("sleet") || c.includes("snow")) {
    return { sky: "rain", text: c.startsWith("heavy") ? "Mưa to" : c.startsWith("light") ? "Mưa nhỏ" : "Có mưa" };
  }
  if (c === "fog") return { sky: "fog", text: "Sương mù" };
  if (c === "cloudy") return { sky: "cloud", text: "Nhiều mây" };
  if (c === "partlycloudy") return { sky: "partly", text: "Có mây" };
  if (c === "fair") return { sky: "partly", text: "Ít mây" };
  if (c === "clearsky") return code.endsWith("_night") ? { sky: "sun", text: "Trời quang" } : { sky: "sun", text: "Trời nắng" };
  return { sky: "cloud", text: "Có mây" };
}

/** Rút gọn dự báo thành hiện tại và 5 ngày, ngày tính theo giờ Việt Nam */
export function readForecast(f: MetForecast, at: Date = new Date()): Weather | null {
  const hour = 3600_000;
  const list = f.properties.timeseries.filter((x) => Date.parse(x.time) > at.getTime() - hour);
  const first = list[0];
  const temp = first?.data.instant.details.air_temperature;
  if (!first || temp === undefined) return null;

  const wet = list.find((x) => Date.parse(x.time) < at.getTime() + 12 * hour && (x.data.next_1_hours?.details?.precipitation_amount ?? 0) >= 0.2);
  const today = todayISO(at);
  const days: Weather["days"] = [];
  for (let i = 0; i < 5; i++) {
    const date = addDays(today, i);
    const items = list.filter((x) => dayOf(x.time) === date);
    const temps = items.map((x) => x.data.instant.details.air_temperature).filter((t): t is number => t !== undefined);
    if (!temps.length) break;
    // Cộng mưa theo từng giờ; những ngày xa chỉ có số liệu 6 giờ thì dùng số đó
    const rain = items.reduce((s, x) => s + ((x.data.next_1_hours ?? x.data.next_6_hours)?.details?.precipitation_amount ?? 0), 0);
    // Lấy kiểu trời của buổi trưa chiều, là lúc đi hiện trường
    const noon = items
      .filter((x) => x.data.next_6_hours?.summary?.symbol_code)
      .sort((a, b) => Math.abs(hourOf(a.time) - 12) - Math.abs(hourOf(b.time) - 12))[0];
    days.push({ date, min: Math.min(...temps), max: Math.max(...temps), rain, ...describe((noon ?? items[0]).data.next_6_hours?.summary?.symbol_code) });
  }
  return {
    now: { temp, ...describe(first.data.next_1_hours?.summary?.symbol_code ?? first.data.next_6_hours?.summary?.symbol_code) },
    rainAt: wet ? (wet === first ? "" : nowHM(new Date(wet.time))) : undefined,
    days,
  };
}

function hourOf(ts: string): number {
  return Number(nowHM(new Date(ts)).slice(0, 2));
}
