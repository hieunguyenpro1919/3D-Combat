import * as THREE from 'three';
import {
  createCardVariant,
  type CharacterAIBrain,
  type CharacterForm,
  type PassiveModule,
  type SkillDefinition,
} from '@/combat/CombatTypes';
import { CONG_TOAN_Y_BLUEPRINT } from './congToanY';

const DIVINE_GOLD = 0xfde047;
const DEMONIC_CRIMSON = 0xef4444;
const WIND_GREEN = 0x22c55e;

export const STMA_CHARGE_KEY = 'stmaCharge';
export const STMA_CHARGE_MAX = 300;
export const STMA_CHARGE_MIN_CAST = 25;

export const STMA_DEMON_POWER_KEY = 'stmaDemonPower';
export const STMA_DEMON_PULSE_TIMER_KEY = 'stmaDemonPulseTimer';

export const STMA_REALITY_STORM_KEY = 'stmaRealityStorm';
export const STMA_REALITY_TICK_KEY = 'stmaRealityTick';

export const STMA_DIVINE_STORM_TIMER_KEY = 'stmaDivineStormTimer';
export const STMA_DIVINE_STORM_TICK_KEY = 'stmaDivineStormTick';
export const STMA_DIVINE_STORM_DURATION = 3.0;
export const STMA_DIVINE_STORM_INTERVAL = 0.4;
export const STMA_DIVINE_STORM_RADIUS = 6.5;

/** Shared Reality Storm tick: keeps slamming trapped enemies until they die */
function updateRealityStorm(
  attacker: Parameters<NonNullable<PassiveModule['onUpdate']>>[0],
  dt: number,
  world: Parameters<NonNullable<PassiveModule['onUpdate']>>[2],
): void {
  const enemy = world.getOpponentOf(attacker);
  if (!enemy || !enemy.isAlive) return;
  if (enemy.getResource(STMA_REALITY_STORM_KEY, 0) <= 0) return;

  const tick = enemy.getResource(STMA_REALITY_TICK_KEY, 0) - dt;
  if (tick <= 0) {
    enemy.setResource(STMA_REALITY_TICK_KEY, 0.55);
    const stormDmg = Math.round(32 + enemy.stats.maxHp * 0.018);
    world.vfx?.spawnShockwave(enemy.body.position, WIND_GREEN, 3.2, 0.28);
    world.vfx?.spawnBurst(enemy.centerWorldPos, DEMONIC_CRIMSON, 10, 6.0, 0.7);
    world.spawnFloatingText(
      enemy.centerWorldPos.clone().add(new THREE.Vector3(0, 0.9, 0)),
      'BÃO THỰC TẠI ẢO!',
      '#f87171',
    );
    world.applyShapeHit(
      attacker,
      { kind: 'sphere', center: enemy.centerWorldPos, radius: 2.2 },
      {
        damage: stormDmg,
        poiseDamage: 8,
        knockback: new THREE.Vector3(0, 0.8, 0),
        hitstun: 0.08,
        ultGainOnHit: 0,
        damageType: 'true',
        ignoreBlock: true,
        ignoreParry: true,
        ignoreCounter: true,
        ignoreInvulnerable: true,
        colorHex: DEMONIC_CRIMSON,
      },
    );
  } else {
    enemy.setResource(STMA_REALITY_TICK_KEY, tick);
  }
}

