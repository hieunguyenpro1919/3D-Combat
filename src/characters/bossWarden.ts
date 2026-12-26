import * as THREE from 'three';
import type { CharacterBlueprint, SkillDefinition } from '@/combat/CombatTypes';

const AMBER = 0xf97316;
const CRIMSON = 0xff2a55;

const cleave1: SkillDefinition = {
  id: 'warden_b1',
  name: 'Obsidian Cleave I',
  slot: 'basic',
  description: 'Cú quét đại kích cực nặng có tia lóe Vàng báo trước (có thể Perfect Parry).',
  cooldown: 0,
  totalDuration: 0.85,
  windupEnd: 0.34,
  activeEnd: 0.54,
  poiseArmor: true,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) =>
    t > 0.22 && t < 0.48 ? caster.forwardVector.multiplyScalar(7.2 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { torso: { y: -0.95 }, shoulderR: { x: 0.6, y: -1.25, z: -1.1 } } },
    { time: 0.32, pose: { torso: { y: -1.1 }, shoulderR: { x: 0.7, y: -1.35, z: -1.2 } } },
    { time: 0.5, pose: { torso: { y: 1.05 }, shoulderR: { x: 1.0, y: 1.2, z: -0.4 } } },
    { time: 0.85, pose: { torso: { y: 0 }, shoulderR: { x: 0.35 } } },
  ],
  events: [
    {
      time: 0.08,
      execute: ({ caster, world }) => {
        world.vfx?.spawnTelegraphGlint(caster.centerWorldPos.clone().add(new THREE.Vector3(0, 0.9, 0)), 'parryable');
      },
    },
    {
      time: 0.36,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(0.55);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, AMBER, 5.0, 0.08, 0.28);
        world.applyShapeHit(
          caster,
          {
            kind: 'sector',
            origin: caster.centerWorldPos,
            forward: caster.forwardVector,
            radius: 5.1,
            angleRad: Math.PI * 0.85,
            halfHeight: 2.0,
          },
          {
            damage: 80,
            poiseDamage: 38,
            knockback: caster.forwardVector.multiplyScalar(7.5),
            hitstun: 0.42,
            ultGainOnHit: 12,
            heavy: true,
            colorHex: AMBER,
          },
        );
      },
    },
  ],
};

const cleave2: SkillDefinition = {
  id: 'warden_b2',
  name: 'Obsidian Overhead',
  slot: 'basic',
  description: 'Đòn bổ dọc đại kích làm nứt sàn đấu trường (có thể Perfect Parry).',
  cooldown: 0,
  totalDuration: 0.95,
  windupEnd: 0.4,
  activeEnd: 0.6,
  poiseArmor: true,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) =>
    t > 0.25 && t < 0.5 ? caster.forwardVector.multiplyScalar(8.0 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { torso: { x: -0.28 }, shoulderR: { x: 2.75 } } },
    { time: 0.38, pose: { torso: { x: -0.35 }, shoulderR: { x: 2.95 } } },
    { time: 0.54, pose: { pelvisY: 0.78, torso: { x: 0.52 }, shoulderR: { x: 0.15 } } },
    { time: 0.95, pose: { pelvisY: 0.92, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.1,
      execute: ({ caster, world }) => {
        world.vfx?.spawnTelegraphGlint(caster.centerWorldPos.clone().add(new THREE.Vector3(0, 1.4, 0)), 'parryable');
      },
    },
    {
      time: 0.42,
      execute: ({ caster, world }) => {
        world.audio?.playExplosion();
        const impact = caster.body.position.clone().addScaledVector(caster.forwardVector, 3.6);
        world.vfx?.spawnGroundCrack(impact, 4.6, AMBER, 1.8);
        world.vfx?.spawnShockwave(impact, AMBER, 4.5, 0.36);
        world.addCameraShake(0.32, 0.28);
        world.applyShapeHit(
          caster,
          {
            kind: 'obb',
            center: impact.clone().add(new THREE.Vector3(0, 1.4, 0)),
            forward: caster.forwardVector,
            halfExtents: new THREE.Vector3(1.8, 1.8, 3.2),
          },
          {
            damage: 98,
            poiseDamage: 48,
            knockback: caster.forwardVector.multiplyScalar(8.5).add(new THREE.Vector3(0, 3.6, 0)),
            hitstun: 0.5,
            ultGainOnHit: 16,
            heavy: true,
            colorHex: AMBER,
          },
        );
      },
    },
  ],
};

