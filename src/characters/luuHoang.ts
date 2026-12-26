import * as THREE from 'three';
import type {
  CharacterAIBrain,
  CharacterBlueprint,
  PassiveModule,
  SkillDefinition,
} from '@/combat/CombatTypes';
import type { Fighter } from '@/combat/Fighter';

const FLAME_ORANGE = 0xf97316;
const BLAZE_GOLD = 0xfef08a;

export const ACCUMULATION_KEY = 'accumulation';
export const ACCUMULATION_MAX = 100;
export const ACCUMULATION_TIMER_KEY = 'accumulationTick';

export const IRON_BACK_TIMER_KEY = 'ironBackTimer';
export const IRON_BACK_DURATION = 4.5;

export const BLAZE_AURA_TIMER_KEY = 'blazeAuraTimer';
export const BLAZE_AURA_MAX_DURATION = 10.0;
export const BLAZE_STAMINA_DRAIN_PER_SEC = 20;

export function addAccumulation(fighter: Fighter, baseAmount: number): number {
  const isBlazing = fighter.getResource(BLAZE_AURA_TIMER_KEY, 0) > 0;
  const delta = isBlazing ? baseAmount * 2 : baseAmount;
  const next = Math.min(ACCUMULATION_MAX, fighter.getResource(ACCUMULATION_KEY, 0) + delta);
  fighter.setResource(ACCUMULATION_KEY, next);
  return next;
}

export function getIronBackReduction(stacks: number): number {
  const bonusSteps = Math.floor(Math.max(0, stacks) / 10);
  return Math.min(0.65, 0.2 + bonusSteps * 0.03);
}

/**
 * Đánh thường cường hóa <Nắm Đấm Toàn Lực>:
 * Kích hoạt khi <Tích Lũy> đạt 100 tầng — tiêu hao toàn bộ tầng để tung cú đấm cực hạn.
 */
const namDamToanLucSkill: SkillDefinition = {
  id: 'lh_nam_dam_toan_luc',
  name: 'Nắm Đấm Toàn Lực',
  slot: 'basic',
  description: 'Đòn đánh thường cường hóa khi đạt 100 tầng <Tích Lũy>: tiêu hao toàn bộ tầng gây sát thương hủy diệt.',
  cooldown: 0,
  totalDuration: 0.62,
  windupEnd: 0.22,
  activeEnd: 0.4,
  poiseArmor: true,
  enableTrail: 'BOTH',
  rootMotion: (t, dt, caster) =>
    t > 0.08 && t < 0.28 ? caster.forwardVector.multiplyScalar(14.5 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.78, torso: { x: 0.25, y: -1.0 }, shoulderR: { x: 0.4, y: -0.9, z: -0.5 }, elbowR: { x: 1.4 } } },
    { time: 0.2, pose: { pelvisY: 0.74, torso: { x: 0.35, y: -1.15 }, shoulderR: { x: 0.3, y: -1.1, z: -0.6 }, elbowR: { x: 1.55 } } },
    { time: 0.3, pose: { pelvisY: 0.86, torso: { x: 0.2, y: 1.05 }, shoulderR: { x: 1.55, y: 0.4, z: -0.1 }, elbowR: { x: 0.1 } } },
    { time: 0.62, pose: { pelvisY: 0.92, torso: { x: 0, y: 0 } } },
  ],
  events: [
    {
      time: 0.04,
      execute: ({ caster, world }) => {
        world.audio?.playCast(240, 920);
        world.vfx?.spawnChargeAura(caster.centerWorldPos, BLAZE_GOLD, 22, 2.8);
        world.vfx?.spawnTelegraphGlint(caster.centerWorldPos.clone().add(new THREE.Vector3(0, 0.7, 0)), 'unblockable');
      },
    },
    {
      time: 0.23,
      execute: ({ caster, world }) => {
        const stacks = caster.getResource(ACCUMULATION_KEY, 0);
        // Consume all stored <Tích Lũy> stacks
        caster.setResource(ACCUMULATION_KEY, 0);
        const totalDmg = Math.round(135 + stacks * 2.15);
        const impact = caster.centerWorldPos.clone().addScaledVector(caster.forwardVector, 1.9);

        world.audio?.playExplosion();
        world.addCameraShake(0.48, 0.34);
        world.vfx?.spawnShockwave(impact, BLAZE_GOLD, 5.2, 0.42, 0);
        world.vfx?.spawnGroundCrack(caster.body.position.clone().addScaledVector(caster.forwardVector, 2.1), 4.6, FLAME_ORANGE, 1.8);
        world.vfx?.spawnBurst(impact, FLAME_ORANGE, 34, 12.5, 1.35);

        world.applyShapeHit(
          caster,
          {
            kind: 'obb',
            center: impact,
            forward: caster.forwardVector,
            halfExtents: new THREE.Vector3(1.75, 1.6, 2.75),
          },
          {
            damage: totalDmg,
            poiseDamage: 78,
            knockback: caster.forwardVector.multiplyScalar(14.5).add(new THREE.Vector3(0, 4.2, 0)),
            hitstun: 0.55,
            stunDuration: 0.75,
            ultGainOnHit: 18,
            hitstop: 0.1,
            heavy: true,
            ignoreBlock: true,
            colorHex: BLAZE_GOLD,
            customTag: 'TOÀN LỰC!',
          },
        );
      },
    },
  ],
};