const kiemThanPassive: PassiveModule = {
  id: 'kiem_than_passive',
  name: 'Kiếm Thần',
  description:
    'Ở Dạng Thần, liên tục tích lũy lực lượng (0% → 300%) cho đại chiêu <Tru Thần Diệt Ma>. Nhấn Q để chuyển sang Dạng Ma.',
  onReset(fighter) {
    fighter.setResource(STMA_CHARGE_KEY, 30);
    fighter.setResource(STMA_DEMON_POWER_KEY, 50);
    fighter.setResource(STMA_DEMON_PULSE_TIMER_KEY, 1.2);
    fighter.setResource(STMA_DIVINE_STORM_TIMER_KEY, 0);
    fighter.setResource(STMA_DIVINE_STORM_TICK_KEY, 0);
  },
  onUpdate(fighter, dt, world) {
    const prev = fighter.getResource(STMA_CHARGE_KEY, 0);
    const rate = fighter.state === 'IDLE' || fighter.state === 'BLOCK' ? 24 : 15;
    const next = Math.min(STMA_CHARGE_MAX, prev + rate * dt);
    fighter.setResource(STMA_CHARGE_KEY, next);

    if (Math.floor(prev / 100) < Math.floor(next / 100)) {
      world.vfx?.spawnChargeAura(fighter.centerWorldPos, DIVINE_GOLD, 16, 2.6);
      world.audio?.playCast(620, 1280);
    }

    // Active <Cuồng Kiếm (Thần)> storm aura following caster (3.0s, pull + 30% slow, dual hit every 0.4s)
    const stormTimer = fighter.getResource(STMA_DIVINE_STORM_TIMER_KEY, 0);
    if (stormTimer > 0) {
      fighter.setResource(STMA_DIVINE_STORM_TIMER_KEY, Math.max(0, stormTimer - dt));

      const enemy = world.getOpponentOf(fighter);
      if (enemy && enemy.isAlive) {
        const dx = fighter.body.position.x - enemy.body.position.x;
        const dz = fighter.body.position.z - enemy.body.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= STMA_DIVINE_STORM_RADIUS + enemy.body.radius) {
          enemy.applyExternalSlow(0.7, 0.15);
          if (dist > 0.6) {
            const pull = 3.2 * dt;
            enemy.body.position.x += (dx / dist) * pull;
            enemy.body.position.z += (dz / dist) * pull;
          }
        }
      }

      const tick = fighter.getResource(STMA_DIVINE_STORM_TICK_KEY, 0) - dt;
      if (tick <= 0) {
        fighter.setResource(STMA_DIVINE_STORM_TICK_KEY, STMA_DIVINE_STORM_INTERVAL);
        world.vfx?.spawnShockwave(fighter.body.position, WIND_GREEN, STMA_DIVINE_STORM_RADIUS, 0.28);
        world.vfx?.spawnBurst(fighter.centerWorldPos, WIND_GREEN, 12, 8.0, 0.8);
        world.applyShapeHit(
          fighter,
          { kind: 'sphere', center: fighter.centerWorldPos, radius: STMA_DIVINE_STORM_RADIUS },
          { damage: 18, poiseDamage: 8, knockback: new THREE.Vector3(0, 0.8, 0), hitstun: 0.1, ultGainOnHit: 0, damageType: 'magic', colorHex: WIND_GREEN },
        );
        world.applyShapeHit(
          fighter,
          { kind: 'sphere', center: fighter.centerWorldPos, radius: STMA_DIVINE_STORM_RADIUS },
          { damage: 12, poiseDamage: 6, knockback: new THREE.Vector3(0, 0.4, 0), hitstun: 0.08, ultGainOnHit: 0, damageType: 'true', colorHex: DIVINE_GOLD, customTag: 'CUỒNG KIẾM!' },
        );
      } else {
        fighter.setResource(STMA_DIVINE_STORM_TICK_KEY, tick);
      }
    }

    updateRealityStorm(fighter, dt, world);
  },
  getHudState(fighter) {
    const charge = fighter.getResource(STMA_CHARGE_KEY, 0);
    const estDmg = Math.round(100 + charge * 1.75);
    return {
      name: 'Kiếm Thần (Q → Đổi Ma)',
      valueText: `${Math.floor(charge)}% · ~${estDmg} TRUE`,
      progressPct: (charge / STMA_CHARGE_MAX) * 100,
      colorCss: '#fde047',
      badge: charge >= STMA_CHARGE_MAX ? 'THẦN UY' : charge >= STMA_CHARGE_MIN_CAST ? 'TÍCH LỰC' : 'ĐANG TỤ',
    };
  },
};

const kiemMaPassive: PassiveModule = {
  id: 'kiem_ma_passive',
  name: 'Kiếm Ma',
  description:
    'Ở Dạng Ma, cuồng bạo giải phóng lực lượng liên tục (+35% sát thương, xung kiếm ma tự động mỗi 1.4s). Nhấn Q để quay về Dạng Thần.',
  onReset(fighter) {
    fighter.setResource(STMA_DEMON_POWER_KEY, 100);
    fighter.setResource(STMA_DEMON_PULSE_TIMER_KEY, 1.2);
  },
  onUpdate(fighter, dt, world) {
    const power = fighter.getResource(STMA_DEMON_POWER_KEY, 0);
    fighter.setResource(STMA_DEMON_POWER_KEY, Math.max(0, power - 5.5 * dt));

    // Periodic demonic wind-release pulse around self
    const pulse = fighter.getResource(STMA_DEMON_PULSE_TIMER_KEY, 1.4) - dt;
    if (pulse <= 0) {
      fighter.setResource(STMA_DEMON_PULSE_TIMER_KEY, 1.4);
      world.vfx?.spawnShockwave(fighter.body.position, DEMONIC_CRIMSON, 4.2, 0.25);
      world.applyShapeHit(
        fighter,
        { kind: 'sphere', center: fighter.centerWorldPos, radius: 4.2 },
        {
          damage: 18,
          poiseDamage: 6,
          knockback: new THREE.Vector3(),
          hitstun: 0.06,
          ultGainOnHit: 0,
          damageType: 'magic',
          colorHex: WIND_GREEN,
        },
      );
    } else {
      fighter.setResource(STMA_DEMON_PULSE_TIMER_KEY, pulse);
    }

    updateRealityStorm(fighter, dt, world);
  },
  onModifyOutgoingHit(_attacker, _target, payload) {
    return {
      ...payload,
      damage: Math.round(payload.damage * 1.35),
    };
  },
  getHudState(fighter) {
    const power = fighter.getResource(STMA_DEMON_POWER_KEY, 0);
    return {
      name: 'Kiếm Ma (Q → Đổi Thần)',
      valueText: `${Math.floor(power)}% · +35% CUỒNG BẠO`,
      progressPct: Math.min(100, power),
      colorCss: '#ef4444',
      badge: 'CUỒNG MA',
    };
  },
};

