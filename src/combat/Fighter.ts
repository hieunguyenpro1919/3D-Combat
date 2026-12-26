import * as THREE from 'three';
import { ProceduralRig } from '@/character/ProceduralRig';
import { PoseAnimator, type BaseAnimState } from '@/character/PoseAnimator';
import { WeaponTrail } from '@/vfx/WeaponTrail';
import type { CapsuleBody } from '@/physics/CollisionTypes';
import { resolveCharacterMovement } from '@/physics/SpatialSolver';
import { SkillRunner } from './SkillRunner';
import {
  resolveBlueprintForms,
  type CharacterBlueprint,
  type CharacterForm,
  type CombatWorldAPI,
  type DamagePayload,
  type FighterStats,
  type HitReport,
  type SkillDefinition,
  type SkillExecutionContext,
  type SkillKeyCode,
  type SkillSlotEntry,
} from './CombatTypes';

export type FighterState =
  | 'IDLE'
  | 'MOVE'
  | 'JUMP'
  | 'DASH'
  | 'BLOCK'
  | 'PARRY_FLASH'
  | 'SKILL_CAST'
  | 'HITSTUN'
  | 'STAGGERED'
  | 'DEAD';

export const PERFECT_PARRY_WINDOW = 0.30;
export const DASH_STAMINA_COST = 18;
export const DASH_DURATION = 0.28;
export const DASH_IFRAMES = 0.32;
export const STAGGER_DURATION = 1.85;

const ALL_SKILL_KEYS: readonly SkillKeyCode[] = ['Q', 'E', 'F', 'R', 'C', 'V'];

export class Fighter {
  public readonly id: string;
  public readonly blueprint: CharacterBlueprint;
  public readonly forms: Record<string, CharacterForm>;
  public readonly defaultFormId: string;
  public activeFormId: string;
  public activeForm: CharacterForm;

  public readonly body: CapsuleBody;
  public readonly skillRunner = new SkillRunner();

  public readonly rig: ProceduralRig | null;
  public readonly animator: PoseAnimator | null;
  private readonly trailR: WeaponTrail | null;
  private readonly trailL: WeaponTrail | null;

  public state: FighterState = 'IDLE';
  public facingYaw = 0; // 0 faces -Z

  // Core Resources
  public hp: number;
  public stamina: number;
  public poise: number;
  public ultGauge = 0; // 0..100

  /** Generic per-character passive/mechanic resource store (e.g. swordIntent, stacks, rage) */
  public readonly resources = new Map<string, number>();

  public readonly cooldowns: Record<SkillKeyCode, number> = {
    Q: 0,
    E: 0,
    F: 0,
    R: 0,
    C: 0,
    V: 0,
  };

  // Timers & Status
  private staminaRegenDelay = 0;
  private stateTimer = 0;
  private blockElapsed = 0;
  private dashDir = new THREE.Vector3(0, 0, -1);
  private invulnTimer = 0;
  private slowFactor = 1.0;
  private slowTimer = 0;

  // Combo state
  public basicComboIndex = 0;
  private comboResetTimer = 0;

  // Archetype-specific statuses
  public shadowMarkTimer = 0;
  public aegisCounterTimer = 0;
  private aegisCounterCallback: ((attacker: Fighter) => void) | null = null;

  public fastCooldowns = false; // For Training Room mode
  public damageScale = 1.0; // Difficulty tuning multiplier

  constructor(id: string, blueprint: CharacterBlueprint, scene: THREE.Scene | null = null) {
    this.id = id;
    this.blueprint = blueprint;
    const resolved = resolveBlueprintForms(blueprint);
    this.forms = resolved.forms;
    this.defaultFormId = resolved.defaultFormId;
    this.activeFormId = resolved.defaultFormId;
    this.activeForm = this.forms[this.activeFormId];

    const stats = this.stats;
    this.body = {
      position: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      radius: stats.radius,
      height: stats.height,
      onGround: true,
    };

    this.hp = stats.maxHp;
    this.stamina = stats.maxStamina;
    this.poise = stats.maxPoise;

    if (scene) {
      this.rig = new ProceduralRig({
        ...blueprint.visual,
        equipmentStyle: this.activeForm.equipmentStyle,
        accentColor: this.activeForm.accentHex,
      });
      this.animator = new PoseAnimator(this.rig, blueprint.id);
      this.trailR = new WeaponTrail(this.activeForm.accentHex);
      this.trailL = this.activeForm.equipmentStyle === 'phantom' ? new WeaponTrail(this.activeForm.accentHex) : null;
      scene.add(this.rig.root);
      scene.add(this.trailR.mesh);
      if (this.trailL) scene.add(this.trailL.mesh);
    } else {
      this.rig = null;
      this.animator = null;
      this.trailR = null;
      this.trailL = null;
    }

    this.activeForm.passive?.onReset?.(this);
  }

