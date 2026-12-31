import * as THREE from 'three';
import type { ArchetypeId, ArchetypeVisualStyle } from '@/character/ProceduralRig';
import type { SkillPoseKeyframe } from '@/character/PoseAnimator';
import type { AttackShape, CylinderObstacle } from '@/physics/CollisionTypes';
import type { Fighter } from './Fighter';
import type { VFXManager } from '@/vfx/VFXManager';
import type { SynthAudio } from '@/audio/SynthAudio';
import type { EquipmentStyle, SoulCardMeta } from '@/cards/CardTypes';

export type ActiveSkillSlot = 'Q' | 'E' | 'F' | 'R';
export type SkillKeyCode = 'Q' | 'E' | 'F' | 'R' | 'C' | 'V';
export type SkillSlot = 'basic' | SkillKeyCode;

export interface FighterStats {
  maxHp: number;
  maxStamina: number;
  staminaRegen: number;
  maxPoise: number;
  poiseRegen: number;
  moveSpeed: number;
  dashSpeed: number;
  radius: number;
  height: number;
}

export interface DamagePayload {
  damage: number;
  poiseDamage: number;
  knockback: THREE.Vector3;
  hitstun: number;
  ultGainOnHit: number;
  damageType?: 'physical' | 'magic' | 'true';
  isCrit?: boolean;
  critMultiplier?: number;
  ignoreBlock?: boolean;
  ignoreParry?: boolean;
  ignoreCounter?: boolean;
  ignoreInvulnerable?: boolean;
  hitstop?: number;
  heavy?: boolean;
  unblockable?: boolean;
  stunDuration?: number;
  applyShadowMark?: boolean;
  consumeShadowMarkBonus?: number;
  colorHex?: number;
  customTag?: string;
}

export type HitOutcome = 'HIT' | 'BLOCKED' | 'PARRIED' | 'COUNTERED' | 'EVADED';

export interface HitReport {
  outcome: HitOutcome;
  finalDamage: number;
  staggerTriggered: boolean;
  markDetonated: boolean;
  wasCrit?: boolean;
  wasTrueDamage?: boolean;
}

export interface ProjectileConfig {
  owner: Fighter;
  origin: THREE.Vector3;
  direction: THREE.Vector3;
  speed: number;
  radius: number;
  maxRange: number;
  colorHex: number;
  shape: 'orb' | 'crescent' | 'kunai' | 'meteor' | 'tornado';
  payload: DamagePayload;
  explodeRadius?: number;
  piercing?: boolean;
  gravity?: number;
  followOwner?: boolean;
  maxDuration?: number;
}

export interface GroundZoneConfig {
  owner: Fighter;
  center: THREE.Vector3;
  radius: number;
  duration: number;
  colorHex: number;
  slowFactor: number;
  pullStrength: number;
  detonatePayload: DamagePayload;
}

export interface ExpandingRingWaveConfig {
  owner: Fighter;
  center: THREE.Vector3;
  startRadius: number;
  maxRadius: number;
  expandSpeed: number;
  thickness: number;
  maxHitHeight: number;
  colorHex: number;
  payload: DamagePayload;
}

export interface SweepingBeamConfig {
  owner: Fighter;
  startYaw: number;
  sweepAngleRad: number;
  duration: number;
  length: number;
  radius: number;
  colorHex: number;
  tickInterval: number;
  payload: DamagePayload;
}

export interface CombatWorldAPI {
  readonly pillars: readonly CylinderObstacle[];
  readonly arenaRadius: number;
  readonly vfx: VFXManager | null;
  readonly audio: SynthAudio | null;
  getOpponentOf(fighter: Fighter): Fighter | null;
  applyShapeHit(attacker: Fighter, shape: AttackShape, payload: DamagePayload): HitReport | null;
  spawnProjectile(cfg: ProjectileConfig): void;
  spawnGroundZone(cfg: GroundZoneConfig): void;
  spawnRingWave(cfg: ExpandingRingWaveConfig): void;
  spawnSweepingBeam(cfg: SweepingBeamConfig): void;
  triggerHitstop(durationSec: number): void;
  addCameraShake(intensity: number, durationSec: number): void;
  triggerUltCinematic(durationSec?: number): void;
  triggerUltCardEffect(caster: Fighter): void;
  setArenaThemeColor(colorHex: number): void;
  spawnFloatingText(worldPos: THREE.Vector3, text: string, colorCss: string): void;
}

export interface SkillExecutionContext {
  caster: Fighter;
  world: CombatWorldAPI;
  aimDirection: THREE.Vector3;
  aimPoint: THREE.Vector3;
}

export interface SkillTimelineEvent {
  time: number;
  execute: (ctx: SkillExecutionContext) => void;
}