/** Đánh thường <Nắm Đấm>: cú đấm cực mạnh, cộng +10 tầng <Tích Lũy> */
const namDamBasic: SkillDefinition = {
  id: 'lh_nam_dam',
  name: 'Nắm Đấm',
  slot: 'basic',
  description: 'Tung cú đấm cực mạnh cận chiến và nhận +10 tầng <Tích Lũy>. Đạt 100 tầng tự nâng thành <Nắm Đấm Toàn Lực>.',
  cooldown: 0,
  totalDuration: 0.44,
  windupEnd: 0.12,
  activeEnd: 0.26,
  poiseArmor: true,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) =>
    t < 0.2 ? caster.forwardVector.multiplyScalar(6.5 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { torso: { y: -0.65 }, shoulderR: { x: 0.7, y: -0.7, z: -0.4 }, elbowR: { x: 1.25 } } },
    { time: 0.15, pose: { torso: { y: 0.72 }, shoulderR: { x: 1.5, y: 0.25, z: -0.1 }, elbowR: { x: 0.15 } } },
    { time: 0.44, pose: { torso: { y: 0 }, shoulderR: { x: 0.35 } } },
  ],
  events: [
    {
      time: 0.13,
      execute: ({ caster, world }) => {
        addAccumulation(caster, 10);
        world.audio?.playSwing(0.75);
        const punchPos = caster.centerWorldPos.clone().addScaledVector(caster.forwardVector, 1.55);
        world.vfx?.spawnBurst(punchPos, FLAME_ORANGE, 12, 7.5, 0.9);
        world.applyShapeHit(
          caster,
          {
            kind: 'obb',
            center: punchPos,
            forward: caster.forwardVector,
            halfExtents: new THREE.Vector3(1.1, 1.25, 1.75),
          },
          {
            damage: 86,
            poiseDamage: 36,
            knockback: caster.forwardVector.multiplyScalar(5.8),
            hitstun: 0.3,
            ultGainOnHit: 10,
            heavy: true,
            colorHex: FLAME_ORANGE,
          },
        );
      },
    },
  ],
};

