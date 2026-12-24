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

    if (input.consumeBuffered('R')) {
      if (player.tryCastSkill('R', aimDir, aimPoint, world)) return;
    }
    if (input.consumeBuffered('Q')) {
      if (player.tryCastSkill('Q', aimDir, aimPoint, world)) return;
    }
    if (input.consumeBuffered('E')) {
      if (player.tryCastSkill('E', aimDir, aimPoint, world)) return;
    }
    if (input.consumeBuffered('F')) {
      if (player.tryCastSkill('F', aimDir, aimPoint, world)) return;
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
    const aimDir = new THREE.Vector3().subVectors(distantTarget, player.centerWorldPos).normalize();
    return { aimDir, aimPoint };
  }
}

