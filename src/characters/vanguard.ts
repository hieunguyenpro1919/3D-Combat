import * as THREE from 'three';
import type { CharacterBlueprint, SkillDefinition } from '@/combat/CombatTypes';

const CYAN = 0x38bdf8;
const GOLD = 0xfbbf24;

const basic1: SkillDefinition = {
  id: 'vanguard_b1',
  name: 'Cleaving Sweep',
  slot: 'basic',
  description: 'Đòn chém ngang đại kiếm tầm rộng.',
  cooldown: 0,
  totalDuration: 0.48,
  windupEnd: 0.14,
  activeEnd: 0.28,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) =>
    t < 0.22 ? caster.forwardVector.multiplyScalar(4.8 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { torso: { y: -0.75 }, shoulderR: { x: 0.4, y: -1.1, z: -0.9 }, elbowR: { x: 0.3 } } },
    { time: 0.14, pose: { torso: { y: -0.95 }, shoulderR: { x: 0.5, y: -1.25, z: -1.1 }, elbowR: { x: 0.2 } } },
    { time: 0.26, pose: { torso: { y: 0.85 }, shoulderR: { x: 0.9, y: 1.05, z: -0.5 }, elbowR: { x: 0.3 } } },
    { time: 0.48, pose: { torso: { y: 0 }, shoulderR: { x: 0.35, y: -0.2, z: -0.25 } } },
  ],
  events: [
    {
      time: 0.15,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(0.85);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, CYAN, 3.0, 0.08);
        world.applyShapeHit(
          caster,
          {
            kind: 'sector',
            origin: caster.centerWorldPos,
            forward: caster.forwardVector,
            radius: 3.1,
            angleRad: Math.PI * 0.78,
            halfHeight: 1.4,
          },
          {
            damage: 62,
            poiseDamage: 24,
            knockback: caster.forwardVector.multiplyScalar(3.5),
            hitstun: 0.28,
            ultGainOnHit: 8,
            colorHex: CYAN,
          },
        );
      },
    },
  ],
};

const basic2: SkillDefinition = {
  id: 'vanguard_b2',
  name: 'Rising Arc',
  slot: 'basic',
  description: 'Đòn chém ngược chéo lên có Super Armor tạo đà nối chiêu.',
  cooldown: 0,
  totalDuration: 0.5,
  windupEnd: 0.14,
  activeEnd: 0.29,
  poiseArmor: true,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) =>
    t < 0.22 ? caster.forwardVector.multiplyScalar(5.2 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { torso: { y: 0.8 }, shoulderR: { x: 0.2, y: 1.0, z: -0.5 } } },
    { time: 0.14, pose: { torso: { y: 0.95, x: 0.15 }, shoulderR: { x: -0.2, y: 1.15, z: -0.4 } } },
    { time: 0.28, pose: { torso: { y: -0.85, x: -0.1 }, shoulderR: { x: 2.1, y: -0.6, z: -0.5 } } },
    { time: 0.5, pose: { torso: { y: 0 }, shoulderR: { x: 0.35, y: -0.2, z: -0.25 } } },
  ],
  events: [
    {
      time: 0.16,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(0.95);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, CYAN, 3.1, -0.45);
        world.applyShapeHit(
          caster,
          {
            kind: 'sector',
            origin: caster.centerWorldPos,
            forward: caster.forwardVector,
            radius: 3.15,
            angleRad: Math.PI * 0.72,
            halfHeight: 1.5,
          },
          {
            damage: 68,
            poiseDamage: 28,
            knockback: caster.forwardVector.multiplyScalar(4.0),
            hitstun: 0.3,
            ultGainOnHit: 9,
            colorHex: CYAN,
          },
        );
      },
    },
  ],
};

