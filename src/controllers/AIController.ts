import * as THREE from 'three';
import type { Fighter } from '@/combat/Fighter';
import type { CombatWorldAPI } from '@/combat/CombatTypes';

export type AIMode = 'normal' | 'hard' | 'nightmare' | 'boss_warden' | 'dummy_idle' | 'dummy_block' | 'dummy_fight';

export class AIController {
  public mode: AIMode;
  public bossPhase: 1 | 2 = 1;
  private onBossPhase2?: () => void;

  private decisionTimer = 0;
  private strafeSign = 1;
  private strafeSwitchTimer = 1.6;
  private blockHoldTimer = 0;

  // Nightmare adaptive tracking
  private playerAttackSpamScore = 0;
  private lastTargetState = '';

  constructor(mode: AIMode = 'normal', onBossPhase2?: () => void) {
    this.mode = mode;
    this.onBossPhase2 = onBossPhase2;
  }

  public resetForRound(): void {
    this.bossPhase = 1;
    this.decisionTimer = 0.25;
    this.blockHoldTimer = 0;
    this.playerAttackSpamScore = 0;
    this.lastTargetState = '';
  }

  public setBossPhase2Callback(cb: () => void): void {
    this.onBossPhase2 = cb;
  }

  public update(
    dt: number,
    ai: Fighter,
    target: Fighter,
    world: CombatWorldAPI,
  ): void {
    if (!ai.isAlive || !target.isAlive) {
      ai.setMoveIntent(new THREE.Vector3(), dt);
      ai.setBlocking(false);
      return;
    }

    // Track player aggression / spam habits for Nightmare AI
    this.playerAttackSpamScore = Math.max(0, this.playerAttackSpamScore - dt * 0.45);
    if (target.state === 'SKILL_CAST' && this.lastTargetState !== 'SKILL_CAST') {
      this.playerAttackSpamScore = Math.min(4.0, this.playerAttackSpamScore + 1.0);
    }
    this.lastTargetState = target.state;

    if (this.mode === 'dummy_idle') {
      ai.setMoveIntent(new THREE.Vector3(), dt);
      ai.setBlocking(false);
      return;
    }

    const toTarget = new THREE.Vector3().subVectors(target.body.position, ai.body.position);
    const horizDist = Math.hypot(toTarget.x, toTarget.z);
    const dirXZ = horizDist > 1e-4 ? new THREE.Vector3(toTarget.x / horizDist, 0, toTarget.z / horizDist) : ai.forwardVector;

    if (this.mode === 'dummy_block') {
      ai.faceDirection(dirXZ, 1 - Math.exp(-12 * dt));
      ai.setMoveIntent(new THREE.Vector3(), dt);
      ai.setBlocking(true);
      return;
    }

    // Boss Warden 2-Phase Brain
    if (this.mode === 'boss_warden' || ai.blueprint.id === 'boss_warden') {
      this.updateBossWarden(dt, ai, target, world, horizDist, dirXZ);
      return;
    }

    // Character-owned custom AI brain (for novel characters with unique mechanics!)
    if (ai.activeForm.aiBrain) {
      const diff = this.mode === 'nightmare' ? 'nightmare' : this.mode === 'hard' ? 'hard' : 'normal';
      ai.activeForm.aiBrain(dt, ai, target, world, diff);
      return;
    }

    const isNightmare = this.mode === 'nightmare';
    const isHard = this.mode === 'hard' || isNightmare;
    const reactionCadence = isNightmare ? 0.14 : isHard ? 0.30 : 0.72;

    if (ai.canAct() || ai.state === 'BLOCK') {
      ai.faceDirection(dirXZ, 1 - Math.exp(-15 * dt));
    }

    if (this.blockHoldTimer > 0) {
      this.blockHoldTimer -= dt;
      ai.setBlocking(true);
      ai.setMoveIntent(new THREE.Vector3(), dt);
      if (this.blockHoldTimer <= 0) {
        ai.setBlocking(false);
      }
      return;
    } else {
      ai.setBlocking(false);
    }

    this.strafeSwitchTimer -= dt;
    if (this.strafeSwitchTimer <= 0) {
      this.strafeSign = -this.strafeSign;
      this.strafeSwitchTimer = isNightmare ? 0.8 + Math.random() * 1.1 : 1.2 + Math.random() * 1.8;
    }

    const arch = ai.blueprint.id;
    const minDist = arch === 'arcanist' ? 11.0 : arch === 'phantom' ? 2.4 : 2.6;
    const maxDist = arch === 'arcanist' ? 16.5 : arch === 'phantom' ? 4.8 : 4.2;

    const right = new THREE.Vector3(-dirXZ.z, 0, dirXZ.x);
    const moveIntent = new THREE.Vector3();

    if (horizDist > maxDist) {
      moveIntent.add(dirXZ).addScaledVector(right, this.strafeSign * 0.35);
    } else if (horizDist < minDist) {
      moveIntent.sub(dirXZ).addScaledVector(right, this.strafeSign * 0.65);
    } else {
      moveIntent.addScaledVector(right, this.strafeSign * 0.85);
    }

    for (const p of world.pillars) {
      const dx = ai.body.position.x - p.x;
      const dz = ai.body.position.z - p.z;
      const d = Math.hypot(dx, dz);
      const avoidR = p.radius + ai.body.radius + 1.3;
      if (d < avoidR && d > 1e-4) {
        moveIntent.x += (dx / d) * 1.6;
        moveIntent.z += (dz / d) * 1.6;
      }
    }

    if (moveIntent.lengthSq() > 0.01) moveIntent.normalize();
    ai.setMoveIntent(moveIntent, dt);

    this.decisionTimer -= dt;
    if (this.decisionTimer > 0) return;
    this.decisionTimer = reactionCadence * (0.75 + Math.random() * 0.5);

    const aimDir = new THREE.Vector3()
      .subVectors(target.centerWorldPos, ai.centerWorldPos)
      .normalize();

    // Humanize AI aim: if player just flanked behind AI, AI must turn first before firing; add slight aim spread
    const facingDot = ai.forwardVector.dot(dirXZ);
    if (facingDot < 0.35) {
      return;
    }
    const maxSpreadDeg = isNightmare ? 1.8 : isHard ? 4.2 : 8.0;
    const spreadRad = THREE.MathUtils.degToRad((Math.random() * 2 - 1) * maxSpreadDeg);
    aimDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), spreadRad).normalize();

    const aimPoint = target.body.position.clone();
    if (!isNightmare) {
      const offsetR = isHard ? 0.65 : 1.35;
      aimPoint.x += (Math.random() * 2 - 1) * offsetR;
      aimPoint.z += (Math.random() * 2 - 1) * offsetR;
    }

    // 1. Reactive Defense + Nightmare Spam-Punish Parry
    if (target.state === 'SKILL_CAST' && target.skillRunner.isInWindup && horizDist < 5.8) {
      const roll = Math.random();
      const spamPunish = isNightmare && this.playerAttackSpamScore >= 2.2;
      if (arch === 'vanguard' && ai.cooldowns.E <= 0 && (spamPunish || roll < (isHard ? 0.45 : 0.14))) {
        ai.tryCastSkill('E', aimDir, aimPoint, world);
        return;
      }
      // Nightmare AI times a tight 0.2s block right into windup to trigger Perfect Parry!
      if (spamPunish && roll < 0.62) {
        this.blockHoldTimer = 0.2;
        ai.setBlocking(true);
        return;
      }
      if (roll < (isHard ? 0.32 : 0.10) && ai.stamina >= 30) {
        const evadeDir = right.clone().multiplyScalar(this.strafeSign);
        ai.tryDash(evadeDir, world);
        return;
      }
      if (roll < (isHard ? 0.55 : 0.18)) {
        this.blockHoldTimer = isHard ? 0.24 : 0.4;
        ai.setBlocking(true);
        return;
      }
    }

    // 2. Ultimate usage
    if (ai.ultGauge >= 100 && horizDist < (arch === 'arcanist' ? 19 : arch === 'phantom' ? 12 : 7.5)) {
      if (ai.tryCastSkill('R', aimDir, aimPoint, world)) return;
    }

    // 3. Archetype Combo Priorities
    if (arch === 'vanguard') {
      if (horizDist > 5.5 && horizDist < 12 && ai.cooldowns.Q <= 0) {
        if (ai.tryCastSkill('Q', aimDir, aimPoint, world)) return;
      }
      if (horizDist > 6.5 && horizDist < 17 && ai.cooldowns.F <= 0) {
        if (ai.tryCastSkill('F', aimDir, aimPoint, world)) return;
      }
      if (horizDist <= 3.6) {
        ai.tryBasicAttack(aimDir, aimPoint, world);
      }
    } else if (arch === 'arcanist') {
      if (horizDist < 5.2 && ai.stamina >= 30 && Math.random() < (isNightmare ? 0.85 : 0.65)) {
        ai.tryDash(dirXZ.clone().negate(), world);
        return;
      }
      if (ai.cooldowns.E <= 0 && horizDist < 18) {
        if (ai.tryCastSkill('E', aimDir, aimPoint, world)) return;
      }
      if (ai.cooldowns.F <= 0 && horizDist > 5.5 && horizDist < 23) {
        if (ai.tryCastSkill('F', aimDir, aimPoint, world)) return;
      }
      if (ai.cooldowns.Q <= 0 && horizDist < 22) {
        if (ai.tryCastSkill('Q', aimDir, aimPoint, world)) return;
      }
      if (horizDist < 23) {
        ai.tryBasicAttack(aimDir, aimPoint, world);
      }
    } else {
      // Phantom: intentionally chains Q (Mark) -> E (Shadowstep) -> F (Whirlwind)
      if (target.shadowMarkTimer > 0 && ai.cooldowns.E <= 0 && horizDist < 19) {
        if (ai.tryCastSkill('E', aimDir, aimPoint, world)) return;
      }
      if (target.shadowMarkTimer <= 0 && ai.cooldowns.Q <= 0 && horizDist > 4.2 && horizDist < 18) {
        if (ai.tryCastSkill('Q', aimDir, aimPoint, world)) return;
      }
      if (horizDist <= 3.5 && ai.cooldowns.F <= 0) {
        if (ai.tryCastSkill('F', aimDir, aimPoint, world)) return;
      }
      if (horizDist <= 3.2) {
        ai.tryBasicAttack(aimDir, aimPoint, world);
      }
    }
  }

  private updateBossWarden(
    dt: number,
    boss: Fighter,
    target: Fighter,
    world: CombatWorldAPI,
    horizDist: number,
    dirXZ: THREE.Vector3,
  ): void {
    // Trigger Phase 2 Enrage at <= 50% HP!
    if (this.bossPhase === 1 && boss.hp <= boss.blueprint.stats.maxHp * 0.5) {
      this.bossPhase = 2;
      boss.ultGauge = 100;
      boss.cooldowns.R = 0;
      boss.rig?.setAccentColor(0xff2a55);
      world.setArenaThemeColor(0xff2a55);
      world.vfx?.spawnShockwave(boss.body.position, 0xff2a55, 11, 0.7);
      world.vfx?.spawnBurst(boss.centerWorldPos, 0xff2a55, 42, 13, 1.5);
      world.audio?.playExplosion();
      world.addCameraShake(0.55, 0.5);
      this.onBossPhase2?.();
    }

    if (boss.canAct()) {
      boss.faceDirection(dirXZ, 1 - Math.exp(-8 * dt));
    }

    // Relentless imposing march toward player
    const moveIntent = horizDist > 4.2 ? dirXZ.clone() : new THREE.Vector3();
    for (const p of world.pillars) {
      const dx = boss.body.position.x - p.x;
      const dz = boss.body.position.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < p.radius + boss.body.radius + 1.4 && d > 1e-4) {
        moveIntent.x += (dx / d) * 1.8;
        moveIntent.z += (dz / d) * 1.8;
      }
    }
    if (moveIntent.lengthSq() > 0.01) moveIntent.normalize();
    boss.setMoveIntent(moveIntent, dt);

    this.decisionTimer -= dt;
    if (this.decisionTimer > 0) return;
    // Clear punishable breathing windows between Boss attacks
    this.decisionTimer = this.bossPhase === 2 ? 0.82 : 1.12;

    const aimDir = new THREE.Vector3()
      .subVectors(target.centerWorldPos, boss.centerWorldPos)
      .normalize();
    const aimPoint = target.body.position.clone();

    // Phase 2 Signature: 360° Oblivion Sweep (forces player behind pillars!)
    if (this.bossPhase === 2 && boss.cooldowns.R <= 0) {
      boss.ultGauge = 100;
      if (boss.tryCastSkill('R', aimDir, aimPoint, world)) return;
    }

    // Jumpable Seismic Ring wave
    if (boss.cooldowns.Q <= 0 && horizDist > 3.5) {
      if (boss.tryCastSkill('Q', aimDir, aimPoint, world)) return;
    }

    // Cataclysm Leap gap closer
    if (boss.cooldowns.F <= 0 && horizDist > 6.5 && horizDist < 17) {
      if (boss.tryCastSkill('F', aimDir, aimPoint, world)) return;
    }

    // Ranged Obsidian Barrage
    if (boss.cooldowns.E <= 0 && horizDist > 7.5) {
      if (boss.tryCastSkill('E', aimDir, aimPoint, world)) return;
    }

    // Close-range Parryable Halberd Cleaves
    if (horizDist <= 5.4) {
      boss.tryBasicAttack(aimDir, aimPoint, world);
    }
  }
}
