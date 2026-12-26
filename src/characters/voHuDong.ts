import * as THREE from 'three';
import type {
  CharacterAIBrain,
  CharacterBlueprint,
  PassiveModule,
  SkillDefinition,
} from '@/combat/CombatTypes';

const VOID_CRIMSON = 0xf43f5e;
const ROSE_EDGE = 0xfda4af;

export const BLEED_TIMER_KEY = 'bleedTimer';
export const BLEED_TICK_KEY = 'bleedTick';
export const BLEED_DURATION = 4.0;
export const BLEED_TICK_INTERVAL = 0.5;
export const BLEED_DAMAGE_PER_TICK = 18;

/**
 * Nội tại <Nhắm Trúng Điểm Yếu>:
 * - Mọi đòn đánh luôn gây Sát Thương Chí Mạng.
 * - Khiến kẻ địch bị Chảy Máu liên tục (mất máu theo thời gian sau khi dính đòn).
 */
const nhamTrungDiemYeuPassive: PassiveModule = {
  id: 'nham_trung_diem_yeu',
  name: 'Nhắm Trúng Điểm Yếu',
  description: 'Mọi đòn đánh luôn gây Chí Mạng và khiến kẻ địch Chảy Máu liên tục (4s) sau khi dính đòn.',
  onReset(fighter) {
    fighter.setResource(BLEED_TICK_KEY, 0);
  },
  onUpdate(fighter, dt, world) {
    const enemy = world.getOpponentOf(fighter);
    if (!enemy || !enemy.isAlive) return;

    const bleedTimer = enemy.getResource(BLEED_TIMER_KEY, 0);
    if (bleedTimer <= 0) return;

    enemy.setResource(BLEED_TIMER_KEY, Math.max(0, bleedTimer - dt));
    const tick = fighter.getResource(BLEED_TICK_KEY, 0) + dt;
    if (tick >= BLEED_TICK_INTERVAL) {
      fighter.setResource(BLEED_TICK_KEY, tick - BLEED_TICK_INTERVAL);
      enemy.hp = Math.max(0, enemy.hp - BLEED_DAMAGE_PER_TICK);
      world.vfx?.spawnBurst(enemy.centerWorldPos, VOID_CRIMSON, 6, 4.5, 0.55);
      world.spawnFloatingText(
        enemy.centerWorldPos.clone().add(new THREE.Vector3(0, 0.35, 0)),
        `CHẢY MÁU -${BLEED_DAMAGE_PER_TICK}`,
        '#fb7185',
      );
    } else {
      fighter.setResource(BLEED_TICK_KEY, tick);
    }
  },
  onModifyOutgoingHit(_attacker, _target, payload) {
    return {
      ...payload,
      isCrit: true,
      critMultiplier: payload.critMultiplier ?? 1.5,
    };
  },
  onAfterDealHit(_attacker, target, report, world) {
    if (report.outcome === 'HIT' && report.finalDamage > 0 && target.isAlive) {
      target.setResource(BLEED_TIMER_KEY, BLEED_DURATION);
      world.vfx?.spawnBurst(target.centerWorldPos, VOID_CRIMSON, 5, 4.0, 0.5);
    }
  },
  getHudState(fighter) {
    return {
      name: 'Nhắm Trúng Điểm Yếu',
      valueText: '100% CRIT · BLEED',
      progressPct: fighter.ultGauge,
      colorCss: '#fb7185',
      badge: 'ĐIỂM YẾU',
    };
  },
};