const basic3: SkillDefinition = {
  id: 'vanguard_b3',
  name: 'Crushing Overhead',
  slot: 'basic',
  description: 'Đòn bổ dọc đại kiếm có Super Armor, phá Poise mạnh.',
  cooldown: 0,
  totalDuration: 0.68,
  windupEnd: 0.24,
  activeEnd: 0.4,
  poiseArmor: true,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) =>
    t > 0.1 && t < 0.3 ? caster.forwardVector.multiplyScalar(6.5 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { torso: { x: -0.2 }, shoulderR: { x: 2.5, z: -0.2 }, shoulderL: { x: 2.2, z: 0.2 } } },
    { time: 0.22, pose: { pelvisY: 1.0, torso: { x: -0.28 }, shoulderR: { x: 2.85, z: -0.1 } } },
    { time: 0.34, pose: { pelvisY: 0.8, torso: { x: 0.45 }, shoulderR: { x: 0.25, z: -0.15 } } },
    { time: 0.68, pose: { pelvisY: 0.92, torso: { x: 0 }, shoulderR: { x: 0.35, y: -0.2, z: -0.25 } } },
  ],
  events: [
    {
      time: 0.04,
      execute: ({ caster, world }) => {
        world.vfx?.spawnTelegraphGlint(caster.centerWorldPos.clone().add(new THREE.Vector3(0, 0.75, 0)), 'parryable');
      },
    },
    {
      time: 0.26,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(0.65);
        const impactPos = caster.body.position.clone().addScaledVector(caster.forwardVector, 2.3);
        world.vfx?.spawnShockwave(impactPos, GOLD, 2.8, 0.3);
        world.vfx?.spawnGroundCrack(impactPos, 3.0, GOLD, 1.3);
        world.vfx?.spawnBurst(impactPos.clone().add(new THREE.Vector3(0, 0.3, 0)), GOLD, 16, 7.5, 1.0);
        world.addCameraShake(0.18, 0.16);
        world.applyShapeHit(
          caster,
          {
            kind: 'obb',
            center: impactPos.clone().add(new THREE.Vector3(0, 1.0, 0)),
            forward: caster.forwardVector,
            halfExtents: new THREE.Vector3(1.15, 1.4, 2.15),
          },
          {
            damage: 98,
            poiseDamage: 46,
            knockback: caster.forwardVector.multiplyScalar(7.5).add(new THREE.Vector3(0, 2.2, 0)),
            hitstun: 0.42,
            ultGainOnHit: 14,
            heavy: true,
            colorHex: GOLD,
          },
        );
      },
    },
  ],
};

const skillQ: SkillDefinition = {
  id: 'vanguard_q',
  name: 'Blade Rush',
  slot: 'Q',
  description: 'Lao vọt tới trước 9m chém gây Choáng 1.1s & phá 65 Poise (khắc chế Sát thủ).',
  cooldown: 5.0,
  totalDuration: 0.54,
  windupEnd: 0.1,
  activeEnd: 0.34,
  poiseArmor: true,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) =>
    t >= 0.08 && t <= 0.32 ? caster.forwardVector.multiplyScalar(34 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.8, torso: { x: 0.35, y: -0.8 }, shoulderR: { x: 0.6, y: -1.1, z: -0.9 } } },
    { time: 0.24, pose: { pelvisY: 0.82, torso: { x: 0.45, y: 0.9 }, shoulderR: { x: 1.1, y: 1.0, z: -0.3 } } },
    { time: 0.54, pose: { pelvisY: 0.92, torso: { x: 0, y: 0 } } },
  ],
  events: [
    {
      time: 0.09,
      execute: ({ caster, world }) => {
        world.audio?.playDash();
        world.vfx?.spawnAfterimage(caster.body.position, caster.facingYaw, CYAN, 0.32);
      },
    },
    {
      time: 0.18,
      execute: ({ caster, world }) => {
        world.vfx?.spawnAfterimage(caster.body.position, caster.facingYaw, CYAN, 0.3);
        world.audio?.playSwing(0.8);
      },
    },
    {
      time: 0.24,
      execute: ({ caster, world }) => {
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, CYAN, 3.6, 0);
        world.applyShapeHit(
          caster,
          {
            kind: 'obb',
            center: caster.centerWorldPos.clone().addScaledVector(caster.forwardVector, 1.4),
            forward: caster.forwardVector,
            halfExtents: new THREE.Vector3(1.5, 1.3, 2.7),
          },
          {
            damage: 115,
            poiseDamage: 65,
            knockback: caster.forwardVector.multiplyScalar(2.4),
            hitstun: 0.4,
            stunDuration: 1.1,
            ultGainOnHit: 16,
            heavy: true,
            colorHex: CYAN,
          },
        );
      },
    },
  ],
};

