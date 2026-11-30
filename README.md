# Friendify frontend

Ứng dụng React 18 + Vite + Material UI kết nối backend Friendify qua API Gateway. Các màn hình đang dùng API thật; những file `mock*.js` còn lại là dữ liệu mẫu cũ, không phải chế độ chạy mặc định.

## Chạy local

Yêu cầu Node.js >= 22.12 và backend Friendify đang chạy (gateway port 8080).

```bash
cd web-app
npm ci
cp .env.example .env
npm run dev
```

Mở http://localhost:5173. Đăng ký tài khoản và xác minh email hoặc dùng tài khoản của môi trường test.

`VITE_API_BASE_URL` là **toàn bộ API prefix**, mặc định `/api/v1`. Dev server và preview đều proxy `/api` đến `http://localhost:8080`. Khi triển khai, có thể dùng URL đầy đủ như `https://api.example.com/api/v1`, hoặc reverse proxy cùng origin. `VITE_WS_URL` tùy chọn trỏ tới endpoint SockJS; mặc định là `<API_BASE_URL>/chat/ws`.

```bash
npm run build
npm run preview
```

Preview: http://localhost:4173. File build nằm trong `dist/`. Vite preview phục vụ kiểm tra local, không phải cấu hình hosting production.

## Kiểm thử

```bash
npm test                 # Hồi quy HTTP, API payload, session, upload response và WebSocket
npm run build            # Build production
npm run test:contract    # Đối chiếu endpoint với OpenAPI của 9 service đang chạy
npx playwright install chromium
npm run test:e2e         # Chromium + backend thật
```

Trước E2E, chạy bộ API test ở repo BE để tạo tài khoản test: `python3 -m unittest discover -s tests -p '*test.py' -v`. E2E đọc file `../friendify/.run/test-users.json` tính từ repo frontend. Có thể đặt `FRIENDIFY_TEST_USERS` thành đường dẫn tuyệt đối nếu hai repo không nằm cạnh nhau.

Kiểm tra bản build với backend thật:

```bash
PLAYWRIGHT_PREVIEW=1 PLAYWRIGHT_BASE_URL=http://localhost:4173 \
  npm run test:e2e -- --grep 'real login|profile settings|protected routes'
```

## Luồng chính

- Đăng ký, OTP, đăng nhập, đăng xuất, đổi/quên mật khẩu, Google OAuth callback.
- Profile, avatar/background, tìm kiếm; admin quản lý tài khoản và vai trò.
- Bài viết, quyền PUBLIC/PRIVATE, sửa/xóa, lưu/chia sẻ, like/comment/reply.
- Kết bạn, hủy/chấp nhận/từ chối lời mời, follow/block.
- Nhóm, thành viên, phân quyền, duyệt yêu cầu và bài viết nhóm.
- Chat REST và STOMP/SockJS qua gateway; thông báo.

Backend hiện hỗ trợ quyền bài viết PUBLIC và PRIVATE. Tự xóa tài khoản và các nhóm cài đặt privacy/notification độc lập chưa có API backend; service adapter báo rõ khi gọi chức năng chưa được hỗ trợ. Cloudinary, Brevo và đăng nhập Google thật cần cấu hình thông tin dịch vụ bên BE.

Xem `docs/TEST_REPORT.md` để biết phạm vi và giới hạn của lần kiểm thử.
