# Hồ Sơ Nhân Vật — Công Toàn Ý (Base Form)

## 1. Thông Tin Thẻ Bài (Soul Card)
- **ID:** `cong_toan_y`
- **Tên hiển thị:** `Công Toàn Ý`
- **Form:** `Base Form`
- **Danh hiệu:** `Kiếm Trong Tâm (Base Form)`
- **Vai trò:** `KIẾM KHÁCH`
- **Câu trích dẫn:** `"Một thanh kiếm, một ý niệm — tích tụ càng lâu, nhát chém càng không thể ngăn cản."`
- **Ảnh thẻ bài:** `public/cards/cong_toan_y.png`

## 2. Ngoại Hình Phụ Kiện & Màu Lõi
- **Màu năng lượng lõi chính:** `#facc15` (Vàng Kim Ánh Kiếm)
- **Màu năng lượng phụ:** `#fef08a` (Trắng Vàng Thuần Khiết)
- **Vũ khí & Phụ kiện (`single_sword`):** Cầm 1 thanh kiếm đơn sắc bén có chuôi nặng, vòng ánh sáng trên trán và dải lụa năng lượng 4 đốt sau lưng.

## 3. Nội Tại — `<Kiếm Trong Tâm>`
- Luôn tụ lực liên tục (`0% → 300%`) cho nhát chém mạnh nhất nhắm vào mục tiêu ưu tiên.
- Đứng giữ thế (`IDLE` / `BLOCK`) tích nhanh hơn (`+22%/s` so với `+14%/s` khi di chuyển).
- Hiển thị thanh tụ lực riêng trên HUD kèm sát thương chuẩn ước tính.

## 4. Bộ Kỹ Năng
- **Đánh thường (`LMB`) — `<Kiếm Trảm>`:** Nhát chém kiếm đơn cơ bản gọn gàng (không gây choáng).
- **Kỹ năng (`Q`) — `<Sống Kiếm>` *(CD: 6.0s)*:** Chém 1 phát dứt khoát bằng sống kiếm, luôn gây **Sát Thương Chí Mạng (x1.65)** và **làm Choáng `0.65s`**.
- **Đánh đặc biệt (`E`) — `<Chuôi Kiếm>` *(CD: 5.5s)*:** Dùng chuôi kiếm thúc cận chiến, **đẩy lùi mạnh** và **gây Choáng `1.05s`** phá áp sát.
- **Đòn Tối Thượng (`R`) — `<Toàn Ý Chém!>` *(Yêu cầu ≥ 25% Kiếm Ý, không cần thanh Ult 100%)*:**
  - Bung toàn bộ lực `<Kiếm Trong Tâm>` đã tích (**tích càng lâu dame càng to**, tối đa lên tới `~565` ở `300%`).
  - Gây **Sát Thương Chuẩn (`True Damage`)**, **bỏ qua mọi phòng thủ, kháng, Block, Perfect Parry, Aegis Counter và cả i-frames miễn thương**!