  public get stats(): FighterStats {
    return this.activeForm.stats;
  }

  public get isAlive(): boolean {
    return this.state !== 'DEAD' && this.hp > 0;
  }

  public get forwardVector(): THREE.Vector3 {
    return new THREE.Vector3(-Math.sin(this.facingYaw), 0, -Math.cos(this.facingYaw)).normalize();
  }

  public get centerWorldPos(): THREE.Vector3 {
    return new THREE.Vector3(
      this.body.position.x,
      this.body.position.y + this.body.height * 0.55,
      this.body.position.z,
    );
  }

  public getResource(key: string, defaultValue = 0): number {
    return this.resources.get(key) ?? defaultValue;
  }

  public setResource(key: string, value: number): void {
    this.resources.set(key, value);
  }

  public getSkillSlot(key: SkillKeyCode): SkillSlotEntry | undefined {
    return this.activeForm.skillSlots.find((s) => s.key === key);
  }

  /** Dynamically transforms the fighter into another Form declared in blueprint.forms */
  public switchForm(formId: string, world?: CombatWorldAPI): boolean {
    const next = this.forms[formId];
    if (!next || formId === this.activeFormId) return false;

    const hpRatio = this.stats.maxHp > 0 ? this.hp / this.stats.maxHp : 1;
    this.activeFormId = formId;
    this.activeForm = next;

    this.hp = Math.max(1, Math.round(next.stats.maxHp * hpRatio));
    this.stamina = Math.min(next.stats.maxStamina, this.stamina);
    this.poise = Math.min(next.stats.maxPoise, this.poise);
    this.body.radius = next.stats.radius;
    this.body.height = next.stats.height;
    this.basicComboIndex = 0;

    this.rig?.equipLoadout(next.equipmentStyle, next.accentHex);
    next.passive?.onReset?.(this);

    if (world) {
      world.vfx?.spawnShockwave(this.body.position, next.accentHex, 4.2, 0.45);
      world.vfx?.spawnBurst(this.centerWorldPos, next.accentHex, 24, 8.5, 1.1);
      world.spawnFloatingText(this.centerWorldPos, next.name.toUpperCase(), '#fbbf24');
    }
    return true;
  }

  public resetForRound(spawnPos: THREE.Vector3, facingYaw: number): void {
    if (this.activeFormId !== this.defaultFormId) {
      this.activeFormId = this.defaultFormId;
      this.activeForm = this.forms[this.defaultFormId];
      this.rig?.equipLoadout(this.activeForm.equipmentStyle, this.activeForm.accentHex);
    }

    this.body.position.copy(spawnPos);
    this.body.velocity.set(0, 0, 0);
    this.body.radius = this.stats.radius;
    this.body.height = this.stats.height;
    this.body.onGround = true;
    this.facingYaw = facingYaw;

    this.hp = this.stats.maxHp;
    this.stamina = this.stats.maxStamina;
    this.poise = this.stats.maxPoise;
    for (const key of ALL_SKILL_KEYS) {
      this.cooldowns[key] = 0;
    }
    this.resources.clear();

    this.state = 'IDLE';
    this.stateTimer = 0;
    this.blockElapsed = 0;
    this.invulnTimer = 0;
    this.shadowMarkTimer = 0;
    this.aegisCounterTimer = 0;
    this.aegisCounterCallback = null;
    this.basicComboIndex = 0;
    this.comboResetTimer = 0;
    this.skillRunner.cancel();
    this.trailR?.clear();
    this.trailL?.clear();
    this.activeForm.passive?.onReset?.(this);
    this.syncRigTransform();
  }

