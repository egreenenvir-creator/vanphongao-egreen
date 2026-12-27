# Văn phòng số Egreen

Nơi làm việc chung của Ban giám đốc Công ty Egreen:

| Người | Chức vụ | Tên đăng nhập |
| --- | --- | --- |
| Lê Thị Hồng Sương | Giám đốc | `giamdoc` |
| Nguyễn Tuấn Anh | Phó Giám đốc | `phogiamdoc` |

Trên trang đăng nhập chỉ cần bấm vào tên mình rồi nhập mật khẩu.

## Chức năng

- **Tổng quan**: lời chào và tóm tắt trong ngày, dải "nhịp ngày" hiển thị lịch theo giờ, danh sách việc cần xử lý (hồ sơ chờ duyệt, hồ sơ bị yêu cầu bổ sung, việc quá hạn), lịch và hạn chót 14 ngày tới, hoạt động gần đây.
- **Báo giá, hợp đồng** (trong Khách hàng & hợp đồng): một báo giá có nhiều hạng mục, khách chốt hoặc bỏ từng hạng mục; ký hợp đồng xong, mỗi hạng mục đã chốt mở thành một dự án theo quy trình của nó. Các bước nằm trong `src/lib/deals.ts`.
- **Dự án & hồ sơ**: mỗi công trình/hồ sơ là một dự án có mã `DA-năm-số`, chia giai đoạn, % tiến độ tự tính từ công việc, bước tiếp theo, các đợt thanh toán và link thư mục Drive. Tạo nhanh từ mẫu quy trình: mỗi bước có số ngày, kết quả cần có và việc nhỏ, hạn chia theo số ngày của mẫu (sửa mẫu trong `src/lib/projects.ts`).
- **Theo dõi tiến độ**: chia việc thành việc nhỏ (tiến độ tự tính), biểu đồ Gantt trong từng dự án, nhãn Chậm/Đúng/Sớm lịch và thẻ "Dự án cần chú ý nhất" trên Tổng quan (cách chấm điểm ở `src/lib/projects.ts`).
- **Chi phí dự án**: ghi khoản chi kèm link chứng từ, so với dự toán và giá trị hợp đồng.
- **Báo cáo**: tiến độ dự án, việc đúng hạn và trễ hạn, thu chi theo kỳ; in PDF hoặc xuất Excel (`src/lib/reports.ts`).
- **Báo cáo tài chính** (trong mục Báo cáo): số chính của kỳ, xu hướng thu chi 12 tháng, bảng so sánh với kỳ trước hoặc cùng kỳ năm trước, 8 chỉ số kinh doanh và thu chi từng dự án; in gọn một trang A4 ngang. Kỳ chưa hết thì so với cùng số ngày của kỳ trước. Công thức ở `src/lib/finance.ts`. Chưa gồm chi phí chung của công ty.
- **Công cụ tính toán**: bể xử lý nước thải, hoá chất, bơm và máy thổi khí (công thức ở `src/lib/calc.ts`), bảng tính có công thức; lưu theo dự án, in hoặc lưu PDF có logo.
- **Thời tiết** trên Tổng quan: dữ liệu mở của MET Norway (CC BY 4.0), trình duyệt gọi thẳng, cần giữ dòng ghi nguồn.
- **Giao việc**: giao việc cho nhau hoặc tự tạo việc; hạn chót, mức ưu tiên, lĩnh vực (hồ sơ pháp lý môi trường, quan trắc, báo giá & hợp đồng, thiết kế & thi công…); bảng kéo thả 4 cột (Cần làm, Đang làm, Chờ nghiệm thu, Hoàn thành) hoặc dạng danh sách; tiến độ %, trao đổi trong từng việc.
- **Trình duyệt**: trình báo giá, hợp đồng, đề nghị thanh toán, đề xuất mua sắm, công văn kèm số tiền và đường dẫn tài liệu (Google Drive/OneDrive). Người duyệt chọn Duyệt, Yêu cầu bổ sung hoặc Từ chối; người trình sửa và trình lại. Mỗi hồ sơ có mã `TK-năm-số` và lịch sử xử lý.
- **Lịch & nhắc hạn**: lịch tháng gồm họp, gặp khách hàng, khảo sát hiện trường, hạn nộp hồ sơ, nghiệm thu; tự hiện hạn công việc và hạn duyệt hồ sơ; danh sách nhắc hạn 14 ngày.
- **Trao đổi**: nhắn tin giữa hai người (tự cập nhật vài giây một lần) và bảng tin có ghim.
- **Trợ lý AI**: mỗi người một trợ lý riêng, đọc được công việc, trình duyệt, lịch và bảng tin (không đọc tin nhắn riêng) để tóm tắt ngày, nhắc hạn, soạn công văn, email, báo cáo tuần, góp ý hồ sơ trình duyệt. Trang trò chuyện có danh sách cuộc trò chuyện, tìm, đổi tên, xoá, sửa câu hỏi và trả lời lại. Nút "Hỏi trợ lý AI" trong hồ sơ trình duyệt chuyển sẵn câu hỏi sang.
- **Thông báo**: chuông báo hoạt động mới của người kia, số đếm trên menu.
- **Cài đặt**: đổi mật khẩu, xem trạng thái lưu trữ và AI, tải file sao lưu toàn bộ dữ liệu.

