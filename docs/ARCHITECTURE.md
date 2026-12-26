# Kiến Trúc Hệ Thống — AETHER ARENA

Tài liệu này mô tả cấu trúc kỹ thuật, luồng dữ liệu thời gian thực và ranh giới phân tầng của **AETHER ARENA** để lập trình viên hoặc AI Agent nắm bắt toàn bộ codebase trong vài phút.

---

## 1. Triết Lý Thiết Kế

1. **1 Khung Người Máy (`AutomatonRig`) × N Thẻ Bài Sức Mạnh (`Soul Cards`)**:
   - Không cần dựng model người 3D riêng cho mỗi nhân vật tiểu thuyết.
   - Mọi đấu sĩ dùng chung khung Mecha có **Khe Lõi Thẻ Bài ở ngực** và **7 Attachment Sockets** (`socketHead`, `socketBack`, `socketShoulderL/R`, `socketForearmL`, `socketWeaponR/L`).
   - Diện mạo nhân vật tiểu thuyết hiển thị sắc nét bằng tranh 2D trên **Thẻ Bài** (ở Sảnh, HUD, 2 Bảng Hologram khổng lồ 2 đầu Đấu trường, và hình chiếu sau lưng khi bấm Chiêu cuối `R`).
2. **Flexible Data + Hook Driven Character Engine (Không Khuôn Mẫu Cố Định)**:
   - Mỗi nhân vật = **1 file độc lập** trong `src/characters/`.
   - Hỗ trợ số lượng phím tự do (`Q / E / F / R / C / V`), **Nội tại chủ động (`PassiveModule`)**, **Đa Form (`CharacterForm`)**, **biến thể chỉ đổi 1 chiêu (`createFormVariant` / `createCardVariant`)**, **tài nguyên riêng (`Fighter.resources`)** và **AI riêng (`CharacterAIBrain`)**.
3. **Tách Rời Logic Combat Khỏi Renderer (Sẵn Sàng Cho Roblox `roblox-ts`)**:
   - Lõi `src/combat/` và `src/physics/` không phụ thuộc DOM/WebGL; có thể chạy hoàn toàn headless trong Node (`Vitest`) bằng cách truyền `scene = null` vào `Fighter` và `ProjectileManager`.
   - Giao tiếp giữa combat và hiệu ứng/âm thanh/UI đi qua interface `CombatWorldAPI`.

---

## 2. Sơ Đồ Luồng Dữ Liệu

```mermaid
flowchart TD
    Input["InputManager (Pointer Lock, Buffer 160ms)"] --> PlayerCtrl["PlayerController (Lock-on + Soft Aim-Assist)"]
    AICtrl["AIController (Character aiBrain / Archetype / Boss 2-Phase)"] --> EnemyFighter["Fighter (AI / Boss)"]
    PlayerCtrl --> PlayerFighter["Fighter (Player)"]

    subgraph Simulation["Fixed-Timestep Combat Loop (60Hz + Hitstop)"]
        PlayerFighter --> FSM["Fighter FSM + PassiveModule + Dynamic Cooldowns"]
        EnemyFighter --> FSM
        FSM --> SkillRunner["SkillRunner (Windup -> Active -> Recovery)"]
        SkillRunner --> Solver["SpatialSolver (Capsule, Pillars, Sector/OBB/Sphere/Beam)"]
        SkillRunner --> Proj["ProjectileManager (Orbs, GroundZones, RingWaves, SweepingBeams)"]
    end

    Simulation --> Rig["ProceduralRig (Automaton 7 Sockets) + PoseAnimator + WeaponTrail"]
    Simulation --> VFX["VFXManager + GLSL CombatShaders"]
    Simulation --> Audio["SynthAudio (Web Audio SFX + Dynamic BGM)"]
    Simulation --> Cards["CardTextureManager + ArenaCardDisplay (3D Holograms)"]
    Simulation --> HUD["CombatHUD (Dynamic Skills + Passive Gauge + Mini Cards)"]
    Rig --> Renderer["WebGLRenderer + EffectComposer (UnrealBloomPass)"]
    VFX --> Renderer
    Cards --> Renderer
```

