import * as THREE from 'three';
import type {
  CharacterAIBrain,
  CharacterBlueprint,
  PassiveModule,
  SkillDefinition,
} from '@/combat/CombatTypes';
import type { Fighter } from '@/combat/Fighter';

const BLOOD_RED = 0xdc2626;
const CRIMSON_LIGHT = 0xfca5a5;

export const BLOOD_METER_KEY = 'bloodMeter'; // 0..100
export const BLOOD_METER_MAX = 100;
export const BLOOD_EMPOWER_THRESHOLD = 30;
export const BLOOD_FRENZY_MIN_CAST = 40;

export const FRENZY_ACTIVE_KEY = 'bloodFrenzyActive'; // 1 = active, 0 = off
export const FRENZY_DRAIN_PER_SEC = 14;
export const FRENZY_MITIGATION_STACKS_KEY = 'frenzyMitigationStacks'; // +5% each hit, cap 45%

function addBlood(fighter: Fighter, amount: number): number {
  const next = Math.min(BLOOD_METER_MAX, fighter.getResource(BLOOD_METER_KEY, 0) + amount);
  fighter.setResource(BLOOD_METER_KEY, next);
  return next;
}

/**
 * Nội tại <Ăn No Uống Say>:
 * - Hút máu từ đối thủ (hoặc máu bản thân) chuyển thành thanh Huyết Nội Tại (0..100).
 * - Khi >= 30 (Cường Hóa): tăng sát thương (+15%..+35%) & giảm sát thương nhận vào (15%..30%).
 * - Trong <Cuồng Huyết>: tiêu hao nội tại liên tục, +45% sát thương, càng đánh càng tăng % miễn thương,
 *   mỗi khi mục tiêu ngã xuống hồi 10% máu đã mất.
 */
const anNoUongSayPassive: PassiveModule = {
  id: 'an_no_uong_say',
  name: 'Ăn No Uống Say',
  description:
    'Hút máu chuyển thành thanh Nội Tại (0..100). Đạt ≥30 bước vào Cường Hóa tăng sát thương & kháng sát thương.',
  onReset(fighter) {
    fighter.setResource(BLOOD_METER_KEY, 0);
    fighter.setResource(FRENZY_ACTIVE_KEY, 0);
    fighter.setResource(FRENZY_MITIGATION_STACKS_KEY, 0);
  },
  onUpdate(fighter, dt, world) {
    if (fighter.getResource(FRENZY_ACTIVE_KEY, 0) > 0) {
      const next = Math.max(0, fighter.getResource(BLOOD_METER_KEY, 0) - FRENZY_DRAIN_PER_SEC * dt);
      fighter.setResource(BLOOD_METER_KEY, next);
      if (next <= 0) {
        fighter.setResource(FRENZY_ACTIVE_KEY, 0);
        fighter.setResource(FRENZY_MITIGATION_STACKS_KEY, 0);
        world.spawnFloatingText(fighter.centerWorldPos, 'HẾT CUỒNG HUYẾT', '#94a3b8');
      }
    }
  },
  onModifyOutgoingHit(attacker, _target, payload) {
    const blood = attacker.getResource(BLOOD_METER_KEY, 0);
    const frenzy = attacker.getResource(FRENZY_ACTIVE_KEY, 0) > 0;
    let mult = 1.0;

    if (frenzy) {
      mult = 1.45;
    } else if (blood >= BLOOD_EMPOWER_THRESHOLD) {
      const t = (blood - BLOOD_EMPOWER_THRESHOLD) / (BLOOD_METER_MAX - BLOOD_EMPOWER_THRESHOLD);
      mult = 1.15 + t * 0.2; // +15% to +35%
    }

    return {
      ...payload,
      damage: Math.round(payload.damage * mult),
    };
  },
  onModifyIncomingHit(defender, _attacker, payload) {
    if (payload.damageType === 'true') return payload;
    const blood = defender.getResource(BLOOD_METER_KEY, 0);
    const frenzy = defender.getResource(FRENZY_ACTIVE_KEY, 0) > 0;
    let mitigation = 0;

    if (frenzy) {
      const stacks = defender.getResource(FRENZY_MITIGATION_STACKS_KEY, 0);
      mitigation = Math.min(0.45, stacks * 0.05);
    } else if (blood >= BLOOD_EMPOWER_THRESHOLD) {
      const t = (blood - BLOOD_EMPOWER_THRESHOLD) / (BLOOD_METER_MAX - BLOOD_EMPOWER_THRESHOLD);
      mitigation = 0.15 + t * 0.15; // 15% to 30%
    }

    return mitigation > 0
      ? { ...payload, damage: Math.round(payload.damage * (1 - mitigation)) }
      : payload;
  },
  onAfterDealHit(attacker, target, report, world) {
    if (report.outcome !== 'HIT' || report.finalDamage <= 0) return;

    if (attacker.getResource(FRENZY_ACTIVE_KEY, 0) > 0) {
      const nextStacks = Math.min(9, attacker.getResource(FRENZY_MITIGATION_STACKS_KEY, 0) + 1);
      attacker.setResource(FRENZY_MITIGATION_STACKS_KEY, nextStacks);
    }

    // Kill trigger: recover 10% of missing HP!
    if (!target.isAlive) {
      const missing = Math.max(0, attacker.stats.maxHp - attacker.hp);
      const heal = Math.round(missing * 0.1);
      if (heal > 0) {
        attacker.hp = Math.min(attacker.stats.maxHp, attacker.hp + heal);
        world.spawnFloatingText(attacker.centerWorldPos, `HUYẾT PHỤC +${heal} HP`, '#4ade80');
      }
    }
  },
  getHudState(fighter) {
    const blood = Math.floor(fighter.getResource(BLOOD_METER_KEY, 0));
    const frenzy = fighter.getResource(FRENZY_ACTIVE_KEY, 0) > 0;
    const stacks = fighter.getResource(FRENZY_MITIGATION_STACKS_KEY, 0);
    if (frenzy) {
      return {
        name: 'Cuồng Huyết',
        valueText: `${blood}% · MIỄN ${Math.min(45, stacks * 5)}%`,
        progressPct: (blood / BLOOD_METER_MAX) * 100,
        colorCss: '#ef4444',
        badge: 'CUỒNG NỘ',
      };
    }
    const empowered = blood >= BLOOD_EMPOWER_THRESHOLD;
    return {
      name: 'Ăn No Uống Say',
      valueText: `${blood} / ${BLOOD_METER_MAX}`,
      progressPct: (blood / BLOOD_METER_MAX) * 100,
      colorCss: empowered ? '#fca5a5' : '#dc2626',
      badge: empowered ? 'CƯỜNG HÓA' : undefined,
    };
  },
};

