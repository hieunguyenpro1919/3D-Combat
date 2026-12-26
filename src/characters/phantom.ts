import * as THREE from 'three';
import type { CharacterBlueprint, SkillDefinition } from '@/combat/CombatTypes';

const CRIMSON = 0xfb7185;
const DEEP_RED = 0xf43f5e;

const basic1: SkillDefinition = {
  id: 'phantom_b1',
  name: 'Right Fang',
  slot: 'basic',
  description: 'Nhát chém song đao cực nhanh tay phải.',
  cooldown: 0,
  totalDuration: 0.28,
  windupEnd: 0.07,
  activeEnd: 0.17,
  enableTrail: 'R',
  rootMotion: (t, dt, caster) =>
    t < 0.14 ? caster.forwardVector.multiplyScalar(6.5 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.84, torso: { x: 0.25, y: -0.65 }, shoulderR: { x: 0.5, y: -0.9, z: -0.6 } } },
    { time: 0.15, pose: { pelvisY: 0.82, torso: { x: 0.25, y: 0.75 }, shoulderR: { x: 1.1, y: 0.9, z: -0.2 } } },
    { time: 0.28, pose: { pelvisY: 0.85, torso: { x: 0.2, y: 0 } } },
  ],
  events: [
    {
      time: 0.08,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(1.35);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, CRIMSON, 2.3, 0.2);
        world.applyShapeHit(
          caster,
          {
            kind: 'sector',
            origin: caster.centerWorldPos,
            forward: caster.forwardVector,
            radius: 2.55,
            angleRad: Math.PI * 0.65,
            halfHeight: 1.2,
          },
          {
            damage: 38,
            poiseDamage: 9,
            knockback: caster.forwardVector.multiplyScalar(2.0),
            hitstun: 0.2,
            ultGainOnHit: 6,
            colorHex: CRIMSON,
          },
        );
      },
    },
  ],
};

const basic2: SkillDefinition = {
  id: 'phantom_b2',
  name: 'Left Fang',
  slot: 'basic',
  description: 'Nhát chém ngược tay trái nối tiếp.',
  cooldown: 0,
  totalDuration: 0.28,
  windupEnd: 0.07,
  activeEnd: 0.17,
  enableTrail: 'L',
  rootMotion: (t, dt, caster) =>
    t < 0.14 ? caster.forwardVector.multiplyScalar(6.5 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.84, torso: { x: 0.25, y: 0.65 }, shoulderL: { x: 0.5, y: 0.9, z: 0.6 } } },
    { time: 0.15, pose: { pelvisY: 0.82, torso: { x: 0.25, y: -0.75 }, shoulderL: { x: 1.1, y: -0.9, z: 0.2 } } },
    { time: 0.28, pose: { pelvisY: 0.85, torso: { x: 0.2, y: 0 } } },
  ],
  events: [
    {
      time: 0.08,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(1.45);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, CRIMSON, 2.3, -0.2);
        world.applyShapeHit(
          caster,
          {
            kind: 'sector',
            origin: caster.centerWorldPos,
            forward: caster.forwardVector,
            radius: 2.55,
            angleRad: Math.PI * 0.65,
            halfHeight: 1.2,
          },
          {
            damage: 40,
            poiseDamage: 10,
            knockback: caster.forwardVector.multiplyScalar(2.2),
            hitstun: 0.2,
            ultGainOnHit: 6,
            colorHex: CRIMSON,
          },
        );
      },
    },
  ],
};

