# Hướng Dẫn Thêm Nhân Vật, Form & Thẻ Bài Mới

Tài liệu hướng dẫn từng bước cho lập trình viên hoặc AI Agent thêm một **Nhân vật tiểu thuyết mới** hoặc **Form mới** vào game mà không cần sửa lõi Engine.

---

## 1. Thêm Một Nhân Vật Hoàn Toàn Mới (3 Bước)

### Bước 1: Tạo hồ sơ thiết kế & ảnh thẻ
1. Tạo hồ sơ tại `character-profiles/<id>.md` dựa trên `character-profiles/_TEMPLATE.md`.
2. *(Tùy chọn)* Thả ảnh chân dung tỉ lệ `2:3` vào `public/cards/<id>.png`. Nếu chưa có ảnh, `CardTextureManager` tự vẽ Procedural Emblem Fallback sắc nét và bạn vẫn có thể upload thử trực tiếp ở Sảnh.

### Bước 2: Tạo file nhân vật tại `src/characters/<ten>.ts`
Một `CharacterBlueprint` chỉ cần định nghĩa những gì nhân vật đó thực sự có:
- `card: SoulCardMeta`: tên, danh hiệu, vai trò, trích dẫn, màu lõi, `equipmentStyle` (`'vanguard' | 'arcanist' | 'phantom' | 'single_sword' | 'boss_warden'`).
- `basicCombo: SkillDefinition[]`: có thể là 1 đòn duy nhất (như **Công Toàn Ý**) hoặc chuỗi 3–4 đòn.
- `skillSlots: SkillSlotEntry[]`: mảng tự do các phím trong `'Q' | 'E' | 'F' | 'R' | 'C' | 'V'`.
  - Nếu Chiêu cuối không dùng thanh `ultGauge 100%` mà dùng tài nguyên nội tại riêng, đặt `requiresFullUltGauge: false`, `canCast(caster)` và `getHudStatus(caster)`.
- `passive?: PassiveModule`: tự do lưu biến trong `fighter.resources` (`getResource` / `setResource`), cập nhật mỗi tick bằng `onUpdate`, thay đổi đánh thường bằng `getBasicAttackOverride`, chỉnh sát thương bằng `onModifyOutgoingHit` / `onModifyIncomingHit`, và vẽ thanh Nội Tại trên HUD qua `getHudState`.
- `aiBrain?: CharacterAIBrain`: AI riêng nếu nhân vật có cơ chế chiến đấu đặc biệt.

Tham khảo mẫu hoàn chỉnh nhất tại [src/characters/congToanY.ts](file:///d:/HOCTAP/TuDo/Nothing/src/characters/congToanY.ts).

### Bước 3: Đăng ký vào `src/characters/registry.ts`
```typescript
import { MY_HERO_BLUEPRINT } from './myHero';

export const CHARACTER_LIST = [
  VANGUARD_BLUEPRINT,
  ARCANIST_BLUEPRINT,
  PHANTOM_BLUEPRINT,
  CONG_TOAN_Y_BLUEPRINT,
  MY_HERO_BLUEPRINT,
];

export const CHARACTER_MAP = {
  // ...
  my_hero: MY_HERO_BLUEPRINT,
};
```
Màn hình Sảnh, HUD động, 3D Showcase, Bảng Hologram Đấu trường và AI sẽ tự nhận diện ngay lập tức!

---

## 2. Tạo Thẻ Bài Form Khác Của Nhân Vật Đã Có (`createCardVariant`)

Khi muốn tạo 1 **Thẻ Bài riêng** đại diện cho Form 2 của nhân vật đã có (chỉ đổi 1 chiêu hoặc đổi cả bộ chiêu):

```typescript
import { createCardVariant } from '@/combat/CombatTypes';
import { CONG_TOAN_Y_BLUEPRINT } from './congToanY';

export const CONG_TOAN_Y_AWAKENED = createCardVariant(CONG_TOAN_Y_BLUEPRINT, {
  id: 'cong_toan_y_awakened',
  title: 'Kiếm Khách · Thức Tỉnh',
  accentCss: '#ff2a55',
  card: {
    epithet: 'Kiếm Ý Vô Cực',
    accentHex: 0xff2a55,
  },
  // Chỉ ghi đè duy nhất phím E; giữ nguyên Passive <Kiếm Trong Tâm>, LMB <Sống Kiếm> và R <Toàn Ý Chém!>
  overrideSkills: {
    E: {
      key: 'E',
      skill: newSpecialSkill,
    },
  },
});
```
- Để **xóa** 1 phím ở Form mới: đặt `overrideSkills: { Q: null }`.
- Để **thay toàn bộ** bộ chiêu: truyền `skillSlots: [...]`.

---

## 3. Tạo Nhân Vật Đổi Form Ngay Trong Trận (`createFormVariant` + `switchForm`)

Nếu 1 Thẻ Bài có thể biến hình ngay trong trận đấu:
1. Dùng `createFormVariant(baseForm, { id: 'awakened', name: 'Awakened Form', overrideSkills: { ... } })`.
2. Khai báo `forms: { base: baseForm, awakened: awakenedForm }` và `defaultFormId: 'base'` trong `CharacterBlueprint`.
3. Trong 1 `SkillTimelineEvent` (VD phím `C` hoặc `R`), gọi `caster.switchForm('awakened', world)`:
   - `Fighter` tự cập nhật chỉ số, `skillSlots`, `passive`, đổi màu & phụ kiện trên `AutomatonRig`.
   - `CombatHUD` tự phát hiện `player.activeFormId` thay đổi và vẽ lại thanh kỹ năng + Form Badge ngay khung hình kế tiếp.