Giao diện tiếng Việt, dùng được trên máy tính và điện thoại.

## Chạy trên máy tính (Windows, macOS, Linux)

Cần Node.js 20 trở lên (tải tại nodejs.org).

```bash
git clone https://github.com/egreenenvir-creator/vanphongao-egreen.git
cd vanphongao-egreen
npm install
npm run dev
```

Mở http://localhost:3000. Dữ liệu lưu ở `.data/vanphongao.json`.

**Dùng thật trong mạng nội bộ công ty** (máy tính và điện thoại cùng wifi):

1. Sao chép `.env.example` thành `.env.local`, điền `SESSION_SECRET`, đặt `ALLOW_HTTP=1`.
2. Chạy:
   ```bash
   npm run build
   npm start -- -H 0.0.0.0
   ```
3. Trên điện thoại mở `http://<địa chỉ IP của máy>:3000` (xem IP bằng lệnh `ipconfig` trên Windows).

Máy phải bật thì mới truy cập được. Muốn vào từ bất cứ đâu, đưa lên Vercel như dưới đây.

## Đưa lên mạng bằng Vercel (truy cập mọi nơi)

1. Vào vercel.com, **Add New > Project**, chọn kho `egreenenvir-creator/vanphongao-egreen`, bấm **Deploy**.
2. Trong dự án vừa tạo: **Storage > Create Database > Upstash (Redis)**, chọn gói miễn phí và **Connect** vào dự án. Vercel tự thêm `KV_REST_API_URL`, `KV_REST_API_TOKEN`.
   Chưa gắn Redis thì app vẫn chạy nhưng dữ liệu chỉ lưu tạm và sẽ mất; app hiện cảnh báo đỏ.
3. **Settings > Environment Variables**: thêm `SESSION_SECRET`, `INITIAL_PASSWORD_GIAMDOC`, `INITIAL_PASSWORD_PHOGIAMDOC` (xem `.env.example`).
4. Bật trợ lý AI (mục dưới), rồi **Deployments > Redeploy**.

## Bật trợ lý AI

Trang Trợ lý AI chạy theo một trong hai kiểu, tuỳ có khoá hay không:

- **Chưa có khoá (không tốn phí)**: người dùng soạn câu hỏi, chọn dữ liệu gửi kèm, xem trước, rồi bấm **Chép và mở Claude** để sang trang Trợ lý Egreen trên claude.ai và dán một lần; Claude trả lời ngay ở đó, tính vào lượt dùng của tài khoản đang mở. claude.ai không cho nhúng vào khung nên trên máy tính trang mở thành cửa sổ nhỏ cạnh app (nút "Trợ lý AI" ở thanh đầu mọi trang), trên điện thoại là thẻ mới. Địa chỉ trang nằm ở `claudeWindow.ts`; trang để riêng tư, muốn người khác dùng thì chủ trang phải chia sẻ. Nút **Dùng claude.ai thường** mở khung chat Claude bình thường. Có chỗ dán câu trả lời về để lưu. App không gửi gì đi tự động và không dùng thông tin đăng nhập claude.ai.
- **Có khoá Claude API**: đặt `ANTHROPIC_API_KEY`, câu trả lời hiện dần ngay trong trang. API tính phí theo lượng dùng, tách khỏi gói Claude trên claude.ai. App gọi thẳng `api.anthropic.com` qua `@anthropic-ai/sdk`, không qua Vercel AI Gateway.