/** Đánh thường <Xin Tí Máu>: gây sát thương, hút nhẹ HP và chuyển hóa thành Nội Tại */
const xinTiMauBasic: SkillDefinition = {
  id: 'nt_xin_ti_mau',
  name: 'Xin Tí Máu',
  slot: 'basic',
  description: 'Đánh cận chiến hút máu đối phương (+18 HP) và chuyển hóa thành +18 Nội Tại <Ăn No Uống Say>.',
  cooldown: 0,
  totalDuration: 0.42,
  windupEnd: 0.12,
  activeEnd: 0.25,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) =>
    t < 0.2 ? caster.forwardVector.multiplyScalar(6.0 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { torso: { y: -0.65 }, shoulderR: { x: 0.55, y: -0.9, z: -0.5 } } },
    { time: 0.15, pose: { torso: { y: 0.78 }, shoulderR: { x: 1.35, y: 0.55, z: -0.15 } } },
    { time: 0.42, pose: { torso: { y: 0 }, shoulderR: { x: 0.35 } } },
  ],
  events: [
    {
      time: 0.13,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(0.88);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, BLOOD_RED, 2.75, 0.12);
        const report = world.applyShapeHit(
          caster,
          {
            kind: 'sector',
            origin: caster.centerWorldPos,
            forward: caster.forwardVector,
            radius: 2.9,
            angleRad: Math.PI * 0.74,
            halfHeight: 1.35,
          },
          {
            damage: 62,
            poiseDamage: 24,
            knockback: caster.forwardVector.multiplyScalar(3.2),
            hitstun: 0.24,
            ultGainOnHit: 0,
            colorHex: BLOOD_RED,
          },
        );
        if (report && report.outcome === 'HIT') {
          caster.hp = Math.min(caster.stats.maxHp, caster.hp + 18);
          addBlood(caster, 18);
        }
      },
    },
  ],
};

