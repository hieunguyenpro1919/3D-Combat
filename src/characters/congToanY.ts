import * as THREE from 'three';
import type {
  CharacterAIBrain,
  CharacterBlueprint,
  PassiveModule,
  SkillDefinition,
} from '@/combat/CombatTypes';

const GOLD_BLADE = 0xfacc15;
const PURE_WHITE_GOLD = 0xfef08a;

export const SWORD_INTENT_KEY = 'swordIntent';
export const SWORD_INTENT_MAX = 300;
export const SWORD_INTENT_MIN_CAST = 25;

/**
 * Nội tại <Kiếm Trong Tâm>:
 * Luôn tích tụ lực cho nhát chém mạnh nhất nhắm vào mục tiêu ưu tiên.
 * Đứng yên/giữ thế tích nhanh hơn; tích càng lâu <Toàn Ý Chém!> càng mạnh.
 */
const kiemTrongTamPassive: PassiveModule = {
  id: 'kiem_trong_tam',
  name: 'Kiếm Trong Tâm',
  description:
    'Luôn tích tụ kiếm ý theo thời gian (0% → 300%, đứng giữ thế tích nhanh hơn) cho nhát chém mạnh nhất vào mục tiêu ưu tiên.',
  onReset(fighter) {
    fighter.setResource(SWORD_INTENT_KEY, 20);
  },
  onUpdate(fighter, dt, world) {
    const prev = fighter.getResource(SWORD_INTENT_KEY, 0);
    const rate = fighter.state === 'IDLE' || fighter.state === 'BLOCK' ? 22 : 14;
    const next = Math.min(SWORD_INTENT_MAX, prev + rate * dt);
    fighter.setResource(SWORD_INTENT_KEY, next);

    // Subtle visual pulse when crossing 100%, 200%, 300% thresholds
    if (Math.floor(prev / 100) < Math.floor(next / 100)) {
      world.vfx?.spawnChargeAura(fighter.centerWorldPos, GOLD_BLADE, 14, 2.2);
      world.audio?.playCast(620, 980);
    }
  },
  getHudState(fighter) {
    const intent = fighter.getResource(SWORD_INTENT_KEY, 0);
    const estDmg = Math.round(70 + intent * 1.65);
    const badge =
      intent >= SWORD_INTENT_MAX
        ? 'ĐỈNH PHONG'
        : intent >= 150
          ? 'SẮC BÉN'
          : intent >= SWORD_INTENT_MIN_CAST
            ? 'SẴN SÀNG'
            : 'ĐANG TỤ';
    return {
      name: 'Kiếm Trong Tâm',
      valueText: `${Math.floor(intent)}% · ~${estDmg} TRUE`,
      progressPct: (intent / SWORD_INTENT_MAX) * 100,
      colorCss: intent >= 200 ? '#fef08a' : '#facc15',
      badge,
    };
  },
};

/** Đánh thường <Kiếm Trảm>: nhát chém đơn cơ bản gọn dứt khoát (không còn stun-lock) */
const kiemTramBasic: SkillDefinition = {
  id: 'cty_kiem_tram',
  name: 'Kiếm Trảm',
  slot: 'basic',
  description: 'Đòn chém kiếm đơn cơ bản gọn gàng, không gây choáng.',
  cooldown: 0,
  totalDuration: 0.42,
  windupEnd: 0.12,
  activeEnd: 0.24,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) =>
    t < 0.18 ? caster.forwardVector.multiplyScalar(4.8 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { torso: { y: -0.65 }, shoulderR: { x: 0.45, y: -0.95, z: -0.65 }, elbowR: { x: 0.25 } } },
    { time: 0.12, pose: { torso: { y: -0.78 }, shoulderR: { x: 0.5, y: -1.05, z: -0.75 } } },
    { time: 0.23, pose: { torso: { y: 0.78 }, shoulderR: { x: 0.9, y: 0.92, z: -0.35 } } },
    { time: 0.42, pose: { torso: { y: 0 }, shoulderR: { x: 0.35, y: -0.2, z: -0.25 } } },
  ],
  events: [
    {
      time: 0.13,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(1.15);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, GOLD_BLADE, 2.85, 0.08);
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
            damage: 48,
            poiseDamage: 18,
            knockback: caster.forwardVector.multiplyScalar(2.6),
            hitstun: 0.22,
            ultGainOnHit: 0,
            colorHex: GOLD_BLADE,
          },
        );
      },
    },
  ],
};