  public dispose(scene: THREE.Scene): void {
    if (this.rig) scene.remove(this.rig.root);
    if (this.trailR) scene.remove(this.trailR.mesh);
    if (this.trailL) scene.remove(this.trailL.mesh);
  }

  public faceDirection(dirXZ: THREE.Vector3, smoothFactor = 1.0): void {
    if (dirXZ.x * dirXZ.x + dirXZ.z * dirXZ.z < 1e-5) return;
    const targetYaw = Math.atan2(-dirXZ.x, -dirXZ.z);
    if (smoothFactor >= 1.0) {
      this.facingYaw = targetYaw;
    } else {
      let diff = targetYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingYaw += diff * smoothFactor;
    }
  }

  public applyExternalSlow(factor: number, duration: number): void {
    this.slowFactor = Math.min(this.slowFactor, factor);
    this.slowTimer = Math.max(this.slowTimer, duration);
  }

  public clearSlow(): void {
    this.slowFactor = 1.0;
    this.slowTimer = 0;
  }

  public activateAegisCounter(durationSec: number, onCounter: (attacker: Fighter) => void): void {
    this.aegisCounterTimer = durationSec;
    this.aegisCounterCallback = onCounter;
  }

  public canAct(): boolean {
    return this.state === 'IDLE' || this.state === 'MOVE' || this.state === 'JUMP';
  }

  public canCancelIntoAction(): boolean {
    if (this.canAct()) return true;
    if (this.state === 'SKILL_CAST' && this.skillRunner.isInRecovery) return true;
    return false;
  }

  public setMoveIntent(moveDirXZ: THREE.Vector3, dt: number): void {
    if (!this.isAlive) return;
    const canSteer = this.state === 'IDLE' || this.state === 'MOVE' || this.state === 'JUMP' || this.state === 'BLOCK';
    if (!canSteer) return;

    const len = Math.hypot(moveDirXZ.x, moveDirXZ.z);
    const speedMult = (this.state === 'BLOCK' ? 0.35 : 1.0) * this.slowFactor;
    const maxSpeed = this.stats.moveSpeed * speedMult;

    if (len > 0.05) {
      const nx = moveDirXZ.x / len;
      const nz = moveDirXZ.z / len;
      const accel = this.body.onGround ? 18 : 7;
      this.body.velocity.x = THREE.MathUtils.lerp(this.body.velocity.x, nx * maxSpeed, 1 - Math.exp(-accel * dt));
      this.body.velocity.z = THREE.MathUtils.lerp(this.body.velocity.z, nz * maxSpeed, 1 - Math.exp(-accel * dt));
      if (this.state === 'IDLE' && this.body.onGround) {
        this.state = 'MOVE';
      }
    } else {
      const friction = this.body.onGround ? 16 : 2.5;
      this.body.velocity.x = THREE.MathUtils.lerp(this.body.velocity.x, 0, 1 - Math.exp(-friction * dt));
      this.body.velocity.z = THREE.MathUtils.lerp(this.body.velocity.z, 0, 1 - Math.exp(-friction * dt));
      if (this.state === 'MOVE' && Math.hypot(this.body.velocity.x, this.body.velocity.z) < 0.35) {
        this.state = 'IDLE';
      }
    }
  }

  public tryJump(): boolean {
    if (!this.body.onGround) return false;
    if (this.state !== 'IDLE' && this.state !== 'MOVE') return false;
    this.body.velocity.y = 10.6;
    this.body.onGround = false;
    this.state = 'JUMP';
    return true;
  }

  public tryDash(dirXZ: THREE.Vector3, world: CombatWorldAPI): boolean {
    if (!this.isAlive) return false;
    if (this.state === 'HITSTUN' || this.state === 'STAGGERED' || this.state === 'DASH') return false;
    if (this.state === 'SKILL_CAST' && !this.skillRunner.isInRecovery && !this.skillRunner.isInWindup) {
      return false;
    }
    if (this.stamina < DASH_STAMINA_COST) return false;

    this.stamina -= DASH_STAMINA_COST;
    this.staminaRegenDelay = 0.72;
    this.skillRunner.cancel();

    this.dashDir.copy(dirXZ.lengthSq() > 0.01 ? dirXZ : this.forwardVector).setY(0).normalize();
    this.faceDirection(this.dashDir, 1.0);
    this.state = 'DASH';
    this.stateTimer = DASH_DURATION;
    this.invulnTimer = Math.max(this.invulnTimer, DASH_IFRAMES);

    world.audio?.playDash();
    world.vfx?.spawnAfterimage(this.body.position, this.facingYaw, this.activeForm.accentHex, 0.28);
    return true;
  }