const skillQ: SkillDefinition = {
  id: 'warden_q',
  name: 'Seismic Ring',
  slot: 'Q',
  description: 'Đập kích tạo vòng sóng địa chấn lan khắp sàn đấu — bắt buộc bấm Space nhảy qua!',
  cooldown: 7.5,
  totalDuration: 1.05,
  windupEnd: 0.48,
  activeEnd: 0.68,
  poiseArmor: true,
  enableTrail: 'R',
  poseTrack: [
    { time: 0, pose: { pelvisY: 1.02, torso: { x: -0.25 }, shoulderR: { x: 2.9 } } },
    { time: 0.46, pose: { pelvisY: 1.08, torso: { x: -0.3 }, shoulderR: { x: 2.95 } } },
    { time: 0.56, pose: { pelvisY: 0.68, torso: { x: 0.55 }, shoulderR: { x: 0.1 } } },
    { time: 1.05, pose: { pelvisY: 0.92, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.08,
      execute: ({ caster, world }) => {
        world.audio?.playCast(180, 460);
        world.vfx?.spawnChargeAura(caster.body.position.clone().add(new THREE.Vector3(0, 0.8, 0)), CRIMSON, 22, 3.4);
        world.vfx?.spawnTelegraphGlint(caster.centerWorldPos.clone().add(new THREE.Vector3(0, 1.2, 0)), 'unblockable');
        world.spawnFloatingText(caster.centerWorldPos.clone().add(new THREE.Vector3(0, 1.6, 0)), 'JUMP! (SPACE)', '#ff2a55');
      },
    },
    {
      time: 0.5,
      execute: ({ caster, world }) => {
        world.audio?.playExplosion();
        world.addCameraShake(0.45, 0.35);
        world.vfx?.spawnGroundCrack(caster.body.position, 5.2, CRIMSON, 2.0);
        world.spawnRingWave({
          owner: caster,
          center: caster.body.position.clone(),
          startRadius: 1.8,
          maxRadius: world.arenaRadius,
          expandSpeed: 9.8,
          thickness: 1.05,
          maxHitHeight: 0.82,
          colorHex: CRIMSON,
          payload: {
            damage: 105,
            poiseDamage: 42,
            knockback: new THREE.Vector3(0, 6.2, 0),
            hitstun: 0.5,
            ultGainOnHit: 14,
            heavy: true,
            unblockable: true,
            colorHex: CRIMSON,
          },
        });
      },
    },
  ],
};

const skillE: SkillDefinition = {
  id: 'warden_e',
  name: 'Obsidian Barrage',
  slot: 'E',
  description: 'Phóng 5 quả cầu dung nham hình quạt áp chế tầm xa.',
  cooldown: 6.5,
  totalDuration: 0.72,
  windupEnd: 0.28,
  activeEnd: 0.48,
  poiseArmor: true,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { torso: { x: -0.2 }, shoulderR: { x: 1.8, z: -0.6 }, shoulderL: { x: 1.8, z: 0.6 } } },
    { time: 0.32, pose: { torso: { x: 0.2 }, shoulderR: { x: 1.5, z: -0.1 }, shoulderL: { x: 1.5, z: 0.1 } } },
    { time: 0.72, pose: { torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.3,
      execute: ({ caster, world, aimDirection }) => {
        world.audio?.playCast(280, 640);
        const up = new THREE.Vector3(0, 1, 0);
        const flat = aimDirection.clone().setY(0).normalize();
        for (const deg of [-24, -12, 0, 12, 24]) {
          const dir = flat.clone().applyAxisAngle(up, THREE.MathUtils.degToRad(deg)).normalize();
          world.spawnProjectile({
            owner: caster,
            origin: caster.centerWorldPos.clone().addScaledVector(dir, 1.5),
            direction: dir,
            speed: 22,
            radius: 0.45,
            maxRange: 26,
            colorHex: AMBER,
            shape: 'orb',
            explodeRadius: 1.8,
            payload: {
              damage: 54,
              poiseDamage: 18,
              knockback: dir.clone().multiplyScalar(5.5),
              hitstun: 0.28,
              ultGainOnHit: 8,
              colorHex: AMBER,
            },
          });
        }
      },
    },
  ],
};

const skillF: SkillDefinition = {
  id: 'warden_f',
  name: 'Cataclysm Leap',
  slot: 'F',
  description: 'Nhảy bổ về phía mục tiêu gây nổ địa chấn lớn.',
  cooldown: 8.5,
  totalDuration: 1.12,
  windupEnd: 0.56,
  activeEnd: 0.74,
  poiseArmor: true,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) => {
    const move = new THREE.Vector3();
    if (t < 0.36) {
      move.addScaledVector(caster.forwardVector, 12.5 * dt);
      move.y = 9.5 * dt;
    } else if (t < 0.58) {
      move.addScaledVector(caster.forwardVector, 9.5 * dt);
      move.y = -17.0 * dt;
    }
    return move;
  },
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.75, torso: { x: 0.3 }, shoulderR: { x: 2.7 } } },
    { time: 0.35, pose: { pelvisY: 1.1, torso: { x: -0.3 }, shoulderR: { x: 2.95 } } },
    { time: 0.58, pose: { pelvisY: 0.65, torso: { x: 0.6 }, shoulderR: { x: 0.1 } } },
    { time: 1.12, pose: { pelvisY: 0.92, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.08,
      execute: ({ caster, world }) => {
        world.vfx?.spawnTelegraphGlint(caster.centerWorldPos.clone().add(new THREE.Vector3(0, 1.3, 0)), 'unblockable');
        const landing = caster.body.position.clone().addScaledVector(caster.forwardVector, 6.2);
        world.vfx?.spawnTelegraphRing(landing, 5.5, CRIMSON, 0.5);
      },
    },
    {
      time: 0.58,
      execute: ({ caster, world }) => {
        caster.body.position.y = 0;
        const impact = caster.body.position.clone().addScaledVector(caster.forwardVector, 1.4);
        world.audio?.playExplosion();
        world.addCameraShake(0.48, 0.38);
        world.vfx?.spawnGroundCrack(impact, 5.8, CRIMSON, 2.2);
        world.vfx?.spawnShockwave(impact, CRIMSON, 6.0, 0.45);
        world.vfx?.spawnBurst(impact.clone().add(new THREE.Vector3(0, 0.6, 0)), AMBER, 34, 12, 1.4);
        world.applyShapeHit(
          caster,
          { kind: 'sphere', center: impact.clone().add(new THREE.Vector3(0, 1.1, 0)), radius: 5.5 },
          {
            damage: 128,
            poiseDamage: 56,
            knockback: caster.forwardVector.multiplyScalar(9).add(new THREE.Vector3(0, 7.5, 0)),
            hitstun: 0.65,
            ultGainOnHit: 16,
            heavy: true,
            unblockable: true,
            colorHex: CRIMSON,
          },
        );
      },
    },
  ],
};

