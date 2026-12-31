import * as THREE from 'three';
import {
  createCardVariant,
  type CharacterAIBrain,
  type PassiveModule,
  type SkillDefinition,
} from '@/combat/CombatTypes';
import {
  CONG_TOAN_Y_BLUEPRINT,
  SWORD_INTENT_KEY,
  SWORD_INTENT_MAX,
  SWORD_INTENT_MIN_CAST,
} from './congToanY';

const CELESTIAL_VIOLET = 0xa78bfa;
const HEAVEN_GOLD = 0xfef08a;
const WIND_GREEN = 0x22c55e;

export const SILENCE_TIMER_KEY = 'silenceTimer';
export const SILENCE_DURATION = 1.4;

const kiemTrongTamTonKiemPassive: PassiveModule = {
  id: 'kiem_trong_tam_ton_kiem',
  name: 'Kiếm Trong Tâm (Tôn Kiếm)',
  description:
    'Tích tụ kiếm ý (0% → 300%) cho đại chiêu <Thiên Kiếm> chuẩn diện rộng; duy trì hiệu ứng Câm Lặng của <Chia Cắt>.',
  onReset(fighter) {
    fighter.setResource(SWORD_INTENT_KEY, 20);
  },
  onUpdate(fighter, dt, world) {
    const prev = fighter.getResource(SWORD_INTENT_KEY, 0);
    const rate = fighter.state === 'IDLE' || fighter.state === 'BLOCK' ? 22 : 14;
    const next = Math.min(SWORD_INTENT_MAX, prev + rate * dt);
    fighter.setResource(SWORD_INTENT_KEY, next);

    if (Math.floor(prev / 100) < Math.floor(next / 100)) {
      world.vfx?.spawnChargeAura(fighter.centerWorldPos, CELESTIAL_VIOLET, 16, 2.4);
      world.audio?.playCast(580, 1180);
    }

    // Enforce Silence (Câm Lặng) on opponent by cancelling active skills & locking cooldowns briefly
    const enemy = world.getOpponentOf(fighter);
    if (enemy && enemy.isAlive) {
      const sTimer = enemy.getResource(SILENCE_TIMER_KEY, 0);
      if (sTimer > 0) {
        enemy.setResource(SILENCE_TIMER_KEY, Math.max(0, sTimer - dt));
        if (enemy.state === 'SKILL_CAST' && enemy.skillRunner.currentSkill?.slot !== 'basic') {
          enemy.skillRunner.cancel();
          enemy.state = 'IDLE';
        }
        for (const k of ['Q', 'E', 'F', 'R', 'C', 'V'] as const) {
          if (enemy.cooldowns[k] < 0.25) enemy.cooldowns[k] = 0.25;
        }
      }
    }
  },
  onAfterDealHit(_attacker, target, report, world) {
    if (report.outcome === 'HIT' && report.wasTrueDamage && target.isAlive) {
      // Visual shimmer for silenced status
      world.vfx?.spawnBurst(target.centerWorldPos, CELESTIAL_VIOLET, 6, 4.5, 0.6);
    }
  },
  getHudState(fighter) {
    const intent = fighter.getResource(SWORD_INTENT_KEY, 0);
    const estDmg = Math.round(85 + intent * 1.65);
    const badge =
      intent >= SWORD_INTENT_MAX
        ? 'THIÊN KIẾM'
        : intent >= 150
          ? 'CHÍ TÔN'
          : intent >= SWORD_INTENT_MIN_CAST
            ? 'SẴN SÀNG'
            : 'ĐANG TỤ';
    return {
      name: 'Kiếm Trong Tâm · Tôn Kiếm',
      valueText: `${Math.floor(intent)}% · ~${estDmg} TRUE AoE`,
      progressPct: (intent / SWORD_INTENT_MAX) * 100,
      colorCss: intent >= 200 ? '#fef08a' : '#a78bfa',
      badge,
    };
  },
};

