# Koh Revelation

Trò chơi khám phá không gian 3D góc nhìn thứ nhất **thuần Việt 100%**, gồm 4 chặng hành trình cùng hệ thống **máy chủ lưu tiến độ theo tài khoản đăng nhập**, triển khai chuẩn quy trình **Antigravity → GitHub (`tranhiepcapital/KOHRevelation`) → Cloudflare Pages + D1**.

## Kiến trúc hệ thống
- **Giao diện & dựng hình 3D tĩnh:** `index.html`, `tro-choi.js`, `tai-khoan.js`, cùng 64 tệp tài nguyên trong thư mục `tai-nguyen/`.
- **Máy chủ lưu tiến độ (Cloudflare Pages Functions):**
  - `functions/_lib/bao-mat.js`: Băm mật khẩu **PBKDF2-SHA256** (100.000 vòng + muối ngẫu nhiên), phiên đăng nhập cookie `HttpOnly` hạn 30 ngày, tự động khởi tạo bảng cơ sở dữ liệu.
  - `functions/api/dang-ky.js` (`POST /api/dang-ky`): Lập tài khoản mới.
  - `functions/api/dang-nhap.js` (`POST /api/dang-nhap`): Đăng nhập và trả về tiến độ đã lưu.
  - `functions/api/dang-xuat.js` (`POST /api/dang-xuat`): Đăng xuất và huỷ phiên.
  - `functions/api/phien.js` (`GET /api/phien`): Kiểm tra phiên hiện tại khi tải trang.
  - `functions/api/tien-do.js` (`GET / POST / DELETE /api/tien-do`): Tải, tự động đồng bộ và đặt lại tiến độ chơi (chặng hành trình `0–3`, toạ độ `x/y/z`, góc nhìn, tầng thực tại, danh sách ký ức đã chạm, thời lượng chơi và cấu hình âm thanh/hình ảnh).
  - `functions/api/suc-khoe.js` (`GET /api/suc-khoe`): Kiểm tra kết nối máy chủ và cơ sở dữ liệu.
- **Cơ sở dữ liệu:** `schema.sql` (Cloudflare D1 / SQLite) gồm 3 bảng `users`, `sessions`, `saves`.
- **Máy chủ chạy thử cục bộ:** `server.mjs` (Node.js 22+, không cần cài gói ngoài, dùng trực tiếp các tệp trong `functions/api/` và SQLite tích hợp).

## Quy trình xuất bản lên Cloudflare Pages + D1
1. Vào **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Chọn kho GitHub **`tranhiepcapital/KOHRevelation`**, nhánh **`main`**.
3. Cấu hình dựng trang:
   - **Framework preset:** `None`
   - **Build command:** *(để trống)*
   - **Build output directory:** `.` (thư mục gốc)
4. Bấm **Save and Deploy** — Cloudflare Pages sẽ tự động xuất bản cả ứng dụng 3D lẫn toàn bộ máy chủ API trong `functions/api/`.
5. Gắn cơ sở dữ liệu lưu tài khoản (chỉ làm 1 lần):
   - Vào **Storage & Databases → D1 SQL Database → Create** → đặt tên `koh-revelation-db`.
   - Quay lại dự án Pages **koh-revelation → Settings → Bindings → Add → D1 database**:
     - **Variable name:** `DB`
     - **D1 database:** `koh-revelation-db`
   - Bấm **Save** và kích hoạt **Retry deployment** (hoặc đẩy 1 commit mới). Các bảng `users`, `sessions`, `saves` sẽ tự động được tạo ngay lần truy cập đầu tiên.

## Chạy thử cục bộ kèm máy chủ lưu tiến độ
```bash
node server.mjs
```
Mở trình duyệt tại `http://127.0.0.1:8788`. Dữ liệu tài khoản cục bộ được lưu trong `.du-lieu-cuc-bo/koh-revelation.sqlite`.

## Tương thích 3 thiết bị
- **Điện thoại (iPhone 15 Pro Max):** Vùng an toàn tai thỏ, bố cục dọc không tràn ngang, phím điều hướng cảm ứng và chạm bong bóng ký ức.
- **Máy tính bảng (iPad Gen 10):** Giao diện cảm ứng tự động nhận diện, kéo màn hình xoay góc nhìn mượt mà.
- **Máy tính (MacBook Air M4):** `W A S D` di chuyển · Chuột quan sát · `E` chạm ký ức · `Esc` mở cài đặt · `F` toàn màn hình · `M` tắt/bật tiếng · `Q` đổi chất lượng.

## Lưu ý độ chính xác
Koh Revelation là trải nghiệm khám phá không gian 3D nghệ thuật giả tưởng phục vụ nghiên cứu nội bộ câu lạc bộ; các hình thái thiên văn và vật lý ánh sáng được đơn giản hoá cho trình duyệt.
