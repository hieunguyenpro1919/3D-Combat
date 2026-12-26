import * as THREE from 'three';
import type {
  CharacterAIBrain,
  CharacterBlueprint,
  PassiveModule,
  SkillDefinition,
} from '@/combat/CombatTypes';

const IMPERIAL_GOLD = 0xfbbf24;
const QIGONG_WHITE = 0xfef9c3;

export const EVOLUTION_KEY = 'evolutionPower'; // Infinite scaling!
export const LAST_INCOMING_DMG_KEY = 'lastIncomingDmg';
export const QIGONG_ENERGY_KEY = 'qigongEnergy'; // 0..100 when active
export const QIGONG_DRAIN_PER_SEC = 12;
export const QIGONG_HEAL_PER_SEC = 22;

/** Đánh thường <Tiên Thủ Hạ Vi Cường>: đột kích tới trước gây sát thương rồi bật lui về nhanh chóng */
const tienThuBasic: SkillDefinition = {
  id: 'tvd_tien_thu',
  name: 'Tiên Thủ Hạ Vi Cường',
  slot: 'basic',
  description: 'Đột kích nhanh về phía trước gây sát thương rồi lập tức lui về giữ thế.',
  cooldown: 0,
  totalDuration: 0.48,
  windupEnd: 0.1,
  activeEnd: 0.24,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) => {
    if (t < 0.14) return caster.forwardVector.multiplyScalar(14.0 * dt); // Dash in!
    if (t >= 0.22 && t < 0.36) return caster.forwardVector.multiplyScalar(-11.5 * dt); // Snap back!
    return new THREE.Vector3();
  },
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.8, torso: { x: 0.32, y: -0.65 }, shoulderR: { x: 0.5, z: -0.4 }, elbowR: { x: 1.2 } } },
    { time: 0.15, pose: { pelvisY: 0.84, torso: { x: 0.22, y: 0.78 }, shoulderR: { x: 1.5, y: 0.3, z: -0.1 }, elbowR: { x: 0.15 } } },
    { time: 0.34, pose: { pelvisY: 0.82, torso: { x: -0.25, y: 0 } } },
    { time: 0.48, pose: { pelvisY: 0.92, torso: { x: 0, y: 0 } } },
  ],
  events: [
    {
      time: 0.12,
      execute: ({ caster, world }) => {
        world.audio?.playDash();
        world.audio?.playSwing(1.1);
        const strikePos = caster.centerWorldPos.clone().addScaledVector(caster.forwardVector, 1.5);
        world.vfx?.spawnBurst(strikePos, IMPERIAL_GOLD, 12, 7.5, 0.9);
        world.applyShapeHit(
          caster,
          {
            kind: 'obb',
            center: strikePos,
            forward: caster.forwardVector,
            halfExtents: new THREE.Vector3(1.1, 1.25, 1.85),
          },
          {
            damage: 56,
            poiseDamage: 24,
            knockback: caster.forwardVector.multiplyScalar(4.0),
            hitstun: 0.24,
            ultGainOnHit: 10,
            colorHex: IMPERIAL_GOLD,
          },
        );
      },
    },
  ],
};

