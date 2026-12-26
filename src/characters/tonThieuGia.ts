import * as THREE from 'three';
import type {
  CharacterAIBrain,
  CharacterBlueprint,
  CombatWorldAPI,
  PassiveModule,
  SkillDefinition,
} from '@/combat/CombatTypes';
import type { Fighter } from '@/combat/Fighter';

const ICE_BLUE = 0x38bdf8;
const FROST_WHITE = 0xe0f2fe;

export const QUIET_BUFF_KEY = 'quietLifeBonus'; // 0..0.32 (+32% damage)
export const FROST_STACKS_KEY = 'frostStacks'; // Stored on opponent: 0..100 -> Freeze!
export const FROST_SHOW_TIMER_KEY = 'frostShowTimer'; // Ultimate duration remaining (4.0s)
export const FROST_SHOW_TICK_KEY = 'frostShowTick';
export const FROST_SHOW_ORIGIN_X = 'frostShowX';
export const FROST_SHOW_ORIGIN_Z = 'frostShowZ';

export const FROST_FREEZE_THRESHOLD = 100;
export const FROST_SHOW_DURATION = 4.0;
export const FROST_SHOW_RADIUS = 8.5;

function applyFrostDebuff(target: Fighter, stacksToAdd: number, world: CombatWorldAPI): boolean {
  const prev = target.getResource(FROST_STACKS_KEY, 0);
  const next = prev + stacksToAdd;

  // Progressive chill slow as frost stacks accumulate
  const slowFactor = Math.max(0.55, 0.88 - Math.min(100, next) * 0.0033);
  target.applyExternalSlow(slowFactor, 2.0);

  if (next >= FROST_FREEZE_THRESHOLD) {
    target.setResource(FROST_STACKS_KEY, 0);
    world.vfx?.spawnShockwave(target.body.position, FROST_WHITE, 3.6, 0.42);
    world.vfx?.spawnBurst(target.centerWorldPos, ICE_BLUE, 24, 8.5, 1.1);
    world.spawnFloatingText(target.centerWorldPos.clone().add(new THREE.Vector3(0, 0.55, 0)), 'ĐÓNG BĂNG!', '#bae6fd');
    return true;
  }

  target.setResource(FROST_STACKS_KEY, next);
  return false;
}

/**
 * Nội tại <Cuộc Sống Thầm Lặng>:
 * - Buff kéo dài lượng sát thương gây ra của bản thân (tích dần tới +32%).
 * - Debuff làm chậm kẻ thù; dồn đủ 100 tầng băng sẽ tự động Đóng Băng kẻ thù.
 * - Khi <Màn Trình Diễn Băng Giá> đang diễn ra, gây sát thương hàn khí liên tục & địch nhận thêm +30% sát thương.
 */