export interface SkillDefinition {
  id: string;
  name: string;
  slot: SkillSlot;
  description: string;
  cooldown: number;
  totalDuration: number;
  windupEnd: number;
  activeEnd: number;
  poiseArmor?: boolean;
  invulnerable?: boolean;
  enableTrail?: 'R' | 'L' | 'BOTH' | 'NONE';
  rootMotion?: (t: number, dt: number, caster: Fighter, ctx: SkillExecutionContext) => THREE.Vector3;
  poseTrack: SkillPoseKeyframe[];
  events: SkillTimelineEvent[];
}

export interface SkillSlotHudStatus {
  ready: boolean;
  text?: string;
}

export interface SkillSlotEntry {
  key: SkillKeyCode;
  label?: string;
  skill: SkillDefinition;
  isUltimate?: boolean;
  requiresFullUltGauge?: boolean; // defaults to true if isUltimate && !canCast
  canCast?: (caster: Fighter, world: CombatWorldAPI) => boolean;
  getHudStatus?: (caster: Fighter) => SkillSlotHudStatus;
}

export interface PassiveHudState {
  name: string;
  valueText: string;
  progressPct: number; // 0..100
  colorCss: string;
  badge?: string;
}

export interface PassiveModule {
  id: string;
  name: string;
  description: string;
  onReset?(fighter: Fighter): void;
  onUpdate?(fighter: Fighter, dt: number, world: CombatWorldAPI): void;
  getBasicAttackOverride?(fighter: Fighter, aimDir: THREE.Vector3, aimPoint: THREE.Vector3): SkillDefinition | null;
  onModifyOutgoingHit?(attacker: Fighter, target: Fighter, payload: DamagePayload, world: CombatWorldAPI): DamagePayload;
  onModifyIncomingHit?(defender: Fighter, attacker: Fighter, payload: DamagePayload, world: CombatWorldAPI): DamagePayload;
  onAfterDealHit?(attacker: Fighter, target: Fighter, report: HitReport, world: CombatWorldAPI): void;
  onAfterReceiveHit?(defender: Fighter, attacker: Fighter, report: HitReport, world: CombatWorldAPI): void;
  getHudState?(fighter: Fighter): PassiveHudState | null;
}

export type CharacterAIBrain = (
  dt: number,
  ai: Fighter,
  target: Fighter,
  world: CombatWorldAPI,
  difficulty: 'normal' | 'hard' | 'nightmare',
) => void;

export interface CharacterForm {
  id: string;
  name: string;
  equipmentStyle: EquipmentStyle;
  accentHex: number;
  stats: FighterStats;
  basicCombo: SkillDefinition[];
  skillSlots: SkillSlotEntry[];
  passive?: PassiveModule;
  aiBrain?: CharacterAIBrain;
}

export interface CharacterBlueprint {
  id: ArchetypeId;
  name: string;
  title: string;
  accentCss: string;
  card: SoulCardMeta;
  visual: ArchetypeVisualStyle;
  stats: FighterStats;
  basicCombo: SkillDefinition[];
  /** Legacy 4-slot map (auto-converted into skillSlots if skillSlots is omitted) */
  skills?: Record<ActiveSkillSlot, SkillDefinition>;
  /** Flexible arbitrary skill slots (0..6 keys: Q, E, F, R, C, V) */
  skillSlots?: SkillSlotEntry[];
  passive?: PassiveModule;
  aiBrain?: CharacterAIBrain;
  forms?: Record<string, CharacterForm>;
  defaultFormId?: string;
}

/** Normalizes both legacy Q/E/F/R blueprints and flexible multi-form blueprints into a unified Form map */
export function resolveBlueprintForms(bp: CharacterBlueprint): {
  defaultFormId: string;
  forms: Record<string, CharacterForm>;
} {
  if (bp.forms && Object.keys(bp.forms).length > 0) {
    const defaultFormId = bp.defaultFormId ?? Object.keys(bp.forms)[0];
    return { defaultFormId, forms: bp.forms };
  }

  const skillSlots: SkillSlotEntry[] =
    bp.skillSlots ??
    (bp.skills
      ? (['Q', 'E', 'F', 'R'] as const).map((k) => ({
          key: k,
          skill: bp.skills![k],
          isUltimate: k === 'R',
          requiresFullUltGauge: k === 'R',
        }))
      : []);

  const baseForm: CharacterForm = {
    id: 'base',
    name: 'Base Form',
    equipmentStyle: bp.card.equipmentStyle,
    accentHex: bp.card.accentHex,
    stats: bp.stats,
    basicCombo: bp.basicCombo,
    skillSlots,
    passive: bp.passive,
    aiBrain: bp.aiBrain,
  };

  return {
    defaultFormId: 'base',
    forms: { base: baseForm },
  };
}