/** Đòn đặc biệt <Tấm Lưng Vững Trãi>: +20 tầng <Tích Lũy> & giảm sát thương (20% + 3% mỗi 10 tầng) */
const tamLungVungTraiSkill: SkillDefinition = {
  id: 'lh_tam_lung_vung_trai',
  name: 'Tấm Lưng Vững Trãi',
  slot: 'E',
  description: 'Nhận +20 tầng <Tích Lũy>, dựng thế giảm 20% sát thương nhận phải (+3% mỗi 10 tầng <Tích Lũy>) trong 4.5s.',
  cooldown: 8.0,
  totalDuration: 0.44,
  windupEnd: 0.08,
  activeEnd: 0.3,
  poiseArmor: true,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.78, torso: { x: -0.15 }, shoulderL: { x: 1.0, z: 0.5 }, shoulderR: { x: 1.0, z: -0.5 } } },
    { time: 0.25, pose: { pelvisY: 0.82, torso: { x: 0.08 }, shoulderL: { x: 0.7, z: 0.4 }, shoulderR: { x: 0.7, z: -0.4 } } },
    { time: 0.44, pose: { pelvisY: 0.92, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.08,
      execute: ({ caster, world }) => {
        const stacks = addAccumulation(caster, 20);
        caster.setResource(IRON_BACK_TIMER_KEY, IRON_BACK_DURATION);
        caster.ultGauge = Math.min(100, caster.ultGauge + 12);
        const redPct = Math.round(getIronBackReduction(stacks) * 100);
        world.audio?.playCast(240, 520);
        world.vfx?.spawnShockwave(caster.body.position, FLAME_ORANGE, 3.6, 0.42);
        world.vfx?.spawnBurst(caster.centerWorldPos, BLAZE_GOLD, 18, 6.5, 0.95);
        world.spawnFloatingText(caster.centerWorldPos, `VỮNG TRÃI (-${redPct}%)`, '#fb923c');
      },
    },
  ],
};

/** Đòn tối thượng <Khí Thế Bừng Cháy>: +30 tầng, x2 tốc độ tích lũy, +100% sát thương, liên tục mất Stamina */
const khiTheBungChaySkill: SkillDefinition = {
  id: 'lh_khi_the_bung_chay',
  name: 'Khí Thế Bừng Cháy',
  slot: 'R',
  description:
    'Nhận +30 tầng <Tích Lũy>, kích hoạt buff tăng gấp đôi tốc độ <Tích Lũy> và +100% sát thương gây ra nhưng liên tục tiêu hao Thể Lực.',
  cooldown: 4.0,
  totalDuration: 0.56,
  windupEnd: 0.14,
  activeEnd: 0.4,
  poiseArmor: true,
  invulnerable: true,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.78, torso: { x: 0.25 }, shoulderL: { x: 0.5, z: 0.8 }, shoulderR: { x: 0.5, z: -0.8 } } },
    { time: 0.24, pose: { pelvisY: 0.98, torso: { x: -0.25 }, shoulderL: { x: 2.3, z: 0.6 }, shoulderR: { x: 2.3, z: -0.6 } } },
    { time: 0.56, pose: { pelvisY: 0.92, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.05,
      execute: ({ caster, world }) => {
        world.triggerUltCinematic(0.5);
        world.triggerUltCardEffect(caster);
        world.audio?.playExplosion();
        world.vfx?.spawnShockwave(caster.body.position, FLAME_ORANGE, 6.2, 0.55);
        world.vfx?.spawnBurst(caster.centerWorldPos, BLAZE_GOLD, 38, 12.5, 1.4);

        addAccumulation(caster, 30);
        caster.setResource(BLAZE_AURA_TIMER_KEY, BLAZE_AURA_MAX_DURATION);
        caster.stamina = Math.max(caster.stamina, caster.stats.maxStamina * 0.75);
        world.spawnFloatingText(caster.centerWorldPos, 'KHÍ THẾ BỪNG CHÁY!', '#fef08a');
      },
    },
  ],
};

