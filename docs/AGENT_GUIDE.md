# Hướng Dẫn Dành Cho AI Agent (`AGENT_GUIDE`)

Tài liệu tóm tắt nhanh dành cho bất kỳ AI Coding Agent nào mở dự án này lần đầu để làm việc chính xác, không phá vỡ kiến trúc hiện có.

---

## 1. Bối Cảnh Dự Án
- **Stack**: Vite + Pure TypeScript (`strict: true`) + Three.js (`UnrealBloomPass`, GLSL Shaders) + Web Audio API + Vitest.
- **Mục đích**: Dự án thử nghiệm & thiết kế lõi combat 3D (**Automaton × Soul Cards**) cho các nhân vật từ tiểu thuyết riêng của tác giả (có định hướng port logic sang Roblox `roblox-ts` sau này).
- **Không dùng file 3D/audio ngoài**: Mọi hình khối nhân vật/đấu trường là Procedural; chỉ riêng ảnh chân dung Thẻ Bài đọc từ `public/cards/<id>.png` (có Procedural fallback).

---

## 2. Quy Trình Chuẩn Khi Nhận Yêu Cầu "Thêm Nhân Vật Mới"
1. Đọc hồ sơ trong `character-profiles/<ten>.md` (nếu có).
2. Kiểm tra xem đây là **nhân vật mới hoàn toàn** hay **Form khác của nhân vật đã có**:
   - Nếu là Form mới chỉ đổi 1–2 chiêu → dùng `createCardVariant()` hoặc `createFormVariant()` từ `src/combat/CombatTypes.ts`.
   - Nếu là nhân vật mới → tham khảo `src/characters/congToanY.ts` (mẫu mới nhất dùng `PassiveModule`, `skillSlots`, `resources`, `aiBrain`).
3. **Không sửa** `Fighter.ts`, `CombatHUD.ts`, `LobbyUI.ts`, `PlayerController.ts` hay `AIController.ts` chỉ để thêm 1 nhân vật — hãy dùng các hook `PassiveModule`, `SkillSlotEntry`, `resources`, `aiBrain`.
4. Đăng ký blueprint vào `src/characters/registry.ts`.
5. Viết unit test headless (`scene = null`) cho cơ chế đặc trưng của nhân vật trong `tests/combatMechanics.test.ts`.

---

## 3. Các Nguyên Tắc Bất Biến (Invariants — Không Được Phá Vỡ)
- **An toàn khi bị cắt chiêu giữa `SkillRunner.update()`**: Sau mỗi `ev.execute(ctx)` trong `SkillRunner.ts`, luôn kiểm tra `this.currentSkill !== skill || !this.ctx` để tránh crash `TypeError` khi kẻ đánh bị Parry/Counter ngay trong frame ra đòn.
- **Tách biệt Headless Simulation**: `Fighter` và `ProjectileManager` phải luôn chạy được khi `scene = null` để bộ test Vitest chạy trong Node không cần WebGL/DOM.
- **Không dùng `innerHTML` mỗi frame cho HUD**: `CombatHUD.update()` chỉ cập nhật thuộc tính `.style.width` / `.textContent` trên DOM đã cache; chỉ rebuild `skills-bar` khi `player.activeFormId` thay đổi.
- **Hệ tọa độ nhân vật**: Mặt trước nhân vật trong local space là **`-Z`** (`facingYaw = 0` hướng về `-Z`).

---

## 4. Lệnh Kiểm Chứng Bắt Buộc Trước Khi Hoàn Thành Task
```powershell
npx tsc --noEmit
npm run test
npm run build
```
Tất cả 3 lệnh phải thoát với exit code `0` (hiện tại gồm 2 file test / 23 unit tests).