const cuocSongThamLangPassive: PassiveModule = {
  id: 'cuoc_song_tham_lang',
  name: 'Cuộc Sống Thầm Lặng',
  description:
    'Tăng dần sát thương bản thân theo thời gian (tối đa +32%), đồng thời làm chậm và cộng dồn ấn băng để Đóng Băng kẻ thù.',
  onReset(fighter) {
    fighter.setResource(QUIET_BUFF_KEY, 0);
    fighter.setResource(FROST_SHOW_TIMER_KEY, 0);
    fighter.setResource(FROST_SHOW_TICK_KEY, 0);
  },
  onUpdate(fighter, dt, world) {
    // 1. Gradual Quiet Life damage buff (+4%/s up to +32%)
    const currBuff = fighter.getResource(QUIET_BUFF_KEY, 0);
    fighter.setResource(QUIET_BUFF_KEY, Math.min(0.32, currBuff + 0.04 * dt));

    // 2. Active Ultimate <Màn Trình Diễn Băng Giá> continuous frost field
    const showTimer = fighter.getResource(FROST_SHOW_TIMER_KEY, 0);
    if (showTimer > 0) {
      fighter.setResource(FROST_SHOW_TIMER_KEY, Math.max(0, showTimer - dt));
      const tick = fighter.getResource(FROST_SHOW_TICK_KEY, 0) + dt;
      if (tick >= 0.5) {
        fighter.setResource(FROST_SHOW_TICK_KEY, tick - 0.5);
        const ox = fighter.getResource(FROST_SHOW_ORIGIN_X, fighter.body.position.x);
        const oz = fighter.getResource(FROST_SHOW_ORIGIN_Z, fighter.body.position.z);
        const center = new THREE.Vector3(ox, 0.8, oz);
        world.vfx?.spawnShockwave(new THREE.Vector3(ox, 0, oz), ICE_BLUE, FROST_SHOW_RADIUS, 0.36);

        const enemy = world.getOpponentOf(fighter);
        if (enemy && enemy.isAlive) {
          const dist = Math.hypot(enemy.body.position.x - ox, enemy.body.position.z - oz);
          if (dist <= FROST_SHOW_RADIUS + enemy.body.radius) {
            const froze = applyFrostDebuff(enemy, 18, world);
            world.applyShapeHit(
              fighter,
              { kind: 'sphere', center, radius: FROST_SHOW_RADIUS },
              {
                damage: 24,
                poiseDamage: 12,
                knockback: new THREE.Vector3(0, 0, 0),
                hitstun: 0.1,
                stunDuration: froze ? 1.35 : undefined,
                ultGainOnHit: 0,
                damageType: 'magic',
                ignoreBlock: true,
                colorHex: ICE_BLUE,
                customTag: 'HÀN KHÍ',
              },
            );
          }
        }
      } else {
        fighter.setResource(FROST_SHOW_TICK_KEY, tick);
      }
    }
  },
  onModifyOutgoingHit(attacker, _target, payload) {
    const quietBonus = attacker.getResource(QUIET_BUFF_KEY, 0);
    const showBonus = attacker.getResource(FROST_SHOW_TIMER_KEY, 0) > 0 ? 0.3 : 0; // +30% during show!
    const mult = (1 + quietBonus) * (1 + showBonus);
    return {
      ...payload,
      damage: Math.round(payload.damage * mult),
    };
  },
  onAfterDealHit(attacker, target, report, world) {
    if (report.outcome === 'HIT' && report.finalDamage > 0 && attacker.getResource(FROST_SHOW_TIMER_KEY, 0) > 0) {
      // Extra subtle visual chill during performance
      world.vfx?.spawnBurst(target.centerWorldPos, FROST_WHITE, 5, 4.0, 0.55);
    }
  },
  getHudState(fighter) {
    const buffPct = Math.round(fighter.getResource(QUIET_BUFF_KEY, 0) * 100);
    const showLeft = fighter.getResource(FROST_SHOW_TIMER_KEY, 0);
    if (showLeft > 0) {
      return {
        name: 'Màn Trình Diễn',
        valueText: `${showLeft.toFixed(1)}s · +30% DMG ĐỊCH NHẬN`,
        progressPct: (showLeft / FROST_SHOW_DURATION) * 100,
        colorCss: '#e0f2fe',
        badge: 'BĂNG GIÁ',
      };
    }
    return {
      name: 'Cuộc Sống Thầm Lặng',
      valueText: `+${buffPct}% SÁT THƯƠNG`,
      progressPct: (buffPct / 32) * 100,
      colorCss: '#7dd3fc',
      badge: buffPct >= 32 ? 'TỐI ĐA' : 'ĐANG TÍCH',
    };
  },
};