/** Nội tại <Tích Lũy> + xử lý giảm sát thương <Tấm Lưng Vững Trãi> & buff <Khí Thế Bừng Cháy> */
const tichLuyPassive: PassiveModule = {
  id: 'tich_luy',
  name: 'Tích Lũy',
  description:
    'Mỗi giây nhận +1 tầng sức mạnh, đánh thường +10, đặc biệt +20, Ult +30 (tối đa 100 tầng). Đủ 100 tầng mở <Nắm Đấm Toàn Lực>.',
  onReset(fighter) {
    fighter.setResource(ACCUMULATION_KEY, 0);
    fighter.setResource(ACCUMULATION_TIMER_KEY, 0);
    fighter.setResource(IRON_BACK_TIMER_KEY, 0);
    fighter.setResource(BLAZE_AURA_TIMER_KEY, 0);
  },
  onUpdate(fighter, dt, world) {
    // 1. Tick Iron Back duration
    const ironBack = fighter.getResource(IRON_BACK_TIMER_KEY, 0);
    if (ironBack > 0) {
      fighter.setResource(IRON_BACK_TIMER_KEY, Math.max(0, ironBack - dt));
    }

    // 2. Tick Blazing Aura duration & continuous net Stamina drain (counteracts passive staminaRegen)
    let blazeTimer = fighter.getResource(BLAZE_AURA_TIMER_KEY, 0);
    if (blazeTimer > 0) {
      blazeTimer = Math.max(0, blazeTimer - dt);
      const effectiveDrain = fighter.stats.staminaRegen + BLAZE_STAMINA_DRAIN_PER_SEC;
      fighter.stamina = Math.max(0, fighter.stamina - effectiveDrain * dt);
      if (blazeTimer <= 0 || fighter.stamina <= 0) {
        fighter.setResource(BLAZE_AURA_TIMER_KEY, 0);
        world.spawnFloatingText(fighter.centerWorldPos, 'HẾT KHÍ THẾ', '#94a3b8');
      } else {
        fighter.setResource(BLAZE_AURA_TIMER_KEY, blazeTimer);
      }
    }

    // 3. +1 stack every 1s (x2 while Blazing Aura is active!)
    const isBlazing = fighter.getResource(BLAZE_AURA_TIMER_KEY, 0) > 0;
    const prevTick = fighter.getResource(ACCUMULATION_TIMER_KEY, 0) + dt * (isBlazing ? 2 : 1);
    if (prevTick >= 1.0) {
      const gained = Math.floor(prevTick);
      const curr = fighter.getResource(ACCUMULATION_KEY, 0);
      fighter.setResource(ACCUMULATION_KEY, Math.min(ACCUMULATION_MAX, curr + gained));
      fighter.setResource(ACCUMULATION_TIMER_KEY, prevTick - gained);
    } else {
      fighter.setResource(ACCUMULATION_TIMER_KEY, prevTick);
    }
  },
  getBasicAttackOverride(fighter) {
    return fighter.getResource(ACCUMULATION_KEY, 0) >= ACCUMULATION_MAX ? namDamToanLucSkill : null;
  },
  onModifyOutgoingHit(attacker, _target, payload) {
    if (attacker.getResource(BLAZE_AURA_TIMER_KEY, 0) > 0) {
      return {
        ...payload,
        damage: payload.damage * 2, // +100% outgoing damage during <Khí Thế Bừng Cháy>
      };
    }
    return payload;
  },
  onModifyIncomingHit(defender, _attacker, payload) {
    if (defender.getResource(IRON_BACK_TIMER_KEY, 0) > 0 && payload.damageType !== 'true') {
      const stacks = defender.getResource(ACCUMULATION_KEY, 0);
      const reduction = getIronBackReduction(stacks);
      return {
        ...payload,
        damage: Math.round(payload.damage * (1 - reduction)),
      };
    }
    return payload;
  },
  getHudState(fighter) {
    const stacks = Math.floor(fighter.getResource(ACCUMULATION_KEY, 0));
    const isBlazing = fighter.getResource(BLAZE_AURA_TIMER_KEY, 0) > 0;
    const hasIronBack = fighter.getResource(IRON_BACK_TIMER_KEY, 0) > 0;
    const badge = stacks >= ACCUMULATION_MAX
      ? 'TOÀN LỰC!'
      : isBlazing
        ? 'x2 BỪNG CHÁY'
        : hasIronBack
          ? `GIẢM ${Math.round(getIronBackReduction(stacks) * 100)}%`
          : undefined;
    return {
      name: 'Tích Lũy',
      valueText: `${stacks} / ${ACCUMULATION_MAX} tầng`,
      progressPct: (stacks / ACCUMULATION_MAX) * 100,
      colorCss: isBlazing ? '#fef08a' : '#f97316',
      badge,
    };
  },
};

