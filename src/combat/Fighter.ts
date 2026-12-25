import * as THREE from 'three';
import { ProceduralRig } from '@/character/ProceduralRig';
import { PoseAnimator, type BaseAnimState } from '@/character/PoseAnimator';
import { WeaponTrail } from '@/vfx/WeaponTrail';
import type { CapsuleBody } from '@/physics/CollisionTypes';
import { resolveCharacterMovement } from '@/physics/SpatialSolver';
import { SkillRunner } from './SkillRunner';
import type {
  ActiveSkillSlot,
  CharacterBlueprint,
  CombatWorldAPI,
  DamagePayload,
  HitReport,
  SkillExecutionContext,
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

export const PERFECT_PARRY_WINDOW = 0.22;
export const DASH_STAMINA_COST = 24;
export const DASH_DURATION = 0.28;
export const DASH_IFRAMES = 0.24;
export const STAGGER_DURATION = 1.85;

export class Fighter {
  public readonly id: string;
  public readonly blueprint: CharacterBlueprint;
  public readonly body: CapsuleBody;
  public readonly skillRunner = new SkillRunner();

  public readonly rig: ProceduralRig | null;
  public readonly animator: PoseAnimator | null;
  private readonly trailR: WeaponTrail | null;
  private readonly trailL: WeaponTrail | null;

  public state: FighterState = 'IDLE';
  public facingYaw = 0; // 0 faces -Z

  // Resources
  public hp: number;
  public stamina: number;
  public poise: number;
  public ultGauge = 0; // 0..100

  public readonly cooldowns: Record<ActiveSkillSlot, number> = {
    Q: 0,
    E: 0,
    F: 0,
    R: 0,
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

  constructor(id: string, blueprint: CharacterBlueprint, scene: THREE.Scene | null = null) {
    this.id = id;
    this.blueprint = blueprint;

    this.body = {
      position: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      radius: blueprint.stats.radius,
      height: blueprint.stats.height,
      onGround: true,
    };

    this.hp = blueprint.stats.maxHp;
    this.stamina = blueprint.stats.maxStamina;
    this.poise = blueprint.stats.maxPoise;

    if (scene) {
      this.rig = new ProceduralRig(blueprint.visual);
      this.animator = new PoseAnimator(this.rig, blueprint.id);
      this.trailR = new WeaponTrail(blueprint.visual.accentColor);
      this.trailL = blueprint.id === 'phantom' ? new WeaponTrail(blueprint.visual.accentColor) : null;
      scene.add(this.rig.root);
      scene.add(this.trailR.mesh);
      if (this.trailL) scene.add(this.trailL.mesh);
    } else {
      this.rig = null;
      this.animator = null;
      this.trailR = null;
      this.trailL = null;
    }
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

  public resetForRound(spawnPos: THREE.Vector3, facingYaw: number): void {
    this.body.position.copy(spawnPos);
    this.body.velocity.set(0, 0, 0);
    this.body.onGround = true;
    this.facingYaw = facingYaw;

    this.hp = this.blueprint.stats.maxHp;
    this.stamina = this.blueprint.stats.maxStamina;
    this.poise = this.blueprint.stats.maxPoise;
    this.cooldowns.Q = 0;
    this.cooldowns.E = 0;
    this.cooldowns.F = 0;
    this.cooldowns.R = 0;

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
    const maxSpeed = this.blueprint.stats.moveSpeed * speedMult;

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
    world.vfx?.spawnAfterimage(this.body.position, this.facingYaw, this.blueprint.visual.accentColor, 0.28);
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
    const combo = this.blueprint.basicCombo;
    const skill = combo[this.basicComboIndex % combo.length];
    this.basicComboIndex = (this.basicComboIndex + 1) % combo.length;
    this.comboResetTimer = skill.totalDuration + 0.55;

    return this.executeSkill(skill, aimDir, aimPoint, world);
  }

  public tryCastSkill(
    slot: ActiveSkillSlot,
    aimDir: THREE.Vector3,
    aimPoint: THREE.Vector3,
    world: CombatWorldAPI,
  ): boolean {
    if (!this.isAlive || !this.canCancelIntoAction()) return false;
    if (this.cooldowns[slot] > 0) return false;
    if (slot === 'R' && this.ultGauge < 100) return false;

    const skill = this.blueprint.skills[slot];
    if (slot === 'R') {
      this.ultGauge = 0;
    }
    this.cooldowns[slot] = this.fastCooldowns ? Math.min(1.0, skill.cooldown * 0.2) : skill.cooldown;
    return this.executeSkill(skill, aimDir, aimPoint, world);
  }

  private executeSkill(
    skill: CharacterBlueprint['basicCombo'][number],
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

  public receiveHit(payload: DamagePayload, attacker: Fighter, world: CombatWorldAPI): HitReport {
    if (!this.isAlive) {
      return { outcome: 'EVADED', finalDamage: 0, staggerTriggered: false, markDetonated: false };
    }

    // 1. I-frames (Dash / Ultimate invulnerability)
    if (this.invulnTimer > 0) {
      world.spawnFloatingText(this.centerWorldPos, 'EVADE', '#38bdf8');
      return { outcome: 'EVADED', finalDamage: 0, staggerTriggered: false, markDetonated: false };
    }

    // 2. Vanguard Aegis Counter active window
    if (this.aegisCounterTimer > 0 && this.aegisCounterCallback) {
      const cb = this.aegisCounterCallback;
      this.aegisCounterTimer = 0;
      this.aegisCounterCallback = null;
      this.ultGauge = Math.min(100, this.ultGauge + 18);
      world.audio?.playParry();
      world.triggerHitstop(0.08);
      world.addCameraShake(0.32, 0.25);
      world.spawnFloatingText(this.centerWorldPos, 'AEGIS COUNTER!', '#fbbf24');
      cb(attacker);
      return { outcome: 'COUNTERED', finalDamage: 0, staggerTriggered: false, markDetonated: false };
    }

    // 3. Block & Perfect Parry (requires facing roughly toward attacker)
    if (this.state === 'BLOCK' && !payload.unblockable) {
      const toAttacker = new THREE.Vector3(
        attacker.body.position.x - this.body.position.x,
        0,
        attacker.body.position.z - this.body.position.z,
      ).normalize();
      const facingDot = this.forwardVector.dot(toAttacker);

      if (facingDot > -0.15) {
        if (this.blockElapsed <= PERFECT_PARRY_WINDOW) {
          // PERFECT PARRY!
          this.state = 'PARRY_FLASH';
          this.stateTimer = 0.2;
          this.stamina = Math.min(this.blueprint.stats.maxStamina, this.stamina + 25);
          this.ultGauge = Math.min(100, this.ultGauge + 22);

          world.audio?.playParry();
          world.triggerHitstop(0.095);
          world.addCameraShake(0.34, 0.26);
          world.vfx?.spawnBurst(this.centerWorldPos, 0xfbbf24, 24, 10, 1.1);
          world.vfx?.spawnShockwave(this.body.position, 0xfbbf24, 3.2, 0.3);
          world.spawnFloatingText(this.centerWorldPos, 'PERFECT PARRY!', '#fbbf24');

          // Heavy Poise punishment on attacker
          attacker.applyParryPunish(52, this, world);
          return { outcome: 'PARRIED', finalDamage: 0, staggerTriggered: false, markDetonated: false };
        }

        // Standard Block
        const stamCost = 14 + payload.poiseDamage * 0.45;
        this.stamina = Math.max(0, this.stamina - stamCost);
        this.staminaRegenDelay = 0.9;
        const chipDmg = Math.round(payload.damage * 0.22);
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
        return { outcome: 'BLOCKED', finalDamage: chipDmg, staggerTriggered: guardBroken, markDetonated: false };
      }
    }

    // 4. Clean Hit Resolution
    let totalDamage = payload.damage;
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

    // Staggered targets take 30% bonus damage!
    if (this.state === 'STAGGERED') {
      totalDamage = Math.round(totalDamage * 1.3);
    }

    this.hp = Math.max(0, this.hp - totalDamage);
    attacker.ultGauge = Math.min(100, attacker.ultGauge + payload.ultGainOnHit);
    this.ultGauge = Math.min(100, this.ultGauge + payload.ultGainOnHit * 0.35);

    this.rig?.triggerHitFlash();
    world.audio?.playHit(Boolean(payload.heavy || markDetonated));
    world.vfx?.spawnBurst(
      this.centerWorldPos,
      payload.colorHex ?? attacker.blueprint.visual.accentColor,
      payload.heavy ? 18 : 11,
      payload.heavy ? 8.5 : 5.5,
      payload.heavy ? 1.1 : 0.8,
    );
    world.triggerHitstop(payload.hitstop ?? (payload.heavy ? 0.065 : 0.032));
    world.addCameraShake(payload.heavy ? 0.24 : 0.11, payload.heavy ? 0.2 : 0.11);
    world.spawnFloatingText(
      this.centerWorldPos,
      `${totalDamage}`,
      payload.heavy || markDetonated ? '#fbbf24' : '#f8fafc',
    );

    if (this.hp <= 0) {
      this.die(world);
      return { outcome: 'HIT', finalDamage: totalDamage, staggerTriggered: false, markDetonated };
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
      world.vfx?.spawnShockwave(this.body.position, 0x38bdf8, 2.8, 0.35);
      world.spawnFloatingText(this.centerWorldPos.clone().add(new THREE.Vector3(0, 0.45, 0)), 'STUNNED!', '#38bdf8');
    } else if (!hasSuperArmor && this.state !== 'STAGGERED' && payload.hitstun > 0) {
      this.skillRunner.cancel();
      this.state = 'HITSTUN';
      this.stateTimer = payload.hitstun;
    }

    const kbScale = hasSuperArmor ? 0.25 : 1.0;
    this.body.velocity.addScaledVector(payload.knockback, kbScale);
    if (payload.knockback.y > 0.5) {
      this.body.onGround = false;
    }

    return { outcome: 'HIT', finalDamage: totalDamage, staggerTriggered, markDetonated };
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
    world.vfx?.spawnBurst(this.centerWorldPos, this.blueprint.visual.accentColor, 32, 9, 1.3);
  }

  public fixedUpdate(dt: number, world: CombatWorldAPI): void {
    // Cooldowns & timers
    const cdRate = this.fastCooldowns ? 3.5 : 1.0;
    for (const slot of ['Q', 'E', 'F', 'R'] as const) {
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

    // Stamina & Poise regen
    if (this.staminaRegenDelay > 0) {
      this.staminaRegenDelay -= dt;
    } else if (this.state !== 'BLOCK' && this.state !== 'DASH' && this.isAlive) {
      this.stamina = Math.min(this.blueprint.stats.maxStamina, this.stamina + this.blueprint.stats.staminaRegen * dt);
    }

    if (this.state !== 'STAGGERED' && this.state !== 'HITSTUN' && this.isAlive) {
      this.poise = Math.min(this.blueprint.stats.maxPoise, this.poise + this.blueprint.stats.poiseRegen * dt);
    }

    // State updates
    switch (this.state) {
      case 'DASH': {
        this.body.velocity.x = this.dashDir.x * this.blueprint.stats.dashSpeed;
        this.body.velocity.z = this.dashDir.z * this.blueprint.stats.dashSpeed;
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
          this.poise = this.blueprint.stats.maxPoise;
          this.state = 'IDLE';
        }
        break;
      }

      case 'SKILL_CAST': {
        const res = this.skillRunner.update(dt);
        if (res.rootMotion) {
          this.body.position.add(res.rootMotion);
        }
        // Damping residual slide during attacks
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

    // Toggle Vanguard Aegis shield & Phantom Shadow Mark ring
    if (this.rig.aegisShieldMesh) {
      this.rig.aegisShieldMesh.visible = this.state === 'BLOCK' || this.aegisCounterTimer > 0;
    }
    this.rig.markIndicatorRing.visible = this.shadowMarkTimer > 0;

    // Super Armor / Aegis glow
    const armorActive =
      this.aegisCounterTimer > 0 ||
      (this.state === 'SKILL_CAST' && Boolean(this.skillRunner.currentSkill?.poiseArmor));
    this.rig.setSuperArmorGlow(armorActive, this.aegisCounterTimer > 0 ? 0xfbbf24 : undefined);

    // Update Weapon Trails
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