/** Đánh thường <Giá Lạnh>: bắn cầu năng lượng băng, gắn ấn băng dồn tầng làm chậm & đóng băng */
const giaLanhBasic: SkillDefinition = {
  id: 'ttg_gia_lanh',
  name: 'Giá Lạnh',
  slot: 'basic',
  description: 'Bắn ấn băng hệ phép gây sát thương và cộng +28 tầng băng làm chậm (đủ 100 tầng tự Đóng Băng).',
  cooldown: 0,
  totalDuration: 0.4,
  windupEnd: 0.12,
  activeEnd: 0.24,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { torso: { y: -0.3 }, shoulderR: { x: 1.25, z: -0.15 } } },
    { time: 0.15, pose: { torso: { y: 0.25 }, shoulderR: { x: 1.55, z: -0.05 } } },
    { time: 0.4, pose: { torso: { y: 0 }, shoulderR: { x: 0.5 } } },
  ],
  events: [
    {
      time: 0.13,
      execute: ({ caster, world, aimDirection }) => {
        world.audio?.playCast(760, 1280);
        const dir = aimDirection.clone().normalize();
        const origin = caster.centerWorldPos.clone().addScaledVector(caster.forwardVector, 1.0);
        const enemy = world.getOpponentOf(caster);

        world.spawnProjectile({
          owner: caster,
          origin,
          direction: dir,
          speed: 31,
          radius: 0.34,
          maxRange: 26,
          colorHex: ICE_BLUE,
          shape: 'orb',
          payload: {
            damage: 44,
            poiseDamage: 14,
            knockback: dir.clone().setY(0).normalize().multiplyScalar(2.2),
            hitstun: 0.18,
            ultGainOnHit: 9,
            damageType: 'magic',
            colorHex: ICE_BLUE,
          },
        });

        // Pre-mark direct chill when target is inside forward close cone for responsive feel
        if (enemy && enemy.isAlive) {
          const toE = new THREE.Vector3().subVectors(enemy.centerWorldPos, caster.centerWorldPos);
          if (toE.length() <= 14 && toE.normalize().dot(dir) >= 0.88) {
            const froze = applyFrostDebuff(enemy, 28, world);
            if (froze) {
              world.applyShapeHit(
                caster,
                { kind: 'sphere', center: enemy.centerWorldPos, radius: 1.5 },
                {
                  damage: 28,
                  poiseDamage: 25,
                  knockback: new THREE.Vector3(),
                  hitstun: 0.2,
                  stunDuration: 1.35,
                  ultGainOnHit: 6,
                  damageType: 'magic',
                  colorHex: FROST_WHITE,
                  customTag: 'ĐÓNG BĂNG!',
                },
              );
            }
          }
        }
      },
    },
  ],
};

/** Đòn đặc biệt <Đóng Băng>: lập tức Đóng Băng kẻ thù trong tầm 13m */
const dongBangSkillE: SkillDefinition = {
  id: 'ttg_dong_bang',
  name: 'Đóng Băng',
  slot: 'E',
  description: 'Ngay lập tức kết tinh băng bao phủ và Đóng Băng kẻ thù 1.55s.',
  cooldown: 8.5,
  totalDuration: 0.5,
  windupEnd: 0.16,
  activeEnd: 0.34,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { pelvisY: 1.0, torso: { x: -0.1 }, shoulderR: { x: 2.1, z: -0.2 }, shoulderL: { x: 1.4, z: 0.2 } } },
    { time: 0.2, pose: { pelvisY: 0.94, torso: { x: 0.16 }, shoulderR: { x: 1.5, z: -0.05 } } },
    { time: 0.5, pose: { pelvisY: 0.96, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.17,
      execute: ({ caster, world, aimPoint }) => {
        const enemy = world.getOpponentOf(caster);
        const targetPos =
          enemy && enemy.isAlive && caster.body.position.distanceTo(enemy.body.position) <= 14.5
            ? enemy.body.position.clone()
            : aimPoint.clone();

        world.audio?.playCast(980, 420);
        world.vfx?.spawnShockwave(targetPos, FROST_WHITE, 3.8, 0.45);
        world.vfx?.spawnGroundCrack(targetPos, 3.6, ICE_BLUE, 1.8);
        world.vfx?.spawnBurst(targetPos.clone().add(new THREE.Vector3(0, 1.0, 0)), FROST_WHITE, 28, 9.0, 1.15);

        world.applyShapeHit(
          caster,
          { kind: 'sphere', center: targetPos.clone().add(new THREE.Vector3(0, 1.0, 0)), radius: 4.0 },
          {
            damage: 68,
            poiseDamage: 48,
            knockback: new THREE.Vector3(0, 0.5, 0),
            hitstun: 0.4,
            stunDuration: 1.55,
            ultGainOnHit: 16,
            damageType: 'magic',
            ignoreBlock: true,
            heavy: true,
            colorHex: FROST_WHITE,
            customTag: 'ĐÓNG BĂNG!',
          },
        );
      },
    },
  ],
};

