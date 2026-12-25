# VinClub mobile UI

`npm install`, rồi `npm run dev` để phát triển hoặc `npm run build` để tạo `dist/index.html` (một file, mở trực tiếp được).

- Nội dung (tên, số dư, ảnh banner, chức năng, tin tức): `src/data/content.js`
- Tài khoản và hạng: `member` trong `src/data/content.js`; màu và ảnh thẻ từng hạng: `src/data/tiers.js`
- Trang Cá nhân: `src/components/ProfilePage.tsx`; các trang con: `src/components/profile/`
- Dữ liệu mẫu của trang con: `src/data/account.ts`; trạng thái dùng chung: `src/hooks/useAccount.ts`
- Màu và font: `@theme` trong `src/index.css`
- Điều hướng: `handleAction` trong `src/App.jsx`
- Chat thật: truyền `onSend(text) => Promise<string>` cho `ChatSheet`

Khi chỉnh sửa: giữ nguyên bố cục, cấu trúc DOM và logic hiện có, chỉ thay đổi phần được yêu cầu.