const basic3: SkillDefinition = {
  id: 'phantom_b3',
  name: 'Cross Rend',
  slot: 'basic',
  description: 'Đòn chém chữ X đồng thời bằng cả hai song đao.',
  cooldown: 0,
  totalDuration: 0.34,
  windupEnd: 0.1,
  activeEnd: 0.22,
  enableTrail: 'BOTH',
  rootMotion: (t, dt, caster) =>
    t < 0.18 ? caster.forwardVector.multiplyScalar(7.5 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.8, torso: { x: 0.3 }, shoulderR: { x: 1.3, y: 0.7 }, shoulderL: { x: 1.3, y: -0.7 } } },
    { time: 0.18, pose: { pelvisY: 0.86, torso: { x: 0.1 }, shoulderR: { x: 0.7, y: -1.1, z: -0.8 }, shoulderL: { x: 0.7, y: 1.1, z: 0.8 } } },
    { time: 0.34, pose: { pelvisY: 0.85, torso: { x: 0.2 } } },
  ],
  events: [
    {
      time: 0.11,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(1.2);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, DEEP_RED, 2.7, 0.5);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, DEEP_RED, 2.7, -0.5);
        world.applyShapeHit(
          caster,
          {
            kind: 'sector',
            origin: caster.centerWorldPos,
            forward: caster.forwardVector,
            radius: 2.75,
            angleRad: Math.PI * 0.78,
            halfHeight: 1.3,
          },
          {
            damage: 58,
            poiseDamage: 16,
            knockback: caster.forwardVector.multiplyScalar(3.5),
            hitstun: 0.26,
            ultGainOnHit: 8,
            colorHex: DEEP_RED,
          },
        );
      },
    },
  ],
};

const basic4: SkillDefinition = {
  id: 'phantom_b4',
  name: 'Shadow Finisher',
  slot: 'basic',
  description: 'Đòn kết liễu chuỗi đánh thường, kích nổ Shadow Mark nếu có.',
  cooldown: 0,
  totalDuration: 0.44,
  windupEnd: 0.14,
  activeEnd: 0.28,
  enableTrail: 'BOTH',
  rootMotion: (t, dt, caster) =>
    t < 0.22 ? caster.forwardVector.multiplyScalar(9.5 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.75, torso: { x: 0.45, y: -1.1 }, shoulderR: { x: 0.9, z: -0.9 }, shoulderL: { x: 0.9, z: 0.9 } } },
    { time: 0.22, pose: { pelvisY: 0.88, torso: { x: 0.1, y: 1.2 }, shoulderR: { x: 1.3, z: -0.5 }, shoulderL: { x: 1.3, z: 0.5 } } },
    { time: 0.44, pose: { pelvisY: 0.85, torso: { x: 0.2, y: 0 } } },
  ],
  events: [
    {
      time: 0.15,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(1.05);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, CRIMSON, 3.0, 0);
        world.applyShapeHit(
          caster,
          {
            kind: 'sector',
            origin: caster.centerWorldPos,
            forward: caster.forwardVector,
            radius: 3.0,
            angleRad: Math.PI * 0.88,
            halfHeight: 1.3,
          },
          {
            damage: 74,
            poiseDamage: 28,
            knockback: caster.forwardVector.multiplyScalar(6.5),
            hitstun: 0.35,
            ultGainOnHit: 12,
            heavy: true,
            consumeShadowMarkBonus: 55,
            colorHex: CRIMSON,
          },
        );
      },
    },
  ],
};

const skillQ: SkillDefinition = {
  id: 'phantom_q',
  name: 'Shadow Kunai',
  slot: 'Q',
  description: 'Phóng 3 phi tiêu hình nón gắn ấn Shadow Mark (6s) lên mục tiêu.',
  cooldown: 4.0,
  totalDuration: 0.36,
  windupEnd: 0.1,
  activeEnd: 0.22,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.84, torso: { y: -0.5 }, shoulderR: { x: 1.3, y: -0.8 } } },
    { time: 0.14, pose: { pelvisY: 0.82, torso: { y: 0.5 }, shoulderR: { x: 1.5, y: 0.7 }, shoulderL: { x: 1.5, y: -0.5 } } },
    { time: 0.36, pose: { pelvisY: 0.85, torso: { y: 0 } } },
  ],
  events: [
    {
      time: 0.11,
      execute: ({ caster, world, aimDirection }) => {
        world.audio?.playSwing(1.7);
        const up = new THREE.Vector3(0, 1, 0);
        for (const angleDeg of [-10, 0, 10]) {
          const dir = aimDirection.clone().applyAxisAngle(up, THREE.MathUtils.degToRad(angleDeg)).normalize();
          world.spawnProjectile({
            owner: caster,
            origin: caster.centerWorldPos.clone().addScaledVector(dir, 0.8),
            direction: dir,
            speed: 35,
            radius: 0.24,
            maxRange: 22,
            colorHex: CRIMSON,
            shape: 'kunai',
            payload: {
              damage: 36,
              poiseDamage: 10,
              knockback: dir.clone().setY(0).normalize().multiplyScalar(2.0),
              hitstun: 0.16,
              ultGainOnHit: 6,
              applyShadowMark: true,
              colorHex: CRIMSON,
            },
          });
        }
      },
    },
  ],
};

