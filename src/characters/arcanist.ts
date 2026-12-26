import * as THREE from 'three';
import type { CharacterBlueprint, SkillDefinition, SkillExecutionContext } from '@/combat/CombatTypes';
import { clipBeamAgainstPillars } from '@/physics/SpatialSolver';

const PURPLE = 0xc084fc;
const MAGENTA = 0xf472b6;

function getStaffMuzzle(caster: { centerWorldPos: THREE.Vector3; forwardVector: THREE.Vector3 }): THREE.Vector3 {
  return caster.centerWorldPos.clone().addScaledVector(caster.forwardVector, 1.05).add(new THREE.Vector3(0, 0.2, 0));
}

const basic1: SkillDefinition = {
  id: 'arcanist_b1',
  name: 'Arcane Bolt I',
  slot: 'basic',
  description: 'Bắn cầu năng lượng định hướng tốc độ cao.',
  cooldown: 0,
  totalDuration: 0.36,
  windupEnd: 0.1,
  activeEnd: 0.2,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { torso: { y: -0.3 }, shoulderR: { x: 1.25, z: -0.2 } } },
    { time: 0.14, pose: { torso: { y: 0.25 }, shoulderR: { x: 1.6, z: -0.05 }, elbowR: { x: 0.1 } } },
    { time: 0.36, pose: { torso: { y: 0 }, shoulderR: { x: 0.55 } } },
  ],
  events: [
    {
      time: 0.11,
      execute: ({ caster, world, aimDirection }) => {
        world.audio?.playCast(640, 1080);
        world.spawnProjectile({
          owner: caster,
          origin: getStaffMuzzle(caster),
          direction: aimDirection,
          speed: 33,
          radius: 0.28,
          maxRange: 28,
          colorHex: PURPLE,
          shape: 'orb',
          payload: {
            damage: 46,
            poiseDamage: 12,
            knockback: aimDirection.clone().setY(0).normalize().multiplyScalar(2.4),
            hitstun: 0.18,
            ultGainOnHit: 7,
            colorHex: PURPLE,
          },
        });
      },
    },
  ],
};

const basic2: SkillDefinition = {
  id: 'arcanist_b2',
  name: 'Arcane Bolt II',
  slot: 'basic',
  description: 'Bắn phát năng lượng thứ hai tốc độ cao hơn.',
  cooldown: 0,
  totalDuration: 0.36,
  windupEnd: 0.1,
  activeEnd: 0.2,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { torso: { y: 0.3 }, shoulderL: { x: 1.35, z: 0.2 } } },
    { time: 0.14, pose: { torso: { y: -0.25 }, shoulderL: { x: 1.65, z: 0.05 } } },
    { time: 0.36, pose: { torso: { y: 0 } } },
  ],
  events: [
    {
      time: 0.11,
      execute: ({ caster, world, aimDirection }) => {
        world.audio?.playCast(720, 1200);
        world.spawnProjectile({
          owner: caster,
          origin: getStaffMuzzle(caster),
          direction: aimDirection,
          speed: 35,
          radius: 0.3,
          maxRange: 28,
          colorHex: MAGENTA,
          shape: 'orb',
          payload: {
            damage: 48,
            poiseDamage: 14,
            knockback: aimDirection.clone().setY(0).normalize().multiplyScalar(2.6),
            hitstun: 0.2,
            ultGainOnHit: 7,
            colorHex: MAGENTA,
          },
        });
      },
    },
  ],
};

const basic3: SkillDefinition = {
  id: 'arcanist_b3',
  name: 'Astral Surge',
  slot: 'basic',
  description: 'Phóng cầu năng lượng cường hóa phát nổ nhỏ khi va chạm.',
  cooldown: 0,
  totalDuration: 0.5,
  windupEnd: 0.16,
  activeEnd: 0.3,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { pelvisY: 1.04, torso: { x: -0.15 }, shoulderR: { x: 1.9 }, shoulderL: { x: 1.9 } } },
    { time: 0.2, pose: { pelvisY: 0.96, torso: { x: 0.2 }, shoulderR: { x: 1.5, z: -0.1 }, shoulderL: { x: 1.5, z: 0.1 } } },
    { time: 0.5, pose: { pelvisY: 0.98, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.18,
      execute: ({ caster, world, aimDirection }) => {
        world.audio?.playCast(500, 1320);
        world.spawnProjectile({
          owner: caster,
          origin: getStaffMuzzle(caster),
          direction: aimDirection,
          speed: 28,
          radius: 0.42,
          maxRange: 28,
          colorHex: MAGENTA,
          shape: 'orb',
          explodeRadius: 2.1,
          payload: {
            damage: 74,
            poiseDamage: 24,
            knockback: aimDirection.clone().setY(0).normalize().multiplyScalar(5.5),
            hitstun: 0.32,
            ultGainOnHit: 12,
            heavy: true,
            colorHex: MAGENTA,
          },
        });
      },
    },
  ],
};