const skillE: SkillDefinition = {
  id: 'vanguard_e',
  name: 'Aegis Counter',
  slot: 'E',
  description: 'Dựng khiên phản chấn 0.85s; hấp thụ đòn sẽ bùng nổ sóng phá Poise cực mạnh.',
  cooldown: 8.0,
  totalDuration: 0.92,
  windupEnd: 0.06,
  activeEnd: 0.88,
  poiseArmor: true,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.84, torso: { y: 0.45 }, shoulderL: { x: 1.2, y: 0.5 }, elbowL: { x: 0.9 }, shoulderR: { x: 0.4, y: -0.6 } } },
    { time: 0.82, pose: { pelvisY: 0.84, torso: { y: 0.45 }, shoulderL: { x: 1.2, y: 0.5 }, elbowL: { x: 0.9 } } },
    { time: 0.92, pose: { pelvisY: 0.92, torso: { y: 0 } } },
  ],
  events: [
    {
      time: 0.05,
      execute: ({ caster, world }) => {
        world.audio?.playCast(380, 620);
        world.vfx?.spawnShockwave(caster.body.position, GOLD, 2.2, 0.35);
        caster.activateAegisCounter(0.85, (attacker) => {
          const dir = new THREE.Vector3()
            .subVectors(attacker.body.position, caster.body.position)
            .setY(0)
            .normalize();
          world.vfx?.spawnShockwave(caster.body.position, GOLD, 5.8, 0.45);
          world.vfx?.spawnBurst(caster.centerWorldPos, GOLD, 32, 11.5, 1.35);
          world.audio?.playExplosion();
          world.applyShapeHit(
            caster,
            { kind: 'sphere', center: caster.centerWorldPos, radius: 5.6 },
            {
              damage: 138,
              poiseDamage: 78,
              knockback: dir.multiplyScalar(11).add(new THREE.Vector3(0, 3.8, 0)),
              hitstun: 0.65,
              ultGainOnHit: 20,
              heavy: true,
              unblockable: true,
              colorHex: GOLD,
            },
          );
        });
      },
    },
  ],
};

const skillF: SkillDefinition = {
  id: 'vanguard_f',
  name: 'Crescent Wave',
  slot: 'F',
  description: 'Phóng luồng kiếm khí bán nguyệt xuyên thấu tầm trung 19m.',
  cooldown: 6.0,
  totalDuration: 0.52,
  windupEnd: 0.18,
  activeEnd: 0.34,
  enableTrail: 'R',
  poseTrack: [
    { time: 0, pose: { torso: { y: -0.9 }, shoulderR: { x: 0.6, y: -1.2, z: -0.8 } } },
    { time: 0.22, pose: { torso: { y: 0.95 }, shoulderR: { x: 1.05, y: 1.1, z: -0.4 } } },
    { time: 0.52, pose: { torso: { y: 0 } } },
  ],
  events: [
    {
      time: 0.2,
      execute: ({ caster, world, aimDirection }) => {
        world.audio?.playSwing(1.1);
        world.audio?.playCast(460, 820);
        const dir = aimDirection.clone().setY(0).normalize();
        world.spawnProjectile({
          owner: caster,
          origin: caster.centerWorldPos.clone().addScaledVector(dir, 1.1),
          direction: dir,
          speed: 25,
          radius: 1.25,
          maxRange: 19,
          colorHex: CYAN,
          shape: 'crescent',
          piercing: true,
          payload: {
            damage: 96,
            poiseDamage: 32,
            knockback: dir.clone().multiplyScalar(6.5),
            hitstun: 0.35,
            ultGainOnHit: 14,
            heavy: true,
            colorHex: CYAN,
          },
        });
      },
    },
  ],
};

