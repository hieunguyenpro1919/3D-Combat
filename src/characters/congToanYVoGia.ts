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

const WIND_EMERALD = 0x34d399;
const WIND_WHITE = 0xecfdf5;

export const HOA_VAN_TIMER_KEY = 'hoaVanTimer';
export const HOA_VAN_TICK_KEY = 'hoaVanTick';
export const HOA_VAN_DURATION = 3.0;
export const HOA_VAN_TICK_INTERVAL = 0.5;
export const HOA_VAN_PCT_MAX_HP = 0.022; // 2.2% maxHP per tick (6 ticks = ~13.2% maxHP)

/**
 * Nội tại <Kiếm Trong Tâm> (Võ Giả Form):
 * - Giữ nguyên cơ chế tích tụ lực <Kiếm Trong Tâm> (0% -> 300%).
 * - Xử lý hiệu ứng <Họa Vân> chém liên tục theo % máu tối đa của đối thủ.
 */
const kiemTrongTamVoGiaPassive: PassiveModule = {
  id: 'kiem_trong_tam_vo_gia',
  name: 'Kiếm Trong Tâm (Võ Giả)',
  description:
    'Tích tụ kiếm ý (0% → 300%) cho nhát <Thập Tử> chuẩn kèm nguyên tố Phong theo % máu; duy trì vết cắt <Họa Vân>.',
  onReset(fighter) {
    fighter.setResource(SWORD_INTENT_KEY, 20);
    fighter.setResource(HOA_VAN_TICK_KEY, 0);
  },
  onUpdate(fighter, dt, world) {
    // 1. Charge Sword Intent continuously (faster when holding stance)
    const prev = fighter.getResource(SWORD_INTENT_KEY, 0);
    const rate = fighter.state === 'IDLE' || fighter.state === 'BLOCK' ? 22 : 14;
    const next = Math.min(SWORD_INTENT_MAX, prev + rate * dt);
    fighter.setResource(SWORD_INTENT_KEY, next);

    if (Math.floor(prev / 100) < Math.floor(next / 100)) {
      world.vfx?.spawnChargeAura(fighter.centerWorldPos, WIND_EMERALD, 14, 2.2);
      world.audio?.playCast(660, 1080);
    }

    // 2. Process <Họa Vân> painted sword-line % maxHP DoT on opponent
    const enemy = world.getOpponentOf(fighter);
    if (!enemy || !enemy.isAlive) return;
    const timer = enemy.getResource(HOA_VAN_TIMER_KEY, 0);
    if (timer <= 0) return;

    enemy.setResource(HOA_VAN_TIMER_KEY, Math.max(0, timer - dt));
    const tick = fighter.getResource(HOA_VAN_TICK_KEY, 0) + dt;
    if (tick >= HOA_VAN_TICK_INTERVAL) {
      fighter.setResource(HOA_VAN_TICK_KEY, tick - HOA_VAN_TICK_INTERVAL);
      const pctDmg = Math.max(15, Math.round(enemy.stats.maxHp * HOA_VAN_PCT_MAX_HP));
      enemy.hp = Math.max(0, enemy.hp - pctDmg);
      world.vfx?.spawnSlashArc(
        enemy.centerWorldPos,
        Math.random() * Math.PI * 2,
        WIND_EMERALD,
        2.6,
        (Math.random() - 0.5) * 0.9,
        0.2,
      );
      world.spawnFloatingText(
        enemy.centerWorldPos.clone().add(new THREE.Vector3(0, 0.4, 0)),
        `HỌA VÂN -${pctDmg}`,
        '#6ee7b7',
      );
    } else {
      fighter.setResource(HOA_VAN_TICK_KEY, tick);
    }
  },
  getHudState(fighter) {
    const intent = fighter.getResource(SWORD_INTENT_KEY, 0);
    const estDmg = Math.round(65 + intent * 1.45);
    const badge =
      intent >= SWORD_INTENT_MAX
        ? 'ĐỈNH PHONG'
        : intent >= 150
          ? 'SẮC BÉN'
          : intent >= SWORD_INTENT_MIN_CAST
            ? 'SẴN SÀNG'
            : 'ĐANG TỤ';
    return {
      name: 'Kiếm Trong Tâm · Võ Giả',
      valueText: `${Math.floor(intent)}% · ~${estDmg}+12%HP`,
      progressPct: (intent / SWORD_INTENT_MAX) * 100,
      colorCss: intent >= 200 ? '#ecfdf5' : '#34d399',
      badge,
    };
  },
};