/** Đánh thường <Dao Găm>: đánh cực nhanh 2 đòn liên tiếp trong 1 lần bấm */
const daoGamBasic: SkillDefinition = {
  id: 'vhd_dao_gam',
  name: 'Dao Găm',
  slot: 'basic',
  description: 'Đâm và chém cực nhanh 2 đòn song đao liên tiếp trong 1 lần đánh (luôn Chí Mạng & gây Chảy Máu).',
  cooldown: 0,
  totalDuration: 0.34,
  windupEnd: 0.06,
  activeEnd: 0.24,
  enableTrail: 'BOTH',
  rootMotion: (t, dt, caster) =>
    t < 0.2 ? caster.forwardVector.multiplyScalar(7.2 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.82, torso: { x: 0.25, y: -0.7 }, shoulderR: { x: 0.6, y: -0.9, z: -0.5 } } },
    { time: 0.12, pose: { pelvisY: 0.82, torso: { x: 0.25, y: 0.75 }, shoulderR: { x: 1.2, y: 0.9, z: -0.2 } } },
    { time: 0.22, pose: { pelvisY: 0.82, torso: { x: 0.25, y: -0.8 }, shoulderL: { x: 1.2, y: -0.9, z: 0.2 } } },
    { time: 0.34, pose: { pelvisY: 0.85, torso: { x: 0.2, y: 0 } } },
  ],
  events: [
    {
      time: 0.08,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(1.55);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, VOID_CRIMSON, 2.35, 0.22);
        world.applyShapeHit(
          caster,
          {
            kind: 'sector',
            origin: caster.centerWorldPos,
            forward: caster.forwardVector,
            radius: 2.65,
            angleRad: Math.PI * 0.7,
            halfHeight: 1.25,
          },
          {
            damage: 24,
            poiseDamage: 8,
            knockback: caster.forwardVector.multiplyScalar(1.5),
            hitstun: 0.16,
            ultGainOnHit: 5,
            colorHex: VOID_CRIMSON,
          },
        );
      },
    },
    {
      time: 0.19,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(1.7);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, ROSE_EDGE, 2.45, -0.25);
        world.applyShapeHit(
          caster,
          {
            kind: 'sector',
            origin: caster.centerWorldPos,
            forward: caster.forwardVector,
            radius: 2.7,
            angleRad: Math.PI * 0.72,
            halfHeight: 1.25,
          },
          {
            damage: 24,
            poiseDamage: 9,
            knockback: caster.forwardVector.multiplyScalar(2.0),
            hitstun: 0.18,
            ultGainOnHit: 5,
            colorHex: ROSE_EDGE,
          },
        );
      },
    },
  ],
};

/** Đòn đặc biệt <Phán Đoán Chính Xác>: đột kích tức thời gây sát thương chí mạng & hồi máu */
const phanDoanChinhXacSkillE: SkillDefinition = {
  id: 'vhd_phan_doan_chinh_xac',
  name: 'Phán Đoán Chính Xác',
  slot: 'E',
  description: 'Lập tức đột kích tới mục tiêu gây sát thương Chí Mạng (x1.75), gây Chảy Máu và hồi +110 HP cho bản thân.',
  cooldown: 6.5,
  totalDuration: 0.42,
  windupEnd: 0.08,
  activeEnd: 0.24,
  invulnerable: true,
  enableTrail: 'BOTH',
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.72, torso: { x: 0.48 }, shoulderR: { x: -0.6 }, shoulderL: { x: -0.6 } } },
    { time: 0.16, pose: { pelvisY: 0.86, torso: { x: 0.2, y: 1.1 }, shoulderR: { x: 1.35, y: 0.9 }, shoulderL: { x: 1.35, y: -0.9 } } },
    { time: 0.42, pose: { pelvisY: 0.85, torso: { x: 0.2, y: 0 } } },
  ],
  events: [
    {
      time: 0.07,
      execute: ({ caster, world }) => {
        world.audio?.playDash();
        world.vfx?.spawnAfterimage(caster.body.position, caster.facingYaw, VOID_CRIMSON, 0.35);

        const enemy = world.getOpponentOf(caster);
        if (enemy && enemy.isAlive && caster.body.position.distanceTo(enemy.body.position) <= 13) {
          const toTarget = new THREE.Vector3().subVectors(enemy.body.position, caster.body.position).setY(0).normalize();
          const dest = enemy.body.position.clone().addScaledVector(toTarget, -1.65);
          const r = Math.hypot(dest.x, dest.z);
          if (r > world.arenaRadius - 1) dest.multiplyScalar((world.arenaRadius - 1) / r);
          caster.body.position.set(dest.x, enemy.body.position.y, dest.z);
          caster.faceDirection(toTarget, 1.0);
        } else {
          const dest = caster.body.position.clone().addScaledVector(caster.forwardVector, 7.5);
          const r = Math.hypot(dest.x, dest.z);
          if (r > world.arenaRadius - 1) dest.multiplyScalar((world.arenaRadius - 1) / r);
          caster.body.position.set(dest.x, caster.body.position.y, dest.z);
        }
      },
    },
    {
      time: 0.14,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(1.3);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, ROSE_EDGE, 3.2, 0.45);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, VOID_CRIMSON, 3.2, -0.45);

        const report = world.applyShapeHit(
          caster,
          {
            kind: 'sector',
            origin: caster.centerWorldPos,
            forward: caster.forwardVector,
            radius: 3.3,
            angleRad: Math.PI * 0.9,
            halfHeight: 1.5,
          },
          {
            damage: 58,
            poiseDamage: 28,
            knockback: caster.forwardVector.multiplyScalar(4.8),
            hitstun: 0.3,
            ultGainOnHit: 16,
            isCrit: true,
            critMultiplier: 1.75,
            heavy: true,
            colorHex: ROSE_EDGE,
            customTag: 'CHÍNH XÁC!',
          },
        );

        if (report && report.outcome === 'HIT') {
          caster.hp = Math.min(caster.stats.maxHp, caster.hp + 110);
          world.spawnFloatingText(caster.centerWorldPos, '+110 HP', '#4ade80');
        }
      },
    },
  ],
};

