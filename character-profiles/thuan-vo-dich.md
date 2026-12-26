# Hồ Sơ Nhân Vật — Thuần Vô Địch (Base Form)

## 1. Thông Tin Thẻ Bài (Soul Card)
- **ID:** `thuan_vo_dich`
- **Tên hiển thị:** `Thuần Vô Địch`
- **Form:** `Base Form`
- **Danh hiệu:** `Hiên Ngang Giữa Đất Trời (Base Form)`
- **Vai trò:** `VÕ ĐẾ`
- **Câu trích dẫn:** `"Nghịch cảnh càng lớn, sức mạnh càng vô hạn — ta luôn đi trước ngươi một bước."`
- **Ảnh thẻ bài:** `public/cards/thuan_vo_dich.png`

## 2. Ngoại Hình Phụ Kiện & Màu Lõi
- **Màu năng lượng lõi chính:** `#fbbf24` (Vàng Kim Đế Vương)
- **Màu năng lượng phụ:** `#fef9c3` (Trắng Khí Công)
- **Vũ khí & Phụ kiện (`gauntlets`):** Đôi găng tay cơ khí vàng kim + giáp vai + dải áo choàng 4 đốt.

## 3. Nội Tại — `<Vượt Qua Nghịch Cảnh>`
- Sức mạnh tiến hóa **vô hạn** theo thời gian (`+2/giây`).
- **Ăn đòn càng nhiều càng mạnh**: mỗi lần dính đòn tăng thêm `+12%` sát thương vừa nhận vào chỉ số tiến hóa.
- Hiển thị tiến hóa trên HUD (chuyển sang thanh **`Khí Công`** khi bật Ult).

## 4. Bộ Kỹ Năng
- **Đánh thường (`LMB`) — `<Tiên Thủ Hạ Vi Cường>`:** Đột kích nhanh về phía trước gây sát thương rồi lập tức bật lui về giữ thế.
- **Đòn đặc biệt (`E`) — `<Luôn Đi Trước Ngươi>` *(CD: 7s)*:** Né & phản công (`0.85s`); phản đòn gây sát thương dựa trên **đòn đánh của kẻ thù (`85%`) + sức mạnh bản thân**.
- **Đòn tối thượng (`R`) — `<Hiên Ngang Giữa Đất Trời>`:** Bật **`<Khí Công>`** (`100 → 0`, có thanh theo dõi lượng tiêu hao):
  - **Bỏ qua phòng thủ** của kẻ thù (`ignoreBlock`).
  - **Hồi phục liên tục** (`+22 HP/s`).
  - **Số đòn đánh thường trong một lượt tăng gấp 3 lần** (`<Tiên Thủ · Tam Liên>`).

