# AETHER ARENA — 3D Procedural Action Combat (Automaton × Soul Cards)

**AETHER ARENA** là tựa game **3D Third-Person Action Combat** góc nhìn thứ 3 được xây dựng bằng **TypeScript + Three.js + Vite** — đóng vai trò phòng lab thiết kế combat & hệ thống nhân vật tiểu thuyết (không dùng model `.glb` hay âm thanh `.mp3` ngoài; 100% Procedural Geometry, GLSL Combat Shaders, UnrealBloomPass, Custom 3D Physics và Web Audio Synthesis).

---

## Tài Liệu Dự Án (`docs/`)

Để bất kỳ lập trình viên hay AI Agent nào cũng nắm trọn dự án trong vài phút:
- **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — Kiến trúc tổng thể, luồng 60Hz, bản đồ thư mục và ghi chú port sang Roblox (`roblox-ts`).
- **[docs/COMBAT_SYSTEM.md](docs/COMBAT_SYSTEM.md)** — Máy trạng thái `Fighter`, Damage Pipeline (Crit / True Damage / Bypass Immunity), Parry/Poise/Stagger, vòng khắc chế và cơ chế Boss 2-Phase.
- **[docs/CHARACTER_AUTHORING.md](docs/CHARACTER_AUTHORING.md)** — Hướng dẫn tạo Nhân vật mới, Nội tại (`PassiveModule`), Đổi Form (`createFormVariant` / `createCardVariant`) và nạp ảnh thẻ bài.
- **[docs/AGENT_GUIDE.md](docs/AGENT_GUIDE.md)** — Hướng dẫn nhanh & quy tắc bất biến dành riêng cho AI Coding Agents.
- **[character-profiles/](character-profiles/)** — Kho hồ sơ nhân vật tiểu thuyết định dạng `.md` (kèm `_TEMPLATE.md` và mẫu `cong-toan-y.md`).

---

## Tính Năng Nổi Bật

- **Người Máy × Thẻ Bài Sức Mạnh (`Automaton × Soul Cards`)**:
  - **1 Khung Người Máy chung** có Khe Lõi Thẻ Bài phát sáng ở ngực và **7 Attachment Sockets** tự động tháo/lắp vũ khí & phụ kiện theo Thẻ Bài đang trang bị.
  - **2 Bảng Hologram Thẻ Bài 3D khổng lồ** treo tại 2 đầu Đấu trường (GLSL Scanline Shader) + ảnh thẻ thu nhỏ cạnh thanh máu HUD + **hình chiếu Thẻ Bài sau lưng Người Máy** khi bấm Chiêu cuối (`R`).
  - **Nạp ảnh nhân vật tiểu thuyết tức thì**: bấm nút **"Tải ảnh nhân vật lên thẻ (.png/.jpg)"** ngay ở Sảnh (lưu `localStorage`) hoặc lưu vĩnh viễn vào `public/cards/<id>.png`.
- **Flexible Character Engine (Không Khuôn Mẫu Cố Định)**:
  - Mỗi nhân vật = **1 file độc lập**, tự do số lượng phím (`Q/E/F/R/C/V`), có **Nội tại chủ động (`PassiveModule`) + Thanh Nội Tại riêng trên HUD**, **Đa Form (`switchForm`)**, **Thẻ biến thể chỉ đổi 1 chiêu (`createCardVariant`)**, **AI riêng (`aiBrain`)** và **Sát Thương Chuẩn xuyên mọi phòng thủ/kháng/miễn**.
- **Combat Đề Cao Kỹ Năng**:
  - **Perfect Parry (`0.30s`)** hồi `+65 HP` & phá Poise, **Dash i-frames (`0.32s`)**, **Hard Lock-on** mặc định + **Soft Aim-Assist**, **Hitstop**, **Camera Shake**, **Ult Cinematic Camera**, và **Tia lóe cảnh báo Parry (Vàng) / Unblockable (Đỏ)**.