  public setBlocking(holding: boolean): void {
    if (!this.isAlive) return;
    if (holding) {
      if (this.canAct() && this.stamina >= 8) {
        this.state = 'BLOCK';
        this.blockElapsed = 0;
      }
    } else if (this.state === 'BLOCK') {
      this.state = 'IDLE';
    }
  }

  public tryBasicAttack(aimDir: THREE.Vector3, aimPoint: THREE.Vector3, world: CombatWorldAPI): boolean {
    if (!this.isAlive || !this.canCancelIntoAction()) return false;

    const override = this.activeForm.passive?.getBasicAttackOverride?.(this, aimDir, aimPoint);
    if (override) {
      return this.executeSkill(override, aimDir, aimPoint, world);
    }

    const combo = this.activeForm.basicCombo;
    if (combo.length === 0) return false;
    const skill = combo[this.basicComboIndex % combo.length];
    this.basicComboIndex = (this.basicComboIndex + 1) % combo.length;
    this.comboResetTimer = skill.totalDuration + 0.55;

    return this.executeSkill(skill, aimDir, aimPoint, world);
  }

  public tryCastSkill(
    slot: SkillKeyCode,
    aimDir: THREE.Vector3,
    aimPoint: THREE.Vector3,
    world: CombatWorldAPI,
  ): boolean {
    if (!this.isAlive || !this.canCancelIntoAction()) return false;
    const entry = this.getSkillSlot(slot);
    if (!entry) return false;
    if (this.cooldowns[slot] > 0) return false;

    if (entry.canCast) {
      if (!entry.canCast(this, world)) return false;
    } else if (entry.requiresFullUltGauge ?? entry.isUltimate) {
      if (this.ultGauge < 100) return false;
      this.ultGauge = 0;
    }

    const skill = entry.skill;
    this.cooldowns[slot] = this.fastCooldowns ? Math.min(1.0, skill.cooldown * 0.2) : skill.cooldown;
    return this.executeSkill(skill, aimDir, aimPoint, world);
  }

  private executeSkill(
    skill: SkillDefinition,
    aimDir: THREE.Vector3,
    aimPoint: THREE.Vector3,
    world: CombatWorldAPI,
  ): boolean {
    const flatAim = new THREE.Vector3(aimDir.x, 0, aimDir.z);
    if (flatAim.lengthSq() > 0.01) {
      this.faceDirection(flatAim.normalize(), 1.0);
    }

    const ctx: SkillExecutionContext = {
      caster: this,
      world,
      aimDirection: aimDir.clone().normalize(),
      aimPoint: aimPoint.clone(),
    };

    this.state = 'SKILL_CAST';
    this.skillRunner.start(skill, ctx);
    if (skill.invulnerable) {
      this.invulnTimer = Math.max(this.invulnTimer, skill.activeEnd);
    }
    return true;
  }