/** Đánh thường <Kiếm Trảm>: nhát chém cơ bản gọn gàng (không còn khóa Câm Lặng liên tục trên LMB) */
const kiemTramBasic: SkillDefinition = {
  id: 'cty_tk_kiem_tram',
  name: 'Kiếm Trảm',
  slot: 'basic',
  description: 'Đòn chém kiếm đơn cơ bản gọn gàng, không gây Câm Lặng.',
  cooldown: 0,
  totalDuration: 0.42,
  windupEnd: 0.12,
  activeEnd: 0.24,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) =>
    t < 0.18 ? caster.forwardVector.multiplyScalar(4.8 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { torso: { y: -0.68 }, shoulderR: { x: 0.45, y: -0.95, z: 0.55 } } },
    { time: 0.22, pose: { torso: { y: 0.78 }, shoulderR: { x: 0.9, y: 0.92, z: 0.25 } } },
    { time: 0.42, pose: { torso: { y: 0 } } },
  ],
  events: [
    {
      time: 0.13,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(1.15);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, CELESTIAL_VIOLET, 2.85, 0.08);
        world.applyShapeHit(
          caster,
          {
            kind: 'sector',
            origin: caster.centerWorldPos,
            forward: caster.forwardVector,
            radius: 2.95,
            angleRad: Math.PI * 0.68,
            halfHeight: 1.35,
          },
          {
            damage: 44,
            poiseDamage: 18,
            knockback: caster.forwardVector.multiplyScalar(2.6),
            hitstun: 0.22,
            ultGainOnHit: 0,
            colorHex: CELESTIAL_VIOLET,
          },
        );
      },
    },
  ],
};

/** Chiêu Q <Chia Cắt>: gây Sát Thương Chuẩn và Câm Lặng kẻ thù */
const chiaCatSkillQ: SkillDefinition = {
  id: 'cty_tk_chia_cat',
  name: 'Chia Cắt',
  slot: 'Q',
  description: 'Chém một nhát chuẩn xác gây Sát Thương Chuẩn (58) và Câm Lặng kẻ thù 1.4s (khóa kỹ năng).',
  cooldown: 5.5,
  totalDuration: 0.5,
  windupEnd: 0.14,
  activeEnd: 0.28,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) =>
    t < 0.2 ? caster.forwardVector.multiplyScalar(6.5 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { torso: { y: -0.78 }, shoulderR: { x: 0.5, y: -1.1, z: 0.65 } } },
    { time: 0.22, pose: { torso: { y: 0.85 }, shoulderR: { x: 1.0, y: 1.0, z: 0.25 } } },
    { time: 0.5, pose: { torso: { y: 0 } } },
  ],
  events: [
    {
      time: 0.14,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(1.18);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, CELESTIAL_VIOLET, 3.3, 0.04, 0.26);
        const report = world.applyShapeHit(
          caster,
          {
            kind: 'sector',
            origin: caster.centerWorldPos,
            forward: caster.forwardVector,
            radius: 3.4,
            angleRad: Math.PI * 0.74,
            halfHeight: 1.4,
          },
          {
            damage: 58,
            poiseDamage: 26,
            knockback: caster.forwardVector.multiplyScalar(3.2),
            hitstun: 0.26,
            ultGainOnHit: 0,
            damageType: 'true',
            colorHex: CELESTIAL_VIOLET,
          },
        );
        if (report && report.outcome === 'HIT') {
          const enemy = world.getOpponentOf(caster);
          if (enemy && enemy.isAlive) {
            enemy.setResource(SILENCE_TIMER_KEY, SILENCE_DURATION);
            world.spawnFloatingText(
              enemy.centerWorldPos.clone().add(new THREE.Vector3(0, 0.5, 0)),
              'CÂM LẶNG!',
              '#c4b5fd',
            );
          }
        }
      },
    },
  ],
};

/** Đánh đặc biệt <Thiên Địa>: chém ra cơn lốc xoáy hủy diệt nguyên tố Phong màu xanh lá bay xuyên thấu */
const thienDiaSkillE: SkillDefinition = {
  id: 'cty_tk_thien_dia',
  name: 'Thiên Địa',
  slot: 'E',
  description: 'Phóng cơn lốc xoáy hủy diệt nguyên tố Phong màu xanh lá xuyên thấu 24m, gây sát thương lên mọi mục tiêu trên đường đi.',
  cooldown: 6.5,
  totalDuration: 0.58,
  windupEnd: 0.18,
  activeEnd: 0.36,
  enableTrail: 'R',
  poseTrack: [
    { time: 0, pose: { torso: { y: -0.95 }, shoulderR: { x: 0.65, y: -1.2, z: 0.75 } } },
    { time: 0.26, pose: { torso: { y: 1.0 }, shoulderR: { x: 1.15, y: 1.1, z: 0.25 } } },
    { time: 0.58, pose: { torso: { y: 0 } } },
  ],
  events: [
    {
      time: 0.2,
      execute: ({ caster, world, aimDirection }) => {
        const dir = aimDirection.clone().setY(0).normalize();
        world.audio?.playSwing(0.9);
        world.audio?.playCast(340, 880);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, WIND_GREEN, 4.0, 0.0, 0.32);
        world.spawnProjectile({
          owner: caster,
          origin: caster.centerWorldPos.clone().addScaledVector(dir, 1.5),
          direction: dir,
          speed: 20,
          radius: 2.0,
          maxRange: 24,
          colorHex: WIND_GREEN,
          shape: 'tornado',
          piercing: true,
          payload: {
            damage: 112,
            poiseDamage: 42,
            knockback: dir.clone().multiplyScalar(8.5).add(new THREE.Vector3(0, 2.8, 0)),
            hitstun: 0.38,
            ultGainOnHit: 0,
            damageType: 'magic',
            heavy: true,
            colorHex: WIND_GREEN,
            customTag: 'THIÊN ĐỊA!',
          },
        });
      },
    },
  ],
};

