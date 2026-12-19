# TTKT Hub — Dashboard Quản Lý Team Truyền Thông & Kỹ Thuật

Web app điều hành công việc đa chương trình cho team **Truyền thông – Kỹ thuật (TTKT)**, hỗ trợ tùy biến tên/mã/màu thương hiệu, phân quyền **RBAC 4 cấp**, nhập/xuất **CSV & Google Sheets**, và sẵn sàng hosting miễn phí (**Vercel Free + Supabase Free Tier**).

## Tính năng chính (11 module)
- **Tổng quan:** Đếm ngược D-day, KPI, Deadline Radar, tải công việc & hàng đợi duyệt bài.
- **Nhân sự & Follow chéo:** Danh bạ (thẻ/bảng), kỹ năng & phân công phối hợp các ban.
- **Quy chế & Brand Guidelines:** 5 tab chuẩn TTKT (Quy tắc làm việc, Trình bày, Content, Design kèm bảng màu live, Video) tự nội suy biến `{{CODE}}`, `{{EVENT_NAME}}`, `{{HASHTAG}}`.
- **Task Tracking:** Bảng + Kanban Board, inline Status/Feedback & tự tính Time to Deadline.
- **Content Tracking:** Master Table luồng song song **TT (−7d) / KT (−5d)**, Lịch tháng & Cổng duyệt.
- **Seeding & KPI:** Theo dõi Follow Fanpage/TikTok theo đợt & chỉ số Like/Cmt/Share từng bài.
- **Lịch bận & Heatmap giờ họp:** Tick lịch bận cá nhân & gợi ý Top khung giờ rảnh nhất.
- **Onsite Ops & Live Update:** Phân bổ vị trí/thiết bị, Run-of-Show checklist & lịch Live Update.
- **Thực chi & Hoàn ứng:** Tự tính thành tiền, xác nhận giải ngân & tổng hợp theo người chi.
- **Biên bản họp & Asset Hub:** Action Items chuyển thẳng thành Task & mục lục Drive chuẩn.
- **Cài đặt, RBAC & Cloud Sync:** Phân quyền 4 cấp (`Leader`, `Vice-Leader`, `Member`, `Viewer`), bật/tắt module, nhân bản mùa mới, sao lưu JSON & cấu hình Supabase.

## Chạy local
```powershell
npm.cmd install
npm.cmd run dev
```
Mở `http://localhost:5173` (mặc định dùng Local Workspace, không cần cài database vẫn trải nghiệm đầy đủ).

## Đưa lên Website miễn phí (Vercel + Supabase)
Xem hướng dẫn từng bước tại [`DEPLOY_GUIDE.md`](./DEPLOY_GUIDE.md) và file SQL [`supabase/schema.sql`](./supabase/schema.sql).