  public receiveHit(rawPayload: DamagePayload, attacker: Fighter, world: CombatWorldAPI): HitReport {
    if (!this.isAlive) {
      return { outcome: 'EVADED', finalDamage: 0, staggerTriggered: false, markDetonated: false };
    }

    // 0. Passive pre-hit modification hooks
    let payload = attacker.activeForm.passive?.onModifyOutgoingHit
      ? attacker.activeForm.passive.onModifyOutgoingHit(attacker, this, rawPayload, world)
      : rawPayload;
    if (this.activeForm.passive?.onModifyIncomingHit) {
      payload = this.activeForm.passive.onModifyIncomingHit(this, attacker, payload, world);
    }

    const bypassImmunity = Boolean(payload.ignoreInvulnerable);
    const bypassCounter = bypassImmunity || Boolean(payload.ignoreCounter);
    const bypassBlock = bypassImmunity || Boolean(payload.unblockable || payload.ignoreBlock);
    const bypassParry = bypassImmunity || Boolean(payload.unblockable || payload.ignoreParry);

    // 1. I-frames (Dash / Ultimate invulnerability)
    if (this.invulnTimer > 0 && !bypassImmunity) {
      world.spawnFloatingText(this.centerWorldPos, 'EVADE', '#38bdf8');
      const report: HitReport = { outcome: 'EVADED', finalDamage: 0, staggerTriggered: false, markDetonated: false };
      attacker.activeForm.passive?.onAfterDealHit?.(attacker, this, report, world);
      this.activeForm.passive?.onAfterReceiveHit?.(this, attacker, report, world);
      return report;
    }

    // 2. Vanguard Aegis Counter active window
    if (this.aegisCounterTimer > 0 && this.aegisCounterCallback && !bypassCounter) {
      const cb = this.aegisCounterCallback;
      this.aegisCounterTimer = 0;
      this.aegisCounterCallback = null;
      this.ultGauge = Math.min(100, this.ultGauge + 18);
      world.audio?.playParry();
      world.triggerHitstop(0.08);
      world.addCameraShake(0.32, 0.25);
      world.spawnFloatingText(this.centerWorldPos, 'AEGIS COUNTER!', '#fbbf24');
      cb(attacker);
      const report: HitReport = { outcome: 'COUNTERED', finalDamage: 0, staggerTriggered: false, markDetonated: false };
      attacker.activeForm.passive?.onAfterDealHit?.(attacker, this, report, world);
      this.activeForm.passive?.onAfterReceiveHit?.(this, attacker, report, world);
      return report;
    }

    // 3. Block & Perfect Parry
    if (this.state === 'BLOCK' && (!bypassBlock || !bypassParry)) {
      const toAttacker = new THREE.Vector3(
        attacker.body.position.x - this.body.position.x,
        0,
        attacker.body.position.z - this.body.position.z,
      ).normalize();
      const facingDot = this.forwardVector.dot(toAttacker);

      if (facingDot > -0.15) {
        if (this.blockElapsed <= PERFECT_PARRY_WINDOW && !bypassParry) {
          this.state = 'PARRY_FLASH';
          this.stateTimer = 0.2;
          this.hp = Math.min(this.stats.maxHp, this.hp + 65);
          this.stamina = Math.min(this.stats.maxStamina, this.stamina + 30);
          this.ultGauge = Math.min(100, this.ultGauge + 24);

          world.audio?.playParry();
          world.triggerHitstop(0.095);
          world.addCameraShake(0.34, 0.26);
          world.vfx?.spawnBurst(this.centerWorldPos, 0xfbbf24, 24, 10, 1.1);
          world.vfx?.spawnShockwave(this.body.position, 0xfbbf24, 3.2, 0.3);
          world.spawnFloatingText(this.centerWorldPos, 'PERFECT PARRY!', '#fbbf24');

          attacker.applyParryPunish(52, this, world);
          const report: HitReport = { outcome: 'PARRIED', finalDamage: 0, staggerTriggered: false, markDetonated: false };
          attacker.activeForm.passive?.onAfterDealHit?.(attacker, this, report, world);
          this.activeForm.passive?.onAfterReceiveHit?.(this, attacker, report, world);
          return report;
        }

        if (!bypassBlock) {
          const stamCost = 14 + payload.poiseDamage * 0.45;
          this.stamina = Math.max(0, this.stamina - stamCost);
          this.staminaRegenDelay = 0.9;
          const chipDmg = Math.round(payload.damage * attacker.damageScale * 0.22);
          this.hp = Math.max(0, this.hp - chipDmg);
          this.body.velocity.addScaledVector(payload.knockback, 0.35);

          world.audio?.playBlock();
          world.vfx?.spawnBurst(this.centerWorldPos, 0x38bdf8, 10, 6, 0.8);
          world.spawnFloatingText(this.centerWorldPos, `BLOCK -${chipDmg}`, '#93c5fd');

          let guardBroken = false;
          if (this.stamina <= 0) {
            this.triggerStagger(world);
            guardBroken = true;
          }
          if (this.hp <= 0) {
            this.die(world);
          }
          const report: HitReport = { outcome: 'BLOCKED', finalDamage: chipDmg, staggerTriggered: guardBroken, markDetonated: false };
          attacker.activeForm.passive?.onAfterDealHit?.(attacker, this, report, world);
          this.activeForm.passive?.onAfterReceiveHit?.(this, attacker, report, world);
          return report;
        }
      }
    }

    // 4. Clean Hit Resolution (Crit + True Damage + Shadow Mark)
    const isTrueDamage = payload.damageType === 'true';
    const isCrit = Boolean(payload.isCrit);
    const critMult = isCrit ? (payload.critMultiplier ?? 1.5) : 1.0;

    let totalDamage = Math.round(payload.damage * critMult * attacker.damageScale);
    let markDetonated = false;

    if (payload.consumeShadowMarkBonus && this.shadowMarkTimer > 0) {
      totalDamage += payload.consumeShadowMarkBonus;
      this.shadowMarkTimer = 0;
      markDetonated = true;
      world.vfx?.spawnBurst(this.centerWorldPos, 0xfb7185, 22, 9.5, 1.2);
      world.spawnFloatingText(this.centerWorldPos.clone().add(new THREE.Vector3(0, 0.45, 0)), 'MARK DETONATED!', '#fb7185');
    }

    if (payload.applyShadowMark) {
      this.shadowMarkTimer = 6.0;
    }

    // Staggered targets take 30% bonus damage (unless already pure true damage scaling)
    if (this.state === 'STAGGERED' && !isTrueDamage) {
      totalDamage = Math.round(totalDamage * 1.3);
    }

    this.hp = Math.max(0, this.hp - totalDamage);
    attacker.ultGauge = Math.min(100, attacker.ultGauge + payload.ultGainOnHit);
    this.ultGauge = Math.min(100, this.ultGauge + payload.ultGainOnHit * 0.35);

    this.rig?.triggerHitFlash();
    world.audio?.playHit(Boolean(payload.heavy || markDetonated || isTrueDamage || isCrit));
    world.vfx?.spawnBurst(
      this.centerWorldPos,
      payload.colorHex ?? attacker.activeForm.accentHex,
      payload.heavy || isTrueDamage ? 22 : 11,
      payload.heavy || isTrueDamage ? 9.5 : 5.5,
      payload.heavy || isTrueDamage ? 1.2 : 0.8,
    );
    world.triggerHitstop(payload.hitstop ?? (payload.heavy || isTrueDamage ? 0.068 : 0.032));
    world.addCameraShake(payload.heavy || isTrueDamage ? 0.28 : 0.11, payload.heavy || isTrueDamage ? 0.22 : 0.11);

    const dmgLabel = payload.customTag
      ? `${payload.customTag} ${totalDamage}`
      : isTrueDamage
        ? `TRUE ${totalDamage}!`
        : isCrit
          ? `CRIT ${totalDamage}!`
          : `${totalDamage}`;
    const dmgColor = isTrueDamage
      ? '#fef08a'
      : isCrit || payload.heavy || markDetonated
        ? '#fbbf24'
        : '#f8fafc';
    world.spawnFloatingText(this.centerWorldPos, dmgLabel, dmgColor);

    if (this.hp <= 0) {
      this.die(world);
      const report: HitReport = {
        outcome: 'HIT',
        finalDamage: totalDamage,
        staggerTriggered: false,
        markDetonated,
        wasCrit: isCrit,
        wasTrueDamage: isTrueDamage,
      };
      attacker.activeForm.passive?.onAfterDealHit?.(attacker, this, report, world);
      this.activeForm.passive?.onAfterReceiveHit?.(this, attacker, report, world);
      return report;
    }

    // Poise, Hard Stun & Hitstun check
    this.poise = Math.max(0, this.poise - payload.poiseDamage);
    const hasSuperArmor = this.state === 'SKILL_CAST' && Boolean(this.skillRunner.currentSkill?.poiseArmor);
    let staggerTriggered = false;

    if (this.poise <= 0 && this.state !== 'STAGGERED') {
      this.triggerStagger(world);
      staggerTriggered = true;
    } else if (payload.stunDuration && payload.stunDuration > 0) {
      this.skillRunner.cancel();
      this.state = 'STAGGERED';
      this.stateTimer = Math.max(this.stateTimer, payload.stunDuration);
      staggerTriggered = true;
      world.audio?.playStagger();
      world.vfx?.spawnShockwave(this.body.position, payload.colorHex ?? 0x38bdf8, 2.8, 0.35);
      world.spawnFloatingText(this.centerWorldPos.clone().add(new THREE.Vector3(0, 0.45, 0)), 'STUNNED!', '#38bdf8');
    } else if (!hasSuperArmor && this.state !== 'STAGGERED' && payload.hitstun > 0) {
      this.skillRunner.cancel();
      this.state = 'HITSTUN';
      this.stateTimer = payload.hitstun;
    }

    const kbScale = hasSuperArmor && !isTrueDamage ? 0.25 : 1.0;
    this.body.velocity.addScaledVector(payload.knockback, kbScale);
    if (payload.knockback.y > 0.5) {
      this.body.onGround = false;
    }

    const report: HitReport = {
      outcome: 'HIT',
      finalDamage: totalDamage,
      staggerTriggered,
      markDetonated,
      wasCrit: isCrit,
      wasTrueDamage: isTrueDamage,
    };
    attacker.activeForm.passive?.onAfterDealHit?.(attacker, this, report, world);
    this.activeForm.passive?.onAfterReceiveHit?.(this, attacker, report, world);
    return report;
  }

