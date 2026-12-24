import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Fighter, DASH_STAMINA_COST } from '@/combat/Fighter';
import { VANGUARD_BLUEPRINT } from '@/characters/vanguard';
import { PHANTOM_BLUEPRINT } from '@/characters/phantom';
import type { CombatWorldAPI, DamagePayload } from '@/combat/CombatTypes';
import { testAttackShapeVsCapsule } from '@/physics/SpatialSolver';

function makeTestWorld(a: Fighter, b: Fighter): CombatWorldAPI {
  const world: CombatWorldAPI = {
    pillars: [],
    arenaRadius: 23.5,
    vfx: null,
    audio: null,
    getOpponentOf: (f) => (f === a ? b : a),
    applyShapeHit: (attacker, shape, payload) => {
      const target = attacker === a ? b : a;
      if (!testAttackShapeVsCapsule(shape, target.body)) return null;
      return target.receiveHit(payload, attacker, world);
    },
    spawnProjectile: () => {},
    spawnGroundZone: () => {},
    triggerHitstop: () => {},
    addCameraShake: () => {},
    spawnFloatingText: () => {},
  };
  return world;
}

const sampleHit = (overrides: Partial<DamagePayload> = {}): DamagePayload => ({
  damage: 80,
  poiseDamage: 30,
  knockback: new THREE.Vector3(0, 0, -4),
  hitstun: 0.3,
  ultGainOnHit: 10,
  ...overrides,
});

describe('Combat Mechanics', () => {
  it('consumes stamina on dash and evades hits during i-frames', () => {
    const vanguard = new Fighter('p1', VANGUARD_BLUEPRINT, null);
    const phantom = new Fighter('p2', PHANTOM_BLUEPRINT, null);
    const world = makeTestWorld(vanguard, phantom);

    vanguard.resetForRound(new THREE.Vector3(0, 0, 2), 0);
    phantom.resetForRound(new THREE.Vector3(0, 0, -2), Math.PI);

    const startStam = phantom.stamina;
    const dashed = phantom.tryDash(new THREE.Vector3(1, 0, 0), world);
    expect(dashed).toBe(true);
    expect(phantom.stamina).toBe(startStam - DASH_STAMINA_COST);

    const report = phantom.receiveHit(sampleHit(), vanguard, world);
    expect(report.outcome).toBe('EVADED');
    expect(phantom.hp).toBe(PHANTOM_BLUEPRINT.stats.maxHp);
  });

  it('triggers Perfect Parry within 0.22s window and heavily punishes attacker poise', () => {
    const vanguard = new Fighter('p1', VANGUARD_BLUEPRINT, null);
    const phantom = new Fighter('p2', PHANTOM_BLUEPRINT, null);
    const world = makeTestWorld(vanguard, phantom);

    vanguard.resetForRound(new THREE.Vector3(0, 0, 1.5), 0); // faces -Z toward phantom
    phantom.resetForRound(new THREE.Vector3(0, 0, -1.5), Math.PI);

    vanguard.setBlocking(true);
    vanguard.fixedUpdate(0.1, world); // inside 0.22s perfect parry window

    const report = vanguard.receiveHit(sampleHit({ damage: 100 }), phantom, world);
    expect(report.outcome).toBe('PARRIED');
    expect(vanguard.hp).toBe(VANGUARD_BLUEPRINT.stats.maxHp);
    expect(phantom.poise).toBeLessThan(PHANTOM_BLUEPRINT.stats.maxPoise);
  });

  it('applies and detonates Phantom Shadow Mark for bonus damage', () => {
    const phantom = new Fighter('p1', PHANTOM_BLUEPRINT, null);
    const vanguard = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(phantom, vanguard);

    phantom.resetForRound(new THREE.Vector3(0, 0, 2), 0);
    vanguard.resetForRound(new THREE.Vector3(0, 0, -2), Math.PI);

    // Apply mark
    vanguard.receiveHit(sampleHit({ damage: 30, applyShadowMark: true }), phantom, world);
    expect(vanguard.shadowMarkTimer).toBeGreaterThan(5);

    // Detonate mark
    const report = vanguard.receiveHit(
      sampleHit({ damage: 90, consumeShadowMarkBonus: 85 }),
      phantom,
      world,
    );
    expect(report.markDetonated).toBe(true);
    expect(report.finalDamage).toBe(175);
    expect(vanguard.shadowMarkTimer).toBe(0);
  });

  it('triggers Vanguard Aegis Counter when hit during active counter stance', () => {
    const vanguard = new Fighter('p1', VANGUARD_BLUEPRINT, null);
    const phantom = new Fighter('p2', PHANTOM_BLUEPRINT, null);
    const world = makeTestWorld(vanguard, phantom);

    vanguard.resetForRound(new THREE.Vector3(0, 0, 1.5), 0);
    phantom.resetForRound(new THREE.Vector3(0, 0, -1.5), Math.PI);

    const cast = vanguard.tryCastSkill('E', new THREE.Vector3(0, 0, -1), phantom.body.position, world);
    expect(cast).toBe(true);

    // Advance past 0.05s event activation
    vanguard.fixedUpdate(0.08, world);
    const hpBefore = phantom.hp;
    const report = vanguard.receiveHit(sampleHit({ damage: 75 }), phantom, world);

    expect(report.outcome).toBe('COUNTERED');
    expect(vanguard.hp).toBe(VANGUARD_BLUEPRINT.stats.maxHp);
    expect(phantom.hp).toBeLessThan(hpBefore);
  });
});