const skillQ: SkillDefinition = {
  id: 'arcanist_q',
  name: 'Nova Sphere',
  slot: 'Q',
  description: 'Bắn quả cầu năng lượng lớn phát nổ lan AoE 3.8m khi chạm mục tiêu hoặc cột trụ.',
  cooldown: 4.5,
  totalDuration: 0.52,
  windupEnd: 0.18,
  activeEnd: 0.34,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { pelvisY: 1.06, shoulderR: { x: 2.1, z: -0.4 }, shoulderL: { x: 2.1, z: 0.4 } } },
    { time: 0.22, pose: { pelvisY: 0.94, torso: { x: 0.24 }, shoulderR: { x: 1.55, z: -0.1 }, shoulderL: { x: 1.55, z: 0.1 } } },
    { time: 0.52, pose: { pelvisY: 0.98, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.2,
      execute: ({ caster, world, aimDirection }) => {
        world.audio?.playCast(320, 880);
        world.spawnProjectile({
          owner: caster,
          origin: getStaffMuzzle(caster),
          direction: aimDirection,
          speed: 20,
          radius: 0.6,
          maxRange: 28,
          colorHex: MAGENTA,
          shape: 'orb',
          explodeRadius: 4.0,
          payload: {
            damage: 122,
            poiseDamage: 38,
            knockback: aimDirection.clone().setY(0).normalize().multiplyScalar(9.0).add(new THREE.Vector3(0, 2.5, 0)),
            hitstun: 0.42,
            ultGainOnHit: 16,
            heavy: true,
            colorHex: MAGENTA,
          },
        });
      },
    },
  ],
};

const skillE: SkillDefinition = {
  id: 'arcanist_e',
  name: 'Gravity Sigil',
  slot: 'E',
  description: 'Đặt vòng ấn trọng lực làm chậm 60%, hút kẻ địch vào tâm rồi phát nổ sau 1.2s (giữ chân Đấu sĩ).',
  cooldown: 9.0,
  totalDuration: 0.48,
  windupEnd: 0.16,
  activeEnd: 0.3,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { pelvisY: 1.06, shoulderR: { x: 2.4 }, shoulderL: { x: 1.2 } } },
    { time: 0.2, pose: { pelvisY: 0.92, torso: { x: 0.2 }, shoulderR: { x: 0.7 } } },
    { time: 0.48, pose: { pelvisY: 0.98, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.18,
      execute: ({ caster, world, aimPoint }) => {
        world.audio?.playCast(260, 520);
        world.spawnGroundZone({
          owner: caster,
          center: aimPoint.clone(),
          radius: 4.4,
          duration: 1.2,
          colorHex: PURPLE,
          slowFactor: 0.4,
          pullStrength: 4.4,
          detonatePayload: {
            damage: 135,
            poiseDamage: 48,
            knockback: new THREE.Vector3(0, 6.2, 0),
            hitstun: 0.5,
            ultGainOnHit: 18,
            heavy: true,
            colorHex: PURPLE,
          },
        });
      },
    },
  ],
};

const skillF: SkillDefinition = {
  id: 'arcanist_f',
  name: 'Aether Beam',
  slot: 'F',
  description: 'Tụ năng lượng ngắn rồi bắn tia Laser xuyên thấu 26m đẩy văng & phá Poise mạnh.',
  cooldown: 7.0,
  totalDuration: 0.72,
  windupEnd: 0.34,
  activeEnd: 0.5,
  poiseArmor: true,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { pelvisY: 1.02, torso: { x: -0.15, y: -0.2 }, shoulderR: { x: 1.5, z: -0.35 }, shoulderL: { x: 1.5, z: 0.35 } } },
    { time: 0.32, pose: { pelvisY: 1.04, torso: { x: -0.2 }, shoulderR: { x: 1.6, z: -0.08 }, shoulderL: { x: 1.6, z: 0.08 } } },
    { time: 0.42, pose: { pelvisY: 0.94, torso: { x: -0.3 }, shoulderR: { x: 1.6, z: -0.05 } } },
    { time: 0.72, pose: { pelvisY: 0.98, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.04,
      execute: ({ caster, world }) => {
        world.audio?.playCast(420, 1400);
        world.vfx?.spawnChargeAura(getStaffMuzzle(caster), MAGENTA, 16, 2.0);
        world.vfx?.spawnTelegraphGlint(getStaffMuzzle(caster), 'parryable');
      },
    },
    {
      time: 0.35,
      execute: ({ caster, world, aimDirection }) => {
        const start = getStaffMuzzle(caster);
        const dir = aimDirection.clone().normalize();
        const maxLen = 26;
        const clippedLen = clipBeamAgainstPillars(start, dir, maxLen, world.pillars, 0.12);
        const end = start.clone().addScaledVector(dir, clippedLen);

        world.audio?.playLaser();
        world.addCameraShake(0.26, 0.25);
        world.vfx?.spawnBeam(start, end, MAGENTA, 0.34, 0.34);
        world.vfx?.spawnBurst(end, MAGENTA, 18, 8, 1.0);

        world.applyShapeHit(
          caster,
          { kind: 'beam', start, direction: dir, length: maxLen, radius: 0.62 },
          {
            damage: 145,
            poiseDamage: 58,
            knockback: dir.clone().setY(0).normalize().multiplyScalar(15.0),
            hitstun: 0.45,
            ultGainOnHit: 18,
            heavy: true,
            colorHex: MAGENTA,
          },
        );
      },
    },
  ],
};