/** Q: Switch to Demonic Form */
const switchToDemonSkillQ: SkillDefinition = {
  id: 'stma_switch_demon',
  name: 'Hóa Ma',
  slot: 'Q',
  description: 'Chuyển sang <Dạng Ma>: cuồng bạo giải phóng lực lượng, +35% sát thương, đổi toàn bộ bộ kỹ năng.',
  cooldown: 1.5,
  totalDuration: 0.28,
  windupEnd: 0.08,
  activeEnd: 0.18,
  invulnerable: true,
  enableTrail: 'BOTH',
  poseTrack: [
    { time: 0, pose: { torso: { x: 0.2 }, shoulderR: { x: 1.2, z: 0.6 }, shoulderL: { x: 1.2, z: -0.6 } } },
    { time: 0.28, pose: { torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.1,
      execute: ({ caster, world }) => {
        const savedCharge = caster.getResource(STMA_CHARGE_KEY, 30);
        caster.setResource(STMA_DEMON_POWER_KEY, Math.min(100, 45 + savedCharge * 0.25));
        caster.setResource(STMA_DEMON_PULSE_TIMER_KEY, 1.0);
        caster.switchForm('demonic', world);
        world.audio?.playCast(240, 620);
        world.vfx?.spawnChargeAura(caster.centerWorldPos, DEMONIC_CRIMSON, 26, 3.2);
        world.vfx?.spawnShockwave(caster.body.position, DEMONIC_CRIMSON, 5.0, 0.3);
        world.spawnFloatingText(
          caster.centerWorldPos.clone().add(new THREE.Vector3(0, 1.0, 0)),
          'KIẾM MA!',
          '#f87171',
        );
      },
    },
  ],
};

/** Q: Switch to Divine Form */
const switchToDivineSkillQ: SkillDefinition = {
  id: 'stma_switch_divine',
  name: 'Hóa Thần',
  slot: 'Q',
  description: 'Quay về <Dạng Thần>: liên tục tích lũy lực lượng cho đại chiêu <Tru Thần Diệt Ma>.',
  cooldown: 1.5,
  totalDuration: 0.28,
  windupEnd: 0.08,
  activeEnd: 0.18,
  invulnerable: true,
  enableTrail: 'BOTH',
  poseTrack: [
    { time: 0, pose: { torso: { x: -0.2 }, shoulderR: { x: 1.8, z: 0.45 }, shoulderL: { x: 1.8, z: -0.45 } } },
    { time: 0.28, pose: { torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.1,
      execute: ({ caster, world }) => {
        caster.switchForm('divine', world);
        world.audio?.playCast(580, 1280);
        world.vfx?.spawnChargeAura(caster.centerWorldPos, DIVINE_GOLD, 26, 3.2);
        world.vfx?.spawnShockwave(caster.body.position, DIVINE_GOLD, 5.0, 0.3);
        world.spawnFloatingText(
          caster.centerWorldPos.clone().add(new THREE.Vector3(0, 1.0, 0)),
          'KIẾM THẦN!',
          '#fde047',
        );
      },
    },
  ],
};

/** Dạng Thần — Đánh thường <Song Kiếm>: chém ra 2 nhát cực mạnh gây Sát Thương Chuẩn */
const songKiemDivineBasic: SkillDefinition = {
  id: 'stma_divine_basic',
  name: 'Song Kiếm (Thần)',
  slot: 'basic',
  description: 'Chém ra 2 nhát song kiếm cực mạnh gây Sát Thương Chuẩn (38 + 46).',
  cooldown: 0,
  totalDuration: 0.52,
  windupEnd: 0.12,
  activeEnd: 0.36,
  enableTrail: 'BOTH',
  rootMotion: (t, dt, caster) =>
    t < 0.24 ? caster.forwardVector.multiplyScalar(5.8 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { torso: { y: -0.75 }, shoulderR: { x: 0.5, y: -1.0, z: 0.6 }, shoulderL: { x: 0.4, y: 0.7, z: -0.5 } } },
    { time: 0.18, pose: { torso: { y: 0.75 }, shoulderR: { x: 0.9, y: 0.9, z: 0.25 } } },
    { time: 0.32, pose: { torso: { y: -0.78 }, shoulderL: { x: 0.95, y: -0.9, z: -0.25 } } },
    { time: 0.52, pose: { torso: { y: 0 } } },
  ],
  events: [
    {
      time: 0.13,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(1.12);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, DIVINE_GOLD, 3.3, 0.18);
        world.applyShapeHit(
          caster,
          { kind: 'sector', origin: caster.centerWorldPos, forward: caster.forwardVector, radius: 3.4, angleRad: Math.PI * 0.72, halfHeight: 1.4 },
          { damage: 38, poiseDamage: 20, knockback: caster.forwardVector.multiplyScalar(2.8), hitstun: 0.22, ultGainOnHit: 0, damageType: 'true', colorHex: DIVINE_GOLD },
        );
      },
    },
    {
      time: 0.28,
      execute: ({ caster, world }) => {
        world.audio?.playSwing(1.24);
        world.vfx?.spawnSlashArc(caster.centerWorldPos, caster.facingYaw, DIVINE_GOLD, 3.5, -0.18);
        world.applyShapeHit(
          caster,
          { kind: 'sector', origin: caster.centerWorldPos, forward: caster.forwardVector, radius: 3.5, angleRad: Math.PI * 0.76, halfHeight: 1.4 },
          { damage: 46, poiseDamage: 24, knockback: caster.forwardVector.multiplyScalar(4.0), hitstun: 0.26, ultGainOnHit: 0, damageType: 'true', heavy: true, colorHex: DIVINE_GOLD },
        );
      },
    },
  ],
};