/** Chiêu Q <Sống Kiếm>: 1 nhát chém dứt khoát gây Chí Mạng và Choáng (có hồi chiêu) */
const songKiemSkillQ: SkillDefinition = {
  id: 'cty_song_kiem',
  name: 'Sống Kiếm',
  slot: 'Q',
  description: 'Chém một nhát dứt khoát bằng sống kiếm, luôn gây Sát thương Chí Mạng (x1.65) và làm Choáng 0.65s.',
  cooldown: 6.0,
  totalDuration: 0.62,
  windupEnd: 0.16,
  activeEnd: 0.3,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) =>
    t < 0.22 ? caster.forwardVector.multiplyScalar(5.8 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { torso: { y: -0.85 }, shoulderR: { x: 0.5, y: -1.15, z: -0.8 }, elbowR: { x: 0.25 } } },
    { time: 0.16, pose: { torso: { y: -0.95 }, shoulderR: { x: 0.55, y: -1.25, z: -0.9 } } },
    { time: 0.28, pose: { torso: { y: 0.9 }, shoulderR: { x: 0.95, y: 1.05, z: -0.35 } } },
    { time: 0.62, pose: { torso: { y: 0 }, shoulderR: { x: 0.35, y: -0.2, z: -0.25 } } },
  ],
  events: [
    {
      time: 0.17,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(1.05);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, GOLD_BLADE, 3.1, 0.12);
        world.applyShapeHit(
          caster,
          {
            kind: 'sector',
            origin: caster.centerWorldPos,
            forward: caster.forwardVector,
            radius: 3.15,
            angleRad: Math.PI * 0.72,
            halfHeight: 1.4,
          },
          {
            damage: 58,
            poiseDamage: 32,
            knockback: caster.forwardVector.multiplyScalar(3.2),
            hitstun: 0.3,
            stunDuration: 0.65,
            isCrit: true,
            critMultiplier: 1.65,
            ultGainOnHit: 0,
            heavy: true,
            colorHex: GOLD_BLADE,
          },
        );
      },
    },
  ],
};

/** Đánh đặc biệt <Chuôi Kiếm>: Đập chuôi kiếm cận chiến đẩy lùi mạnh & gây Choáng */
const chuoiKiemSpecial: SkillDefinition = {
  id: 'cty_chuoi_kiem',
  name: 'Chuôi Kiếm',
  slot: 'E',
  description: 'Dùng chuôi kiếm thúc mạnh cự ly gần, đẩy lùi xa và làm Choáng 1.05s phá nhịp địch.',
  cooldown: 5.5,
  totalDuration: 0.48,
  windupEnd: 0.11,
  activeEnd: 0.24,
  poiseArmor: true,
  enableTrail: 'NONE',
  rootMotion: (t, dt, caster) =>
    t < 0.18 ? caster.forwardVector.multiplyScalar(7.5 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.84, torso: { x: 0.2, y: -0.6 }, shoulderR: { x: 0.7, y: -0.5, z: -0.4 }, elbowR: { x: 1.3 } } },
    { time: 0.14, pose: { pelvisY: 0.86, torso: { x: 0.28, y: 0.55 }, shoulderR: { x: 1.45, y: 0.25, z: -0.1 }, elbowR: { x: 0.3 } } },
    { time: 0.48, pose: { pelvisY: 0.92, torso: { x: 0, y: 0 } } },
  ],
  events: [
    {
      time: 0.12,
      execute: ({ caster, world }) => {
        world.audio?.playHit(true);
        const hitPos = caster.centerWorldPos.clone().addScaledVector(caster.forwardVector, 1.4);
        world.vfx?.spawnShockwave(hitPos, PURE_WHITE_GOLD, 2.6, 0.26, 0);
        world.vfx?.spawnBurst(hitPos, GOLD_BLADE, 16, 8.5, 0.95);
        world.applyShapeHit(
          caster,
          {
            kind: 'obb',
            center: hitPos,
            forward: caster.forwardVector,
            halfExtents: new THREE.Vector3(1.15, 1.35, 1.65),
          },
          {
            damage: 66,
            poiseDamage: 58,
            knockback: caster.forwardVector.multiplyScalar(13.5).add(new THREE.Vector3(0, 2.5, 0)),
            hitstun: 0.4,
            stunDuration: 1.05,
            ultGainOnHit: 0,
            heavy: true,
            colorHex: PURE_WHITE_GOLD,
          },
        );
      },
    },
  ],
};

/**
 * Đòn Tối Thượng <Toàn Ý Chém!>:
 * Bung toàn bộ lực đã tích từ <Kiếm Trong Tâm> (tích càng lâu dame càng to),
 * gây Sát Thương Chuẩn bỏ qua mọi phòng thủ, kháng, Block, Parry, Counter và cả i-frames!
 */
