"use client";

import useSWR from "swr";
import { useLocalState } from "../hooks";
import { cx } from "../ui";
import { PLACES, readForecast, type MetForecast, type Sky } from "@/lib/weather";
import { fmtDateShort, weekdayVN } from "@/lib/time";
import { fmtNum } from "@/lib/calc";

async function getForecast(url: string): Promise<MetForecast> {
  const res = await fetch(url, { credentials: "omit" });
  if (!res.ok) throw new Error("Không lấy được dự báo");
  return res.json();
}

const deg = (n: number) => `${Math.round(n)}°`;

/** Dự báo thời tiết trên trang Tổng quan, tiện xếp lịch đi hiện trường */
export default function WeatherStrip() {
  const [saved, setPlace] = useLocalState<string>("vps-noi-xem-thoi-tiet", "hcm");
  const place = PLACES[saved] ? saved : "hcm";
  const { lat, lon } = PLACES[place];
  const { data, error, isLoading, mutate } = useSWR(
    `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat}&lon=${lon}`,
    getForecast,
    { refreshInterval: 30 * 60_000, dedupingInterval: 10 * 60_000, revalidateOnFocus: false },
  );
  const w = data ? readForecast(data) : null;

  return (
    <section aria-label="Dự báo thời tiết" className="w-full rounded-2xl bg-white/75 px-4 py-3.5 sm:px-5">
      <div className="flex flex-col gap-x-6 gap-y-3.5 lg:flex-row lg:items-center">
        <div className="flex min-w-0 items-center gap-3 lg:w-72 lg:shrink-0">
          {w ? <SkyIcon sky={w.now.sky} size={46} /> : <span className="size-[46px]" />}
          <div className="min-w-0 flex-1">
            <p className="flex items-baseline gap-2 text-deep-2">
              {w ? (
                <>
                  <strong className="text-[26px] leading-none font-bold">{deg(w.now.temp)}</strong>
                  <span className="text-[15px] font-medium">{w.now.text}</span>
                </>
              ) : (
                <span className="text-[15px] font-medium" role="status">
                  {isLoading ? "Đang lấy dự báo…" : "Chưa có dự báo"}
                </span>
              )}
            </p>
            <select
              value={place}
              onChange={(e) => setPlace(e.target.value)}
              aria-label="Nơi xem thời tiết"
              className="-ml-1 h-8 max-w-full cursor-pointer rounded-md bg-transparent px-1 text-sm text-ink-2 hover:bg-water"
            >
              {Object.entries(PLACES).map(([id, p]) => (
                <option key={id} value={id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {w && (
          <ol className="grid min-w-0 flex-1 grid-cols-5 divide-x divide-line">
            {w.days.map((d, i) => (
              <li key={d.date} className="flex flex-col items-center gap-1 px-1 text-center lg:flex-row lg:justify-center lg:gap-2.5 lg:text-left">
                <SkyIcon sky={d.sky} size={30} />
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium whitespace-nowrap" title={fmtDateShort(d.date)}>
                    {i === 0 ? "Hôm nay" : weekdayVN(d.date).replace("Thứ ", "T.").replace("Chủ nhật", "CN")}
                  </span>
                  <span className="block text-sm whitespace-nowrap">
                    <strong className="font-semibold">{deg(d.max)}</strong> <span className="text-muted">{deg(d.min)}</span>
                  </span>
                  <span className={cx("block text-xs whitespace-nowrap", d.rain >= 0.5 ? "font-medium text-pgd" : "text-muted")}>
                    {d.rain >= 0.5 ? `${fmtNum(d.rain, d.rain < 10 ? 1 : 0)} mm` : "Ít mưa"}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        )}
        {error && !w && (
          <p className="text-sm text-ink-2">
            Không kết nối được nguồn dự báo.{" "}
            <button onClick={() => void mutate()} className="font-medium text-deep underline">
              Thử lại
            </button>
          </p>
        )}
      </div>
      {w && (
        <p className="mt-2.5 flex flex-wrap justify-between gap-x-6 gap-y-1 border-t border-line pt-2.5 text-[13px] text-ink-2">
          <span>
            {w.rainAt === undefined
              ? "Không có mưa đáng kể trong 12 giờ tới."
              : w.rainAt === ""
                ? "Đang hoặc sắp mưa trong giờ này."
                : `Có thể mưa từ khoảng ${w.rainAt}.`}
          </span>
          <span className="text-muted">
            Nguồn:{" "}
            <a href="https://www.met.no/en" target="_blank" rel="noreferrer" className="underline">
              MET Norway
            </a>
            ,{" "}
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="underline">
              CC BY 4.0
            </a>
          </span>
        </p>
      )}
    </section>
  );
}

function SkyIcon({ sky, size }: { sky: Sky; size: number }) {
  const sun = "#e09a1a";
  const cloud = "#7d9a94";
  const water = "#1f6f8b";
  const cloudPath = "M9 25h13a5 5 0 0 0 .6-9.960A7 7 0 0 0 9.300 14.200 5.500 5.500 0 0 0 9 25z";
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      {sky === "sun" && (
        <g stroke={sun}>
          <circle cx="16" cy="16" r="6" fill="#fbdf9a" />
          <path d="M16 4v2.500M16 25.500V28M4 16h2.500M25.500 16H28M7.500 7.500l1.800 1.800M22.700 22.700l1.800 1.800M7.500 24.500l1.800-1.800M22.700 9.300l1.800-1.800" />
        </g>
      )}
      {sky === "partly" && (
        <>
          <g stroke={sun}>
            <circle cx="21" cy="10.500" r="4.500" fill="#fbdf9a" />
            <path d="M21 2.500v1.200M28.800 10.500h-1.200M26.500 5l-.9.900M15.500 5l.9.900" />
          </g>
          <path d={cloudPath} stroke={cloud} fill="#fff" transform="translate(-1.500 1.500)" />
        </>
      )}
      {sky === "cloud" && <path d={cloudPath} stroke={cloud} fill="#e6eeeb" transform="translate(.5 -1)" />}
      {sky === "fog" && <path d="M6 11h20M4 16h20M8 21h20" stroke={cloud} />}
      {(sky === "rain" || sky === "storm") && (
        <>
          <path d={cloudPath} stroke={cloud} fill="#e6eeeb" transform="translate(.5 -5)" />
          {sky === "rain" ? (
            <path d="M11 24.500l-1.300 3M16.500 24.500l-1.300 3M22 24.500l-1.300 3" stroke={water} />
          ) : (
            <path d="M17 21.500l-3.500 4h4l-3 4.500" stroke={sun} />
          )}
        </>
      )}
    </svg>
  );
}