/** Đòn tối thượng <Màn Trình Diễn Băng Giá>: AoE đóng băng + hàn khí liên tục + địch nhận thêm 30% sát thương */
const manTrinhDienBangGiaUlt: SkillDefinition = {
  id: 'ttg_man_trinh_dien_bang_gia',
  name: 'Màn Trình Diễn Băng Giá',
  slot: 'R',
  description:
    'Bùng nổ băng giá diện rộng Đóng Băng mọi mục tiêu, tạo vùng hàn khí gây sát thương liên tục 4s và khiến kẻ địch nhận thêm +30% sát thương.',
  cooldown: 4.0,
  totalDuration: 0.85,
  windupEnd: 0.24,
  activeEnd: 0.55,
  poiseArmor: true,
  invulnerable: true,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { pelvisY: 1.16, torso: { x: -0.2 }, shoulderR: { x: 2.6, z: -0.4 }, shoulderL: { x: 2.6, z: 0.4 } } },
    { time: 0.34, pose: { pelvisY: 1.24, torso: { x: -0.1 }, shoulderR: { x: 2.8, z: -0.6 }, shoulderL: { x: 2.8, z: 0.6 } } },
    { time: 0.85, pose: { pelvisY: 0.96, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.04,
      execute: ({ caster, world }) => {
        world.triggerUltCinematic(0.55);
        world.triggerUltCardEffect(caster);
        world.audio?.playCast(880, 1650);
        world.vfx?.spawnChargeAura(caster.centerWorldPos, FROST_WHITE, 28, 3.6);
        world.vfx?.spawnTelegraphGlint(caster.centerWorldPos.clone().add(new THREE.Vector3(0, 1.0, 0)), 'unblockable');
      },
    },
    {
      time: 0.26,
      execute: ({ caster, world }) => {
        const center = caster.body.position.clone();
        caster.setResource(FROST_SHOW_TIMER_KEY, FROST_SHOW_DURATION);
        caster.setResource(FROST_SHOW_TICK_KEY, 0);
        caster.setResource(FROST_SHOW_ORIGIN_X, center.x);
        caster.setResource(FROST_SHOW_ORIGIN_Z, center.z);

        world.audio?.playExplosion();
        world.addCameraShake(0.42, 0.38);
        world.vfx?.spawnGroundCrack(center, FROST_SHOW_RADIUS, ICE_BLUE, FROST_SHOW_DURATION);
        world.vfx?.spawnShockwave(center, FROST_WHITE, FROST_SHOW_RADIUS, 0.6);
        world.vfx?.spawnBurst(caster.centerWorldPos, FROST_WHITE, 42, 13.5, 1.35);

        world.applyShapeHit(
          caster,
          { kind: 'sphere', center: center.clone().add(new THREE.Vector3(0, 1.0, 0)), radius: FROST_SHOW_RADIUS },
          {
            damage: 112,
            poiseDamage: 65,
            knockback: new THREE.Vector3(0, 2.0, 0),
            hitstun: 0.5,
            stunDuration: 1.5,
            ultGainOnHit: 0,
            damageType: 'magic',
            unblockable: true,
            heavy: true,
            colorHex: FROST_WHITE,
            customTag: 'BĂNG GIÁ!',
          },
        );
      },
    },
  ],
};