/** Dạng Ma — Đánh thường <Song Kiếm>: chém liên tục 3 nhát Phong + Hồi máu */
const songKiemDemonBasic: SkillDefinition = {
  id: 'stma_demon_basic',
  name: 'Song Kiếm (Ma)',
  slot: 'basic',
  description: 'Chém liên hoàn 3 nhát nguyên tố Phong tốc độ cao, hồi máu bản thân mỗi nhát trúng.',
  cooldown: 0,
  totalDuration: 0.46,
  windupEnd: 0.08,
  activeEnd: 0.36,
  enableTrail: 'BOTH',
  rootMotion: (t, dt, caster) =>
    t < 0.28 ? caster.forwardVector.multiplyScalar(6.5 * dt) : new THREE.Vector3(),
  poseTrack: [
    { time: 0, pose: { torso: { y: -0.8 }, shoulderR: { x: 0.6, z: 0.7 }, shoulderL: { x: 0.6, z: -0.7 } } },
    { time: 0.14, pose: { torso: { y: 0.8 } } },
    { time: 0.26, pose: { torso: { y: -0.8 } } },
    { time: 0.46, pose: { torso: { y: 0 } } },
  ],
  events: [0.09, 0.2, 0.31].map((time, idx) => ({
    time,
    execute: ({ caster, world }) => {
      world.audio?.playSwing(1.32 + idx * 0.08);
      world.vfx?.spawnSlashArc(
        caster.centerWorldPos,
        caster.facingYaw,
        idx % 2 === 0 ? WIND_GREEN : DEMONIC_CRIMSON,
        3.2,
        idx % 2 === 0 ? 0.24 : -0.24,
      );
      const report = world.applyShapeHit(
        caster,
        { kind: 'sector', origin: caster.centerWorldPos, forward: caster.forwardVector, radius: 3.3, angleRad: Math.PI * 0.72, halfHeight: 1.4 },
        { damage: 28, poiseDamage: 12, knockback: caster.forwardVector.multiplyScalar(2.0), hitstun: 0.18, ultGainOnHit: 0, damageType: 'magic', colorHex: WIND_GREEN },
      );
      if (report && report.outcome === 'HIT') {
        caster.hp = Math.min(caster.stats.maxHp, caster.hp + 12);
        world.vfx?.spawnBurst(caster.centerWorldPos, WIND_GREEN, 5, 4.0, 0.5);
      }
    },
  })),
};