const skillR: SkillDefinition = {
  id: 'arcanist_r',
  name: 'Starfall Cataclysm',
  slot: 'R',
  description: 'Chiêu cuối: Triệu hồi 6 thiên thạch năng lượng rơi liên hoàn xuống khu vực mục tiêu.',
  cooldown: 2.0,
  totalDuration: 1.25,
  windupEnd: 0.22,
  activeEnd: 1.05,
  poiseArmor: true,
  invulnerable: true,
  enableTrail: 'NONE',
  poseTrack: [
    { time: 0, pose: { pelvisY: 1.25, torso: { x: -0.25 }, shoulderR: { x: 2.9, z: -0.3 }, shoulderL: { x: 2.9, z: 0.3 } } },
    { time: 0.95, pose: { pelvisY: 1.32, torso: { x: -0.15 }, shoulderR: { x: 2.8, z: -0.45 }, shoulderL: { x: 2.8, z: 0.45 } } },
    { time: 1.25, pose: { pelvisY: 0.98, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.04,
      execute: ({ caster, world }) => {
        world.triggerUltCinematic(0.52);
        world.triggerUltCardEffect(caster);
        world.vfx?.spawnChargeAura(caster.centerWorldPos, MAGENTA, 24, 3.0);
        world.vfx?.spawnTelegraphGlint(caster.centerWorldPos.clone().add(new THREE.Vector3(0, 1.1, 0)), 'unblockable');
      },
    },
    ...[0, 1, 2, 3, 4, 5].map((idx) => ({
      time: 0.2 + idx * 0.14,
      execute: ({ caster, world, aimPoint }: SkillExecutionContext) => {
      const opp = world.getOpponentOf(caster);
      const baseTarget = opp && opp.isAlive ? opp.body.position.clone() : aimPoint.clone();
      const angle = (idx / 6) * Math.PI * 2;
      const spread = idx === 0 ? 0.2 : 2.6;
      const targetPt = new THREE.Vector3(
        baseTarget.x + Math.cos(angle) * spread,
        0,
        baseTarget.z + Math.sin(angle) * spread,
      );
      // Clamp inside arena
      const r = Math.hypot(targetPt.x, targetPt.z);
      if (r > world.arenaRadius - 1.5) {
        targetPt.multiplyScalar((world.arenaRadius - 1.5) / r);
      }

      world.audio?.playCast(780 - idx * 45, 360);
      world.vfx?.spawnTelegraphRing(targetPt, 3.4, MAGENTA, 0.46);

      const spawnSky = targetPt.clone().add(new THREE.Vector3(2.5, 16, -2.0));
      const fallDir = new THREE.Vector3().subVectors(targetPt, spawnSky).normalize();
      world.spawnProjectile({
        owner: caster,
        origin: spawnSky,
        direction: fallDir,
        speed: 35,
        radius: 0.68,
        maxRange: 25,
        colorHex: idx % 2 === 0 ? MAGENTA : PURPLE,
        shape: 'meteor',
        explodeRadius: 3.5,
        payload: {
          damage: 64,
          poiseDamage: 24,
          knockback: new THREE.Vector3(0, 4.5, 0),
          hitstun: 0.38,
          ultGainOnHit: 0,
          heavy: true,
          unblockable: idx === 5,
          colorHex: MAGENTA,
        },
      });
    },
  })),
  ],
};

export const ARCANIST_BLUEPRINT: CharacterBlueprint = {
  id: 'arcanist',
  name: 'Arcanist',
  title: 'Pháp Sư Nguyên Tố / Tầm Xa',
  accentCss: '#c084fc',
  card: {
    id: 'arcanist',
    name: 'Arcanist',
    epithet: 'Chúa Tể Cổ Ngữ',
    roleTag: 'PHÁP SƯ',
    loreQuote: 'Khoảng cách là chân lý; mọi chiến binh nặng nề đều gục trước tinh tú.',
    defaultImagePath: '/cards/arcanist.png',
    accentHex: PURPLE,
    accentCss: '#c084fc',
    secondaryHex: MAGENTA,
    equipmentStyle: 'arcanist',
  },
  visual: {
    id: 'arcanist',
    primaryColor: 0x3b1d5e,
    secondaryColor: 0x130d24,
    accentColor: PURPLE,
  },
  stats: {
    maxHp: 920,
    maxStamina: 105,
    staminaRegen: 28,
    maxPoise: 85,
    poiseRegen: 14,
    moveSpeed: 7.3,
    dashSpeed: 20.5,
    radius: 0.52,
    height: 1.85,
  },
  basicCombo: [basic1, basic2, basic3],
  skills: { Q: skillQ, E: skillE, F: skillF, R: skillR },
};

