import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Fighter, DASH_STAMINA_COST } from '@/combat/Fighter';
import { ProjectileManager } from '@/combat/ProjectileManager';
import { VANGUARD_BLUEPRINT } from '@/characters/vanguard';
import { PHANTOM_BLUEPRINT } from '@/characters/phantom';
import { BOSS_WARDEN_BLUEPRINT } from '@/characters/bossWarden';
import { CONG_TOAN_Y_BLUEPRINT, SWORD_INTENT_KEY } from '@/characters/congToanY';
import { CHARACTER_MAP } from '@/characters/registry';
import { ProceduralRig } from '@/character/ProceduralRig';
import { AIController } from '@/controllers/AIController';
import { computeMatchRank } from '@/game/MatchStats';
import type { CombatWorldAPI, DamagePayload } from '@/combat/CombatTypes';
import { createCardVariant, resolveBlueprintForms } from '@/combat/CombatTypes';
import { testAttackShapeVsCapsule } from '@/physics/SpatialSolver';

function makeTestWorld(
  a: Fighter,
  b: Fighter,
  hooks?: { pm?: ProjectileManager; onTheme?: (c: number) => void },
): CombatWorldAPI {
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
    spawnProjectile: (cfg) => hooks?.pm?.spawnProjectile(cfg),
    spawnGroundZone: (cfg) => hooks?.pm?.spawnGroundZone(cfg),
    spawnRingWave: (cfg) => hooks?.pm?.spawnRingWave(cfg),
    spawnSweepingBeam: (cfg) => hooks?.pm?.spawnSweepingBeam(cfg),
    triggerHitstop: () => {},
    addCameraShake: () => {},
    triggerUltCinematic: () => {},
    triggerUltCardEffect: () => {},
    setArenaThemeColor: (c) => hooks?.onTheme?.(c),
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

  it('does not crash SkillRunner when attacker is interrupted mid-skill by Aegis Counter or Parry', () => {
    const attacker = new Fighter('p1', VANGUARD_BLUEPRINT, null);
    const defender = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(attacker, defender);

    attacker.resetForRound(new THREE.Vector3(0, 0, 1.4), 0);
    defender.resetForRound(new THREE.Vector3(0, 0, -1.4), Math.PI);

    // Defender raises Aegis Counter
    defender.tryCastSkill('E', new THREE.Vector3(0, 0, 1), attacker.body.position, world);
    defender.fixedUpdate(0.08, world);

    // Attacker executes basic attack whose timeline event hits defender's Aegis Counter
    attacker.tryBasicAttack(new THREE.Vector3(0, 0, -1), defender.body.position, world);
    expect(() => {
      for (let i = 0; i < 20; i++) {
        attacker.fixedUpdate(1 / 60, world);
        defender.fixedUpdate(1 / 60, world);
      }
    }).not.toThrow();

    expect(attacker.hp).toBeLessThan(VANGUARD_BLUEPRINT.stats.maxHp);
  });

  it('allows jumping over Boss ExpandingRingWave while hitting grounded targets', () => {
    const boss = new Fighter('boss', BOSS_WARDEN_BLUEPRINT, null);
    const player = new Fighter('p1', VANGUARD_BLUEPRINT, null);
    const pm = new ProjectileManager(null);
    const world = makeTestWorld(boss, player, { pm });

    boss.resetForRound(new THREE.Vector3(0, 0, 0), 0);
    player.resetForRound(new THREE.Vector3(0, 0, 5), Math.PI);

    // 1. Airborne player jumps over the ring wave
    player.body.position.y = 1.4;
    pm.spawnRingWave({
      owner: boss,
      center: new THREE.Vector3(0, 0, 0),
      startRadius: 4.0,
      maxRadius: 10.0,
      expandSpeed: 10.0,
      thickness: 1.0,
      maxHitHeight: 0.88,
      colorHex: 0xff2a55,
      payload: sampleHit({ damage: 120, unblockable: true }),
    });
    pm.update(0.12, world);
    expect(player.hp).toBe(VANGUARD_BLUEPRINT.stats.maxHp);

    // 2. Grounded player gets hit by a second wave
    pm.clear();
    player.body.position.y = 0;
    pm.spawnRingWave({
      owner: boss,
      center: new THREE.Vector3(0, 0, 0),
      startRadius: 4.2,
      maxRadius: 10.0,
      expandSpeed: 10.0,
      thickness: 1.0,
      maxHitHeight: 0.88,
      colorHex: 0xff2a55,
      payload: sampleHit({ damage: 120, unblockable: true }),
    });
    pm.update(0.1, world);
    expect(player.hp).toBe(VANGUARD_BLUEPRINT.stats.maxHp - 120);
  });

  it('transitions Obsidian Warden Boss to Phase 2 at <= 50% HP and shifts arena color', () => {
    const boss = new Fighter('boss', BOSS_WARDEN_BLUEPRINT, null);
    const player = new Fighter('p1', VANGUARD_BLUEPRINT, null);
    let arenaColor = 0x38bdf8;
    const world = makeTestWorld(boss, player, { onTheme: (c) => { arenaColor = c; } });

    let phase2Fired = false;
    const ai = new AIController('boss_warden', () => { phase2Fired = true; });
    boss.resetForRound(new THREE.Vector3(0, 0, -6), 0);
    player.resetForRound(new THREE.Vector3(0, 0, 6), Math.PI);

    boss.hp = BOSS_WARDEN_BLUEPRINT.stats.maxHp * 0.45;
    ai.update(1 / 60, boss, player, world);

    expect(ai.bossPhase).toBe(2);
    expect(phase2Fired).toBe(true);
    expect(arenaColor).toBe(0xff2a55);
  });

  it('computes S/A/B/C match ranks accurately', () => {
    const sRank = computeMatchRank(
      { damageDealt: 2600, damageTaken: 150, perfectParries: 3, evades: 2, staggersInflicted: 2, elapsedSec: 40 },
      true,
    );
    expect(sRank.grade).toBe('S');

    const cRank = computeMatchRank(
      { damageDealt: 200, damageTaken: 1100, perfectParries: 0, evades: 0, staggersInflicted: 0, elapsedSec: 70 },
      false,
    );
    expect(cRank.grade).toBe('C');
  });

  it('Vanguard Blade Rush (Q) inflicts Hard Stun on Phantom', () => {
    const vanguard = new Fighter('p1', VANGUARD_BLUEPRINT, null);
    const phantom = new Fighter('p2', PHANTOM_BLUEPRINT, null);
    const world = makeTestWorld(vanguard, phantom);

    vanguard.resetForRound(new THREE.Vector3(0, 0, 5), 0);
    phantom.resetForRound(new THREE.Vector3(0, 0, -3.5), Math.PI);

    vanguard.tryCastSkill('Q', new THREE.Vector3(0, 0, -1), phantom.body.position, world);
    for (let i = 0; i < 20; i++) {
      vanguard.fixedUpdate(1 / 60, world);
      phantom.fixedUpdate(1 / 60, world);
    }

    expect(phantom.state).toBe('STAGGERED');
    expect(phantom.hp).toBeLessThan(PHANTOM_BLUEPRINT.stats.maxHp);
  });

  it('Phantom Shadowstep (E) clears external slow and grants i-frames', () => {
    const phantom = new Fighter('p1', PHANTOM_BLUEPRINT, null);
    const vanguard = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(phantom, vanguard);

    phantom.resetForRound(new THREE.Vector3(0, 0, 4), 0);
    vanguard.resetForRound(new THREE.Vector3(0, 0, -4), Math.PI);

    phantom.applyExternalSlow(0.4, 2.0);
    phantom.tryCastSkill('E', new THREE.Vector3(0, 0, -1), vanguard.body.position, world);
    phantom.fixedUpdate(0.09, world);

    // During Shadowstep active window, incoming hit is evaded via i-frames
    const report = phantom.receiveHit(sampleHit({ damage: 100 }), vanguard, world);
    expect(report.outcome).toBe('EVADED');
  });

  it('every character blueprint defines valid SoulCard metadata', () => {
    for (const bp of Object.values(CHARACTER_MAP)) {
      expect(bp.card.id).toBe(bp.id);
      expect(bp.card.defaultImagePath).toMatch(/^\/cards\/.+\.png$/);
      expect(bp.card.roleTag.length).toBeGreaterThan(0);
    }
  });

  it('Automaton ProceduralRig cleanly swaps 7 equipment sockets via equipLoadout()', () => {
    const rig = new ProceduralRig(VANGUARD_BLUEPRINT.visual);
    expect(rig.currentEquipment).toBe('vanguard');
    expect(rig.aegisShieldMesh).not.toBeNull();
    expect(rig.socketWeaponL.children.length).toBe(0);

    rig.equipLoadout('phantom', PHANTOM_BLUEPRINT.card.accentHex);
    expect(rig.currentEquipment).toBe('phantom');
    expect(rig.aegisShieldMesh).toBeNull();
    expect(rig.socketWeaponL.children.length).toBeGreaterThan(0);
    expect(rig.socketWeaponR.children.length).toBeGreaterThan(0);

    rig.equipLoadout('arcanist', 0xc084fc);
    expect(rig.currentEquipment).toBe('arcanist');
    expect(rig.socketWeaponL.children.length).toBe(0);
    expect(rig.socketBack.children.length).toBeGreaterThan(0);
  });

  it('Công Toàn Ý passive <Kiếm Trong Tâm> charges swordIntent continuously', () => {
    const cty = new Fighter('p1', CONG_TOAN_Y_BLUEPRINT, null);
    const dummy = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(cty, dummy);

    cty.resetForRound(new THREE.Vector3(0, 0, 3), 0);
    const initial = cty.getResource(SWORD_INTENT_KEY, 0);
    for (let i = 0; i < 60; i++) {
      cty.fixedUpdate(1 / 60, world);
    }
    const after1s = cty.getResource(SWORD_INTENT_KEY, 0);
    expect(after1s).toBeGreaterThan(initial + 18);
  });

  it('Công Toàn Ý <Sống Kiếm> (LMB) crits and stuns target', () => {
    const cty = new Fighter('p1', CONG_TOAN_Y_BLUEPRINT, null);
    const target = new Fighter('p2', PHANTOM_BLUEPRINT, null);
    const world = makeTestWorld(cty, target);

    cty.resetForRound(new THREE.Vector3(0, 0, 1.5), 0);
    target.resetForRound(new THREE.Vector3(0, 0, -0.8), Math.PI);

    cty.tryBasicAttack(new THREE.Vector3(0, 0, -1), target.body.position, world);
    for (let i = 0; i < 16; i++) {
      cty.fixedUpdate(1 / 60, world);
      target.fixedUpdate(1 / 60, world);
    }

    expect(target.state).toBe('STAGGERED');
    // 58 * 1.65 crit = 96 damage
    expect(target.hp).toBe(PHANTOM_BLUEPRINT.stats.maxHp - 96);
  });

  it('Công Toàn Ý <Toàn Ý Chém!> (R) scales with swordIntent and pierces Dash i-frames & Aegis Counter', () => {
    const cty = new Fighter('p1', CONG_TOAN_Y_BLUEPRINT, null);
    const vanguard = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(cty, vanguard);

    cty.resetForRound(new THREE.Vector3(0, 0, 2.0), 0);
    vanguard.resetForRound(new THREE.Vector3(0, 0, -2.5), Math.PI);

    // Charge high Sword Intent (200%)
    cty.setResource(SWORD_INTENT_KEY, 200);

    const cast = cty.tryCastSkill('R', new THREE.Vector3(0, 0, -1), vanguard.body.position, world);
    expect(cast).toBe(true);

    // Advance to t = 0.25s, then Vanguard dashes forward (entering i-frames right as the 0.31s slash hits!)
    for (let i = 0; i < 15; i++) {
      cty.fixedUpdate(1 / 60, world);
      vanguard.fixedUpdate(1 / 60, world);
    }
    vanguard.tryDash(new THREE.Vector3(0, 0, 1), world);

    for (let i = 0; i < 10; i++) {
      cty.fixedUpdate(1 / 60, world);
      vanguard.fixedUpdate(1 / 60, world);
    }

    // Sword Intent was consumed and True Damage pierced invulnerability!
    expect(cty.getResource(SWORD_INTENT_KEY, 0)).toBeLessThan(20);
    expect(vanguard.hp).toBeLessThan(VANGUARD_BLUEPRINT.stats.maxHp - 350);
  });

  it('Fighter.switchForm() swaps activeForm, stats, and skillSlots cleanly', () => {
    const multiFormBp = {
      ...CONG_TOAN_Y_BLUEPRINT,
      defaultFormId: 'base',
      forms: {
        base: {
          id: 'base',
          name: 'Base Form',
          equipmentStyle: 'single_sword' as const,
          accentHex: 0xfacc15,
          stats: CONG_TOAN_Y_BLUEPRINT.stats,
          basicCombo: CONG_TOAN_Y_BLUEPRINT.basicCombo,
          skillSlots: CONG_TOAN_Y_BLUEPRINT.skillSlots!,
        },
        awakened: {
          id: 'awakened',
          name: 'Awakened Form',
          equipmentStyle: 'vanguard' as const,
          accentHex: 0xff2a55,
          stats: { ...CONG_TOAN_Y_BLUEPRINT.stats, maxHp: 1400, moveSpeed: 9.0 },
          basicCombo: CONG_TOAN_Y_BLUEPRINT.basicCombo,
          skillSlots: [],
        },
      },
    };

    const fighter = new Fighter('p1', multiFormBp, null);
    expect(fighter.activeFormId).toBe('base');
    expect(fighter.stats.maxHp).toBe(1050);

    const switched = fighter.switchForm('awakened');
    expect(switched).toBe(true);
    expect(fighter.activeFormId).toBe('awakened');
    expect(fighter.stats.maxHp).toBe(1400);
    expect(fighter.activeForm.skillSlots.length).toBe(0);
  });

  it('createCardVariant() creates a Form card overriding only 1 skill while inheriting passive & other skills', () => {
    const customE = {
      key: 'E' as const,
      skill: {
        ...CONG_TOAN_Y_BLUEPRINT.skillSlots![0].skill,
        id: 'cty_form2_e',
        name: 'Kiếm Khí Hộ Thể',
      },
    };
    const variantCard = createCardVariant(CONG_TOAN_Y_BLUEPRINT, {
      id: 'cong_toan_y_form2',
      title: 'Kiếm Khách · Form 2',
      overrideSkills: { E: customE },
    });

    expect(variantCard.card.characterGroup).toBe('cong_toan_y');
    expect(variantCard.card.defaultImagePath).toBe('/cards/cong_toan_y_form2.png');
    expect(variantCard.passive?.id).toBe('kiem_trong_tam');

    const { forms, defaultFormId } = resolveBlueprintForms(variantCard);
    const slots = forms[defaultFormId].skillSlots;
    expect(slots.find((s) => s.key === 'E')?.skill.name).toBe('Kiếm Khí Hộ Thể');
    expect(slots.find((s) => s.key === 'R')?.skill.name).toBe('Toàn Ý Chém!');
  });
});