/** Đòn đặc biệt <Chấp Nhận Đánh Đổi>: có mục tiêu -> lao tới hút máu; không có -> tự tiêu hóa máu để cường hóa */
const chapNhanDanhDoiSkillE: SkillDefinition = {
  id: 'nt_chap_nhan_danh_doi',
  name: 'Chấp Nhận Đánh Đổi',
  slot: 'E',
  description: 'Có mục tiêu (≤10m): điên cuồng lao vào đánh hồi +55 HP & +30 Nội Tại. Không có mục tiêu: hiến tế 10% máu tối đa đổi +40 Nội Tại.',
  cooldown: 6.5,
  totalDuration: 0.52,
  windupEnd: 0.1,
  activeEnd: 0.32,
  poiseArmor: true,
  enableTrail: 'BOTH',
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.76, torso: { x: 0.35, y: -0.7 }, shoulderR: { x: 0.6, z: -0.6 } } },
    { time: 0.22, pose: { pelvisY: 0.84, torso: { x: 0.25, y: 0.9 }, shoulderR: { x: 1.5, z: -0.1 }, shoulderL: { x: 1.3, z: 0.1 } } },
    { time: 0.52, pose: { pelvisY: 0.92, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.11,
      execute: ({ caster, world }) => {
        const enemy = world.getOpponentOf(caster);
        const hasTargetInRange =
          enemy && enemy.isAlive && caster.body.position.distanceTo(enemy.body.position) <= 10.5;

        if (hasTargetInRange && enemy) {
          // Ferocious rush toward target to feed!
          const toTarget = new THREE.Vector3().subVectors(enemy.body.position, caster.body.position).setY(0).normalize();
          const dest = enemy.body.position.clone().addScaledVector(toTarget, -1.7);
          const r = Math.hypot(dest.x, dest.z);
          if (r > world.arenaRadius - 1) dest.multiplyScalar((world.arenaRadius - 1) / r);
          caster.body.position.set(dest.x, enemy.body.position.y, dest.z);
          caster.faceDirection(toTarget, 1.0);

          world.audio?.playHit(true);
          world.vfx?.spawnShockwave(caster.body.position, BLOOD_RED, 3.6, 0.34);
          world.vfx?.spawnBurst(enemy.centerWorldPos, BLOOD_RED, 22, 8.5, 1.1);

          const report = world.applyShapeHit(
            caster,
            { kind: 'sphere', center: caster.centerWorldPos.clone().addScaledVector(caster.forwardVector, 1.2), radius: 3.1 },
            {
              damage: 96,
              poiseDamage: 42,
              knockback: toTarget.multiplyScalar(6.0),
              hitstun: 0.35,
              ultGainOnHit: 0,
              heavy: true,
              colorHex: BLOOD_RED,
              customTag: 'HÚT HUYẾT!',
            },
          );
          if (report && report.outcome === 'HIT') {
            caster.hp = Math.min(caster.stats.maxHp, caster.hp + 55);
            addBlood(caster, 30);
            world.spawnFloatingText(caster.centerWorldPos, '+55 HP · +30 HUYẾT', '#4ade80');
          }
        } else {
          // Self-sacrifice to empower when no target is in range!
          const selfCost = Math.round(caster.stats.maxHp * 0.1);
          caster.hp = Math.max(1, caster.hp - selfCost);
          addBlood(caster, 40);
          world.audio?.playCast(180, 420);
          world.vfx?.spawnShockwave(caster.body.position, CRIMSON_LIGHT, 3.8, 0.42);
          world.vfx?.spawnBurst(caster.centerWorldPos, BLOOD_RED, 20, 7.0, 1.0);
          world.spawnFloatingText(caster.centerWorldPos, `-${selfCost} HP → +40 HUYẾT`, '#fca5a5');
        }
      },
    },
  ],
};

/** Đòn tối thượng <Cuồng Huyết>: giải phóng toàn bộ thanh nội tại vào trạng thái Cuồng Nộ */
const cuongHuyetUlt: SkillDefinition = {
  id: 'nt_cuong_huyet',
  name: 'Cuồng Huyết',
  slot: 'R',
  description:
    'Giải phóng thanh Nội Tại (yêu cầu ≥40) bước vào Cuồng Nộ: tăng +45% sát thương, càng đánh càng tăng % miễn thương (tối đa 45%), hạ mục tiêu hồi 10% máu đã mất.',
  cooldown: 4.0,
  totalDuration: 0.56,
  windupEnd: 0.14,
  activeEnd: 0.4,
  poiseArmor: true,
  invulnerable: true,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.78, torso: { x: 0.28 }, shoulderL: { x: 0.5, z: 0.8 }, shoulderR: { x: 0.5, z: -0.8 } } },
    { time: 0.24, pose: { pelvisY: 0.98, torso: { x: -0.25 }, shoulderL: { x: 2.35, z: 0.6 }, shoulderR: { x: 2.35, z: -0.6 } } },
    { time: 0.56, pose: { pelvisY: 0.92, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.05,
      execute: ({ caster, world }) => {
        world.triggerUltCinematic(0.5);
        world.triggerUltCardEffect(caster);
        world.audio?.playExplosion();
        world.vfx?.spawnShockwave(caster.body.position, BLOOD_RED, 6.5, 0.55);
        world.vfx?.spawnBurst(caster.centerWorldPos, CRIMSON_LIGHT, 36, 12.0, 1.35);

        caster.setResource(FRENZY_ACTIVE_KEY, 1);
        caster.setResource(FRENZY_MITIGATION_STACKS_KEY, 1);
        world.spawnFloatingText(caster.centerWorldPos, 'CUỒNG HUYẾT!', '#ef4444');
      },
    },
  ],
};

