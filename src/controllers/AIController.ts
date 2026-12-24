import * as THREE from 'three';
import type { Fighter } from '@/combat/Fighter';
import type { CombatWorldAPI } from '@/combat/CombatTypes';

export type AIMode = 'normal' | 'hard' | 'dummy_idle' | 'dummy_block' | 'dummy_fight';

export class AIController {
  public mode: AIMode;
  private decisionTimer = 0;
  private strafeSign = 1;
  private strafeSwitchTimer = 1.6;
  private blockHoldTimer = 0;

  constructor(mode: AIMode = 'normal') {
    this.mode = mode;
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

    const isHard = this.mode === 'hard';
    const reactionCadence = isHard ? 0.14 : 0.28;

    // Always face opponent smoothly when able
    if (ai.canAct() || ai.state === 'BLOCK') {
      ai.faceDirection(dirXZ, 1 - Math.exp(-14 * dt));
    }

    // Handle active block hold timer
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

    // Strafe direction switcher
    this.strafeSwitchTimer -= dt;
    if (this.strafeSwitchTimer <= 0) {
      this.strafeSign = -this.strafeSign;
      this.strafeSwitchTimer = 1.2 + Math.random() * 1.8;
    }

    // Archetype preferred combat distance
    const arch = ai.blueprint.id;
    const minDist = arch === 'arcanist' ? 10.5 : arch === 'phantom' ? 2.4 : 2.6;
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

    // Gentle pillar avoidance steering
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

    // Tactical Decision Tick
    this.decisionTimer -= dt;
    if (this.decisionTimer > 0) return;
    this.decisionTimer = reactionCadence * (0.75 + Math.random() * 0.5);

    const aimDir = new THREE.Vector3()
      .subVectors(target.centerWorldPos, ai.centerWorldPos)
      .normalize();
    const aimPoint = target.body.position.clone();

    // 1. Reactive Defense when player is winding up an attack nearby
    if (target.state === 'SKILL_CAST' && target.skillRunner.isInWindup && horizDist < 5.5) {
      const roll = Math.random();
      if (arch === 'vanguard' && ai.cooldowns.E <= 0 && roll < (isHard ? 0.55 : 0.3)) {
        ai.tryCastSkill('E', aimDir, aimPoint, world);
        return;
      }
      if (roll < (isHard ? 0.42 : 0.22) && ai.stamina >= 30) {
        const evadeDir = right.clone().multiplyScalar(this.strafeSign);
        ai.tryDash(evadeDir, world);
        return;
      }
      if (roll < (isHard ? 0.72 : 0.4)) {
        this.blockHoldTimer = isHard ? 0.28 : 0.45;
        ai.setBlocking(true);
        return;
      }
    }

    // 2. Ultimate usage when ready
    if (ai.ultGauge >= 100 && horizDist < (arch === 'arcanist' ? 19 : arch === 'phantom' ? 12 : 7.5)) {
      if (ai.tryCastSkill('R', aimDir, aimPoint, world)) return;
    }

    // 3. Archetype-specific skill & combo priorities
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
      if (horizDist < 5.2 && ai.stamina >= 30 && Math.random() < 0.65) {
        // Kite away
        ai.tryDash(dirXZ.clone().negate(), world);
        return;
      }
      if (ai.cooldowns.E <= 0 && horizDist < 18) {
        if (ai.tryCastSkill('E', aimDir, aimPoint, world)) return;
      }
      if (ai.cooldowns.F <= 0 && horizDist > 6 && horizDist < 22) {
        if (ai.tryCastSkill('F', aimDir, aimPoint, world)) return;
      }
      if (ai.cooldowns.Q <= 0 && horizDist < 22) {
        if (ai.tryCastSkill('Q', aimDir, aimPoint, world)) return;
      }
      if (horizDist < 23) {
        ai.tryBasicAttack(aimDir, aimPoint, world);
      }
    } else {
      // Phantom
      if (target.shadowMarkTimer > 0 && ai.cooldowns.E <= 0 && horizDist < 18) {
        if (ai.tryCastSkill('E', aimDir, aimPoint, world)) return;
      }
      if (target.shadowMarkTimer <= 0 && ai.cooldowns.Q <= 0 && horizDist > 4.5 && horizDist < 18) {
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
}

