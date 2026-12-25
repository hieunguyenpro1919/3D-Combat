# AETHER ARENA — 3D Procedural Action Combat

**AETHER ARENA** là tựa game **3D Third-Person Action Combat** (góc nhìn thứ 3 sau lưng) được xây dựng hoàn toàn bằng **TypeScript + Three.js + Vite**, không sử dụng bất kỳ file model `.glb` hay âm thanh `.mp3` bên ngoài nào — 100% **Procedural Stylized Geometry**, **GLSL Combat Shaders**, **UnrealBloomPass**, **Custom 3D Spatial Physics** và **Web Audio API Synthesis**.

---

## Tính Năng Nổi Bật

- **Hệ thống Combat đề cao kỹ năng**:
  - **Perfect Parry (`0.22s`)**: Bấm đỡ (`RMB`) đúng khoảnh khắc trúng đòn để miễn hoàn toàn sát thương, hồi Stamina/Ult và phá nặng thanh Poise khiến đối thủ choáng (`STAGGERED`).
  - **Dash i-frames (`Shift`)** & **Jump (`Space`)**: Né xuyên đòn đánh hoặc nhảy vượt qua sóng địa chấn mặt đất.
  - **Hard Lock-on (`Tab` / `MMB`)**, **Hitstop**, **Camera Shake**, **Ult Cinematic Camera** và **Tia lóe cảnh báo Parry (Vàng) / Unblockable (Đỏ)**.
- **Sảnh chọn tướng 3D trực tiếp (3D Live Showcase)**: Nhân vật 3D khớp cầu + áo choàng đa đốt xoay trực tiếp trên đấu trường cổ ngữ.
- **3 Chế độ chơi**:
  1. **Duel (Best-of-3)**: Đấu với AI đối xứng ở 3 mức độ **Normal**, **Hard**, **Nightmare** (biết đọc thói quen spam đòn để canh Parry/Counter).
  2. **Boss Raid — Obsidian Warden (2 Phase)**: Trùm cổ ngữ khổng lồ với sóng địa chấn buộc nhảy `Space` và tia Laser quét `300°` ở Phase 2 buộc nấp sau cột đá!
  3. **Training Room (Phòng Tập)**: Tùy chỉnh hành vi Dummy (`Đứng yên` / `Chỉ đỡ` / `Tự đánh`), nạp đầy 100% Ult và bật/tắt hồi chiêu nhanh.
- **Bảng tổng kết xếp hạng `S / A / B / C`** & **Nhạc nền Synth động** thay đổi nhịp theo tình huống trận đấu.

---

## Vòng Khắc Chế 3 Hệ Nhân Vật (Soft Counter)

Game cân bằng theo vòng khắc chế dựa trên cơ chế kỹ năng (không ép chỉ số cứng):

```text
   Vanguard (Đấu Sĩ)  ──►  Phantom (Sát Thủ)
          ▲                        │
          │                        ▼
          └─────  Arcanist (Pháp Sư)
```

- **Vanguard > Phantom**: `Blade Rush (Q)` gây **Hard Stun `1.1s`** & phá `65` Poise khóa cứng sát thủ để nối trọn combo; đòn đánh thường 2 & 3 có **Super Armor** + `145` Poise chống bị spam cắt chiêu.
- **Phantom > Arcanist**: `Shadowstep (E)` có **i-frame `0.25s`** lướt xuyên qua cầu phép/laser và **giải làm chậm** ngay lập tức để áp sát sốc sát thương lên Pháp sư máu giấy.
- **Arcanist > Vanguard**: `Gravity Sigil (E)` làm chậm sâu **`60%`** + hút giữ chân, kết hợp `Aether Beam (F)` đẩy văng cực mạnh để thả diều Đấu sĩ tầm xa.

---

## Bộ Kỹ Năng Nhân Vật & Trùm