const tonThieuGiaAIBrain: CharacterAIBrain = (dt, ai, target, world, difficulty) => {
  const toTarget = new THREE.Vector3().subVectors(target.body.position, ai.body.position);
  const dist = Math.hypot(toTarget.x, toTarget.z);
  const dirXZ = dist > 1e-4 ? new THREE.Vector3(toTarget.x / dist, 0, toTarget.z / dist) : ai.forwardVector;

  if (ai.canAct()) {
    ai.faceDirection(dirXZ, 1 - Math.exp(-12 * dt));
  }

  // Graceful noble kiting spacing (7m - 12m)
  const moveIntent = new THREE.Vector3();
  if (dist > 12) moveIntent.add(dirXZ);
  else if (dist < 6.5) moveIntent.sub(dirXZ);
  ai.setMoveIntent(moveIntent, dt);

  const aimDir = new THREE.Vector3().subVectors(target.centerWorldPos, ai.centerWorldPos).normalize();
  const aimPoint = target.body.position.clone();

  if (ai.ultGauge >= 100 && ai.cooldowns.R <= 0 && dist <= FROST_SHOW_RADIUS) {
    if (ai.tryCastSkill('R', aimDir, aimPoint, world)) return;
  }

  if (ai.cooldowns.E <= 0 && dist <= 13.5 && Math.random() < (difficulty === 'normal' ? 0.02 : 0.05)) {
    if (ai.tryCastSkill('E', aimDir, aimPoint, world)) return;
  }

  if (dist <= 20 && Math.random() < (difficulty === 'normal' ? 0.03 : difficulty === 'hard' ? 0.065 : 0.1)) {
    ai.tryBasicAttack(aimDir, aimPoint, world);
  }
};

export const TON_THIEU_GIA_BLUEPRINT: CharacterBlueprint = {
  id: 'ton_thieu_gia',
  name: 'Tôn Thiếu Gia',
  title: 'Băng Pháp Quý Tộc · Base Form',
  accentCss: '#7dd3fc',
  card: {
    id: 'ton_thieu_gia',
    name: 'Tôn Thiếu Gia',
    epithet: 'Cuộc Sống Thầm Lặng (Base Form)',
    roleTag: 'BĂNG PHÁP',
    loreQuote: 'Âm thầm quan sát, lặng lẽ đóng băng — một màn trình diễn băng giá kết thúc tất cả.',
    defaultImagePath: '/cards/ton_thieu_gia.png',
    accentHex: ICE_BLUE,
    accentCss: '#7dd3fc',
    secondaryHex: FROST_WHITE,
    equipmentStyle: 'arcanist',
  },
  visual: {
    id: 'ton_thieu_gia',
    equipmentStyle: 'arcanist',
    primaryColor: 0x0f253d,
    secondaryColor: 0x071324,
    accentColor: ICE_BLUE,
  },
  stats: {
    maxHp: 960,
    maxStamina: 110,
    staminaRegen: 28,
    maxPoise: 95,
    poiseRegen: 16,
    moveSpeed: 7.2,
    dashSpeed: 20.5,
    radius: 0.52,
    height: 1.85,
  },
  basicCombo: [giaLanhBasic],
  passive: cuocSongThamLangPassive,
  aiBrain: tonThieuGiaAIBrain,
  skillSlots: [
    {
      key: 'E',
      label: 'ĐẶC BIỆT',
      skill: dongBangSkillE,
    },
    {
      key: 'R',
      label: 'TỐI THƯỢNG',
      skill: manTrinhDienBangGiaUlt,
      isUltimate: true,
      requiresFullUltGauge: true,
    },
  ],
};