Để Claude tự đọc dữ liệu, không phải chép dán: mở **Cài đặt**, phần **Kết nối với Claude**, thêm địa chỉ `https://<địa chỉ app>/mcp` làm custom connector trên claude.ai với tên đúng là `Egreen`. Gói miễn phí được thêm một connector. Cổng này chỉ có hai công cụ đọc (`doc_van_phong`, `tra_cuu`), không xem tin nhắn riêng, và chỉ nhận kết nối từ claude.ai sau khi người dùng đăng nhập app rồi bấm **Cho phép đọc**. Ngắt kết nối ở Cài đặt, hoặc đổi mật khẩu, là khoá hết hiệu lực ngay. Mã nằm ở `src/app/mcp`, `src/lib/connect.ts`, `src/lib/lookup.ts`. Bản xem thử bị Vercel khoá đăng nhập nên Claude chỉ nối được với bản chính.

Mã trang Trợ lý Egreen nằm ở thư mục `trang-claude/` (không thuộc bản build của app, sửa xong phải đăng lại trên claude.ai).

Mô hình mặc định là Claude Sonnet 5.5, đổi bằng `AI_MODEL`. Nếu bộ lọc an toàn từ chối nhầm, API tự chuyển câu hỏi sang mô hình khác của Claude.

Thử giao diện trả lời hiện dần mà không tốn phí: đặt `AI_PROVIDER=mock`.

Mỗi người có danh sách trò chuyện riêng, người kia không xem được.

## Mật khẩu & bảo mật

- Mật khẩu ban đầu lấy từ `INITIAL_PASSWORD_GIAMDOC` / `INITIAL_PASSWORD_PHOGIAMDOC`; bỏ trống thì là `Egreen@2026`. App nhắc đổi mật khẩu cho tới khi đổi.
- Mật khẩu lưu dạng băm (scrypt); đổi mật khẩu làm các thiết bị khác phải đăng nhập lại.
- Đăng nhập sai 8 lần liên tiếp thì khoá 15 phút.
- Người duyệt mới duyệt được hồ sơ; người tạo việc mới xoá được việc; người trình mới rút được hồ sơ.

## Sao lưu

Vào **Cài đặt > Tải dữ liệu sao lưu** để tải file JSON gồm công việc, hồ sơ trình duyệt, lịch, tin nhắn và bảng tin. Khi chạy trên máy, có thể sao lưu thẳng file `.data/vanphongao.json`.

## Cấu trúc mã

```
src/
  app/
    (office)/          các trang sau đăng nhập: Tổng quan, du-an, cong-viec, trinh-ky, lich, trao-doi, tro-ly-ai, cai-dat
    login/             trang đăng nhập
    api/               API: auth, projects, tasks, approvals, events, messages, posts, summary, ai, account, export
  components/
    AppShell.tsx       khung app: menu, chuông thông báo, điều hướng điện thoại
    views/             giao diện từng phân hệ
    ui.tsx, icons.tsx  thành phần dùng chung
  lib/
    types.ts           kiểu dữ liệu, danh sách 2 lãnh đạo
    store.ts           lưu trữ: file JSON trên máy hoặc Upstash Redis
    auth.ts            mật khẩu, phiên đăng nhập
    ai.ts              ngữ cảnh văn phòng và gọi Claude
```

Công nghệ: Next.js 16, React 19, Tailwind CSS 4, SWR. Không cần cơ sở dữ liệu riêng.

Muốn thêm người dùng: thêm vào `PEOPLE` trong `src/lib/types.ts` (hiện thiết kế cho 2 người, nhiều chỗ dùng "người kia").

## Bản demo

Nhánh `demo` chạy ở chế độ demo: vào xem không cần mật khẩu, dữ liệu là ví dụ và tự làm mới mỗi ngày, trợ lý hỏi qua claude.ai, có phần mô phỏng bot Telegram. Dữ liệu demo nằm ở các khoá có tiền tố `demo:` nên không lẫn với dữ liệu thật. Bản chính (production) không bao giờ bật chế độ này.

Chạy trên máy: `DEMO=1 npm run dev`.