const skillE: SkillDefinition = {
  id: 'phantom_e',
  name: 'Shadowstep',
  slot: 'E',
  description: 'Dịch chuyển bất tử (i-frame) & giải làm chậm ra sau lưng mục tiêu bị gắn Shadow Mark để kích nổ ấn.',
  cooldown: 7.0,
  totalDuration: 0.44,
  windupEnd: 0.12,
  activeEnd: 0.25,
  invulnerable: true,
  enableTrail: 'BOTH',
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.72, torso: { x: 0.5 }, shoulderR: { x: -0.6 }, shoulderL: { x: -0.6 } } },
    { time: 0.18, pose: { pelvisY: 0.84, torso: { x: 0.25, y: 0.9 }, shoulderR: { x: 1.3, y: 0.9 }, shoulderL: { x: 1.3, y: -0.9 } } },
    { time: 0.44, pose: { pelvisY: 0.85, torso: { x: 0.2, y: 0 } } },
  ],
  events: [
    {
      time: 0.08,
      execute: ({ caster, world }) => {
        caster.clearSlow();
        world.audio?.playDash();
        world.vfx?.spawnAfterimage(caster.body.position, caster.facingYaw, CRIMSON, 0.36);
        world.vfx?.spawnBurst(caster.centerWorldPos, DEEP_RED, 14, 7, 0.8);

        const enemy = world.getOpponentOf(caster);
        if (enemy && enemy.isAlive && enemy.shadowMarkTimer > 0) {
          // Teleport behind marked enemy
          const behind = enemy.body.position.clone().addScaledVector(enemy.forwardVector, -1.75);
          const r = Math.hypot(behind.x, behind.z);
          if (r > world.arenaRadius - 1.0) {
            behind.multiplyScalar((world.arenaRadius - 1.0) / r);
          }
          caster.body.position.set(behind.x, enemy.body.position.y, behind.z);
          const toEnemy = new THREE.Vector3().subVectors(enemy.body.position, caster.body.position).setY(0).normalize();
          caster.faceDirection(toEnemy, 1.0);
        } else {
          // Unmarked fallback: blink 8.5m forward
          const dest = caster.body.position.clone().addScaledVector(caster.forwardVector, 8.5);
          const r = Math.hypot(dest.x, dest.z);
          if (r > world.arenaRadius - 1.0) {
            dest.multiplyScalar((world.arenaRadius - 1.0) / r);
          }
          caster.body.position.set(dest.x, caster.body.position.y, dest.z);
        }
        world.vfx?.spawnBurst(caster.centerWorldPos, CRIMSON, 16, 7.5, 0.9);
      },
    },
    {
      time: 0.16,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(1.25);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, CRIMSON, 3.1, 0.45);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, CRIMSON, 3.1, -0.45);
        world.applyShapeHit(
          caster,
          {
            kind: 'sector',
            origin: caster.centerWorldPos,
            forward: caster.forwardVector,
            radius: 3.2,
            angleRad: Math.PI * 0.95,
            halfHeight: 1.5,
          },
          {
            damage: 98,
            poiseDamage: 40,
            knockback: caster.forwardVector.multiplyScalar(5.5),
            hitstun: 0.42,
            ultGainOnHit: 16,
            heavy: true,
            consumeShadowMarkBonus: 85,
            colorHex: CRIMSON,
          },
        );
      },
    },
  ],
};