/** Biến thể đánh thường trong <Khí Công>: tung 3 đòn liên hoàn trong 1 lượt (gấp 3 lần) */
const tienThuTripleBasic: SkillDefinition = {
  id: 'tvd_tien_thu_triple',
  name: 'Tiên Thủ · Tam Liên',
  slot: 'basic',
  description: 'Trong trạng thái <Khí Công>: tung 3 đòn đột kích liên hoàn bỏ qua phòng thủ trong 1 lượt!',
  cooldown: 0,
  totalDuration: 0.56,
  windupEnd: 0.08,
  activeEnd: 0.44,
  poiseArmor: true,
  enableTrail: 'BOTH',
  rootMotion: (t, dt, caster) => {
    if (t < 0.34) return caster.forwardVector.multiplyScalar(8.5 * dt);
    if (t >= 0.38 && t < 0.5) return caster.forwardVector.multiplyScalar(-10.0 * dt);
    return new THREE.Vector3();
  },
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.8, torso: { x: 0.3, y: -0.7 }, shoulderR: { x: 1.4, z: -0.2 } } },
    { time: 0.18, pose: { pelvisY: 0.84, torso: { x: 0.22, y: 0.8 }, shoulderL: { x: 1.45, z: 0.2 } } },
    { time: 0.34, pose: { pelvisY: 0.86, torso: { x: 0.2, y: -0.85 }, shoulderR: { x: 1.55, z: -0.1 } } },
    { time: 0.56, pose: { pelvisY: 0.92, torso: { x: 0, y: 0 } } },
  ],
  events: [0.1, 0.22, 0.34].map((hitTime, idx) => ({
    time: hitTime,
    execute: ({ caster, world }) => {
      world.audio?.playSwing(1.2 + idx * 0.15);
      const strikePos = caster.centerWorldPos.clone().addScaledVector(caster.forwardVector, 1.65);
      world.vfx?.spawnSlashArc(strikePos, caster.facingYaw, idx === 2 ? QIGONG_WHITE : IMPERIAL_GOLD, 3.0, idx % 2 === 0 ? 0.2 : -0.2);
      world.applyShapeHit(
        caster,
        {
          kind: 'obb',
          center: strikePos,
          forward: caster.forwardVector,
          halfExtents: new THREE.Vector3(1.25, 1.35, 2.05),
        },
        {
          damage: 46,
          poiseDamage: 18,
          knockback: caster.forwardVector.multiplyScalar(idx === 2 ? 6.0 : 2.5),
          hitstun: 0.22,
          ultGainOnHit: 5,
          ignoreBlock: true,
          heavy: idx === 2,
          colorHex: idx === 2 ? QIGONG_WHITE : IMPERIAL_GOLD,
        },
      );
    },
  })),
};

/** Đòn đặc biệt <Luôn Đi Trước Ngươi>: né & phản công dựa trên đòn của địch + sức mạnh bản thân */
const luonDiTruocNguoiSkillE: SkillDefinition = {
  id: 'tvd_luon_di_truoc_nguoi',
  name: 'Luôn Đi Trước Ngươi',
  slot: 'E',
  description: 'Mở thế né & phản công 0.85s: phản đòn gây sát thương dựa trên đòn của kẻ thù + sức mạnh tiến hóa bản thân.',
  cooldown: 7.0,
  totalDuration: 0.9,
  windupEnd: 0.05,
  activeEnd: 0.86,
  poiseArmor: true,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.82, torso: { y: 0.45 }, shoulderL: { x: 1.1, y: 0.5 }, shoulderR: { x: 0.5, y: -0.6 } } },
    { time: 0.8, pose: { pelvisY: 0.82, torso: { y: 0.45 } } },
    { time: 0.9, pose: { pelvisY: 0.92, torso: { y: 0 } } },
  ],
  events: [
    {
      time: 0.05,
      execute: ({ caster, world }) => {
        world.audio?.playCast(460, 820);
        world.vfx?.spawnShockwave(caster.body.position, IMPERIAL_GOLD, 2.4, 0.35);
        caster.activateAegisCounter(0.85, (attacker) => {
          const reflected = Math.round(caster.getResource(LAST_INCOMING_DMG_KEY, 40) * 0.85);
          const totalCounterDmg = 75 + reflected;
          const dir = new THREE.Vector3()
            .subVectors(attacker.body.position, caster.body.position)
            .setY(0)
            .normalize();
          caster.faceDirection(dir, 1.0);

          world.vfx?.spawnShockwave(caster.body.position, QIGONG_WHITE, 5.2, 0.44);
          world.vfx?.spawnBurst(caster.centerWorldPos, IMPERIAL_GOLD, 28, 11.5, 1.25);
          world.audio?.playExplosion();
          world.applyShapeHit(
            caster,
            { kind: 'sphere', center: caster.centerWorldPos, radius: 5.2 },
            {
              damage: totalCounterDmg,
              poiseDamage: 64,
              knockback: dir.multiplyScalar(10.5).add(new THREE.Vector3(0, 3.0, 0)),
              hitstun: 0.5,
              stunDuration: 0.6,
              ultGainOnHit: 18,
              heavy: true,
              unblockable: true,
              colorHex: QIGONG_WHITE,
              customTag: 'PHẢN CÔNG!',
            },
          );
        });
      },
    },
  ],
};

