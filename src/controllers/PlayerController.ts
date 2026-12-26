import * as THREE from 'three';
import type { InputManager } from '@/core/InputManager';
import type { ThirdPersonCamera } from '@/core/ThirdPersonCamera';
import type { Fighter } from '@/combat/Fighter';
import type { CombatWorldAPI } from '@/combat/CombatTypes';

export class PlayerController {
  public lockedOn = false;

  public update(
    dt: number,
    player: Fighter,
    enemy: Fighter | null,
    input: InputManager,
    cam: ThirdPersonCamera,
    world: CombatWorldAPI,
  ): void {
    if (!input.isPointerLocked) {
      player.setMoveIntent(new THREE.Vector3(), dt);
      player.setBlocking(false);
      return;
    }

    // Lock-on toggle (Tab or Middle Mouse Button)
    if (input.wasKeyJustPressed('Tab') || input.wasMouseJustPressed(1)) {
      if (enemy && enemy.isAlive) {
        this.lockedOn = !this.lockedOn;
      } else {
        this.lockedOn = false;
      }
    }
    if (this.lockedOn && (!enemy || !enemy.isAlive)) {
      this.lockedOn = false;
    }

    // Mouse look
    const { dx, dy } = input.consumeMouseDelta();
    cam.applyMouseDelta(dx, dy, this.lockedOn);

    // Camera-relative movement input
    const moveDir = new THREE.Vector3();
    const fwd = cam.getForwardVector();
    const right = cam.getRightVector();

    if (input.isKeyDown('KeyW')) moveDir.add(fwd);
    if (input.isKeyDown('KeyS')) moveDir.sub(fwd);
    if (input.isKeyDown('KeyD')) moveDir.add(right);
    if (input.isKeyDown('KeyA')) moveDir.sub(right);
    if (moveDir.lengthSq() > 0.001) {
      moveDir.normalize();
    }

    // Character facing
    if (player.canAct() || player.state === 'BLOCK') {
      if (this.lockedOn && enemy) {
        const toEnemy = new THREE.Vector3()
          .subVectors(enemy.body.position, player.body.position)
          .setY(0)
          .normalize();
        player.faceDirection(toEnemy, 1 - Math.exp(-18 * dt));
      } else if (player.state === 'BLOCK') {
        player.faceDirection(fwd, 1 - Math.exp(-16 * dt));
      } else if (moveDir.lengthSq() > 0.01) {
        player.faceDirection(moveDir, 1 - Math.exp(-14 * dt));
      }
    }

    player.setMoveIntent(moveDir, dt);

    // Compute accurate 3D Aim Direction & Aim Point for skills
    const { aimDir, aimPoint } = this.computeAim(player, enemy, cam, world);

    // Priority Actions: Dash -> Jump -> Skills (R, E, F, Q) -> Basic -> Block
    if (input.consumeBuffered('dash')) {
      const dashDir = moveDir.lengthSq() > 0.01 ? moveDir : fwd;
      player.tryDash(dashDir, world);
      return;
    }

    if (input.consumeBuffered('jump')) {
      player.tryJump();
    }

    // Dynamic skill slots declared by the character's current Form (Ultimates checked first)
    const slots = player.activeForm.skillSlots;
    for (const entry of slots) {
      if (entry.isUltimate && input.consumeBuffered(entry.key)) {
        if (player.tryCastSkill(entry.key, aimDir, aimPoint, world)) return;
      }
    }
    for (const entry of slots) {
      if (!entry.isUltimate && input.consumeBuffered(entry.key)) {
        if (player.tryCastSkill(entry.key, aimDir, aimPoint, world)) return;
      }
    }
    if (input.consumeBuffered('basic')) {
      if (player.tryBasicAttack(aimDir, aimPoint, world)) return;
    }

    // Hold Right Mouse Button for Block / Perfect Parry
    player.setBlocking(input.isMouseDown(2));
  }

  private computeAim(
    player: Fighter,
    enemy: Fighter | null,
    cam: ThirdPersonCamera,
    world: CombatWorldAPI,
  ): { aimDir: THREE.Vector3; aimPoint: THREE.Vector3 } {
    if (this.lockedOn && enemy && enemy.isAlive) {
      const aimDir = new THREE.Vector3()
        .subVectors(enemy.centerWorldPos, player.centerWorldPos)
        .normalize();
      return {
        aimDir,
        aimPoint: enemy.body.position.clone(),
      };
    }

    const aimPoint = cam.getAimGroundPoint(player.body.position, 24, world.arenaRadius);
    const { origin, direction } = cam.getAimRay();
    const distantTarget = origin.clone().addScaledVector(direction, 26);
    const rawAimDir = new THREE.Vector3().subVectors(distantTarget, player.centerWorldPos).normalize();

    // Soft Aim-Assist when free-aiming: gently snap toward opponent if within forward cone
    if (enemy && enemy.isAlive) {
      const toEnemy = new THREE.Vector3().subVectors(enemy.centerWorldPos, player.centerWorldPos);
      const dist = toEnemy.length();
      if (dist > 0.1 && dist < 24) {
        const toEnemyDir = toEnemy.clone().divideScalar(dist);
        const coneDeg = dist <= 5.8 ? 30 : 16;
        const minDot = Math.cos(THREE.MathUtils.degToRad(coneDeg));
        if (rawAimDir.dot(toEnemyDir) >= minDot) {
          return {
            aimDir: toEnemyDir,
            aimPoint: enemy.body.position.clone(),
          };
        }
      }
    }

    return { aimDir: rawAimDir, aimPoint };
  }
}