/** Đánh thường <Nhất Thích>: chọc kiếm đơn gây Chí Mạng & hồi máu cho bản thân */
const nhatThichBasic: SkillDefinition = {
  id: 'cty_vg_nhat_thich',
  name: 'Nhất Thích',
  slot: 'basic',
  description: 'Đâm thẳng một nhát kiếm sắc gọn, luôn gây Chí Mạng (x1.55) và hồi +24 HP cho bản thân.',
  cooldown: 0,
  totalDuration: 0.46,
  windupEnd: 0.12,
  activeEnd: 0.26,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) =>
    t < 0.18 ? caster.forwardVector.multiplyScalar(9.5 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.86, torso: { x: 0.18, y: -0.45 }, shoulderR: { x: 0.65, z: 0.2 }, elbowR: { x: 1.0 } } },
    { time: 0.16, pose: { pelvisY: 0.88, torso: { x: 0.28, y: 0.35 }, shoulderR: { x: 1.55, z: 0.08 }, elbowR: { x: 0.05 } } },
    { time: 0.46, pose: { pelvisY: 0.92, torso: { x: 0, y: 0 } } },
  ],
  events: [
    {
      time: 0.13,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(1.38);
        const thrustPos = caster.centerWorldPos.clone().addScaledVector(caster.forwardVector, 1.9);
        world.vfx?.spawnBeam(
          caster.centerWorldPos,
          caster.centerWorldPos.clone().addScaledVector(caster.forwardVector, 3.8),
          WIND_EMERALD,
          0.16,
          0.16,
        );
        const report = world.applyShapeHit(
          caster,
          {
            kind: 'obb',
            center: thrustPos,
            forward: caster.forwardVector,
            halfExtents: new THREE.Vector3(0.85, 1.2, 2.05),
          },
          {
            damage: 44,
            poiseDamage: 20,
            knockback: caster.forwardVector.multiplyScalar(2.8),
            hitstun: 0.22,
            ultGainOnHit: 0,
            isCrit: true,
            critMultiplier: 1.55,
            colorHex: WIND_EMERALD,
          },
        );
        if (report && report.outcome === 'HIT') {
          caster.hp = Math.min(caster.stats.maxHp, caster.hp + 24);
          world.spawnFloatingText(caster.centerWorldPos, '+24 HP', '#4ade80');
        }
      },
    },
  ],
};

/** Đánh đặc biệt <Họa Vân>: chém ra những đường kiếm đẹp như vẽ, gây sát thương liên tục theo % máu */
const hoaVanSkillE: SkillDefinition = {
  id: 'cty_vg_hoa_van',
  name: 'Họa Vân',
  slot: 'E',
  description: 'Vung ra những đường kiếm tuyệt mỹ như tranh vẽ, gây sát thương liên tục theo % máu tối đa (2.2%/0.5s trong 3s).',
  cooldown: 7.5,
  totalDuration: 0.68,
  windupEnd: 0.12,
  activeEnd: 0.52,
  enableTrail: 'R',
  poseTrack: [
    { time: 0, pose: { torso: { y: -0.9 }, shoulderR: { x: 0.8, y: -1.1, z: 0.5 } } },
    { time: 0.24, pose: { torso: { y: 0.95 }, shoulderR: { x: 1.2, y: 1.0, z: 0.2 } } },
    { time: 0.42, pose: { torso: { y: -0.85 }, shoulderR: { x: 1.6, y: -0.8, z: 0.35 } } },
    { time: 0.68, pose: { torso: { y: 0 } } },
  ],
  events: [0.14, 0.28, 0.42].map((t, idx) => ({
    time: t,
    execute: ({ caster, world }) => {
      world.audio?.playSwing(1.25 + idx * 0.18);
      const tilt = idx === 0 ? 0.48 : idx === 1 ? -0.42 : 0.08;
      world.vfx?.spawnSlashArc(
        caster.centerWorldPos,
        caster.facingYaw,
        idx === 1 ? WIND_WHITE : WIND_EMERALD,
        3.9,
        tilt,
        0.36,
      );
      const report = world.applyShapeHit(
        caster,
        {
          kind: 'sector',
          origin: caster.centerWorldPos,
          forward: caster.forwardVector,
          radius: 4.1,
          angleRad: Math.PI * 0.95,
          halfHeight: 1.5,
        },
        {
          damage: 34,
          poiseDamage: 16,
          knockback: caster.forwardVector.multiplyScalar(2.4),
          hitstun: 0.22,
          ultGainOnHit: 0,
          damageType: 'magic',
          colorHex: idx === 1 ? WIND_WHITE : WIND_EMERALD,
        },
      );
      if (report && report.outcome === 'HIT') {
        const enemy = world.getOpponentOf(caster);
        if (enemy && enemy.isAlive) {
          enemy.setResource(HOA_VAN_TIMER_KEY, HOA_VAN_DURATION);
        }
      }
    },
  })),
};