/** Dạng Thần — Chiêu đặc biệt E <Cuồng Kiếm>: bão hủy diệt 3.0s bám theo bản thân (hút + làm chậm 30%, Phong + Chuẩn mỗi 0.4s) */
const cuongKiemDivineE: SkillDefinition = {
  id: 'stma_divine_cuong_kiem',
  name: 'Cuồng Kiếm (Thần)',
  slot: 'E',
  description: 'Triệu hồi bão hủy diệt 3.0s bám theo bản thân (r=6.5m): hút nhẹ & làm chậm 30%, mỗi 0.4s gây 18 Phong + 12 Chuẩn.',
  cooldown: 7.0,
  totalDuration: 0.56,
  windupEnd: 0.16,
  activeEnd: 0.36,
  poiseArmor: true,
  enableTrail: 'BOTH',
  poseTrack: [
    { time: 0, pose: { torso: { y: -1.1 }, shoulderR: { x: 0.8, z: 0.9 }, shoulderL: { x: 0.8, z: -0.9 } } },
    { time: 0.32, pose: { torso: { y: 3.14 } } },
    { time: 0.56, pose: { torso: { y: 0 } } },
  ],
  events: [
    {
      time: 0.18,
      execute: ({ caster, world }) => {
        world.audio?.playExplosion();
        world.addCameraShake(0.32, 0.28);
        world.vfx?.spawnShockwave(caster.body.position, WIND_GREEN, STMA_DIVINE_STORM_RADIUS, 0.38);
        world.vfx?.spawnShockwave(caster.body.position, DIVINE_GOLD, 5.2, 0.32);
        world.vfx?.spawnBurst(caster.centerWorldPos, WIND_GREEN, 24, 10.5, 1.15);

        // Activate 3.0s following storm aura + immediate first tick
        caster.setResource(STMA_DIVINE_STORM_TIMER_KEY, STMA_DIVINE_STORM_DURATION);
        caster.setResource(STMA_DIVINE_STORM_TICK_KEY, 0.01);

        // Green tornado visual following caster for exact 3.0s
        world.spawnProjectile({
          owner: caster,
          origin: caster.body.position.clone().add(new THREE.Vector3(0, 0.5, 0)),
          direction: caster.forwardVector,
          speed: 0,
          radius: 2.35,
          maxRange: 999,
          maxDuration: STMA_DIVINE_STORM_DURATION,
          followOwner: true,
          colorHex: WIND_GREEN,
          shape: 'tornado',
          piercing: true,
          payload: { damage: 0, poiseDamage: 0, knockback: new THREE.Vector3(), hitstun: 0, ultGainOnHit: 0 },
        });
      },
    },
  ],
};

/** Dạng Ma — Chiêu đặc biệt E <Cuồng Kiếm>: biến mất thoáng chốc & giáng bão nhỏ chuẩn lên người mục tiêu */
const cuongKiemDemonE: SkillDefinition = {
  id: 'stma_demon_cuong_kiem',
  name: 'Cuồng Kiếm (Ma)',
  slot: 'E',
  description: 'Thoáng chốc biến mất (vô hiệu sát thương), giáng 1 bão hủy diệt nhỏ chuẩn xác vào người mọi mục tiêu.',
  cooldown: 7.5,
  totalDuration: 0.58,
  windupEnd: 0.12,
  activeEnd: 0.42,
  invulnerable: true,
  enableTrail: 'BOTH',
  poseTrack: [
    { time: 0, pose: { pelvisY: 0.72, torso: { x: 0.35 } } },
    { time: 0.35, pose: { pelvisY: 0.92, torso: { x: 0 } } },
    { time: 0.58, pose: { torso: { y: 0 } } },
  ],
  events: [
    {
      time: 0.08,
      execute: ({ caster, world }) => {
        world.audio?.playCast(260, 920);
        world.vfx?.spawnBurst(caster.centerWorldPos, DEMONIC_CRIMSON, 18, 8.0, 0.9);
      },
    },
    {
      time: 0.24,
      execute: ({ caster, world }) => {
        const enemy = world.getOpponentOf(caster);
        if (!enemy || !enemy.isAlive) return;
        world.audio?.playExplosion();
        world.vfx?.spawnShockwave(enemy.body.position, WIND_GREEN, 3.6, 0.32);
        world.vfx?.spawnBurst(enemy.centerWorldPos, DEMONIC_CRIMSON, 22, 9.0, 1.0);
        world.applyShapeHit(
          caster,
          { kind: 'sphere', center: enemy.centerWorldPos, radius: 2.8 },
          {
            damage: 95,
            poiseDamage: 38,
            knockback: new THREE.Vector3(0, 3.5, 0),
            hitstun: 0.38,
            ultGainOnHit: 0,
            damageType: 'true',
            ignoreBlock: true,
            heavy: true,
            colorHex: DEMONIC_CRIMSON,
            customTag: 'BÃO MA!',
          },
        );
      },
    },
  ],
};