  public applyParryPunish(poiseDmg: number, parrier: Fighter, world: CombatWorldAPI): void {
    this.skillRunner.cancel();
    this.poise = Math.max(0, this.poise - poiseDmg);
    const away = new THREE.Vector3().subVectors(this.body.position, parrier.body.position).setY(0).normalize();
    this.body.velocity.addScaledVector(away, 7.5);
    if (this.poise <= 0) {
      this.triggerStagger(world);
    } else {
      this.state = 'HITSTUN';
      this.stateTimer = 0.55;
    }
  }

  private triggerStagger(world: CombatWorldAPI): void {
    this.skillRunner.cancel();
    this.state = 'STAGGERED';
    this.stateTimer = STAGGER_DURATION;
    this.poise = 0;
    world.audio?.playStagger();
    world.vfx?.spawnShockwave(this.body.position, 0xf59e0b, 3.0, 0.4);
    world.spawnFloatingText(this.centerWorldPos, 'STAGGERED!', '#f59e0b');
  }

  private die(world: CombatWorldAPI): void {
    this.hp = 0;
    this.skillRunner.cancel();
    this.state = 'DEAD';
    world.vfx?.spawnBurst(this.centerWorldPos, this.activeForm.accentHex, 32, 9, 1.3);
  }

  public fixedUpdate(dt: number, world: CombatWorldAPI): void {
    const cdRate = this.fastCooldowns ? 3.5 : 1.0;
    for (const slot of ALL_SKILL_KEYS) {
      if (this.cooldowns[slot] > 0) {
        this.cooldowns[slot] = Math.max(0, this.cooldowns[slot] - dt * cdRate);
      }
    }

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.shadowMarkTimer > 0) this.shadowMarkTimer = Math.max(0, this.shadowMarkTimer - dt);
    if (this.aegisCounterTimer > 0) {
      this.aegisCounterTimer = Math.max(0, this.aegisCounterTimer - dt);
      if (this.aegisCounterTimer <= 0) this.aegisCounterCallback = null;
    }
    if (this.slowTimer > 0) {
      this.slowTimer -= dt;
      if (this.slowTimer <= 0) this.slowFactor = 1.0;
    }
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.basicComboIndex = 0;
    }

    if (this.staminaRegenDelay > 0) {
      this.staminaRegenDelay -= dt;
    } else if (this.state !== 'BLOCK' && this.state !== 'DASH' && this.isAlive) {
      this.stamina = Math.min(this.stats.maxStamina, this.stamina + this.stats.staminaRegen * dt);
    }

    if (this.state !== 'STAGGERED' && this.state !== 'HITSTUN' && this.isAlive) {
      this.poise = Math.min(this.stats.maxPoise, this.poise + this.stats.poiseRegen * dt);
    }

    // Tick custom character PassiveModule
    if (this.isAlive) {
      this.activeForm.passive?.onUpdate?.(this, dt, world);
    }

    switch (this.state) {
      case 'DASH': {
        this.body.velocity.x = this.dashDir.x * this.stats.dashSpeed;
        this.body.velocity.z = this.dashDir.z * this.stats.dashSpeed;
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.state = this.body.onGround ? 'IDLE' : 'JUMP';
          this.body.velocity.x *= 0.45;
          this.body.velocity.z *= 0.45;
        }
        break;
      }

      case 'BLOCK': {
        this.blockElapsed += dt;
        break;
      }

      case 'PARRY_FLASH':
      case 'HITSTUN': {
        this.body.velocity.x *= Math.exp(-8 * dt);
        this.body.velocity.z *= Math.exp(-8 * dt);
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.state = 'IDLE';
        }
        break;
      }

      case 'STAGGERED': {
        this.body.velocity.x *= Math.exp(-10 * dt);
        this.body.velocity.z *= Math.exp(-10 * dt);
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.poise = this.stats.maxPoise;
          this.state = 'IDLE';
        }
        break;
      }

      case 'SKILL_CAST': {
        const res = this.skillRunner.update(dt);
        if (res.rootMotion) {
          this.body.position.add(res.rootMotion);
        }
        this.body.velocity.x *= Math.exp(-10 * dt);
        this.body.velocity.z *= Math.exp(-10 * dt);
        if (res.finished) {
          this.state = this.body.onGround ? 'IDLE' : 'JUMP';
        }
        break;
      }

      case 'JUMP': {
        if (this.body.onGround) {
          this.state = Math.hypot(this.body.velocity.x, this.body.velocity.z) > 0.4 ? 'MOVE' : 'IDLE';
        }
        break;
      }

      case 'DEAD': {
        this.body.velocity.x *= Math.exp(-8 * dt);
        this.body.velocity.z *= Math.exp(-8 * dt);
        break;
      }
    }

    resolveCharacterMovement(this.body, dt, world.pillars, world.arenaRadius);
  }

  public updateVisuals(dt: number): void {
    if (!this.rig || !this.animator) return;

    this.syncRigTransform();
    const horizSpeed = Math.hypot(this.body.velocity.x, this.body.velocity.z);
    const animState: BaseAnimState = this.state === 'SKILL_CAST' ? 'IDLE' : this.state;
    const skillTrack = this.state === 'SKILL_CAST' ? this.skillRunner.currentSkill?.poseTrack ?? null : null;

    this.animator.update(dt, animState, horizSpeed, skillTrack, this.skillRunner.elapsed);
    this.rig.updateVisualEffects(dt, horizSpeed);

    if (this.rig.aegisShieldMesh) {
      this.rig.aegisShieldMesh.visible = this.state === 'BLOCK' || this.aegisCounterTimer > 0;
    }
    this.rig.markIndicatorRing.visible = this.shadowMarkTimer > 0;

    const armorActive =
      this.aegisCounterTimer > 0 ||
      (this.state === 'SKILL_CAST' && Boolean(this.skillRunner.currentSkill?.poiseArmor));
    this.rig.setSuperArmorGlow(armorActive, this.aegisCounterTimer > 0 ? 0xfbbf24 : undefined);

    const trailMode =
      this.state === 'SKILL_CAST' && this.skillRunner.isInActiveFrames
        ? (this.skillRunner.currentSkill?.enableTrail ?? 'R')
        : 'NONE';

    this.rig.root.updateMatrixWorld(true);
    if (this.trailR) {
      this.trailR.active = trailMode === 'R' || trailMode === 'BOTH';
      const segR = this.rig.getWeaponWorldSegment('R');
      this.trailR.update(dt, segR.base, segR.tip);
    }
    if (this.trailL) {
      this.trailL.active = trailMode === 'L' || trailMode === 'BOTH';
      const segL = this.rig.getWeaponWorldSegment('L');
      this.trailL.update(dt, segL.base, segL.tip);
    }
  }

  private syncRigTransform(): void {
    if (!this.rig) return;
    this.rig.root.position.copy(this.body.position);
    this.rig.root.rotation.y = this.facingYaw;
  }
}