const skillR: SkillDefinition = {
  id: 'vanguard_r',
  name: 'Earthshatter',
  slot: 'R',
  description: 'Chiêu cuối: Nhảy vọt lên không trung và bổ kiếm chấn địa AoE 6.5m không thể đỡ.',
  cooldown: 2.0,
  totalDuration: 1.05,
  windupEnd: 0.48,
  activeEnd: 0.68,
  poiseArmor: true,
  invulnerable: true,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) => {
    const move = new THREE.Vector3();
    if (t < 0.35) {
      move.addScaledVector(caster.forwardVector, 7.5 * dt);
      move.y = 8.5 * dt;
    } else if (t < 0.52) {
      move.addScaledVector(caster.forwardVector, 5.0 * dt);
      move.y = -18.5 * dt;
    }
    return move;
  },
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.72, torso: { x: 0.3 }, shoulderR: { x: 2.6 } } },
    { time: 0.32, pose: { pelvisY: 1.05, torso: { x: -0.35 }, shoulderR: { x: 2.95, z: -0.1 }, shoulderL: { x: 2.6, z: 0.1 } } },
    { time: 0.52, pose: { pelvisY: 0.68, torso: { x: 0.62 }, shoulderR: { x: 0.15 } } },
    { time: 1.05, pose: { pelvisY: 0.92, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.04,
      execute: ({ caster, world }) => {
        world.audio?.playCast(240, 740);
        world.triggerUltCinematic(0.5);
        world.triggerUltCardEffect(caster);
        world.vfx?.spawnChargeAura(caster.centerWorldPos, GOLD, 20, 2.8);
        world.vfx?.spawnTelegraphGlint(caster.centerWorldPos.clone().add(new THREE.Vector3(0, 1.0, 0)), 'unblockable');
        const landing = caster.body.position.clone().addScaledVector(caster.forwardVector, 3.6);
        world.vfx?.spawnTelegraphRing(landing, 6.5, GOLD, 0.46);
      },
    },
    {
      time: 0.51,
      execute: ({ caster, world }) => {
        caster.body.position.y = 0;
        const impact = caster.body.position.clone().addScaledVector(caster.forwardVector, 1.1);
        world.audio?.playExplosion();
        world.addCameraShake(0.55, 0.42);
        world.vfx?.spawnGroundCrack(impact, 6.8, GOLD, 2.3);
        world.vfx?.spawnShockwave(impact, GOLD, 6.8, 0.5);
        world.vfx?.spawnShockwave(impact, CYAN, 4.5, 0.36);
        world.vfx?.spawnBurst(impact.clone().add(new THREE.Vector3(0, 0.5, 0)), GOLD, 42, 13, 1.5);
        world.applyShapeHit(
          caster,
          { kind: 'sphere', center: impact.clone().add(new THREE.Vector3(0, 1.0, 0)), radius: 6.5 },
          {
            damage: 245,
            poiseDamage: 95,
            knockback: caster.forwardVector.multiplyScalar(8).add(new THREE.Vector3(0, 9.5, 0)),
            hitstun: 0.85,
            ultGainOnHit: 0,
            hitstop: 0.11,
            heavy: true,
            unblockable: true,
            colorHex: GOLD,
          },
        );
      },
    },
  ],
};

export const VANGUARD_BLUEPRINT: CharacterBlueprint = {
  id: 'vanguard',
  name: 'Vanguard',
  title: 'Kiếm Sĩ Cận Chiến / Phản Đòn',
  accentCss: '#38bdf8',
  card: {
    id: 'vanguard',
    name: 'Vanguard',
    epithet: 'Kiếm Thánh Phản Chấn',
    roleTag: 'ĐẤU SĨ',
    loreQuote: 'Một nhát chém phá tan mọi tốc độ, một tấm khiên nghiền nát kẻ liều lĩnh.',
    defaultImagePath: '/cards/vanguard.png',
    accentHex: CYAN,
    accentCss: '#38bdf8',
    secondaryHex: GOLD,
    equipmentStyle: 'vanguard',
  },
  visual: {
    id: 'vanguard',
    primaryColor: 0x334155,
    secondaryColor: 0x0f172a,
    accentColor: CYAN,
  },
  stats: {
    maxHp: 1150,
    maxStamina: 115,
    staminaRegen: 26,
    maxPoise: 145,
    poiseRegen: 20,
    moveSpeed: 6.9,
    dashSpeed: 19.5,
    radius: 0.58,
    height: 1.9,
  },
  basicCombo: [basic1, basic2, basic3],
  skills: { Q: skillQ, E: skillE, F: skillF, R: skillR },
};