const skillF: SkillDefinition = {
  id: 'phantom_f',
  name: 'Whirlwind Rend',
  slot: 'F',
  description: 'Xoay người chém lốc xoáy 360° gây 3 lượt sát thương liên tục quanh bản thân.',
  cooldown: 6.0,
  totalDuration: 0.72,
  windupEnd: 0.1,
  activeEnd: 0.58,
  poiseArmor: true,
  enableTrail: 'BOTH',
  rootMotion: (t, dt, caster) =>
    t >= 0.08 && t <= 0.56 ? caster.forwardVector.multiplyScalar(7.5 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.82, torso: { y: 0 }, shoulderR: { x: 1.4, z: -1.4 }, shoulderL: { x: 1.4, z: 1.4 } } },
    { time: 0.2, pose: { pelvisY: 0.82, torso: { y: Math.PI * 1.8 }, shoulderR: { x: 1.4, z: -1.5 }, shoulderL: { x: 1.4, z: 1.5 } } },
    { time: 0.45, pose: { pelvisY: 0.82, torso: { y: Math.PI * 3.8 }, shoulderR: { x: 1.4, z: -1.5 }, shoulderL: { x: 1.4, z: 1.5 } } },
    { time: 0.72, pose: { pelvisY: 0.85, torso: { y: 0 } } },
  ],
  events: [0.14, 0.32, 0.5].map((hitTime, idx) => ({
    time: hitTime,
    execute: ({ caster, world }) => {
      world.audio?.playSwing(1.3 + idx * 0.12);
      world.vfx?.spawnShockwave(caster.body.position, CRIMSON, 3.3, 0.22, 0.95);
      world.applyShapeHit(
        caster,
        { kind: 'sphere', center: caster.centerWorldPos, radius: 3.2 },
        {
          damage: 48,
          poiseDamage: 16,
          knockback: caster.forwardVector.multiplyScalar(idx === 2 ? 6.5 : 2.2),
          hitstun: 0.24,
          ultGainOnHit: 7,
          heavy: idx === 2,
          colorHex: CRIMSON,
        },
      );
    },
  })),
};