/**
 * Đòn tối thượng <Thiên Kiếm>:
 * Bung toàn bộ lực <Kiếm Trong Tâm> đã tích (tích càng lâu dame càng to),
 * giáng Thiên Kiếm diện rộng 8.5m gây Sát Thương Chuẩn bỏ qua mọi phòng thủ, kháng, miễn của mọi mục tiêu!
 */
const thienKiemUlt: SkillDefinition = {
  id: 'cty_tk_thien_kiem',
  name: 'Thiên Kiếm',
  slot: 'R',
  description:
    'Xả toàn bộ <Kiếm Trong Tâm> triệu hồi Đại Thiên Kiếm diện rộng 8.5m gây Sát Thương Chuẩn xuyên mọi phòng thủ, kháng và miễn thương!',
  cooldown: 4.5,
  totalDuration: 0.96,
  windupEnd: 0.34,
  activeEnd: 0.56,
  poiseArmor: true,
  invulnerable: true,
  enableTrail: 'R',
  poseTrack: [
    { time: 0, pose: { pelvisY: 1.05, torso: { x: -0.25 }, shoulderR: { x: 2.7, z: 0.25 }, shoulderL: { x: 2.3, z: -0.25 } } },
    { time: 0.36, pose: { pelvisY: 0.8, torso: { x: 0.45 }, shoulderR: { x: 0.25 } } },
    { time: 0.96, pose: { pelvisY: 0.92, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.04,
      execute: ({ caster, world, aimPoint }) => {
        world.audio?.playCast(260, 1250);
        world.triggerUltCinematic(0.56);
        world.triggerUltCardEffect(caster);
        world.vfx?.spawnChargeAura(caster.centerWorldPos, HEAVEN_GOLD, 28, 3.6);
        world.vfx?.spawnTelegraphGlint(caster.centerWorldPos.clone().add(new THREE.Vector3(0, 1.3, 0)), 'unblockable');

        const enemy = world.getOpponentOf(caster);
        const dropPos = enemy && enemy.isAlive ? enemy.body.position.clone() : aimPoint.clone();
        world.vfx?.spawnTelegraphRing(dropPos, 8.5, CELESTIAL_VIOLET, 0.32);
      },
    },
    {
      time: 0.35,
      execute: ({ caster, world, aimPoint }) => {
        const intent = caster.getResource(SWORD_INTENT_KEY, SWORD_INTENT_MIN_CAST);
        caster.setResource(SWORD_INTENT_KEY, 0);

        const enemy = world.getOpponentOf(caster);
        const dropPos = enemy && enemy.isAlive ? enemy.body.position.clone() : aimPoint.clone();
        const trueDmg = Math.round(85 + intent * 1.65);

        world.audio?.playExplosion();
        world.addCameraShake(0.58, 0.44);
        // Colossal descending Heavenly Sword beam + fracture + pillar
        world.vfx?.spawnBeam(
          dropPos.clone().add(new THREE.Vector3(0, 22, 0)),
          dropPos,
          HEAVEN_GOLD,
          1.35,
          0.48,
        );
        world.vfx?.spawnGroundCrack(dropPos, 8.5, CELESTIAL_VIOLET, 2.4);
        world.vfx?.spawnShockwave(dropPos, HEAVEN_GOLD, 8.8, 0.55);
        world.vfx?.spawnBurst(dropPos.clone().add(new THREE.Vector3(0, 1.4, 0)), HEAVEN_GOLD, 42, 14.0, 1.5);

        world.applyShapeHit(
          caster,
          {
            kind: 'sphere',
            center: dropPos.clone().add(new THREE.Vector3(0, 1.2, 0)),
            radius: 8.5,
          },
          {
            damage: trueDmg,
            poiseDamage: 95,
            knockback: new THREE.Vector3(0, 6.5, 0),
            hitstun: 0.78,
            stunDuration: 0.9,
            ultGainOnHit: 0,
            damageType: 'true',
            ignoreBlock: true,
            ignoreParry: true,
            ignoreCounter: true,
            ignoreInvulnerable: true,
            hitstop: 0.12,
            heavy: true,
            colorHex: HEAVEN_GOLD,
            customTag: 'THIÊN KIẾM!',
          },
        );
      },
    },
  ],
};

const congToanYTonKiemAIBrain: CharacterAIBrain = (dt, ai, target, world, difficulty) => {
  const toTarget = new THREE.Vector3().subVectors(target.body.position, ai.body.position);
  const dist = Math.hypot(toTarget.x, toTarget.z);
  const dirXZ = dist > 1e-4 ? new THREE.Vector3(toTarget.x / dist, 0, toTarget.z / dist) : ai.forwardVector;

  if (ai.canAct()) ai.faceDirection(dirXZ, 1 - Math.exp(-12 * dt));

  const intent = ai.getResource(SWORD_INTENT_KEY, 0);
  const releaseThreshold = difficulty === 'nightmare' ? 140 : difficulty === 'hard' ? 115 : 95;
  const moveIntent = dist > 7.5 ? dirXZ.clone() : new THREE.Vector3();
  ai.setMoveIntent(moveIntent, dt);

  const aimDir = new THREE.Vector3().subVectors(target.centerWorldPos, ai.centerWorldPos).normalize();
  const aimPoint = target.body.position.clone();

  if (intent >= releaseThreshold && intent >= SWORD_INTENT_MIN_CAST && ai.cooldowns.R <= 0) {
    if (ai.tryCastSkill('R', aimDir, aimPoint, world)) return;
  }

  if (dist <= 22 && ai.cooldowns.E <= 0 && Math.random() < (difficulty === 'normal' ? 0.025 : 0.06)) {
    if (ai.tryCastSkill('E', aimDir, aimPoint, world)) return;
  }

  if (dist <= 3.5 && ai.cooldowns.Q <= 0 && Math.random() < (difficulty === 'normal' ? 0.03 : 0.08)) {
    if (ai.tryCastSkill('Q', aimDir, aimPoint, world)) return;
  }

  if (dist <= 3.1 && Math.random() < (difficulty === 'normal' ? 0.035 : 0.09)) {
    ai.tryBasicAttack(aimDir, aimPoint, world);
  }
};

export const CONG_TOAN_Y_TON_KIEM_BLUEPRINT = createCardVariant(CONG_TOAN_Y_BLUEPRINT, {
  id: 'cong_toan_y_ton_kiem',
  name: 'Công Toàn Ý',
  title: 'Kiếm Khách · Form Tôn Kiếm',
  accentCss: '#a78bfa',
  card: {
    characterGroup: 'cong_toan_y',
    name: 'Công Toàn Ý',
    epithet: 'Tôn Kiếm Chí Tôn (Form 3)',
    roleTag: 'TÔN KIẾM',
    loreQuote: 'Một kiếm chia cắt thiên địa — khi Thiên Kiếm giáng lâm, vạn pháp đều câm lặng.',
    defaultImagePath: '/cards/cong_toan_y_ton_kiem.png',
    accentHex: CELESTIAL_VIOLET,
    accentCss: '#a78bfa',
    secondaryHex: HEAVEN_GOLD,
    equipmentStyle: 'single_sword',
  },
  stats: {
    maxHp: 1100,
    maxPoise: 135,
  },
  basicCombo: [kiemTramBasic],
  passive: kiemTrongTamTonKiemPassive,
  aiBrain: congToanYTonKiemAIBrain,
  skillSlots: [
    {
      key: 'Q',
      label: 'CÂM LẶNG',
      skill: chiaCatSkillQ,
    },
    {
      key: 'E',
      label: 'ĐẶC BIỆT',
      skill: thienDiaSkillE,
    },
    {
      key: 'R',
      label: 'TỐI THƯỢNG',
      skill: thienKiemUlt,
      isUltimate: true,
      requiresFullUltGauge: false,
      canCast: (caster) => caster.getResource(SWORD_INTENT_KEY, 0) >= SWORD_INTENT_MIN_CAST,
      getHudStatus: (caster) => {
        const intent = caster.getResource(SWORD_INTENT_KEY, 0);
        return {
          ready: intent >= SWORD_INTENT_MIN_CAST,
          text: `${Math.floor(intent)}%`,
        };
      },
    },
  ],
});

