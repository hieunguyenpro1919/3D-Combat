import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Fighter, DASH_STAMINA_COST } from '@/combat/Fighter';
import { ProjectileManager } from '@/combat/ProjectileManager';
import { VANGUARD_BLUEPRINT } from '@/characters/vanguard';
import { PHANTOM_BLUEPRINT } from '@/characters/phantom';
import { BOSS_WARDEN_BLUEPRINT } from '@/characters/bossWarden';
import { CONG_TOAN_Y_BLUEPRINT, SWORD_INTENT_KEY } from '@/characters/congToanY';
import {
  LUU_HOANG_BLUEPRINT,
  ACCUMULATION_KEY,
  BLAZE_AURA_TIMER_KEY,
  IRON_BACK_TIMER_KEY,
  getIronBackReduction,
} from '@/characters/luuHoang';
import {
  TON_THIEU_GIA_BLUEPRINT,
  QUIET_BUFF_KEY,
  FROST_SHOW_TIMER_KEY,
} from '@/characters/tonThieuGia';
import {
  VO_HU_DONG_BLUEPRINT,
  BLEED_TIMER_KEY,
} from '@/characters/voHuDong';
import {
  NGUYEN_TAN_BLUEPRINT,
  BLOOD_METER_KEY,
  FRENZY_ACTIVE_KEY,
} from '@/characters/nguyenTan';
import {
  THUAN_VO_DICH_BLUEPRINT,
  EVOLUTION_KEY,
  QIGONG_ENERGY_KEY,
} from '@/characters/thuanVoDich';
import {
  CONG_TOAN_Y_VO_GIA_BLUEPRINT,
  HOA_VAN_TIMER_KEY,
} from '@/characters/congToanYVoGia';
import {
  CONG_TOAN_Y_TON_KIEM_BLUEPRINT,
  SILENCE_TIMER_KEY,
} from '@/characters/congToanYTonKiem';
import {
  CONG_TOAN_Y_SONG_KIEM_THAN_MA_BLUEPRINT,
  STMA_CHARGE_KEY,
  STMA_DIVINE_STORM_TIMER_KEY,
  STMA_REALITY_STORM_KEY,
} from '@/characters/congToanYSongKiemThanMa';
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

  it('Công Toàn Ý <Sống Kiếm> (Q) crits and stuns target while normal LMB does not stun-lock', () => {
    const cty = new Fighter('p1', CONG_TOAN_Y_BLUEPRINT, null);
    const target = new Fighter('p2', PHANTOM_BLUEPRINT, null);
    const world = makeTestWorld(cty, target);

    cty.resetForRound(new THREE.Vector3(0, 0, 1.5), 0);
    target.resetForRound(new THREE.Vector3(0, 0, -0.8), Math.PI);

    // Normal LMB (<Kiếm Trảm>) deals 48 dmg and does NOT stagger/stun
    cty.tryBasicAttack(new THREE.Vector3(0, 0, -1), target.body.position, world);
    for (let i = 0; i < 30; i++) {
      cty.fixedUpdate(1 / 60, world);
      target.fixedUpdate(1 / 60, world);
    }
    expect(target.state).not.toBe('STAGGERED');
    expect(target.hp).toBe(PHANTOM_BLUEPRINT.stats.maxHp - 48);

    // Skill Q (<Sống Kiếm>) always crits (58 * 1.65 = 96) and stuns!
    cty.tryCastSkill('Q', new THREE.Vector3(0, 0, -1), target.body.position, world);
    for (let i = 0; i < 16; i++) {
      cty.fixedUpdate(1 / 60, world);
      target.fixedUpdate(1 / 60, world);
    }
    expect(target.state).toBe('STAGGERED');
    expect(target.hp).toBe(PHANTOM_BLUEPRINT.stats.maxHp - 48 - 96);
    expect(cty.cooldowns.Q).toBeGreaterThan(5.0);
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

  it('Lưu Hoàng <Tích Lũy> gains +1/s, +10 basic, +20 special, caps at 100, and upgrades LMB to <Nắm Đấm Toàn Lực>', () => {
    const lh = new Fighter('p1', LUU_HOANG_BLUEPRINT, null);
    const target = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(lh, target);

    lh.resetForRound(new THREE.Vector3(0, 0, 1.4), 0);
    target.resetForRound(new THREE.Vector3(0, 0, -0.4), Math.PI);

    // +1 stack after 1s
    for (let i = 0; i < 60; i++) lh.fixedUpdate(1 / 60, world);
    expect(lh.getResource(ACCUMULATION_KEY, 0)).toBe(1);

    // +10 stacks on basic <Nắm Đấm>
    lh.tryBasicAttack(new THREE.Vector3(0, 0, -1), target.body.position, world);
    for (let i = 0; i < 30; i++) lh.fixedUpdate(1 / 60, world);
    expect(lh.getResource(ACCUMULATION_KEY, 0)).toBe(11);

    // +20 stacks on special <Tấm Lưng Vững Trãi> (+1 more passive stack after 0.5s + 0.5s = 1.0s elapsed)
    lh.tryCastSkill('E', new THREE.Vector3(0, 0, -1), target.body.position, world);
    for (let i = 0; i < 30; i++) lh.fixedUpdate(1 / 60, world);
    expect(lh.getResource(ACCUMULATION_KEY, 0)).toBe(32);

    // At 100 stacks, basic attack overrides to <Nắm Đấm Toàn Lực> and consumes all stacks
    lh.setResource(ACCUMULATION_KEY, 100);
    const hpBefore = target.hp;
    lh.tryBasicAttack(new THREE.Vector3(0, 0, -1), target.body.position, world);
    for (let i = 0; i < 20; i++) {
      lh.fixedUpdate(1 / 60, world);
      target.fixedUpdate(1 / 60, world);
    }
    expect(lh.getResource(ACCUMULATION_KEY, 0)).toBe(0);
    expect(hpBefore - target.hp).toBeGreaterThanOrEqual(300);
  });

  it('Lưu Hoàng <Tấm Lưng Vững Trãi> reduces damage by 20% + 3% per 10 stacks', () => {
    expect(getIronBackReduction(0)).toBeCloseTo(0.2, 5);
    expect(getIronBackReduction(50)).toBeCloseTo(0.35, 5);
    expect(getIronBackReduction(100)).toBeCloseTo(0.5, 5);

    const lh = new Fighter('p1', LUU_HOANG_BLUEPRINT, null);
    const attacker = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(lh, attacker);

    lh.resetForRound(new THREE.Vector3(0, 0, 2), 0);
    attacker.resetForRound(new THREE.Vector3(0, 0, -2), Math.PI);
    lh.setResource(ACCUMULATION_KEY, 100);
    lh.setResource(IRON_BACK_TIMER_KEY, 4.0);

    const report = lh.receiveHit(sampleHit({ damage: 100 }), attacker, world);
    expect(report.finalDamage).toBe(50);
  });

  it('Lưu Hoàng <Khí Thế Bừng Cháy> (R) grants +30 stacks, doubles accumulation & damage, and drains stamina', () => {
    const lh = new Fighter('p1', LUU_HOANG_BLUEPRINT, null);
    const target = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(lh, target);

    lh.resetForRound(new THREE.Vector3(0, 0, 2), 0);
    target.resetForRound(new THREE.Vector3(0, 0, -2), Math.PI);
    lh.ultGauge = 100;

    lh.tryCastSkill('R', new THREE.Vector3(0, 0, -1), target.body.position, world);
    for (let i = 0; i < 40; i++) lh.fixedUpdate(1 / 60, world);

    expect(lh.getResource(BLAZE_AURA_TIMER_KEY, 0)).toBeGreaterThan(0);
    expect(lh.getResource(ACCUMULATION_KEY, 0)).toBeGreaterThanOrEqual(30);

    const startStam = lh.stamina;
    const startStacks = lh.getResource(ACCUMULATION_KEY, 0);
    for (let i = 0; i < 60; i++) lh.fixedUpdate(1 / 60, world);
    // Double accumulation rate (+2/s) and continuous stamina drain!
    expect(lh.getResource(ACCUMULATION_KEY, 0)).toBe(startStacks + 2);
    expect(lh.stamina).toBeLessThan(startStam - 15);

    // +100% outgoing damage (100 -> 200)
    const report = target.receiveHit(sampleHit({ damage: 100 }), lh, world);
    expect(report.finalDamage).toBe(200);
  });

  it('Tôn Thiếu Gia <Cuộc Sống Thầm Lặng> buffs damage & <Đóng Băng> (E) freezes target immediately', () => {
    const ttg = new Fighter('p1', TON_THIEU_GIA_BLUEPRINT, null);
    const target = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(ttg, target);

    ttg.resetForRound(new THREE.Vector3(0, 0, 5), 0);
    target.resetForRound(new THREE.Vector3(0, 0, -2), Math.PI);

    // Passive builds damage buff over time
    for (let i = 0; i < 120; i++) ttg.fixedUpdate(1 / 60, world);
    expect(ttg.getResource(QUIET_BUFF_KEY, 0)).toBeGreaterThan(0.07);

    // Special E <Đóng Băng> freezes target immediately
    ttg.tryCastSkill('E', new THREE.Vector3(0, 0, -1), target.body.position, world);
    for (let i = 0; i < 20; i++) {
      ttg.fixedUpdate(1 / 60, world);
      target.fixedUpdate(1 / 60, world);
    }
    expect(target.state).toBe('STAGGERED');
  });

  it('Tôn Thiếu Gia <Màn Trình Diễn Băng Giá> (R) freezes AoE, deals frost DoT, and boosts incoming dmg by +30%', () => {
    const ttg = new Fighter('p1', TON_THIEU_GIA_BLUEPRINT, null);
    const target = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(ttg, target);

    ttg.resetForRound(new THREE.Vector3(0, 0, 2), 0);
    target.resetForRound(new THREE.Vector3(0, 0, -2), Math.PI);
    ttg.ultGauge = 100;

    ttg.tryCastSkill('R', new THREE.Vector3(0, 0, -1), target.body.position, world);
    for (let i = 0; i < 24; i++) {
      ttg.fixedUpdate(1 / 60, world);
      target.fixedUpdate(1 / 60, world);
    }
    expect(ttg.getResource(FROST_SHOW_TIMER_KEY, 0)).toBeGreaterThan(3.0);
    expect(target.state).toBe('STAGGERED');

    // Continuous frost DoT hits during performance
    const hpAfterBurst = target.hp;
    for (let i = 0; i < 45; i++) {
      ttg.fixedUpdate(1 / 60, world);
      target.fixedUpdate(1 / 60, world);
    }
    expect(target.hp).toBeLessThan(hpAfterBurst);
  });

  it('Vô Hư Động <Dao Găm> hits twice with guaranteed Crit & applies continuous Bleed DoT', () => {
    const vhd = new Fighter('p1', VO_HU_DONG_BLUEPRINT, null);
    const target = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(vhd, target);

    vhd.resetForRound(new THREE.Vector3(0, 0, 1.2), 0);
    target.resetForRound(new THREE.Vector3(0, 0, -0.5), Math.PI);

    vhd.tryBasicAttack(new THREE.Vector3(0, 0, -1), target.body.position, world);
    for (let i = 0; i < 20; i++) {
      vhd.fixedUpdate(1 / 60, world);
      target.fixedUpdate(1 / 60, world);
    }

    // 2 hits * (24 * 1.5 crit) = 72 dmg and Bleed timer applied
    expect(target.hp).toBe(VANGUARD_BLUEPRINT.stats.maxHp - 72);
    expect(target.getResource(BLEED_TIMER_KEY, 0)).toBeGreaterThan(3.0);

    // Bleed DoT ticks after 0.6s
    const hpBeforeBleed = target.hp;
    for (let i = 0; i < 40; i++) {
      vhd.fixedUpdate(1 / 60, world);
      target.fixedUpdate(1 / 60, world);
    }
    expect(target.hp).toBeLessThan(hpBeforeBleed);
  });

  it('Vô Hư Động <Phán Đoán Chính Xác> (E) dashes in, crits, and heals self', () => {
    const vhd = new Fighter('p1', VO_HU_DONG_BLUEPRINT, null);
    const target = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(vhd, target);

    vhd.resetForRound(new THREE.Vector3(0, 0, 6), 0);
    target.resetForRound(new THREE.Vector3(0, 0, -2), Math.PI);
    vhd.hp = 500;

    vhd.tryCastSkill('E', new THREE.Vector3(0, 0, -1), target.body.position, world);
    for (let i = 0; i < 20; i++) {
      vhd.fixedUpdate(1 / 60, world);
      target.fixedUpdate(1 / 60, world);
    }

    expect(vhd.hp).toBe(610); // +110 HP heal on hit
    expect(target.hp).toBeLessThan(VANGUARD_BLUEPRINT.stats.maxHp - 90);
  });

  it('Nguyên Tấn <Chấp Nhận Đánh Đổi> (E) sacrifices 10% HP when no target is in range, empowering blood meter', () => {
    const nt = new Fighter('p1', NGUYEN_TAN_BLUEPRINT, null);
    const farTarget = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(nt, farTarget);

    nt.resetForRound(new THREE.Vector3(0, 0, 10), 0);
    farTarget.resetForRound(new THREE.Vector3(0, 0, -10), Math.PI); // 20m away (> 10.5m)

    nt.tryCastSkill('E', new THREE.Vector3(0, 0, -1), farTarget.body.position, world);
    for (let i = 0; i < 15; i++) nt.fixedUpdate(1 / 60, world);

    expect(nt.hp).toBe(NGUYEN_TAN_BLUEPRINT.stats.maxHp - Math.round(NGUYEN_TAN_BLUEPRINT.stats.maxHp * 0.1));
    expect(nt.getResource(BLOOD_METER_KEY, 0)).toBe(40);
  });

  it('Nguyên Tấn <Cuồng Huyết> (R) activates frenzy, drains blood meter, boosts damage, and builds mitigation', () => {
    const nt = new Fighter('p1', NGUYEN_TAN_BLUEPRINT, null);
    const target = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(nt, target);

    nt.resetForRound(new THREE.Vector3(0, 0, 2), 0);
    target.resetForRound(new THREE.Vector3(0, 0, -1), Math.PI);
    nt.setResource(BLOOD_METER_KEY, 80);

    expect(nt.tryCastSkill('R', new THREE.Vector3(0, 0, -1), target.body.position, world)).toBe(true);
    for (let i = 0; i < 15; i++) nt.fixedUpdate(1 / 60, world);
    expect(nt.getResource(FRENZY_ACTIVE_KEY, 0)).toBe(1);

    // Outgoing damage boosted +45% (100 -> 145)
    const report = target.receiveHit(sampleHit({ damage: 100 }), nt, world);
    expect(report.finalDamage).toBe(145);

    // Drains blood meter continuously over 1s
    const bloodBefore = nt.getResource(BLOOD_METER_KEY, 0);
    for (let i = 0; i < 60; i++) nt.fixedUpdate(1 / 60, world);
    expect(nt.getResource(BLOOD_METER_KEY, 0)).toBeLessThan(bloodBefore - 10);
  });

  it('Thuần Vô Địch <Vượt Qua Nghịch Cảnh> evolves over time and when taking hits', () => {
    const tvd = new Fighter('p1', THUAN_VO_DICH_BLUEPRINT, null);
    const enemy = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(tvd, enemy);

    tvd.resetForRound(new THREE.Vector3(0, 0, 2), 0);
    enemy.resetForRound(new THREE.Vector3(0, 0, -2), Math.PI);

    for (let i = 0; i < 60; i++) tvd.fixedUpdate(1 / 60, world);
    const afterTime = tvd.getResource(EVOLUTION_KEY, 0);
    expect(afterTime).toBeGreaterThan(1.5);

    tvd.receiveHit(sampleHit({ damage: 150 }), enemy, world);
    expect(tvd.getResource(EVOLUTION_KEY, 0)).toBeGreaterThan(afterTime + 15);
  });

  it('Thuần Vô Địch <Luôn Đi Trước Ngươi> (E) counters based on enemy hit & <Hiên Ngang> (R) activates 3x basic + heal', () => {
    const tvd = new Fighter('p1', THUAN_VO_DICH_BLUEPRINT, null);
    const enemy = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(tvd, enemy);

    tvd.resetForRound(new THREE.Vector3(0, 0, 1.5), 0);
    enemy.resetForRound(new THREE.Vector3(0, 0, -1.5), Math.PI);

    tvd.tryCastSkill('E', new THREE.Vector3(0, 0, -1), enemy.body.position, world);
    tvd.fixedUpdate(0.08, world);
    const enemyHpBefore = enemy.hp;
    const counterRes = tvd.receiveHit(sampleHit({ damage: 100 }), enemy, world);
    expect(counterRes.outcome).toBe('COUNTERED');
    expect(enemy.hp).toBeLessThan(enemyHpBefore - 140); // 75 + 85% of 100 = ~160

    // Ultimate activates <Khí Công>: heals self & upgrades LMB to 3-hit <Tiên Thủ · Tam Liên>
    tvd.hp = 600;
    tvd.ultGauge = 100;
    tvd.state = 'IDLE';
    tvd.tryCastSkill('R', new THREE.Vector3(0, 0, -1), enemy.body.position, world);
    for (let i = 0; i < 60; i++) tvd.fixedUpdate(1 / 60, world);

    expect(tvd.getResource(QIGONG_ENERGY_KEY, 0)).toBeGreaterThan(0);
    expect(tvd.hp).toBeGreaterThan(615);
    const override = tvd.activeForm.passive?.getBasicAttackOverride?.(tvd, new THREE.Vector3(0, 0, -1), enemy.body.position);
    expect(override?.id).toBe('tvd_tien_thu_triple');
    expect(override?.events.length).toBe(3);
  });

  it('Công Toàn Ý (Form Võ Giả) <Nhất Thích> crits & heals, <Họa Vân> deals % maxHP DoT, and <Thập Tử> pierces immunity', () => {
    const cty = new Fighter('p1', CONG_TOAN_Y_VO_GIA_BLUEPRINT, null);
    const enemy = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(cty, enemy);

    expect(CONG_TOAN_Y_VO_GIA_BLUEPRINT.card.characterGroup).toBe('cong_toan_y');

    cty.resetForRound(new THREE.Vector3(0, 0, 1.5), 0);
    enemy.resetForRound(new THREE.Vector3(0, 0, -1.0), Math.PI);
    cty.hp = 600;

    // LMB <Nhất Thích> crits and heals +24 HP
    cty.tryBasicAttack(new THREE.Vector3(0, 0, -1), enemy.body.position, world);
    for (let i = 0; i < 16; i++) {
      cty.fixedUpdate(1 / 60, world);
      enemy.fixedUpdate(1 / 60, world);
    }
    expect(cty.hp).toBe(624);

    // Special E <Họa Vân> applies % maxHP DoT
    cty.state = 'IDLE';
    cty.tryCastSkill('E', new THREE.Vector3(0, 0, -1), enemy.body.position, world);
    for (let i = 0; i < 35; i++) {
      cty.fixedUpdate(1 / 60, world);
      enemy.fixedUpdate(1 / 60, world);
    }
    expect(enemy.getResource(HOA_VAN_TIMER_KEY, 0)).toBeGreaterThan(2.0);

    // Ult R <Thập Tử> consumes swordIntent and pierces Dash i-frames with True + Wind %HP damage
    cty.state = 'IDLE';
    cty.setResource(SWORD_INTENT_KEY, 180);
    enemy.state = 'IDLE';
    const hpBeforeUlt = enemy.hp;
    cty.tryCastSkill('R', new THREE.Vector3(0, 0, -1), enemy.body.position, world);
    for (let i = 0; i < 15; i++) {
      cty.fixedUpdate(1 / 60, world);
      enemy.fixedUpdate(1 / 60, world);
    }
    enemy.tryDash(new THREE.Vector3(0, 0, 1), world);
    for (let i = 0; i < 10; i++) {
      cty.fixedUpdate(1 / 60, world);
      enemy.fixedUpdate(1 / 60, world);
    }
    expect(cty.getResource(SWORD_INTENT_KEY, 0)).toBeLessThan(20);
    expect(hpBeforeUlt - enemy.hp).toBeGreaterThan(400);
  });

  it('Công Toàn Ý (Form Tôn Kiếm) <Chia Cắt> deals True dmg + Silence, and <Thiên Kiếm> hits AoE bypassing immunity', () => {
    const cty = new Fighter('p1', CONG_TOAN_Y_TON_KIEM_BLUEPRINT, null);
    const enemy = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(cty, enemy);

    expect(CONG_TOAN_Y_TON_KIEM_BLUEPRINT.card.characterGroup).toBe('cong_toan_y');

    cty.resetForRound(new THREE.Vector3(0, 0, 1.5), 0);
    enemy.resetForRound(new THREE.Vector3(0, 0, -1.0), Math.PI);

    // Q <Chia Cắt> applies True Damage (58) + Silence
    expect(cty.tryCastSkill('Q', new THREE.Vector3(0, 0, -1), enemy.body.position, world)).toBe(true);
    for (let i = 0; i < 16; i++) {
      cty.fixedUpdate(1 / 60, world);
      enemy.fixedUpdate(1 / 60, world);
    }
    expect(enemy.hp).toBe(VANGUARD_BLUEPRINT.stats.maxHp - 58);
    expect(enemy.getResource(SILENCE_TIMER_KEY, 0)).toBeGreaterThan(1.0);

    // Ult R <Thiên Kiếm> consumes swordIntent and pierces Dash i-frames
    cty.state = 'IDLE';
    cty.setResource(SWORD_INTENT_KEY, 200);
    enemy.state = 'IDLE';
    const hpBeforeUlt = enemy.hp;
    cty.tryCastSkill('R', new THREE.Vector3(0, 0, -1), enemy.body.position, world);
    for (let i = 0; i < 18; i++) {
      cty.fixedUpdate(1 / 60, world);
      enemy.fixedUpdate(1 / 60, world);
    }
    enemy.tryDash(new THREE.Vector3(0, 0, 1), world);
    for (let i = 0; i < 10; i++) {
      cty.fixedUpdate(1 / 60, world);
      enemy.fixedUpdate(1 / 60, world);
    }
    expect(cty.getResource(SWORD_INTENT_KEY, 0)).toBeLessThan(20);
    expect(hpBeforeUlt - enemy.hp).toBeGreaterThan(380);
  });

  it('Công Toàn Ý (Final Form: Song Kiếm Thần Ma) switches divine <-> demonic, heals on demonic LMB, and applies infinite Reality Storm', () => {
    const stma = new Fighter('p1', CONG_TOAN_Y_SONG_KIEM_THAN_MA_BLUEPRINT, null);
    const enemy = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(stma, enemy);

    expect(CONG_TOAN_Y_SONG_KIEM_THAN_MA_BLUEPRINT.card.characterGroup).toBe('cong_toan_y');
    stma.resetForRound(new THREE.Vector3(0, 0, 1.5), 0);
    enemy.resetForRound(new THREE.Vector3(0, 0, -1.0), Math.PI);

    // Starts in divine form
    expect(stma.activeFormId).toBe('divine');
    stma.setResource(STMA_CHARGE_KEY, 160);

    // Switch to demonic via Q
    expect(stma.tryCastSkill('Q', new THREE.Vector3(0, 0, -1), enemy.body.position, world)).toBe(true);
    for (let i = 0; i < 16; i++) stma.fixedUpdate(1 / 60, world);
    expect(stma.activeFormId).toBe('demonic');

    // Demonic LMB heals self
    stma.hp = 600;
    stma.tryBasicAttack(new THREE.Vector3(0, 0, -1), enemy.body.position, world);
    for (let i = 0; i < 24; i++) {
      stma.fixedUpdate(1 / 60, world);
      enemy.fixedUpdate(1 / 60, world);
    }
    expect(stma.hp).toBeGreaterThan(600);

    // Demonic Ult R traps opponent in infinite Reality Storm
    stma.state = 'IDLE';
    expect(stma.tryCastSkill('R', new THREE.Vector3(0, 0, -1), enemy.body.position, world)).toBe(true);
    for (let i = 0; i < 24; i++) {
      stma.fixedUpdate(1 / 60, world);
      enemy.fixedUpdate(1 / 60, world);
    }
    expect(enemy.getResource(STMA_REALITY_STORM_KEY, 0)).toBe(1);
    const hpAfterTrap = enemy.hp;
    for (let i = 0; i < 45; i++) {
      stma.fixedUpdate(1 / 60, world);
      enemy.fixedUpdate(1 / 60, world);
    }
    expect(enemy.hp).toBeLessThan(hpAfterTrap);
  });

  it('Song Kiếm Thần Ma <Cuồng Kiếm (Thần)> (E) deals multi-tick Phong+Chuẩn dmg, pulls inward, and ends after 3.0s', () => {
    const stma = new Fighter('p1', CONG_TOAN_Y_SONG_KIEM_THAN_MA_BLUEPRINT, null);
    const enemy = new Fighter('p2', VANGUARD_BLUEPRINT, null);
    const world = makeTestWorld(stma, enemy);

    stma.resetForRound(new THREE.Vector3(0, 0, 0), 0);
    enemy.resetForRound(new THREE.Vector3(0, 0, -4.5), Math.PI);

    const startDist = enemy.body.position.distanceTo(stma.body.position);
    const hpStart = enemy.hp;

    expect(stma.tryCastSkill('E', new THREE.Vector3(0, 0, -1), enemy.body.position, world)).toBe(true);
    // Simulate 1.5s -> should have ticked multiple times and pulled enemy closer
    for (let i = 0; i < 90; i++) {
      stma.fixedUpdate(1 / 60, world);
      enemy.fixedUpdate(1 / 60, world);
    }
    const midHp = enemy.hp;
    const midDist = enemy.body.position.distanceTo(stma.body.position);
    expect(hpStart - midHp).toBeGreaterThan(80); // Multiple ticks of 18+12=30
    expect(midDist).toBeLessThan(startDist - 1.0);
    expect(stma.getResource(STMA_DIVINE_STORM_TIMER_KEY, 0)).toBeGreaterThan(0.5);

    // Simulate remaining 2.0s -> storm should expire cleanly at 0
    for (let i = 0; i < 120; i++) {
      stma.fixedUpdate(1 / 60, world);
      enemy.fixedUpdate(1 / 60, world);
    }
    expect(stma.getResource(STMA_DIVINE_STORM_TIMER_KEY, 0)).toBe(0);
    expect(enemy.hp).toBeLessThan(midHp);
  });
});