const toanYChemUlt: SkillDefinition = {
  id: 'cty_toan_y_chem',
  name: 'Toàn Ý Chém!',
  slot: 'R',
  description:
    'Xả hết lực <Kiếm Trong Tâm> (tích càng lâu dame càng khủng), gây Sát Thương Chuẩn xuyên mọi phòng thủ, kháng và miễn thương!',
  cooldown: 4.0,
  totalDuration: 0.86,
  windupEnd: 0.3,
  activeEnd: 0.48,
  poiseArmor: true,
  invulnerable: true,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) =>
    t >= 0.24 && t <= 0.4 ? caster.forwardVector.multiplyScalar(32 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.78, torso: { x: 0.28, y: -1.1 }, shoulderR: { x: 0.3, y: -1.3, z: -0.9 }, elbowR: { x: 0.7 } } },
    { time: 0.28, pose: { pelvisY: 0.74, torso: { x: 0.38, y: -1.25 }, shoulderR: { x: 0.2, y: -1.4, z: -1.0 } } },
    { time: 0.4, pose: { pelvisY: 0.86, torso: { x: 0.15, y: 1.25 }, shoulderR: { x: 1.35, y: 1.3, z: -0.3 } } },
    { time: 0.86, pose: { pelvisY: 0.92, torso: { x: 0, y: 0 } } },
  ],
  events: [
    {
      time: 0.03,
      execute: ({ caster, world }) => {
        world.audio?.playCast(320, 1180);
        world.triggerUltCinematic(0.54);
        world.triggerUltCardEffect(caster);
        world.vfx?.spawnChargeAura(caster.centerWorldPos, PURE_WHITE_GOLD, 28, 3.2);
        world.vfx?.spawnTelegraphGlint(caster.centerWorldPos.clone().add(new THREE.Vector3(0, 0.9, 0)), 'unblockable');
      },
    },
    {
      time: 0.31,
      execute: ({ caster, world }) => {
        const intent = caster.getResource(SWORD_INTENT_KEY, SWORD_INTENT_MIN_CAST);
        // Consume all stored Sword Intent!
        caster.setResource(SWORD_INTENT_KEY, 0);

        const trueDamage = Math.round(70 + intent * 1.65);
        const reach = 4.6 + (intent / SWORD_INTENT_MAX) * 2.4;

        // Snap facing toward priority target if alive
        const target = world.getOpponentOf(caster);
        if (target && target.isAlive) {
          const toTarget = new THREE.Vector3().subVectors(target.body.position, caster.body.position).setY(0);
          if (toTarget.lengthSq() > 0.01) {
            caster.faceDirection(toTarget.normalize(), 1.0);
          }
        }

        const slashOrigin = caster.centerWorldPos.clone();
        const groundImpact = caster.body.position.clone().addScaledVector(caster.forwardVector, reach * 0.55);

        world.audio?.playExplosion();
        world.addCameraShake(0.52, 0.38);
        world.vfx?.spawnSlashArc(slashOrigin, caster.facingYaw, PURE_WHITE_GOLD, reach, 0.06, 0.34);
        world.vfx?.spawnSlashArc(slashOrigin, caster.facingYaw, GOLD_BLADE, reach * 0.88, -0.18, 0.3);
        world.vfx?.spawnGroundCrack(groundImpact, reach * 0.72, GOLD_BLADE, 2.0);
        world.vfx?.spawnShockwave(groundImpact, PURE_WHITE_GOLD, reach * 0.85, 0.45);
        world.vfx?.spawnBurst(slashOrigin.clone().addScaledVector(caster.forwardVector, 2.2), PURE_WHITE_GOLD, 38, 13, 1.45);

        world.applyShapeHit(
          caster,
          {
            kind: 'obb',
            center: slashOrigin.clone().addScaledVector(caster.forwardVector, reach * 0.5),
            forward: caster.forwardVector,
            halfExtents: new THREE.Vector3(1.85, 1.8, reach * 0.62),
          },
          {
            damage: trueDamage,
            poiseDamage: 90,
            knockback: caster.forwardVector.multiplyScalar(11.5).add(new THREE.Vector3(0, 4.5, 0)),
            hitstun: 0.75,
            stunDuration: 0.9,
            ultGainOnHit: 0,
            damageType: 'true',
            ignoreBlock: true,
            ignoreParry: true,
            ignoreCounter: true,
            ignoreInvulnerable: true,
            hitstop: 0.12,
            heavy: true,
            colorHex: PURE_WHITE_GOLD,
            customTag: 'TOÀN Ý CHÉM!',
          },
        );
      },
    },
  ],
};

