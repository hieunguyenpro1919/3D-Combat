# Hệ Thống Chiến Đấu & Cân Bằng — AETHER ARENA

Tài liệu đặc tả chi tiết máy trạng thái nhân vật, luồng xử lý sát thương (**Damage Pipeline**), cơ chế phòng thủ, vòng khắc chế và cơ chế Trùm 2-Phase.

---

## 1. Máy Trạng Thái Đấu Sĩ (`FighterState`)

Mỗi đấu sĩ (`Fighter`) tại một thời điểm luôn ở đúng 1 trong 10 trạng thái:
- `IDLE` / `MOVE` / `JUMP`: Di chuyển tự do, nhảy (`Space`) để vượt sóng địa chấn mặt đất.
- `DASH`: Lướt né (`Shift`, tốn `18` Stamina, kéo dài `0.28s`, miễn thương **i-frames `0.32s`**).
- `BLOCK` / `PARRY_FLASH`: Giữ `RMB` để đỡ đòn giảm `78%` sát thương (tốn Stamina). Nếu trúng đòn trong **`0.30s` đầu tiên** khi vừa giơ đỡ (hướng mặt về kẻ địch) sẽ kích hoạt **Perfect Parry**:
  - Miễn 100% sát thương, **hồi `+65 HP`**, `+30 Stamina`, `+24% Ult`.
  - Phản chấn gây `52` Poise damage đẩy bật kẻ tấn công (dễ kích hoạt `STAGGERED`).
- `SKILL_CAST`: Đang chạy `SkillRunner` theo 3 pha `Windup → Active → Recovery` (có thể Dash-cancel trong `Windup` hoặc `Recovery`).
- `HITSTUN`: Khựng nhẹ khi trúng đòn không có Super Armor (`poiseArmor`).
- `STAGGERED`: Choáng nặng (`1.85s` khi vỡ Poise, hoặc theo `stunDuration` của đòn gây Stun). Mục tiêu bị `STAGGERED` nhận thêm **`+30%` sát thương** (trừ sát thương chuẩn thuần).
- `DEAD`: Hết máu, kết thúc hiệp hoặc respawn (trong Training Room).

---

## 2. Thứ Tự Xử Lý Sát Thương (`Fighter.receiveHit` Damage Pipeline)

Mọi đòn đánh đi qua đúng 6 bước theo thứ tự ưu tiên tuyệt đối:

1. **Passive Pre-Hooks**:
   - Gọi `attacker.activeForm.passive?.onModifyOutgoingHit(...)`
   - Gọi `defender.activeForm.passive?.onModifyIncomingHit(...)`
2. **Kiểm tra Miễn thương (`i-frames`)**:
   - Nếu `defender.invulnTimer > 0` và `!payload.ignoreInvulnerable` → trả về `EVADED`.
   - Nếu `payload.ignoreInvulnerable === true` (ví dụ `<Toàn Ý Chém!>`) → **xuyên thẳng qua i-frames**.
3. **Kiểm tra Phản đòn đặc biệt (`Aegis Counter`)**:
   - Nếu `defender.aegisCounterTimer > 0` và `!payload.ignoreCounter && !payload.ignoreInvulnerable` → kích hoạt phản chấn, trả về `COUNTERED`.
4. **Kiểm tra Đỡ & Parry (`BLOCK`)**:
   - Bỏ qua nếu `payload.unblockable` hoặc `payload.ignoreInvulnerable` hoặc `ignoreBlock`/`ignoreParry`.
   - Trong `0.30s` đầu → `PARRIED`; sau đó → `BLOCKED` (chịu `22%` sát thương chip + trừ Stamina; hết Stamina sẽ bị vỡ giáp `STAGGERED`).
