import * as THREE from 'three';
import type { ArchetypeId, ArchetypeVisualStyle } from '@/character/ProceduralRig';
import type { SkillPoseKeyframe } from '@/character/PoseAnimator';
import type { AttackShape, CylinderObstacle } from '@/physics/CollisionTypes';
import type { Fighter } from './Fighter';
import type { VFXManager } from '@/vfx/VFXManager';
import type { SynthAudio } from '@/audio/SynthAudio';

export type ActiveSkillSlot = 'Q' | 'E' | 'F' | 'R';
export type SkillSlot = 'basic' | ActiveSkillSlot;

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
  hitstop?: number;
  heavy?: boolean;
  unblockable?: boolean;
  stunDuration?: number;
  applyShadowMark?: boolean;
  consumeShadowMarkBonus?: number;
  colorHex?: number;
}

export type HitOutcome = 'HIT' | 'BLOCKED' | 'PARRIED' | 'COUNTERED' | 'EVADED';

export interface HitReport {
  outcome: HitOutcome;
  finalDamage: number;
  staggerTriggered: boolean;
  markDetonated: boolean;
}

export interface ProjectileConfig {
  owner: Fighter;
  origin: THREE.Vector3;
  direction: THREE.Vector3;
  speed: number;
  radius: number;
  maxRange: number;
  colorHex: number;
  shape: 'orb' | 'crescent' | 'kunai' | 'meteor';
  payload: DamagePayload;
  explodeRadius?: number;
  piercing?: boolean;
  gravity?: number;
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
  maxHitHeight: number; // Jumping above this height cleanly avoids the wave!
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

export interface CharacterBlueprint {
  id: ArchetypeId;
  name: string;
  title: string;
  accentCss: string;
  visual: ArchetypeVisualStyle;
  stats: FighterStats;
  basicCombo: SkillDefinition[];
  skills: Record<ActiveSkillSlot, SkillDefinition>;
}
