# Hồ Sơ Nhân Vật — Nguyên Tấn (Base Form)

## 1. Thông Tin Thẻ Bài (Soul Card)
- **ID:** `nguyen_tan`
- **Tên hiển thị:** `Nguyên Tấn`
- **Form:** `Base Form`
- **Danh hiệu:** `Ăn No Uống Say (Base Form)`
- **Vai trò:** `HUYẾT CHIẾN`
- **Câu trích dẫn:** `"Máu của địch, hay máu của chính ta — tất cả đều là nhiên liệu cho Cuồng Huyết."`
- **Ảnh thẻ bài:** `public/cards/nguyen_tan.png`

## 2. Ngoại Hình Phụ Kiện & Màu Lõi
- **Màu năng lượng lõi chính:** `#dc2626` (Đỏ Huyết)
- **Màu năng lượng phụ:** `#fca5a5` (Hồng Máu)
- **Vũ khí & Phụ kiện (`gauntlets`):** Đôi găng tay cơ khí bọc năng lượng đỏ + giáp vai + dải áo choàng 4 đốt.

## 3. Nội Tại — `<Ăn No Uống Say>`
- Hút máu từ đối thủ (hoặc hiến tế máu bản thân) chuyển hóa thành **Thanh Huyết Nội Tại (`0 → 100`)** trên HUD.
- Khi đạt **`≥ 30`**, bước vào trạng thái **Cường Hóa**: tăng sát thương gây ra (`+15% → +35%`) và tăng kháng sát thương/phòng thủ (`15% → 30%`).

## 4. Bộ Kỹ Năng
- **Đánh thường (`LMB`) — `<Xin Tí Máu>`:** Tấn công cận chiến hút **`+18 HP`** và chuyển hóa thành **`+18` Nội Tại**.
- **Đòn đặc biệt (`E`) — `<Chấp Nhận Đánh Đổi>` *(CD: 6.5s)*:**
  - *Có mục tiêu (`≤ 10.5m`)*: điên cuồng lao vào đánh, hồi **`+55 HP`** & **`+30` Nội Tại**.
  - *Không có mục tiêu*: tự tiêu hóa **`10%` máu tối đa** bản thân đổi **`+40` Nội Tại**.
- **Đòn tối thượng (`R`) — `<Cuồng Huyết>` *(Yêu cầu ≥ 40 Nội Tại)*:**
  - Giải phóng toàn bộ thanh Nội Tại bước vào Cuồng Nộ (tiêu hao nội tại liên tục `-14/s`).
  - Tăng **`+45%` sát thương**, **càng đánh càng tăng `%` miễn thương** (`+5%` mỗi đòn trúng, tối đa `45%`).
  - Mỗi khi một mục tiêu ngã xuống, bản thân **hồi `10%` máu đã mất**.