const luuHoangAIBrain: CharacterAIBrain = (dt, ai, target, world, difficulty) => {
  const toTarget = new THREE.Vector3().subVectors(target.body.position, ai.body.position);
  const dist = Math.hypot(toTarget.x, toTarget.z);
  const dirXZ = dist > 1e-4 ? new THREE.Vector3(toTarget.x / dist, 0, toTarget.z / dist) : ai.forwardVector;

  if (ai.canAct()) {
    ai.faceDirection(dirXZ, 1 - Math.exp(-12 * dt));
  }

  const moveIntent = dist > 2.6 ? dirXZ.clone() : new THREE.Vector3();
  ai.setMoveIntent(moveIntent, dt);

  const aimDir = new THREE.Vector3().subVectors(target.centerWorldPos, ai.centerWorldPos).normalize();
  const aimPoint = target.body.position.clone();

  if (ai.ultGauge >= 100 && ai.cooldowns.R <= 0 && dist < 8.5) {
    if (ai.tryCastSkill('R', aimDir, aimPoint, world)) return;
  }

  if (ai.cooldowns.E <= 0 && dist < 6.5 && Math.random() < (difficulty === 'normal' ? 0.015 : 0.04)) {
    if (ai.tryCastSkill('E', aimDir, aimPoint, world)) return;
  }

  if (dist <= 3.3 && Math.random() < (difficulty === 'normal' ? 0.03 : difficulty === 'hard' ? 0.07 : 0.11)) {
    ai.tryBasicAttack(aimDir, aimPoint, world);
  }
};

export const LUU_HOANG_BLUEPRINT: CharacterBlueprint = {
  id: 'luu_hoang',
  name: 'Lưu Hoàng',
  title: 'Quyền Vương · Base Form',
  accentCss: '#f97316',
  card: {
    id: 'luu_hoang',
    name: 'Lưu Hoàng',
    epithet: 'Khí Thế Bừng Cháy (Base Form)',
    roleTag: 'VÕ GIẢ',
    loreQuote: 'Từng giây trôi qua, từng cú đấm vung ra — tất cả tích tụ cho một nắm đấm toàn lực.',
    defaultImagePath: '/cards/luu_hoang.png',
    accentHex: FLAME_ORANGE,
    accentCss: '#f97316',
    secondaryHex: BLAZE_GOLD,
    equipmentStyle: 'gauntlets',
  },
  visual: {
    id: 'luu_hoang',
    equipmentStyle: 'gauntlets',
    primaryColor: 0x2b1d14,
    secondaryColor: 0x120d0a,
    accentColor: FLAME_ORANGE,
  },
  stats: {
    maxHp: 1220,
    maxStamina: 130,
    staminaRegen: 26,
    maxPoise: 150,
    poiseRegen: 20,
    moveSpeed: 7.1,
    dashSpeed: 20.0,
    radius: 0.58,
    height: 1.9,
  },
  basicCombo: [namDamBasic],
  passive: tichLuyPassive,
  aiBrain: luuHoangAIBrain,
  skillSlots: [
    {
      key: 'E',
      label: 'ĐẶC BIỆT',
      skill: tamLungVungTraiSkill,
    },
    {
      key: 'R',
      label: 'TỐI THƯỢNG',
      skill: khiTheBungChaySkill,
      isUltimate: true,
      requiresFullUltGauge: true,
    },
  ],
};