/**
 * Đòn tối thượng <Thập Tử>:
 * Bung hết lực <Kiếm Trong Tâm> gây Sát Thương Chuẩn + Sát Thương Nguyên Tố Phong theo % máu
 * bỏ qua mọi phòng thủ, kháng, miễn thương; kèm vùng bão Phong lan sang các kẻ địch đứng gần.
 */
const thapTuUlt: SkillDefinition = {
  id: 'cty_vg_thap_tu',
  name: 'Thập Tử',
  slot: 'R',
  description:
    'Xả hết lực <Kiếm Trong Tâm> gây Sát Thương Chuẩn + 12% máu tối đa (Phong), bỏ qua mọi phòng thủ/kháng/miễn thương; lan bão Phong quanh mục tiêu!',
  cooldown: 4.5,
  totalDuration: 0.92,
  windupEnd: 0.3,
  activeEnd: 0.56,
  poiseArmor: true,
  invulnerable: true,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) =>
    t >= 0.22 && t <= 0.42 ? caster.forwardVector.multiplyScalar(30 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.78, torso: { x: 0.28, y: -1.1 }, shoulderR: { x: 0.35, y: -1.2, z: 0.7 } } },
    { time: 0.32, pose: { pelvisY: 0.86, torso: { x: 0.15, y: 1.25 }, shoulderR: { x: 1.4, y: 1.2, z: 0.25 } } },
    { time: 0.92, pose: { pelvisY: 0.92, torso: { x: 0, y: 0 } } },
  ],
  events: [
    {
      time: 0.03,
      execute: ({ caster, world }) => {
        world.audio?.playCast(360, 1280);
        world.triggerUltCinematic(0.55);
        world.triggerUltCardEffect(caster);
        world.vfx?.spawnChargeAura(caster.centerWorldPos, WIND_EMERALD, 28, 3.4);
        world.vfx?.spawnTelegraphGlint(caster.centerWorldPos.clone().add(new THREE.Vector3(0, 0.9, 0)), 'unblockable');
      },
    },
    {
      time: 0.31,
      execute: ({ caster, world }) => {
        const intent = caster.getResource(SWORD_INTENT_KEY, SWORD_INTENT_MIN_CAST);
        caster.setResource(SWORD_INTENT_KEY, 0);

        const target = world.getOpponentOf(caster);
        if (target && target.isAlive) {
          const toTarget = new THREE.Vector3().subVectors(target.body.position, caster.body.position).setY(0);
          if (toTarget.lengthSq() > 0.01) caster.faceDirection(toTarget.normalize(), 1.0);
        }

        const targetMaxHp = target?.stats.maxHp ?? 1000;
        const windPctDmg = Math.round(targetMaxHp * 0.12);
        const trueDmg = Math.round(65 + intent * 1.45) + windPctDmg;
        const reach = 5.2 + (intent / SWORD_INTENT_MAX) * 2.2;
        const impactCenter = caster.body.position.clone().addScaledVector(caster.forwardVector, reach * 0.55);

        world.audio?.playExplosion();
        world.addCameraShake(0.54, 0.4);
        // Signature Cross-Shaped <Thập Tử> Wind Slash + Ground Fracture + Rising Energy Pillar
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, WIND_WHITE, reach, 0.72, 0.38);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, WIND_EMERALD, reach, -0.72, 0.38);
        world.vfx?.spawnGroundCrack(impactCenter, reach * 0.8, WIND_EMERALD, 2.2);
        world.vfx?.spawnShockwave(impactCenter, WIND_WHITE, 7.0, 0.5);
        world.vfx?.spawnBurst(impactCenter.clone().add(new THREE.Vector3(0, 1.0, 0)), WIND_EMERALD, 40, 13.5, 1.45);

        world.applyShapeHit(
          caster,
          {
            kind: 'sphere',
            center: impactCenter.clone().add(new THREE.Vector3(0, 1.0, 0)),
            radius: 7.0,
          },
          {
            damage: trueDmg,
            poiseDamage: 88,
            knockback: caster.forwardVector.multiplyScalar(11.0).add(new THREE.Vector3(0, 4.0, 0)),
            hitstun: 0.7,
            stunDuration: 0.85,
            ultGainOnHit: 0,
            damageType: 'true',
            ignoreBlock: true,
            ignoreParry: true,
            ignoreCounter: true,
            ignoreInvulnerable: true,
            hitstop: 0.12,
            heavy: true,
            colorHex: WIND_EMERALD,
            customTag: 'THẬP TỬ!',
          },
        );
      },
    },
  ],
};