/** Dạng Thần — Chiêu tối thượng R <Tru Thần Diệt Ma>: bung hết lực tích lũy, xuyên mọi phòng thủ/kháng/miễn */
const truThanDietMaDivineUlt: SkillDefinition = {
  id: 'stma_divine_ult',
  name: 'Tru Thần Diệt Ma',
  slot: 'R',
  description: 'Xả toàn bộ <Kiếm Thần> đã tích (tích càng lâu dame càng to) gây Sát Thương Chuẩn bỏ qua mọi phòng thủ, kháng và miễn thương!',
  cooldown: 4.5,
  totalDuration: 0.95,
  windupEnd: 0.34,
  activeEnd: 0.56,
  poiseArmor: true,
  invulnerable: true,
  enableTrail: 'BOTH',
  poseTrack: [
    { time: 0, pose: { pelvisY: 1.08, torso: { x: -0.25 }, shoulderR: { x: 2.7, z: 0.35 }, shoulderL: { x: 2.7, z: -0.35 } } },
    { time: 0.36, pose: { pelvisY: 0.82, torso: { x: 0.45 } } },
    { time: 0.95, pose: { pelvisY: 0.92, torso: { x: 0 } } },
  ],
  events: [
    {
      time: 0.04,
      execute: ({ caster, world, aimPoint }) => {
        world.audio?.playCast(240, 1400);
        world.triggerUltCinematic(0.58);
        world.triggerUltCardEffect(caster);
        world.vfx?.spawnChargeAura(caster.centerWorldPos, DIVINE_GOLD, 32, 4.0);
        const enemy = world.getOpponentOf(caster);
        const dropPos = enemy && enemy.isAlive ? enemy.body.position.clone() : aimPoint.clone();
        world.vfx?.spawnTelegraphRing(dropPos, 9.0, DIVINE_GOLD, 0.32);
      },
    },
    {
      time: 0.35,
      execute: ({ caster, world, aimPoint }) => {
        const charge = caster.getResource(STMA_CHARGE_KEY, STMA_CHARGE_MIN_CAST);
        caster.setResource(STMA_CHARGE_KEY, 0);
        const enemy = world.getOpponentOf(caster);
        const dropPos = enemy && enemy.isAlive ? enemy.body.position.clone() : aimPoint.clone();
        const trueDmg = Math.round(100 + charge * 1.75);

        world.audio?.playExplosion();
        world.addCameraShake(0.65, 0.48);
        world.vfx?.spawnBeam(dropPos.clone().add(new THREE.Vector3(0, 24, 0)), dropPos, DIVINE_GOLD, 1.5, 0.52);
        world.vfx?.spawnGroundCrack(dropPos, 9.0, DIVINE_GOLD, 2.6);
        world.vfx?.spawnShockwave(dropPos, DIVINE_GOLD, 9.4, 0.58);
        world.vfx?.spawnBurst(dropPos.clone().add(new THREE.Vector3(0, 1.5, 0)), DIVINE_GOLD, 48, 15.0, 1.6);

        world.applyShapeHit(
          caster,
          { kind: 'sphere', center: dropPos.clone().add(new THREE.Vector3(0, 1.2, 0)), radius: 9.0 },
          {
            damage: trueDmg,
            poiseDamage: 100,
            knockback: new THREE.Vector3(0, 7.0, 0),
            hitstun: 0.8,
            stunDuration: 0.9,
            ultGainOnHit: 0,
            damageType: 'true',
            ignoreBlock: true,
            ignoreParry: true,
            ignoreCounter: true,
            ignoreInvulnerable: true,
            hitstop: 0.13,
            heavy: true,
            colorHex: DIVINE_GOLD,
            customTag: 'TRU THẦN DIỆT MA!',
          },
        );
      },
    },
  ],
};