/** Đòn tối thượng <Hiên Ngang Giữa Đất Trời>: bật <Khí Công> bỏ qua phòng thủ, hồi phục & đánh thường x3 */
const hienNgangUlt: SkillDefinition = {
  id: 'tvd_hien_ngang',
  name: 'Hiên Ngang Giữa Đất Trời',
  slot: 'R',
  description:
    'Bật <Khí Công> cường hóa toàn thân (thanh tiêu hao 100→0): bỏ qua phòng thủ địch, hồi phục liên tục và tăng gấp 3 số đòn đánh thường mỗi lượt.',
  cooldown: 4.0,
  totalDuration: 0.6,
  windupEnd: 0.14,
  activeEnd: 0.42,
  poiseArmor: true,
  invulnerable: true,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.8, torso: { x: 0.2 }, shoulderL: { x: 0.6, z: 0.8 }, shoulderR: { x: 0.6, z: -0.8 } } },
    { time: 0.26, pose: { pelvisY: 1.0, torso: { x: -0.25 }, shoulderL: { x: 2.35, z: 0.5 }, shoulderR: { x: 2.35, z: -0.5 } } },
    { time: 0.6, pose: { pelvisY: 0.92, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.04,
      execute: ({ caster, world }) => {
        world.triggerUltCinematic(0.52);
        world.triggerUltCardEffect(caster);
        world.audio?.playExplosion();
        world.vfx?.spawnShockwave(caster.body.position, QIGONG_WHITE, 6.8, 0.58);
        world.vfx?.spawnBurst(caster.centerWorldPos, IMPERIAL_GOLD, 38, 12.5, 1.4);

        caster.setResource(QIGONG_ENERGY_KEY, 100);
        world.spawnFloatingText(caster.centerWorldPos, 'KHÍ CÔNG KHAI MỞ!', '#fef9c3');
      },
    },
  ],
};

/** Nội tại <Vượt Qua Nghịch Cảnh>: tiến hóa vô hạn theo thời gian & khi nhận đòn */
const vuotQuaNghichCanhPassive: PassiveModule = {
  id: 'vuot_qua_nghich_canh',
  name: 'Vượt Qua Nghịch Cảnh',
  description:
    'Sức mạnh tiến hóa vô hạn theo thời gian (+2/s) và mỗi khi trúng đòn (+12% sát thương nhận vào).',
  onReset(fighter) {
    fighter.setResource(EVOLUTION_KEY, 0);
    fighter.setResource(LAST_INCOMING_DMG_KEY, 40);
    fighter.setResource(QIGONG_ENERGY_KEY, 0);
  },
  onUpdate(fighter, dt, world) {
    // Infinite evolution over time
    fighter.setResource(EVOLUTION_KEY, fighter.getResource(EVOLUTION_KEY, 0) + 2.0 * dt);

    // Active <Khí Công> drain + HP regeneration
    const qi = fighter.getResource(QIGONG_ENERGY_KEY, 0);
    if (qi > 0) {
      const nextQi = Math.max(0, qi - QIGONG_DRAIN_PER_SEC * dt);
      fighter.setResource(QIGONG_ENERGY_KEY, nextQi);
      fighter.hp = Math.min(fighter.stats.maxHp, fighter.hp + QIGONG_HEAL_PER_SEC * dt);
      if (nextQi <= 0) {
        world.spawnFloatingText(fighter.centerWorldPos, 'HẾT KHÍ CÔNG', '#94a3b8');
      }
    }
  },
  getBasicAttackOverride(fighter) {
    return fighter.getResource(QIGONG_ENERGY_KEY, 0) > 0 ? tienThuTripleBasic : null;
  },
  onModifyOutgoingHit(attacker, _target, payload) {
    const evo = attacker.getResource(EVOLUTION_KEY, 0);
    const qiActive = attacker.getResource(QIGONG_ENERGY_KEY, 0) > 0;
    const mult = 1 + evo * 0.008; // Infinite scaling!
    return {
      ...payload,
      damage: Math.round(payload.damage * mult),
      ignoreBlock: qiActive ? true : payload.ignoreBlock,
    };
  },
  onModifyIncomingHit(defender, _attacker, payload) {
    // Store raw incoming damage so <Luôn Đi Trước Ngươi> can counter based on it!
    defender.setResource(LAST_INCOMING_DMG_KEY, payload.damage);
    if (payload.damageType === 'true') return payload;
    const evo = defender.getResource(EVOLUTION_KEY, 0);
    const reduction = Math.min(0.4, evo * 0.0025);
    return reduction > 0
      ? { ...payload, damage: Math.round(payload.damage * (1 - reduction)) }
      : payload;
  },
  onAfterReceiveHit(defender, _attacker, report) {
    if (report.finalDamage > 0) {
      const evoGain = Math.max(4, report.finalDamage * 0.12);
      defender.setResource(EVOLUTION_KEY, defender.getResource(EVOLUTION_KEY, 0) + evoGain);
    }
  },
  getHudState(fighter) {
    const qi = fighter.getResource(QIGONG_ENERGY_KEY, 0);
    const evo = Math.floor(fighter.getResource(EVOLUTION_KEY, 0));
    if (qi > 0) {
      return {
        name: 'Khí Công',
        valueText: `${Math.ceil(qi)}% · TIẾN HÓA ${evo}`,
        progressPct: qi,
        colorCss: '#fef9c3',
        badge: 'ĐÁNH x3',
      };
    }
    const bonusPct = Math.round(evo * 0.8);
    return {
      name: 'Vượt Qua Nghịch Cảnh',
      valueText: `TIER ${evo} (+${bonusPct}% DMG)`,
      progressPct: Math.min(100, (evo % 100)),
      colorCss: '#fbbf24',
      badge: 'VÔ HẠN',
    };
  },
};

