"use client";

import { useState } from "react";
import { useMe } from "../AppShell";
import { LogoMark } from "../Logo";
import { Chip, cx } from "../ui";

/* Mô phỏng bot Telegram trên bản demo: không gửi tin thật, chỉ để xem trước cách bot báo việc. */

const KINDS = [
  { id: "duyet", label: "Hồ sơ chờ duyệt", hint: "Gửi ngay khi có người trình" },
  { id: "viec", label: "Việc mới được giao", hint: "Gửi ngay khi giao việc" },
  { id: "han", label: "Việc sắp đến hạn", hint: "Nhắc trước 1 ngày, lúc 8:00" },
  { id: "sang", label: "Tóm tắt buổi sáng", hint: "7:30 từ thứ Hai đến thứ Sáu" },
] as const;

type Kind = (typeof KINDS)[number]["id"];

function Bubble({ time, children }: { time: string; children: React.ReactNode }) {
  return (
    <div className="max-w-[88%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-sm leading-relaxed">
      {children}
      <span className="mt-0.5 block text-right text-[11px] text-muted">{time}</span>
    </div>
  );
}

const chatBtn =
  "h-10 flex-1 rounded-lg bg-white/75 px-2 text-[13px] font-semibold text-deep-2 transition-colors hover:bg-white";

export default function TelegramDemo() {
  const me = useMe();
  const [on, setOn] = useState<Record<Kind, boolean>>({ duyet: true, viec: true, han: true, sang: true });
  const [answer, setAnswer] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);
  const none = !Object.values(on).some(Boolean);

  return (
    <section className="rounded-2xl border border-line bg-white p-5 lg:col-span-2" aria-labelledby="tg">
      <div className="flex flex-wrap items-center gap-2.5">
        <h2 id="tg" className="text-[17px] font-bold text-deep-2">
          Bot Telegram
        </h2>
        <Chip tone="amber">Mô phỏng, chưa gửi tin thật</Chip>
      </div>
      <p className="mt-1 max-w-prose text-sm text-muted">
        Bot báo việc ngay trên điện thoại, không cần mở app. Tin nhắn chỉ có tên việc và mã hồ sơ, không có số tiền.
      </p>

      <div className="mt-5 grid grid-cols-1 items-start gap-6 md:grid-cols-2">
        <ul className="divide-y divide-line-2">
          {KINDS.map((k) => (
            <li key={k.id}>
              <button
                role="switch"
                aria-checked={on[k.id]}
                onClick={() => setOn({ ...on, [k.id]: !on[k.id] })}
                className="flex w-full items-center gap-4 py-3 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium">{k.label}</span>
                  <span className="text-[13px] text-muted">{k.hint}</span>
                </span>
                <span className={cx("flex h-7 w-12 shrink-0 rounded-full p-1 transition-colors", on[k.id] ? "bg-deep" : "bg-[#a9b5a4]")}>
                  <span className={cx("size-5 rounded-full bg-white transition-transform", on[k.id] && "translate-x-5")} />
                </span>
              </button>
            </li>
          ))}
        </ul>

        <div className="mx-auto w-full max-w-[380px] overflow-hidden rounded-[26px] border border-stem bg-[#cfe6c6]">
          <div className="flex items-center gap-3 bg-white px-4 py-3">
            <LogoMark size={36} />
            <span className="leading-tight">
              <span className="block text-sm font-semibold">Egreen Văn phòng số</span>
              <span className="text-xs text-muted">bot</span>
            </span>
          </div>
          <div className="scroll-thin flex h-[440px] flex-col gap-2.5 overflow-y-auto p-3">
            {none && <p className="m-auto text-center text-sm text-ink-2">Đã tắt mọi thông báo.</p>}
            {on.sang && (
              <Bubble time="7:30">
                <strong>Chào {me.user.salutation}, hôm nay có:</strong>
                <br />2 lịch: họp giao ban 8:30, khảo sát 14:00
                <br />1 hồ sơ chờ duyệt
                <br />1 việc quá hạn
              </Bubble>
            )}
            {on.viec && (
              <Bubble time="9:05">
                <strong>Việc mới</strong>
                <br />
                {me.other.title} giao: Gọi lại khách sạn Mẫu D về báo giá. Hạn ngày mai.
              </Bubble>
            )}
            {on.duyet && (
              <div className="max-w-[88%] space-y-1.5">
                <div className="[&>div]:max-w-full">
                  <Bubble time="10:12">
                    <strong>Chờ {me.user.title} duyệt</strong>
                    <br />
                    TK-005: Thanh toán chi phí lấy mẫu
                    <br />
                    Người trình: {me.other.title}
                  </Bubble>
                </div>
                {answer ? (
                  <p role="status" className="rounded-lg bg-white/75 px-3 py-2 text-[13px] font-medium text-deep-2">
                    {answer}
                  </p>
                ) : (
                  <div className="flex gap-1.5">
                    <button className={chatBtn} onClick={() => setAnswer("Đã duyệt TK-005 và báo cho người trình.")}>
                      Duyệt
                    </button>
                    <button className={chatBtn} onClick={() => setAnswer("Đã yêu cầu bổ sung TK-005. Bot sẽ hỏi lý do.")}>
                      Cần bổ sung
                    </button>
                  </div>
                )}
              </div>
            )}
            {on.han && (
              <Bubble time="14:00">
                <strong>Sắp đến hạn</strong>
                <br />
                Nhận kết quả phân tích, hạn ngày mai.
              </Bubble>
            )}
            {asked && (
              <>
                <div className="max-w-[80%] self-end rounded-2xl rounded-br-md bg-deep px-3.5 py-2.5 text-sm text-white">
                  Hồ sơ nhà máy bao bì đến đâu rồi?
                </div>
                <Bubble time="14:06">
                  Dạ {me.user.salutation}, hồ sơ đang ở bước nộp và thẩm định. Việc tiếp theo là nộp hồ sơ cho cơ quan nhà nước.
                </Bubble>
              </>
            )}
          </div>
          <div className="bg-white p-3">
            <button
              onClick={() => setAsked(true)}
              disabled={asked}
              className="h-11 w-full rounded-full border border-line px-4 text-left text-sm text-ink-2 hover:bg-water-2 disabled:text-muted"
            >
              {asked ? "Nhắn tin cho bot…" : "Thử hỏi: Hồ sơ nhà máy bao bì đến đâu rồi?"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