/** Đòn tối thượng <Loạn Trảm>: chém liên hoàn tốc độ cực nhanh mọi mục tiêu trong phạm vi & hồi máu */
const loanTramUlt: SkillDefinition = {
  id: 'vhd_loan_tram',
  name: 'Loạn Trảm',
  slot: 'R',
  description: 'Chém điên cuồng 8 nhát tốc độ cực nhanh mọi kẻ địch trong bán kính 6.2m, mỗi nhát trúng hồi +28 HP.',
  cooldown: 2.0,
  totalDuration: 1.18,
  windupEnd: 0.1,
  activeEnd: 1.02,
  poiseArmor: true,
  invulnerable: true,
  enableTrail: 'BOTH',
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.78, torso: { x: 0.35, y: 0 }, shoulderR: { x: 1.4, z: -1.3 }, shoulderL: { x: 1.4, z: 1.3 } } },
    { time: 0.5, pose: { pelvisY: 0.84, torso: { x: 0.25, y: Math.PI * 3.5 }, shoulderR: { x: 1.4, z: -1.5 }, shoulderL: { x: 1.4, z: 1.5 } } },
    { time: 0.95, pose: { pelvisY: 0.82, torso: { x: 0.25, y: Math.PI * 7.0 }, shoulderR: { x: 1.4, z: -1.5 }, shoulderL: { x: 1.4, z: 1.5 } } },
    { time: 1.18, pose: { pelvisY: 0.85, torso: { x: 0.2, y: 0 } } },
  ],
  events: [
    {
      time: 0.03,
      execute: ({ caster, world }) => {
        world.triggerUltCinematic(0.5);
        world.triggerUltCardEffect(caster);
        world.audio?.playCast(540, 1450);
        world.vfx?.spawnChargeAura(caster.centerWorldPos, VOID_CRIMSON, 22, 3.0);
        world.vfx?.spawnTelegraphGlint(caster.centerWorldPos.clone().add(new THREE.Vector3(0, 0.8, 0)), 'unblockable');
      },
    },
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => ({
      time: 0.12 + idx * 0.11,
      execute: ({ caster, world }: { caster: import('@/combat/Fighter').Fighter; world: import('@/combat/CombatTypes').CombatWorldAPI }) => {
        const tilt = idx % 2 === 0 ? 0.55 : -0.55;
        world.audio?.playSwing(1.45 + idx * 0.08);
        world.vfx?.spawnSlashArc(
          caster.centerWorldPos,
          caster.facingYaw + idx * 0.78,
          idx % 2 === 0 ? VOID_CRIMSON : ROSE_EDGE,
          5.8,
          tilt,
          0.18,
        );
        world.vfx?.spawnShockwave(caster.body.position, VOID_CRIMSON, 6.0, 0.2, 0.9);

        const report = world.applyShapeHit(
          caster,
          { kind: 'sphere', center: caster.centerWorldPos, radius: 6.2 },
          {
            damage: 28,
            poiseDamage: 12,
            knockback: new THREE.Vector3(0, idx === 7 ? 3.5 : 0.4, 0),
            hitstun: 0.24,
            ultGainOnHit: 0,
            hitstop: 0.02,
            heavy: idx === 7,
            ignoreBlock: idx === 7,
            colorHex: idx % 2 === 0 ? VOID_CRIMSON : ROSE_EDGE,
          },
        );
        if (report && report.outcome === 'HIT') {
          caster.hp = Math.min(caster.stats.maxHp, caster.hp + 28);
          world.spawnFloatingText(caster.centerWorldPos, '+28 HP', '#4ade80');
        }
      },
    })),
  ],
};