export interface FormVariantOverrides {
  id: string;
  name: string;
  equipmentStyle?: EquipmentStyle;
  accentHex?: number;
  stats?: Partial<FighterStats>;
  basicCombo?: SkillDefinition[];
  /** Replace the entire skillSlots array */
  skillSlots?: SkillSlotEntry[];
  /** Patch or remove individual skill keys (set key to null to remove, or provide a new SkillSlotEntry to replace/add) */
  overrideSkills?: Partial<Record<SkillKeyCode, SkillSlotEntry | null>>;
  passive?: PassiveModule | null;
  aiBrain?: CharacterAIBrain | null;
}

function mergeSkillSlots(
  baseSlots: readonly SkillSlotEntry[],
  overrideSkills?: Partial<Record<SkillKeyCode, SkillSlotEntry | null>>,
): SkillSlotEntry[] {
  const result = [...baseSlots];
  if (!overrideSkills) return result;

  for (const [keyStr, value] of Object.entries(overrideSkills)) {
    const key = keyStr as SkillKeyCode;
    const idx = result.findIndex((s) => s.key === key);
    if (value === null) {
      if (idx !== -1) result.splice(idx, 1);
    } else if (value) {
      if (idx !== -1) result[idx] = value;
      else result.push(value);
    }
  }
  return result;
}

/** Creates an in-match Form variant by inheriting a base Form and overriding 1 skill, many skills, or the entire kit */
export function createFormVariant(
  baseForm: CharacterForm,
  overrides: FormVariantOverrides,
): CharacterForm {
  const nextSlots = overrides.skillSlots
    ? [...overrides.skillSlots]
    : mergeSkillSlots(baseForm.skillSlots, overrides.overrideSkills);

  return {
    id: overrides.id,
    name: overrides.name,
    equipmentStyle: overrides.equipmentStyle ?? baseForm.equipmentStyle,
    accentHex: overrides.accentHex ?? baseForm.accentHex,
    stats: overrides.stats ? { ...baseForm.stats, ...overrides.stats } : { ...baseForm.stats },
    basicCombo: overrides.basicCombo ?? baseForm.basicCombo,
    skillSlots: nextSlots,
    passive: overrides.passive === undefined ? baseForm.passive : overrides.passive ?? undefined,
    aiBrain: overrides.aiBrain === undefined ? baseForm.aiBrain : overrides.aiBrain ?? undefined,
  };
}

export interface CardVariantOverrides {
  id: ArchetypeId;
  name?: string;
  title?: string;
  accentCss?: string;
  card?: Partial<SoulCardMeta>;
  visual?: Partial<ArchetypeVisualStyle>;
  stats?: Partial<FighterStats>;
  basicCombo?: SkillDefinition[];
  skillSlots?: SkillSlotEntry[];
  overrideSkills?: Partial<Record<SkillKeyCode, SkillSlotEntry | null>>;
  passive?: PassiveModule | null;
  aiBrain?: CharacterAIBrain | null;
}

/** Creates a standalone Soul Card representing another Form of an existing character (can override just 1 skill or the entire kit) */
export function createCardVariant(
  base: CharacterBlueprint,
  overrides: CardVariantOverrides,
): CharacterBlueprint {
  const resolved = resolveBlueprintForms(base);
  const baseDefaultForm = resolved.forms[resolved.defaultFormId];
  const nextSlots = overrides.skillSlots
    ? [...overrides.skillSlots]
    : mergeSkillSlots(baseDefaultForm.skillSlots, overrides.overrideSkills);

  const nextAccentHex = overrides.card?.accentHex ?? overrides.visual?.accentColor ?? base.card.accentHex;
  const nextAccentCss = overrides.accentCss ?? overrides.card?.accentCss ?? base.accentCss;
  const nextEquip = overrides.card?.equipmentStyle ?? overrides.visual?.equipmentStyle ?? base.card.equipmentStyle;

  return {
    id: overrides.id,
    name: overrides.name ?? base.name,
    title: overrides.title ?? base.title,
    accentCss: nextAccentCss,
    card: {
      ...base.card,
      ...overrides.card,
      id: overrides.id,
      characterGroup: overrides.card?.characterGroup ?? base.card.characterGroup ?? base.id,
      name: overrides.card?.name ?? overrides.name ?? base.card.name,
      defaultImagePath: overrides.card?.defaultImagePath ?? `/cards/${overrides.id}.png`,
      accentHex: nextAccentHex,
      accentCss: nextAccentCss,
      equipmentStyle: nextEquip,
    },
    visual: {
      ...base.visual,
      ...overrides.visual,
      id: overrides.id,
      equipmentStyle: nextEquip,
      accentColor: nextAccentHex,
    },
    stats: overrides.stats ? { ...base.stats, ...overrides.stats } : { ...base.stats },
    basicCombo: overrides.basicCombo ?? base.basicCombo,
    skillSlots: nextSlots,
    passive: overrides.passive === undefined ? base.passive : overrides.passive ?? undefined,
    aiBrain: overrides.aiBrain === undefined ? base.aiBrain : overrides.aiBrain ?? undefined,
  };
}