const congToanYVoGiaAIBrain: CharacterAIBrain = (dt, ai, target, world, difficulty) => {
  const toTarget = new THREE.Vector3().subVectors(target.body.position, ai.body.position);
  const dist = Math.hypot(toTarget.x, toTarget.z);
  const dirXZ = dist > 1e-4 ? new THREE.Vector3(toTarget.x / dist, 0, toTarget.z / dist) : ai.forwardVector;

  if (ai.canAct()) ai.faceDirection(dirXZ, 1 - Math.exp(-13 * dt));

  const intent = ai.getResource(SWORD_INTENT_KEY, 0);
  const releaseThreshold = difficulty === 'nightmare' ? 130 : difficulty === 'hard' ? 110 : 95;
  const moveIntent = dist > 4.0 ? dirXZ.clone() : new THREE.Vector3();
  ai.setMoveIntent(moveIntent, dt);

  const aimDir = new THREE.Vector3().subVectors(target.centerWorldPos, ai.centerWorldPos).normalize();
  const aimPoint = target.body.position.clone();

  if (intent >= releaseThreshold && intent >= SWORD_INTENT_MIN_CAST && dist <= 7.8 && ai.cooldowns.R <= 0) {
    if (ai.tryCastSkill('R', aimDir, aimPoint, world)) return;
  }

  if (dist <= 4.3 && ai.cooldowns.E <= 0 && Math.random() < (difficulty === 'normal' ? 0.03 : 0.07)) {
    if (ai.tryCastSkill('E', aimDir, aimPoint, world)) return;
  }

  if (dist <= 3.8 && Math.random() < (difficulty === 'normal' ? 0.035 : 0.09)) {
    ai.tryBasicAttack(aimDir, aimPoint, world);
  }
};

export const CONG_TOAN_Y_VO_GIA_BLUEPRINT = createCardVariant(CONG_TOAN_Y_BLUEPRINT, {
  id: 'cong_toan_y_vo_gia',
  name: 'Công Toàn Ý',
  title: 'Kiếm Khách · Form Võ Giả',
  accentCss: '#34d399',
  card: {
    characterGroup: 'cong_toan_y',
    name: 'Công Toàn Ý',
    epithet: 'Phong Kiếm Võ Giả (Form 2)',
    roleTag: 'VÕ GIẢ · PHONG',
    loreQuote: 'Đường kiếm họa vân nhẹ như gió thoảng — một chữ Thập Tử, sinh tử định đoạt.',
    defaultImagePath: '/cards/cong_toan_y_vo_gia.png',
    accentHex: WIND_EMERALD,
    accentCss: '#34d399',
    secondaryHex: WIND_WHITE,
    equipmentStyle: 'single_sword',
  },
  stats: {
    maxHp: 1080,
    moveSpeed: 7.7,
  },
  basicCombo: [nhatThichBasic],
  passive: kiemTrongTamVoGiaPassive,
  aiBrain: congToanYVoGiaAIBrain,
  skillSlots: [
    {
      key: 'E',
      label: 'ĐẶC BIỆT',
      skill: hoaVanSkillE,
    },
    {
      key: 'R',
      label: 'TỐI THƯỢNG',
      skill: thapTuUlt,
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