const thuanVoDichAIBrain: CharacterAIBrain = (dt, ai, target, world, difficulty) => {
  const toTarget = new THREE.Vector3().subVectors(target.body.position, ai.body.position);
  const dist = Math.hypot(toTarget.x, toTarget.z);
  const dirXZ = dist > 1e-4 ? new THREE.Vector3(toTarget.x / dist, 0, toTarget.z / dist) : ai.forwardVector;

  if (ai.canAct()) {
    ai.faceDirection(dirXZ, 1 - Math.exp(-13 * dt));
  }

  const moveIntent = dist > 3.2 ? dirXZ.clone() : new THREE.Vector3();
  ai.setMoveIntent(moveIntent, dt);

  const aimDir = new THREE.Vector3().subVectors(target.centerWorldPos, ai.centerWorldPos).normalize();
  const aimPoint = target.body.position.clone();

  // Counter incoming windup with <Luôn Đi Trước Ngươi>
  if (target.state === 'SKILL_CAST' && target.skillRunner.isInWindup && dist <= 5.2 && ai.cooldowns.E <= 0) {
    if (Math.random() < (difficulty === 'normal' ? 0.2 : 0.55)) {
      if (ai.tryCastSkill('E', aimDir, aimPoint, world)) return;
    }
  }

  if (ai.ultGauge >= 100 && ai.cooldowns.R <= 0 && ai.getResource(QIGONG_ENERGY_KEY, 0) <= 0) {
    if (ai.tryCastSkill('R', aimDir, aimPoint, world)) return;
  }

  if (dist <= 4.2 && Math.random() < (difficulty === 'normal' ? 0.03 : difficulty === 'hard' ? 0.07 : 0.11)) {
    ai.tryBasicAttack(aimDir, aimPoint, world);
  }
};

export const THUAN_VO_DICH_BLUEPRINT: CharacterBlueprint = {
  id: 'thuan_vo_dich',
  name: 'Thuần Vô Địch',
  title: 'Võ Đế · Base Form',
  accentCss: '#fbbf24',
  card: {
    id: 'thuan_vo_dich',
    name: 'Thuần Vô Địch',
    epithet: 'Hiên Ngang Giữa Đất Trời (Base Form)',
    roleTag: 'VÕ ĐẾ',
    loreQuote: 'Nghịch cảnh càng lớn, sức mạnh càng vô hạn — ta luôn đi trước ngươi một bước.',
    defaultImagePath: '/cards/thuan_vo_dich.png',
    accentHex: IMPERIAL_GOLD,
    accentCss: '#fbbf24',
    secondaryHex: QIGONG_WHITE,
    equipmentStyle: 'gauntlets',
  },
  visual: {
    id: 'thuan_vo_dich',
    equipmentStyle: 'gauntlets',
    primaryColor: 0x2c2410,
    secondaryColor: 0x110e06,
    accentColor: IMPERIAL_GOLD,
  },
  stats: {
    maxHp: 1120,
    maxStamina: 120,
    staminaRegen: 28,
    maxPoise: 135,
    poiseRegen: 18,
    moveSpeed: 7.4,
    dashSpeed: 21.0,
    radius: 0.55,
    height: 1.88,
  },
  basicCombo: [tienThuBasic],
  passive: vuotQuaNghichCanhPassive,
  aiBrain: thuanVoDichAIBrain,
  skillSlots: [
    {
      key: 'E',
      label: 'ĐẶC BIỆT',
      skill: luonDiTruocNguoiSkillE,
    },
    {
      key: 'R',
      label: 'TỐI THƯỢNG',
      skill: hienNgangUlt,
      isUltimate: true,
      requiresFullUltGauge: true,
    },
  ],
};