const voHuDongAIBrain: CharacterAIBrain = (dt, ai, target, world, difficulty) => {
  const toTarget = new THREE.Vector3().subVectors(target.body.position, ai.body.position);
  const dist = Math.hypot(toTarget.x, toTarget.z);
  const dirXZ = dist > 1e-4 ? new THREE.Vector3(toTarget.x / dist, 0, toTarget.z / dist) : ai.forwardVector;

  if (ai.canAct()) {
    ai.faceDirection(dirXZ, 1 - Math.exp(-15 * dt));
  }

  const moveIntent = dist > 2.3 ? dirXZ.clone() : new THREE.Vector3();
  ai.setMoveIntent(moveIntent, dt);

  const aimDir = new THREE.Vector3().subVectors(target.centerWorldPos, ai.centerWorldPos).normalize();
  const aimPoint = target.body.position.clone();

  if (ai.ultGauge >= 100 && ai.cooldowns.R <= 0 && dist <= 5.8) {
    if (ai.tryCastSkill('R', aimDir, aimPoint, world)) return;
  }

  if (ai.cooldowns.E <= 0 && dist > 3.5 && dist <= 12.5 && Math.random() < (difficulty === 'normal' ? 0.025 : 0.07)) {
    if (ai.tryCastSkill('E', aimDir, aimPoint, world)) return;
  }

  if (dist <= 3.0 && Math.random() < (difficulty === 'normal' ? 0.04 : difficulty === 'hard' ? 0.08 : 0.13)) {
    ai.tryBasicAttack(aimDir, aimPoint, world);
  }
};

export const VO_HU_DONG_BLUEPRINT: CharacterBlueprint = {
  id: 'vo_hu_dong',
  name: 'Vô Hư Động',
  title: 'Huyết Nhận · Base Form',
  accentCss: '#f43f5e',
  card: {
    id: 'vo_hu_dong',
    name: 'Vô Hư Động',
    epithet: 'Nhắm Trúng Điểm Yếu (Base Form)',
    roleTag: 'SÁT THỦ',
    loreQuote: 'Mỗi nhát dao đều tìm đến chỗ hiểm — máu chảy càng lâu, lưỡi đao càng sắc.',
    defaultImagePath: '/cards/vo_hu_dong.png',
    accentHex: VOID_CRIMSON,
    accentCss: '#f43f5e',
    secondaryHex: ROSE_EDGE,
    equipmentStyle: 'phantom',
  },
  visual: {
    id: 'vo_hu_dong',
    equipmentStyle: 'phantom',
    primaryColor: 0x24101a,
    secondaryColor: 0x0b0508,
    accentColor: VOID_CRIMSON,
  },
  stats: {
    maxHp: 940,
    maxStamina: 125,
    staminaRegen: 32,
    maxPoise: 90,
    poiseRegen: 15,
    moveSpeed: 8.2,
    dashSpeed: 23.0,
    radius: 0.5,
    height: 1.82,
  },
  basicCombo: [daoGamBasic],
  passive: nhamTrungDiemYeuPassive,
  aiBrain: voHuDongAIBrain,
  skillSlots: [
    {
      key: 'E',
      label: 'ĐẶC BIỆT',
      skill: phanDoanChinhXacSkillE,
    },
    {
      key: 'R',
      label: 'TỐI THƯỢNG',
      skill: loanTramUlt,
      isUltimate: true,
      requiresFullUltGauge: true,
    },
  ],
};