const skillR: SkillDefinition = {
  id: 'phantom_r',
  name: 'Thousand Shadows',
  slot: 'R',
  description: 'Chiêu cuối: Biến ảnh trảm liên hoàn 6 nhát tốc độ ánh sáng quanh mục tiêu, kết liễu bằng vết chém chữ X.',
  cooldown: 2.0,
  totalDuration: 1.22,
  windupEnd: 0.12,
  activeEnd: 1.05,
  poiseArmor: true,
  invulnerable: true,
  enableTrail: 'BOTH',
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.72, torso: { x: 0.45 }, shoulderR: { x: 1.4, z: -1.1 }, shoulderL: { x: 1.4, z: 1.1 } } },
    { time: 0.55, pose: { pelvisY: 0.86, torso: { x: 0.2, y: 1.2 }, shoulderR: { x: 1.5, z: -0.5 }, shoulderL: { x: 1.5, z: 0.5 } } },
    { time: 0.92, pose: { pelvisY: 0.78, torso: { x: 0.35, y: -1.1 }, shoulderR: { x: 1.2, z: -1.3 }, shoulderL: { x: 1.2, z: 1.3 } } },
    { time: 1.22, pose: { pelvisY: 0.85, torso: { x: 0.2, y: 0 } } },
  ],
  events: [
    {
      time: 0.03,
      execute: ({ caster, world }) => {
        world.triggerUltCinematic(0.45);
        world.triggerUltCardEffect(caster);
        world.vfx?.spawnChargeAura(caster.centerWorldPos, CRIMSON, 18, 2.4);
        world.vfx?.spawnTelegraphGlint(caster.centerWorldPos.clone().add(new THREE.Vector3(0, 0.7, 0)), 'unblockable');
      },
    },
    ...[0, 1, 2, 3, 4].map((idx) => ({
      time: 0.14 + idx * 0.14,
      execute: ({ caster, world }: { caster: import('@/combat/Fighter').Fighter; world: import('@/combat/CombatTypes').CombatWorldAPI }) => {
        const enemy = world.getOpponentOf(caster);
        world.vfx?.spawnAfterimage(caster.body.position, caster.facingYaw, CRIMSON, 0.4);

        if (enemy && enemy.isAlive && caster.body.position.distanceTo(enemy.body.position) <= 15) {
          const ang = (idx / 5) * Math.PI * 2 + 0.4;
          const pos = new THREE.Vector3(
            enemy.body.position.x + Math.cos(ang) * 2.1,
            0,
            enemy.body.position.z + Math.sin(ang) * 2.1,
          );
          const r = Math.hypot(pos.x, pos.z);
          if (r > world.arenaRadius - 1) pos.multiplyScalar((world.arenaRadius - 1) / r);
          caster.body.position.copy(pos);
          const dir = new THREE.Vector3().subVectors(enemy.body.position, pos).setY(0).normalize();
          caster.faceDirection(dir, 1.0);
        } else {
          caster.body.position.addScaledVector(caster.forwardVector, 2.2);
        }

        world.audio?.playSwing(1.4 + idx * 0.1);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, CRIMSON, 3.2, idx % 2 === 0 ? 0.5 : -0.5);
        world.applyShapeHit(
          caster,
          { kind: 'sphere', center: caster.centerWorldPos.clone().addScaledVector(caster.forwardVector, 1.3), radius: 3.1 },
          {
            damage: 38,
            poiseDamage: 9,
            knockback: new THREE.Vector3(0, 0.5, 0),
            hitstun: 0.25,
            ultGainOnHit: 0,
            hitstop: 0.025,
            colorHex: CRIMSON,
          },
        );
      },
    })),
    {
      time: 0.92,
      execute: ({ caster, world }) => {
        world.audio?.playExplosion();
        world.addCameraShake(0.5, 0.35);
        const center = caster.centerWorldPos.clone().addScaledVector(caster.forwardVector, 1.8);
        world.vfx?.spawnSlashArc(center, caster.facingYaw, DEEP_RED, 4.4, 0.65, 0.32);
        world.vfx?.spawnSlashArc(center, caster.facingYaw, DEEP_RED, 4.4, -0.65, 0.32);
        world.vfx?.spawnShockwave(center, CRIMSON, 4.8, 0.4, 0);
        world.vfx?.spawnBurst(center, CRIMSON, 36, 12, 1.4);
        world.applyShapeHit(
          caster,
          { kind: 'sphere', center, radius: 4.5 },
          {
            damage: 118,
            poiseDamage: 65,
            knockback: caster.forwardVector.multiplyScalar(10).add(new THREE.Vector3(0, 5, 0)),
            hitstun: 0.75,
            ultGainOnHit: 0,
            hitstop: 0.1,
            heavy: true,
            unblockable: true,
            consumeShadowMarkBonus: 70,
            colorHex: DEEP_RED,
          },
        );
      },
    },
  ],
};

export const PHANTOM_BLUEPRINT: CharacterBlueprint = {
  id: 'phantom',
  name: 'Phantom',
  title: 'Sát Thủ Song Đao / Tốc Độ',
  accentCss: '#fb7185',
  card: {
    id: 'phantom',
    name: 'Phantom',
    epithet: 'Bóng Ma Đoạt Mệnh',
    roleTag: 'SÁT THỦ',
    loreQuote: 'Khi ấn chú đỏ khắc lên lưng ngươi, phép thuật đã trở nên vô nghĩa.',
    defaultImagePath: '/cards/phantom.png',
    accentHex: CRIMSON,
    accentCss: '#fb7185',
    secondaryHex: DEEP_RED,
    equipmentStyle: 'phantom',
  },
  visual: {
    id: 'phantom',
    primaryColor: 0x271522,
    secondaryColor: 0x0d0811,
    accentColor: CRIMSON,
  },
  stats: {
    maxHp: 960,
    maxStamina: 125,
    staminaRegen: 32,
    maxPoise: 90,
    poiseRegen: 15,
    moveSpeed: 8.3,
    dashSpeed: 23.0,
    radius: 0.5,
    height: 1.82,
  },
  basicCombo: [basic1, basic2, basic3, basic4],
  skills: { Q: skillQ, E: skillE, F: skillF, R: skillR },
};