---

## 3. Bản Đồ Thư Mục Mã Nguồn

| Thư mục / File | Vai trò chính |
| :--- | :--- |
| `character-profiles/` | Hồ sơ thiết kế nhân vật tiểu thuyết dạng `.md` (nguồn sự thật cho thiết kế). |
| `public/cards/` | Ảnh chân dung nhân vật `.png` (`<id>.png`) nạp tự động lên Thẻ Bài 2D & 3D. |
| `src/core/` | `GameLoop.ts` (60Hz + Hitstop + SlowMo), `Renderer.ts` (`UnrealBloomPass`), `InputManager.ts`, `ThirdPersonCamera.ts` (Lock-on, anti-clipping, Ult zoom). |
| `src/physics/` | `CollisionTypes.ts`, `SpatialSolver.ts` — va chạm 3D tự viết không phụ thuộc physics WASM. |
| `src/cards/` | `CardTypes.ts`, `CardTextureManager.ts` — đóng khung lá bài `512×768`, 3 tầng fallback (Upload `localStorage` → `public/cards/` → Procedural Art). |
| `src/character/` | `ProceduralRig.ts` (1 khung Người Máy + 7 socket + `equipLoadout()`), `PoseAnimator.ts` (nội suy tư thế khớp). |
| `src/combat/` | `CombatTypes.ts` (interfaces + `createFormVariant` / `createCardVariant`), `Fighter.ts`, `SkillRunner.ts`, `ProjectileManager.ts`. |
| `src/characters/` | Định nghĩa từng Thẻ Bài/Nhân vật (`vanguard.ts`, `arcanist.ts`, `phantom.ts`, `congToanY.ts`, `bossWarden.ts`) và `registry.ts`. |
| `src/controllers/` | `PlayerController.ts` và `AIController.ts`. |
| `src/world/` | `Arena.ts` (sàn cổ ngữ, 6 cột trụ chắn đạn/laser, đổi màu theo Phase), `ArenaCardDisplay.ts` (2 bảng Hologram Thẻ Bài 3D). |
| `src/vfx/` | `CombatShaders.ts` (GLSL Slash, Ground Crack, Shockwave, Hologram Card), `VFXManager.ts`, `WeaponTrail.ts`. |
| `src/audio/` | `SynthAudio.ts` — tổng hợp SFX & Dynamic Dark-Synth BGM bằng Web Audio API. |
| `src/ui/` | `LobbyUI.ts` (Card Deck + nút Upload ảnh thẻ), `CombatHUD.ts` (ô chiêu động + Thanh Nội Tại + Rank Modal). |
| `src/game/` | `MatchManager.ts` (điều phối Lobby/Duel/Boss/Training), `MatchStats.ts` (chấm hạng `S/A/B/C`). |
| `tests/` | `spatialSolver.test.ts` & `combatMechanics.test.ts` (chạy bằng `Vitest`). |

---

## 4. Lưu Ý Khi Chuyển Sang Roblox (`roblox-ts`)

Khi port sang Roblox trong giai đoạn sau:
- **Giữ lại trực tiếp**: Toàn bộ thiết kế `character-profiles/*.md`, ảnh `public/cards/`, tư duy `PassiveModule`, `SkillTimelineEvent`, `DamagePayload` (True Damage / Bypass flags), `createFormVariant` / `createCardVariant`, và các thông số cân bằng.
- **Thay thế lớp adapter**:
  - `Renderer / ProceduralRig / VFXManager` → Roblox Rig + `Animator` + `ParticleEmitter` / `Beam` / `SurfaceGui` (cho Bảng Thẻ Bài Đấu trường).
  - `SpatialSolver` → `Workspace:GetPartBoundsInBox` / `GetPartBoundsInRadius` / `Raycast`.
  - Bổ sung tầng `RemoteEvent` để xác thực hit & cooldown trên Server (Server-Authoritative).