/** Dạng Ma — Chiêu tối thượng R <Tru Thần Diệt Ma>: chém đối thủ vào thực tại ảo, chịu bão vô tận đến chết */
const truThanDietMaDemonUlt: SkillDefinition = {
  id: 'stma_demon_ult',
  name: 'Thực Tại Ảo · Bão Vô Tận',
  slot: 'R',
  description: 'Chém đối thủ vào thực tại ảo, khiến mục tiêu chịu bão hủy diệt vô tận liên tục cho đến khi ngã xuống!',
  cooldown: 10.0,
  totalDuration: 0.82,
  windupEnd: 0.26,
  activeEnd: 0.48,
  poiseArmor: true,
  invulnerable: true,
  enableTrail: 'BOTH',
  poseTrack: [
    { time: 0, pose: { torso: { y: -1.1 }, shoulderR: { x: 1.6, z: 0.8 }, shoulderL: { x: 1.6, z: -0.8 } } },
    { time: 0.3, pose: { torso: { y: 1.15 } } },
    { time: 0.82, pose: { torso: { y: 0 } } },
  ],
  events: [
    {
      time: 0.06,
      execute: ({ caster, world }) => {
        world.audio?.playCast(160, 880);
        world.triggerUltCinematic(0.48);
        world.triggerUltCardEffect(caster);
        world.vfx?.spawnChargeAura(caster.centerWorldPos, DEMONIC_CRIMSON, 30, 3.8);
      },
    },
    {
      time: 0.28,
      execute: ({ caster, world }) => {
        const enemy = world.getOpponentOf(caster);
        if (!enemy || !enemy.isAlive) return;
        enemy.setResource(STMA_REALITY_STORM_KEY, 1);
        enemy.setResource(STMA_REALITY_TICK_KEY, 0.25);

        world.audio?.playExplosion();
        world.addCameraShake(0.55, 0.42);
        world.vfx?.spawnGroundCrack(enemy.body.position, 7.5, DEMONIC_CRIMSON, 3.0);
        world.vfx?.spawnShockwave(enemy.body.position, WIND_GREEN, 7.8, 0.48);
        world.spawnFloatingText(
          enemy.centerWorldPos.clone().add(new THREE.Vector3(0, 1.2, 0)),
          'THỰC TẠI ẢO!',
          '#ef4444',
        );
        world.applyShapeHit(
          caster,
          { kind: 'sphere', center: enemy.centerWorldPos, radius: 3.5 },
          {
            damage: 65,
            poiseDamage: 50,
            knockback: new THREE.Vector3(0, 3.0, 0),
            hitstun: 0.5,
            ultGainOnHit: 0,
            damageType: 'true',
            ignoreBlock: true,
            ignoreParry: true,
            ignoreCounter: true,
            ignoreInvulnerable: true,
            heavy: true,
            colorHex: DEMONIC_CRIMSON,
            customTag: 'BÃO VÔ TẬN!',
          },
        );
      },
    },
  ],
};

const stmaAIBrain: CharacterAIBrain = (dt, ai, target, world, difficulty) => {
  const toTarget = new THREE.Vector3().subVectors(target.body.position, ai.body.position);
  const dist = Math.hypot(toTarget.x, toTarget.z);
  const dirXZ = dist > 1e-4 ? new THREE.Vector3(toTarget.x / dist, 0, toTarget.z / dist) : ai.forwardVector;
  if (ai.canAct()) ai.faceDirection(dirXZ, 1 - Math.exp(-12 * dt));

  const moveIntent = dist > 5.0 ? dirXZ.clone() : new THREE.Vector3();
  ai.setMoveIntent(moveIntent, dt);

  const aimDir = new THREE.Vector3().subVectors(target.centerWorldPos, ai.centerWorldPos).normalize();
  const aimPoint = target.body.position.clone();

  if (ai.activeFormId === 'divine') {
    const charge = ai.getResource(STMA_CHARGE_KEY, 0);
    if (charge >= (difficulty === 'nightmare' ? 140 : 100) && ai.cooldowns.R <= 0) {
      if (ai.tryCastSkill('R', aimDir, aimPoint, world)) return;
    }
    if (dist <= 6.2 && ai.cooldowns.E <= 0 && Math.random() < 0.04) {
      if (ai.tryCastSkill('E', aimDir, aimPoint, world)) return;
    }
    if (ai.hp < ai.stats.maxHp * 0.65 && ai.cooldowns.Q <= 0 && Math.random() < 0.018) {
      if (ai.tryCastSkill('Q', aimDir, aimPoint, world)) return;
    }
  } else {
    if (ai.cooldowns.R <= 0 && target.getResource(STMA_REALITY_STORM_KEY, 0) <= 0) {
      if (ai.tryCastSkill('R', aimDir, aimPoint, world)) return;
    }
    if (ai.cooldowns.E <= 0 && Math.random() < 0.04) {
      if (ai.tryCastSkill('E', aimDir, aimPoint, world)) return;
    }
    if (ai.getResource(STMA_DEMON_POWER_KEY, 0) <= 15 && ai.cooldowns.Q <= 0) {
      if (ai.tryCastSkill('Q', aimDir, aimPoint, world)) return;
    }
  }

  if (dist <= 3.5 && Math.random() < (difficulty === 'normal' ? 0.035 : 0.09)) {
    ai.tryBasicAttack(aimDir, aimPoint, world);
  }
};