/** AI riêng cho Công Toàn Ý: biết tích lực <Kiếm Trong Tâm>, đẩy lùi bằng <Chuôi Kiếm> và canh tung <Toàn Ý Chém!> */
const congToanYAIBrain: CharacterAIBrain = (dt, ai, target, world, difficulty) => {
  const toTarget = new THREE.Vector3().subVectors(target.body.position, ai.body.position);
  const dist = Math.hypot(toTarget.x, toTarget.z);
  const dirXZ = dist > 1e-4 ? new THREE.Vector3(toTarget.x / dist, 0, toTarget.z / dist) : ai.forwardVector;

  if (ai.canAct()) {
    ai.faceDirection(dirXZ, 1 - Math.exp(-12 * dt));
  }

  const intent = ai.getResource(SWORD_INTENT_KEY, 0);
  const releaseThreshold = difficulty === 'nightmare' ? 140 : difficulty === 'hard' ? 115 : 95;
  const moveIntent = new THREE.Vector3();

  // Hold ground slightly to build Sword Intent faster unless ready to strike
  if (dist > 6.5 && intent >= 45) {
    moveIntent.add(dirXZ);
  } else if (dist < 2.2 && ai.cooldowns.E > 0) {
    moveIntent.sub(dirXZ);
  }
  ai.setMoveIntent(moveIntent, dt);

  const aimDir = new THREE.Vector3().subVectors(target.centerWorldPos, ai.centerWorldPos).normalize();
  const aimPoint = target.body.position.clone();

  // Unleash <Toàn Ý Chém!> when sufficiently charged and within dash-slash reach
  if ((intent >= releaseThreshold || target.hp <= 220) && intent >= SWORD_INTENT_MIN_CAST && dist <= 7.2 && ai.cooldowns.R <= 0) {
    if (ai.tryCastSkill('R', aimDir, aimPoint, world)) return;
  }

  // Close-range <Chuôi Kiếm> (E) stun + knockback
  if (dist <= 2.9 && ai.cooldowns.E <= 0) {
    if (ai.tryCastSkill('E', aimDir, aimPoint, world)) return;
  }

  // <Sống Kiếm> (Q) crit + stun on cooldown
  if (dist <= 3.3 && ai.cooldowns.Q <= 0 && Math.random() < (difficulty === 'normal' ? 0.04 : 0.09)) {
    if (ai.tryCastSkill('Q', aimDir, aimPoint, world)) return;
  }

  // Normal <Kiếm Trảm> (LMB)
  if (dist <= 3.2 && Math.random() < (difficulty === 'normal' ? 0.03 : 0.08)) {
    ai.tryBasicAttack(aimDir, aimPoint, world);
  }
};

export const CONG_TOAN_Y_BLUEPRINT: CharacterBlueprint = {
  id: 'cong_toan_y',
  name: 'Công Toàn Ý',
  title: 'Kiếm Khách · Base Form',
  accentCss: '#facc15',
  card: {
    id: 'cong_toan_y',
    name: 'Công Toàn Ý',
    epithet: 'Kiếm Trong Tâm (Base Form)',
    roleTag: 'KIẾM KHÁCH',
    loreQuote: 'Một thanh kiếm, một ý niệm — tích tụ càng lâu, nhát chém càng không thể ngăn cản.',
    defaultImagePath: '/cards/cong_toan_y.png',
    accentHex: GOLD_BLADE,
    accentCss: '#facc15',
    secondaryHex: PURE_WHITE_GOLD,
    equipmentStyle: 'single_sword',
  },
  visual: {
    id: 'cong_toan_y',
    equipmentStyle: 'single_sword',
    primaryColor: 0x1e293b,
    secondaryColor: 0x0f172a,
    accentColor: GOLD_BLADE,
  },
  stats: {
    maxHp: 1050,
    maxStamina: 115,
    staminaRegen: 28,
    maxPoise: 120,
    poiseRegen: 18,
    moveSpeed: 7.4,
    dashSpeed: 20.5,
    radius: 0.54,
    height: 1.86,
  },
  basicCombo: [kiemTramBasic],
  passive: kiemTrongTamPassive,
  aiBrain: congToanYAIBrain,
  skillSlots: [
    {
      key: 'Q',
      label: 'ĐẶC BIỆT',
      skill: songKiemSkillQ,
    },
    {
      key: 'E',
      label: 'ĐẶC BIỆT',
      skill: chuoiKiemSpecial,
    },
    {
      key: 'R',
      label: 'TỐI THƯỢNG',
      skill: toanYChemUlt,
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
};

