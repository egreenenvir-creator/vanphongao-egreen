import { todayISO, fmtDate } from "./time";
import type { Person } from "./types";

/* Trợ lý trên bản demo không gọi mô hình AI. Câu trả lời ghép từ dữ liệu mẫu theo vài chủ đề hay hỏi. */

/** Lấy các dòng của một mục trong ngữ cảnh văn phòng, bỏ bớt chi tiết phía sau */
function section(context: string, title: string, max = 5): string[] {
  const from = context.indexOf(`## ${title}`);
  if (from < 0) return [];
  const body = context.slice(from).split("\n").slice(1);
  const end = body.findIndex((l) => l.startsWith("## "));
  return (end < 0 ? body : body.slice(0, end)).filter((l) => l.startsWith("- ")).slice(0, max);
}

const short = (l: string) => {
  const [head, ...rest] = l.replace(/\[[^\]]*\]\s*/, "").split(" | ");
  const key = rest.find((x) => /^(hạn|hết hạn|cần duyệt trước|còn phải thu|gửi ngày):/.test(x));
  return key ? `${head} (${key})` : head;
};

const NOTE = "\n\n_Đây là câu trả lời mẫu của bản demo. Trên bản chính, trợ lý dùng AI thật._";

export function demoReply(user: Person, question: string, context: string): string {
  const q = question.toLowerCase();
  const hi = `Dạ ${user.salutation},`;
  const list = (rows: string[], none: string) => (rows.length ? rows.map(short).join("\n") : `- ${none}`);

  if (/email|thư nhắc/.test(q)) {
    return `${hi} em soạn sẵn email như sau:\n\n**Tiêu đề:** Đề nghị thanh toán đợt … theo hợp đồng số …\n\nKính gửi Quý Công ty …,\n\nCông ty Egreen chân thành cảm ơn Quý Công ty đã hợp tác. Theo hợp đồng số …, đợt thanh toán … với số tiền … đồng đã đến hạn ngày ….\n\nKính đề nghị Quý Công ty sắp xếp thanh toán giúp chúng tôi trước ngày …. Nếu đã chuyển khoản, xin vui lòng bỏ qua thư này.\n\nTrân trọng,\n${user.name}\n${user.title} Công ty Egreen${NOTE}`;
  }
  if (/công văn|quyết định|tờ trình/.test(q)) {
    return `${hi} em soạn sẵn khung văn bản, các chỗ … để điền:\n\n**CÔNG TY EGREEN**\nSố: …/CV-EG\n\n**Kính gửi:** …\n\nCăn cứ …;\n\nCông ty Egreen kính đề nghị Quý cơ quan xem xét … với các lý do sau:\n\n1. …\n2. …\n\nCông ty cam kết hoàn thành trước ngày … và chịu trách nhiệm về nội dung nêu trên.\n\nTrân trọng.\n\n**${user.title.toUpperCase()}**\n${user.name}${NOTE}`;
  }
  if (/khách|công nợ|thu tiền|báo giá/.test(q)) {
    return `${hi} tình hình khách hàng hiện nay:\n\n**Còn phải thu**\n${list(section(context, "Khách hàng").filter((l) => l.includes("còn phải thu")), "Không còn khoản nào")}\n\n**Báo giá đang mở**\n${list(section(context, "Báo giá đang mở"), "Không có")}${NOTE}`;
  }
  if (/giấy phép|hết hạn/.test(q)) {
    return `${hi} các giấy tờ cần gia hạn:\n\n${list(section(context, "Giấy tờ hết hạn"), "Không có giấy tờ nào sắp hết hạn")}${NOTE}`;
  }
  return `${hi} tình hình ngày ${fmtDate(todayISO())}:\n\n**Hồ sơ chờ duyệt**\n${list(section(context, "Hồ sơ trình ký đang mở"), "Không có")}\n\n**Việc cần làm trước**\n${list(section(context, "Công việc chưa xong"), "Không còn việc nào")}\n\n**Giấy tờ sắp hết hạn**\n${list(section(context, "Giấy tờ hết hạn", 3), "Không có")}\n\nEm gợi ý xử lý hồ sơ chờ duyệt trước, rồi đến các việc quá hạn.${NOTE}`;
}
