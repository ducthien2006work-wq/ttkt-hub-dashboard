# Hướng dẫn Đưa TTKT Hub Lên Website Miễn Phí (0đ/tháng)

Bộ giải pháp này sử dụng **Vercel Hobby (Free)** để host website + **Supabase Free Tier** để đăng nhập thành viên và đồng bộ dữ liệu **Realtime** (nhiều người cùng sửa, ai cũng thấy ngay).

---

## Bước 1: Tạo Database & Auth miễn phí trên Supabase (3 phút)
1. Vào [https://supabase.com](https://supabase.com) → đăng nhập bằng GitHub → bấm **New Project**.
2. Đặt tên project (vd: `ttkt-hub`), chọn vùng **Singapore**, đặt mật khẩu database → chờ ~1 phút khởi tạo.
3. Vào mục **SQL Editor** → bấm **New Query** → copy toàn bộ nội dung file `supabase/schema.sql` → dán vào và bấm **Run**.
4. Vào mục **Project Settings → API** (hoặc **Connect**) và copy 2 giá trị:
   - `Project URL` (dạng `https://xxxxx.supabase.co`)
   - `anon public key`
5. *(Khuyến nghị để team đăng ký nhanh)*: Vào **Authentication → Providers → Email** → có thể tạm tắt **Confirm email** nếu muốn thành viên đăng ký xong vào dùng ngay.

## Bước 2: Đưa Website lên Vercel miễn phí (3 phút)
1. Tạo 1 repository mới trên **GitHub** (có thể để **Private**) và push toàn bộ thư mục `ttkt-dashboard` lên.
2. Vào [https://vercel.com](https://vercel.com) → đăng nhập bằng GitHub → bấm **Add New Project** → chọn repo vừa tạo.
3. Ở phần **Environment Variables**, thêm đúng 2 biến:
   - `VITE_SUPABASE_URL` = Project URL ở Bước 1
   - `VITE_SUPABASE_ANON_KEY` = anon public key ở Bước 1
4. Nhấn **Deploy** → chờ ~1 phút là có link web dạng `https://ttkt-hub.vercel.app` để gửi cho cả team!

## Bước 3: Bật Gửi Email Tự Động Miễn Phí (Tùy chọn)
Bạn có **2 cách miễn phí** để gửi email tự động khi giao task, sắp hết hạn, trễ hạn (tự CC email dự phòng), khi member nộp bài hoặc khi Lead/Vice feedback:
- **Cách A — Vercel API + Resend (3.000 mail/tháng free):**
  1. Tạo tài khoản tại [resend.com](https://resend.com) → tạo **API Key**.
  2. Trên Vercel Project Settings → **Environment Variables**, thêm `RESEND_API_KEY` (và tùy chọn `EMAIL_FROM`).
  3. Vào **TTKT Hub → Cài đặt → Thông báo Task & Gửi Email tự động** → chọn **`Vercel API + Resend`** → bật **Tự động gửi Email**.
- **Cách B — Google Apps Script Gmail (Không cần mua tên miền):**
  1. Vào [script.google.com](https://script.google.com) → dán hàm `doPost(e)` dùng `GmailApp.sendEmail(d.to, d.subject, d.text, { cc: d.cc, htmlBody: d.html })`.
  2. Deploy dưới dạng **Web App** (Who has access: *Anyone*) → dán URL vào mục **`Webhook (Google Apps Script Gmail / n8n)`** trong Cài đặt.
- *(Khi chưa bật gửi tự động, mọi thông báo vẫn có sẵn nút **`Mở Mail`** 1-click mở Gmail/Outlook điền sẵn người nhận, CC dự phòng, tiêu đề & nội dung.)*

## Bước 4: Trang Admin Console Riêng (`/admin`) — Chỉ Chủ Sở Hữu Truy Cập
- **Admin Console** đã được tách riêng hoàn toàn tại đường dẫn **`/admin`** với giao diện quản trị độc lập (tất cả chương trình, xóa chương trình, khôi phục mẫu, cấu hình Supabase Cloud, cấu hình Email tự động, phân quyền tài khoản Cloud & nhật ký thông báo).
- **Bảo vệ 2 lớp:**
  1. **Giao diện (`VITE_ADMIN_EMAILS`):** Mặc định chỉ **`ducthien2006.work@gmail.com`**. Thành viên khác (kể cả có vai trò `Leader`) sẽ **không thấy** nút *Admin Console* và nếu gõ thẳng `/admin` sẽ bị chặn bởi màn hình **`403 — Truy cập bị từ chối`**.
  2. **Database (Supabase RLS `is_owner`):** Chạy file `supabase/schema.sql` mới nhất để chỉ tài khoản `is_owner = true` mới có quyền đổi vai trò thành viên và xóa chương trình trực tiếp trong database.

## Bước 5: Phân quyền RBAC & Nhập dữ liệu từ Google Sheets
- **Phân quyền 4 cấp (`Leader`, `Vice-Leader`, `Member`, `Viewer`):**
  - Tài khoản đầu tiên đăng ký trên Supabase sẽ tự động nhận quyền **`Leader`**; các thành viên sau mặc định là **`Member`**.
  - Leader vào **Cài đặt, Phân quyền & Free Hosting → Quản lý tài khoản Cloud** để đổi quyền cho từng người.
  - Ở chế độ Local, bạn có thể đổi nhanh vai trò ở góc dưới thanh menu trái (**`Test vai trò`**) để xem thử quyền của từng cấp.
- **Nhập hàng loạt từ Google Sheets (10 giây):**
  - Mở Google Sheets cũ (Danh sách thành viên, Task Tracking, hoặc Content Calendar) → **Tệp → Tải xuống → Giá trị phân tách bằng dấu phẩy (.csv)** (hoặc copy thẳng vùng ô bảng).
  - Vào đúng trang trên **TTKT Hub** → bấm **`Nhập CSV`** → xem trước bảng ánh xạ (hệ thống tự nhận diện tiêu đề tiếng Việt & tự tính hạn TT `−7 ngày` / KT `−5 ngày`) → bấm **`Xác nhận nhập`**.
  - Mọi trang trên đều có nút **`Xuất CSV`** (chuẩn UTF-8 BOM, mở bằng Excel không lỗi tiếng Việt).

## Bước 4: Sử dụng & Bảo mật
- **Đăng nhập lần đầu**: Khi bảng `ttkt_programs` còn trống, tài khoản đầu tiên đăng nhập sẽ tự động nạp sẵn chương trình mẫu để tham khảo. Sau đó Leader có thể bấm **"+ Tạo chương trình mới"** ở thanh bên trái để khởi tạo chương trình thật (trống hoặc kế thừa quy chế chuẩn).
- **Bảo mật mật khẩu nội bộ**: Không lưu mật khẩu Canva/Email dùng chung lên Asset Hub hoặc Guideline.
- **Sao lưu định kỳ**: Vào mục **Cài đặt & Hosting → Xuất sao lưu JSON** cuối mỗi tháng hoặc sau mỗi mùa sự kiện.

## Chạy thử trên máy tính (Local)
```powershell
cd C:\Users\LENOVO\.gemini\antigravity\scratch\ttkt-dashboard
npm.cmd install
npm.cmd run dev
```
Mở `http://localhost:5173` trên trình duyệt. (Chưa cần Supabase vẫn dùng được đầy đủ chế độ **Local Workspace**.)