| Nhân vật | Vai trò | Đánh thường (`LMB`) | `Q` | `E` | `F` | Chiêu cuối `R` (`100%`) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Vanguard** | Đấu Sĩ / Phản Đòn | Combo 3 đòn (đòn 2 & 3 có Super Armor) | **Blade Rush**: Lao chém gây **Stun `1.1s`** & `65` Poise | **Aegis Counter**: Dựng khiên `0.85s` phản chấn sóng phá Poise | **Crescent Wave**: Kiếm khí bán nguyệt tầm trung | **Earthshatter**: Nhảy bổ đại kiếm nứt sàn AoE `6.5m` |
| **Phantom** | Sát Thủ / Ấn Chú | Combo 4 đòn song đao siêu nhanh | **Shadow Kunai**: 3 phi tiêu gắn **Shadow Mark** (`6s`) | **Shadowstep**: Dịch chuyển bất tử & giải làm chậm ra sau lưng kích nổ ấn | **Whirlwind Rend**: Lốc xoáy song đao 360° (3 hit) | **Thousand Shadows**: Biến ảnh trảm liên hoàn 6 nhát + chữ X nổ |
| **Arcanist** | Pháp Sư / Kiểm Soát | Combo 3 phát cầu năng lượng | **Nova Sphere**: Cầu phép nổ lan AoE `4.0m` | **Gravity Sigil**: Vòng làm chậm `60%` + hút tâm rồi nổ | **Aether Beam**: Laser xuyên thấu `26m` đẩy văng cực mạnh | **Starfall Cataclysm**: Triệu hồi 6 thiên thạch rơi liên hoàn |
| **Obsidian Warden** *(Boss)* | Trùm 2-Phase (`2600 HP`) | 2 đòn quét đại kích có tia Vàng (Parry được) | **Seismic Ring**: Sóng địa chấn toàn sàn (**nhảy `Space` để né**) | **Obsidian Barrage**: Quạt 5 cầu dung nham | **Cataclysm Leap**: Nhảy bổ gây nứt đất AoE | **Oblivion Sweep (Phase 2)**: Laser quét `300°` (**nấp sau cột đá!**) |

---

## Điều Khiển

| Phím | Chức năng |
| :--- | :--- |
| `W A S D` | Di chuyển theo hướng camera |
| `Chuột` | Xoay camera & ngắm tâm (Pointer Lock) |
| `Space` | Nhảy (dùng để nhảy qua sóng đất của Boss) |
| `Left Shift` | Lướt né (**Dash i-frames**, tốn Stamina) |
| `Chuột Trái (LMB)` | Đánh thường chuỗi Combo |
| `Chuột Phải (RMB)` | Giữ để **Đỡ (Block)** · Bấm đúng nhịp `0.22s` để **Perfect Parry** |
| `Tab` / `Chuột Giữa` | Bật / Tắt **Lock-on** khóa mục tiêu |
| `Q` `E` `F` | 3 Kỹ năng chủ động |
| `R` | **Chiêu cuối (Ultimate)** khi đạt `100%` |
| `M` | Tắt / Bật âm thanh & nhạc nền Synth |
| `ESC` | Mở khóa chuột / Tạm dừng / Về Sảnh |
| `1` `2` `3` `4` `0` | *(Phòng tập)* Đổi hành vi Dummy / Nạp đầy Ult / Bật-tắt Fast Cooldown |

---

## Kiến Trúc Kỹ Thuật

```text
src/
├── audio/        # SynthAudio: Web Audio API SFX + Dynamic Dark-Synth BGM
├── character/    # ProceduralRig (Beveled Armor + Cloth Chain) & PoseAnimator
├── characters/   # Blueprints: vanguard.ts, arcanist.ts, phantom.ts, bossWarden.ts
├── combat/       # Fighter FSM, SkillRunner (Timeline), ProjectileManager (Waves & Beams)
├── controllers/  # PlayerController & AIController (Normal / Hard / Nightmare / Boss)
├── core/         # GameLoop (60Hz + Hitstop), Renderer (UnrealBloomPass), ThirdPersonCamera
├── game/         # MatchManager & MatchStats (Rank S/A/B/C)
├── physics/      # SpatialSolver (Capsule/Cylinder/Sector/OBB/Sphere/Beam LOS)
├── ui/           # LobbyUI (3D Showcase) & CombatHUD
├── vfx/          # CombatShaders (GLSL), VFXManager & WeaponTrail
└── world/        # Arena (Procedural Rune Floor, 6 Cover Pillars, Dynamic Theme)
```

---

## Cài Đặt & Chạy Dự Án

Yêu cầu **Node.js 18+**:

```bash
# 1. Cài đặt phụ thuộc
npm install

# 2. Chạy server phát triển (mở http://localhost:5173)
npm run dev

# 3. Chạy bộ kiểm thử tự động (Vitest)
npm run test

# 4. Kiểm tra kiểu TypeScript & đóng gói production
npm run build
```