5. **Tính Sát Thương & Hiệu Ứng**:
   - `critMult = payload.isCrit ? (payload.critMultiplier ?? 1.5) : 1.0`
   - `totalDamage = Math.round(payload.damage * critMult * attacker.damageScale)`
   - Cộng thêm sát thương kích nổ `Shadow Mark` (nếu có) và `+30%` nếu mục tiêu đang `STAGGERED` (khi không phải `damageType: 'true'`).
   - Kiểm tra vỡ Poise (`poise <= 0`), **Hard Stun** (`payload.stunDuration > 0` — ngắt cả Super Armor!), hoặc `hitstun`.
6. **Passive Post-Hooks**:
   - Gọi `onAfterDealHit` (kẻ đánh) và `onAfterReceiveHit` (kẻ bị đánh).

---

## 3. Vòng Khắc Chế & Nhân Vật Đặc Biệt

### Vòng Khắc Chế Cơ Bản (Soft Counter thuần cơ chế)
- **Vanguard (Đấu Sĩ) > Phantom (Sát Thủ)**: `Blade Rush (Q)` gây **Hard Stun `1.1s`** + `65` Poise; đòn đánh thường 2 & 3 có **Super Armor** + `145` Poise chống bị spam song đao cắt đòn.
- **Phantom (Sát Thủ) > Arcanist (Pháp Sư)**: `Shadowstep (E)` có **i-frame `0.25s`** xuyên phép và **giải làm chậm** ngay khi dịch chuyển sau lưng kích nổ `Shadow Mark`.
- **Arcanist (Pháp Sư) > Vanguard (Đấu Sĩ)**: `Gravity Sigil (E)` làm chậm **`60%`** + hút tâm; `Aether Beam (F)` đẩy lùi cực mạnh (`15`) & phá `58` Poise giữ chân Đấu sĩ từ xa.

### Nhân Vật Tiểu Thuyết — Công Toàn Ý (`Base Form`)
- Không theo khuôn `Q/E/F/R` và không dùng thanh Ult `100%`:
  - **Nội tại `<Kiếm Trong Tâm>`**: Tích lực `swordIntent` từ `0% → 300%` (`+22%/s` khi đứng/đỡ, `+14%/s` khi di chuyển).
  - **`LMB` `<Sống Kiếm>`**: 1 nhát chém đơn luôn **Chí Mạng (`x1.65`)** + **Choáng `0.65s`**.
  - **`E` `<Chuôi Kiếm>`**: Thúc chuôi kiếm đẩy lùi mạnh + **Choáng `1.05s`**.
  - **`R` `<Toàn Ý Chém!>`** *(yêu cầu ≥ 25% Kiếm Ý)*: Xả toàn bộ `swordIntent` gây **Sát Thương Chuẩn (`70 + intent * 1.65`)**, xuyên qua mọi Block, Parry, Counter và cả Dash i-frames.

---

## 4. Cơ Chế Trùm 2-Phase (`Obsidian Warden`) & Độ Khó AI

- **Obsidian Warden (`1850 HP`, `150 Poise`)**:
  - **Phase 1 (100% – 50% HP)**: Đòn đại kích có tia lóe Vàng (Parry được để hồi máu & phá Poise); `Seismic Ring` tạo vòng sóng mỏng mặt đất (`maxHitHeight: 0.82m`) **buộc bấm `Space` nhảy qua**.
  - **Phase 2 (≤ 50% HP)**: Đấu trường đổi màu sang **Đỏ Hổ Phách (`0xff2a55`)**, nhạc nền chuyển nhịp nhanh `boss_p2`, mở khóa **`Oblivion Sweep`** — tia Laser quét `300°` bị chặn bởi 6 cột trụ đá (`clipBeamAgainstPillars`), **buộc người chơi nấp sau cột đá**.
- **Độ khó AI Duel**:
  - **Normal**: `damageScale = 0.70`, nhịp ra quyết định `0.72s`, sai số ngắm `±8°`, ít chặn đòn.
  - **Hard**: `damageScale = 0.95`, nhịp `0.30s`, sai số ngắm `±4.2°`.
  - **Nightmare**: `damageScale = 1.08`, nhịp `0.14s`, sai số ngắm `±1.8°`, theo dõi thói quen spam `LMB` để canh **Perfect Parry / Aegis Counter**.