const nguyenTanAIBrain: CharacterAIBrain = (dt, ai, target, world, difficulty) => {
  const toTarget = new THREE.Vector3().subVectors(target.body.position, ai.body.position);
  const dist = Math.hypot(toTarget.x, toTarget.z);
  const dirXZ = dist > 1e-4 ? new THREE.Vector3(toTarget.x / dist, 0, toTarget.z / dist) : ai.forwardVector;

  if (ai.canAct()) {
    ai.faceDirection(dirXZ, 1 - Math.exp(-13 * dt));
  }

  const moveIntent = dist > 2.5 ? dirXZ.clone() : new THREE.Vector3();
  ai.setMoveIntent(moveIntent, dt);

  const aimDir = new THREE.Vector3().subVectors(target.centerWorldPos, ai.centerWorldPos).normalize();
  const aimPoint = target.body.position.clone();

  const blood = ai.getResource(BLOOD_METER_KEY, 0);
  const frenzy = ai.getResource(FRENZY_ACTIVE_KEY, 0) > 0;

  if (!frenzy && blood >= 60 && ai.cooldowns.R <= 0) {
    if (ai.tryCastSkill('R', aimDir, aimPoint, world)) return;
  }

  if (ai.cooldowns.E <= 0 && dist <= 10.2 && Math.random() < (difficulty === 'normal' ? 0.02 : 0.055)) {
    if (ai.tryCastSkill('E', aimDir, aimPoint, world)) return;
  }

  if (dist <= 3.1 && Math.random() < (difficulty === 'normal' ? 0.035 : difficulty === 'hard' ? 0.075 : 0.12)) {
    ai.tryBasicAttack(aimDir, aimPoint, world);
  }
};

export const NGUYEN_TAN_BLUEPRINT: CharacterBlueprint = {
  id: 'nguyen_tan',
  name: 'Nguyên Tấn',
  title: 'Huyết Chiến · Base Form',
  accentCss: '#ef4444',
  card: {
    id: 'nguyen_tan',
    name: 'Nguyên Tấn',
    epithet: 'Ăn No Uống Say (Base Form)',
    roleTag: 'HUYẾT CHIẾN',
    loreQuote: 'Máu của địch, hay máu của chính ta — tất cả đều là nhiên liệu cho Cuồng Huyết.',
    defaultImagePath: '/cards/nguyen_tan.png',
    accentHex: BLOOD_RED,
    accentCss: '#ef4444',
    secondaryHex: CRIMSON_LIGHT,
    equipmentStyle: 'gauntlets',
  },
  visual: {
    id: 'nguyen_tan',
    equipmentStyle: 'gauntlets',
    primaryColor: 0x2d0f12,
    secondaryColor: 0x120608,
    accentColor: BLOOD_RED,
  },
  stats: {
    maxHp: 1180,
    maxStamina: 120,
    staminaRegen: 27,
    maxPoise: 140,
    poiseRegen: 18,
    moveSpeed: 7.3,
    dashSpeed: 20.5,
    radius: 0.56,
    height: 1.88,
  },
  basicCombo: [xinTiMauBasic],
  passive: anNoUongSayPassive,
  aiBrain: nguyenTanAIBrain,
  skillSlots: [
    {
      key: 'E',
      label: 'ĐẶC BIỆT',
      skill: chapNhanDanhDoiSkillE,
    },
    {
      key: 'R',
      label: 'TỐI THƯỢNG',
      skill: cuongHuyetUlt,
      isUltimate: true,
      requiresFullUltGauge: false,
      canCast: (caster) =>
        caster.getResource(FRENZY_ACTIVE_KEY, 0) <= 0 &&
        caster.getResource(BLOOD_METER_KEY, 0) >= BLOOD_FRENZY_MIN_CAST,
      getHudStatus: (caster) => {
        const blood = caster.getResource(BLOOD_METER_KEY, 0);
        const frenzy = caster.getResource(FRENZY_ACTIVE_KEY, 0) > 0;
        if (frenzy) return { ready: false, text: 'ACTIVE' };
        return {
          ready: blood >= BLOOD_FRENZY_MIN_CAST,
          text: `${Math.floor(blood)}/${BLOOD_FRENZY_MIN_CAST}`,
        };
      },
    },
  ],
};