const divineForm: CharacterForm = {
  id: 'divine',
  name: 'Dạng Thần',
  equipmentStyle: 'phantom',
  accentHex: DIVINE_GOLD,
  stats: {
    maxHp: 1200,
    maxStamina: 120,
    staminaRegen: 26,
    maxPoise: 150,
    poiseRegen: 22,
    moveSpeed: 9.0,
    dashSpeed: 22,
    radius: 0.45,
    height: 1.85,
  },
  basicCombo: [songKiemDivineBasic],
  passive: kiemThanPassive,
  aiBrain: stmaAIBrain,
  skillSlots: [
    { key: 'Q', label: 'ĐỔI DẠNG', skill: switchToDemonSkillQ },
    { key: 'E', label: 'CUỒNG KIẾM', skill: cuongKiemDivineE },
    {
      key: 'R',
      label: 'TỐI THƯỢNG',
      skill: truThanDietMaDivineUlt,
      isUltimate: true,
      requiresFullUltGauge: false,
      canCast: (caster) => caster.getResource(STMA_CHARGE_KEY, 0) >= STMA_CHARGE_MIN_CAST,
      getHudStatus: (caster) => {
        const charge = caster.getResource(STMA_CHARGE_KEY, 0);
        return { ready: charge >= STMA_CHARGE_MIN_CAST, text: `${Math.floor(charge)}%` };
      },
    },
  ],
};

const demonicForm: CharacterForm = {
  id: 'demonic',
  name: 'Dạng Ma',
  equipmentStyle: 'phantom',
  accentHex: DEMONIC_CRIMSON,
  stats: {
    maxHp: 1200,
    maxStamina: 130,
    staminaRegen: 30,
    maxPoise: 150,
    poiseRegen: 22,
    moveSpeed: 10.2,
    dashSpeed: 24,
    radius: 0.45,
    height: 1.85,
  },
  basicCombo: [songKiemDemonBasic],
  passive: kiemMaPassive,
  aiBrain: stmaAIBrain,
  skillSlots: [
    { key: 'Q', label: 'ĐỔI DẠNG', skill: switchToDivineSkillQ },
    { key: 'E', label: 'CUỒNG KIẾM', skill: cuongKiemDemonE },
    {
      key: 'R',
      label: 'TỐI THƯỢNG',
      skill: truThanDietMaDemonUlt,
      isUltimate: true,
      requiresFullUltGauge: false,
      canCast: () => true,
      getHudStatus: (caster) => ({
        ready: caster.cooldowns.R <= 0,
        text: caster.cooldowns.R <= 0 ? 'BÃO VÔ TẬN' : `${caster.cooldowns.R.toFixed(1)}s`,
      }),
    },
  ],
};

export const CONG_TOAN_Y_SONG_KIEM_THAN_MA_BLUEPRINT = {
  ...createCardVariant(CONG_TOAN_Y_BLUEPRINT, {
    id: 'cong_toan_y_song_kiem_than_ma',
    name: 'Công Toàn Ý',
    title: 'Song Kiếm Thần Ma · Final Form',
    accentCss: '#fde047',
    card: {
      characterGroup: 'cong_toan_y',
      name: 'Công Toàn Ý',
      epithet: 'Song Kiếm Thần Ma (Final Form)',
      roleTag: 'THẦN MA',
      loreQuote: 'Một tay cầm Kiếm Thần tru thiên, một tay nắm Kiếm Ma diệt thế.',
      defaultImagePath: '/cards/cong_toan_y_song_kiem_than_ma.png',
      accentHex: DIVINE_GOLD,
      accentCss: '#fde047',
      secondaryHex: DEMONIC_CRIMSON,
      equipmentStyle: 'phantom',
    },
    stats: divineForm.stats,
    basicCombo: divineForm.basicCombo,
    passive: divineForm.passive,
    aiBrain: stmaAIBrain,
    skillSlots: divineForm.skillSlots,
  }),
  defaultFormId: 'divine',
  forms: {
    divine: divineForm,
    demonic: demonicForm,
  },
};