const skillR: SkillDefinition = {
  id: 'warden_r',
  name: 'Oblivion Sweep',
  slot: 'R',
  description: 'Phase 2: Bắn tia Laser khổng lồ quét 300° — bắt buộc nấp sau cột đá!',
  cooldown: 11.0,
  totalDuration: 3.15,
  windupEnd: 0.72,
  activeEnd: 2.95,
  poiseArmor: true,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { pelvisY: 1.0, torso: { x: -0.25 }, shoulderR: { x: 1.6, z: -0.4 }, shoulderL: { x: 1.6, z: 0.4 } } },
    { time: 0.72, pose: { pelvisY: 0.96, torso: { x: -0.15 }, shoulderR: { x: 1.55, z: -0.1 }, shoulderL: { x: 1.55, z: 0.1 } } },
    { time: 2.95, pose: { pelvisY: 0.96, torso: { x: -0.15 }, shoulderR: { x: 1.55 } } },
    { time: 3.15, pose: { pelvisY: 0.92, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.05,
      execute: ({ caster, world }) => {
        world.audio?.playCast(160, 920);
        world.triggerUltCardEffect(caster);
        world.vfx?.spawnChargeAura(caster.centerWorldPos, CRIMSON, 32, 4.2);
        world.vfx?.spawnTelegraphGlint(caster.centerWorldPos.clone().add(new THREE.Vector3(0, 1.3, 0)), 'unblockable');
        world.spawnFloatingText(caster.centerWorldPos.clone().add(new THREE.Vector3(0, 1.9, 0)), 'HIDE BEHIND PILLAR!', '#ff2a55');
      },
    },
    {
      time: 0.72,
      execute: ({ caster, world }) => {
        world.audio?.playLaser();
        world.addCameraShake(0.38, 0.5);
        world.spawnSweepingBeam({
          owner: caster,
          startYaw: caster.facingYaw - Math.PI * 0.45,
          sweepAngleRad: Math.PI * 1.75,
          duration: 2.25,
          length: 27,
          radius: 0.72,
          colorHex: CRIMSON,
          tickInterval: 0.34,
          payload: {
            damage: 58,
            poiseDamage: 22,
            knockback: new THREE.Vector3(0, 2.5, 0),
            hitstun: 0.22,
            ultGainOnHit: 6,
            heavy: true,
            unblockable: true,
            colorHex: CRIMSON,
          },
        });
      },
    },
  ],
};

export const BOSS_WARDEN_BLUEPRINT: CharacterBlueprint = {
  id: 'boss_warden',
  name: 'Obsidian Warden',
  title: 'Trùm Cổ Ngữ (2 Phase)',
  accentCss: '#f97316',
  card: {
    id: 'boss_warden',
    name: 'Obsidian Warden',
    epithet: 'Thủ Hộ Giả Hắc Diện',
    roleTag: 'TRÙM',
    loreQuote: 'Kẻ không biết nhảy qua địa chấn hay ẩn mình sau cột đá đều hóa tro bụi.',
    defaultImagePath: '/cards/boss_warden.png',
    accentHex: AMBER,
    accentCss: '#f97316',
    secondaryHex: CRIMSON,
    equipmentStyle: 'boss_warden',
  },
  visual: {
    id: 'boss_warden',
    primaryColor: 0x18181b,
    secondaryColor: 0x09090b,
    accentColor: AMBER,
    scale: 1.62,
  },
  stats: {
    maxHp: 1850,
    maxStamina: 200,
    staminaRegen: 30,
    maxPoise: 150,
    poiseRegen: 12,
    moveSpeed: 5.4,
    dashSpeed: 16.5,
    radius: 0.9,
    height: 3.05,
  },
  basicCombo: [cleave1, cleave2],
  skills: { Q: skillQ, E: skillE, F: skillF, R: skillR },
};