- **3 Chế Độ Chơi**:
  1. **Duel (Best-of-3)**: AI đối xứng 3 mức độ **Normal**, **Hard**, **Nightmare** (đọc thói quen spam đòn để canh Parry/Counter).
  2. **Boss Raid — Obsidian Warden (2 Phase)**: Sóng địa chấn buộc nhảy `Space` + tia Laser quét `300°` ở Phase 2 buộc nấp sau cột đá.
  3. **Training Room**: Tùy chỉnh Dummy, hồi chiêu nhanh và nạp 100% Ult.
- **Bảng tổng kết Rank `S / A / B / C`** & **Nhạc nền Dark-Synth động**.

---

## Danh Sách Thẻ Bài Hiện Có

| Thẻ Bài | Vai trò / Hệ | Nội Tại / Đặc Trưng | Bộ Kỹ Năng Chính |
| :--- | :--- | :--- | :--- |
| **Công Toàn Ý** *(Base Form)* | `KIẾM KHÁCH` *(Nhân vật tiểu thuyết)* | **`<Kiếm Trong Tâm>`**: Tích lực `0% → 300%` liên tục cho nhát chém mạnh nhất | `LMB` `<Sống Kiếm>` (Crit + Choáng) · `E` `<Chuôi Kiếm>` (Đẩy lùi + Choáng) · `R` `<Toàn Ý Chém!>` (**True Damage xuyên mọi phòng thủ, kháng & i-frames**) |
| **Vanguard** | `ĐẤU SĨ` *(> Phantom)* | Super Armor đòn thường 2 & 3, Poise cao (`145`) | `Q` Blade Rush (**Hard Stun `1.1s`**) · `E` Aegis Counter · `F` Crescent Wave · `R` Earthshatter |
| **Phantom** | `SÁT THỦ` *(> Arcanist)* | Ấn chú **Shadow Mark** (`6s`) kích nổ sát thương | `Q` Shadow Kunai · `E` Shadowstep (**i-frame + giải làm chậm**) · `F` Whirlwind Rend · `R` Thousand Shadows |
| **Arcanist** | `PHÁP SƯ` *(> Vanguard)* | Khống chế tầm xa & thả diều | `Q` Nova Sphere · `E` Gravity Sigil (**Slow `60%` + hút**) · `F` Aether Beam (Đẩy lùi mạnh) · `R` Starfall Cataclysm |
| **Obsidian Warden** *(Boss)* | `TRÙM` *(2 Phase · 1850 HP)* | Enrage ở ≤ 50% HP đổi màu đấu trường | `Q` Seismic Ring (**nhảy `Space`**) · `E` Obsidian Barrage · `F` Cataclysm Leap · `R` Oblivion Sweep (**nấp sau cột đá**) |

---

## Điều Khiển

| Phím | Chức năng |
| :--- | :--- |
| `W A S D` / `Space` | Di chuyển / Nhảy (né sóng địa chấn) |
| `Chuột` / `Tab` (`MMB`) | Xoay camera / Bật-tắt **Lock-on** |
| `Left Shift` | Lướt né (**Dash i-frames**) |
| `LMB` / `RMB` | Đánh thường / Giữ **Đỡ** hoặc bấm đúng nhịp **Perfect Parry** |
| `Q` `E` `F` `R` `C` `V` | Kỹ năng & Chiêu cuối (tự động hiển thị đúng số phím của từng nhân vật) |
| `[` `]` / `M` / `ESC` | Chỉnh nhạy chuột / Tắt-bật âm thanh & BGM / Tạm dừng |
| `1` `2` `3` `4` `0` | *(Phòng tập)* Đổi hành vi Dummy / Nạp đầy HP & Ult / Bật-tắt Fast CD |

---

## Cài Đặt & Chạy Dự Án

Yêu cầu **Node.js 18+**:

```bash
# 1. Cài đặt phụ thuộc
npm install

# 2. Chạy server phát triển (mở http://localhost:5173)
npm run dev

# 3. Kiểm tra kiểu TypeScript & chạy 23 unit tests (Vitest)
npx tsc --noEmit
npm run test

# 4. Đóng gói bản production
npm run build
```
