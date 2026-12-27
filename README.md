# VinClub — Ứng dụng Hội viên & Cổng Quản trị

Ứng dụng mobile-first VinClub (React + TypeScript + Tailwind CSS + Vite + Node.js + Firebase Firestore) hỗ trợ quản lý hạng thẻ, ví số dư VNĐ, gói dự án Vinhomes/VinFast/Vinpearl/Quỹ VinGroup, CSKH 24/7 và thông báo đẩy nền (PWA Web Push).

## Cài đặt & Chạy ứng dụng

```bash
npm install
npm run dev        # Phát triển trên cổng 3000 (React + API Web Push)
npm run typecheck  # Kiểm tra kiểu TypeScript
npm run build      # Đóng gói production vào thư mục dist/
npm start          # Chạy máy chủ production (server.mjs)
```

## Biến môi trường

Sao chép `.env.example` thành `.env` và cấu hình các biến cần thiết khi triển khai production:

- **Firebase & Maps (`VITE_*`)**: cấu hình kết nối Firebase Auth, Firestore và Google Maps.
- **Web Push nền (server-side)**: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` để giữ cố định khóa đẩy thông báo ra màn hình khóa điện thoại sau mỗi lần khởi động lại máy chủ.

## Kiểm tra tự động trên GitHub

Workflow `.github/workflows/build-check.yml` tự động chạy trên nhánh `main` để kiểm tra `typecheck`, cú pháp `server.mjs`, kiểm duyệt `firestore.rules` và bản build production kèm tệp PWA (`sw.js`, `manifest.webmanifest`).
