import * as THREE from 'three';
import type { CylinderObstacle } from '@/physics/CollisionTypes';

export class ThirdPersonCamera {
  public readonly camera: THREE.PerspectiveCamera;
  public yaw = 0;
  public pitch = 0.24;
  public sensitivity = 0.0028;

  private readonly currentPivot = new THREE.Vector3();
  private readonly desiredPos = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();

  private shakeTimer = 0;
  private shakeDuration = 0.001;
  private shakeIntensity = 0;
  private shakePhase = 0;

  private ultTimer = 0;
  private ultDuration = 0.45;
  private readonly baseFov = 58;

  private readonly distance = 5.6;
  private readonly shoulderOffset = 0.72;
  private readonly heightOffset = 1.65;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  public snapBehind(position: THREE.Vector3, facingYaw: number): void {
    this.yaw = facingYaw;
    this.pitch = 0.22;
    this.currentPivot.copy(position).add(new THREE.Vector3(0, this.heightOffset, 0));
  }

  public applyMouseDelta(dx: number, dy: number, lockedOn: boolean): void {
    if (!lockedOn) {
      this.yaw -= dx * this.sensitivity;
    } else {
      // Allow subtle pitch adjustment while locked on
      this.yaw -= dx * this.sensitivity * 0.15;
    }
    this.pitch = THREE.MathUtils.clamp(
      this.pitch + dy * this.sensitivity,
      -0.38,
      0.78,
    );
  }

  public addShake(intensity: number, durationSec: number): void {
    if (intensity >= this.shakeIntensity || this.shakeTimer <= 0) {
      this.shakeIntensity = intensity;
      this.shakeDuration = Math.max(0.01, durationSec);
      this.shakeTimer = durationSec;
    }
  }

  public triggerUltCinematic(durationSec = 0.48): void {
    this.ultDuration = Math.max(0.2, durationSec);
    this.ultTimer = this.ultDuration;
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    lockTargetPos: THREE.Vector3 | null,
    pillars: readonly CylinderObstacle[],
    arenaRadius: number,
  ): void {
    const targetPivot = new THREE.Vector3(
      playerPos.x,
      playerPos.y + this.heightOffset,
      playerPos.z,
    );
    const followFactor = 1 - Math.exp(-18 * dt);
    this.currentPivot.lerp(targetPivot, followFactor);

    if (lockTargetPos) {
      const toEnemyX = lockTargetPos.x - playerPos.x;
      const toEnemyZ = lockTargetPos.z - playerPos.z;
      const desiredYaw = Math.atan2(-toEnemyX, -toEnemyZ);
      let diff = desiredYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * (1 - Math.exp(-12 * dt));

      const horizDist = Math.hypot(toEnemyX, toEnemyZ);
      const dy = (lockTargetPos.y + 1.2) - (playerPos.y + this.heightOffset);
      const desiredPitch = THREE.MathUtils.clamp(-Math.atan2(dy, Math.max(2.5, horizDist)) + 0.14, -0.25, 0.55);
      this.pitch = THREE.MathUtils.lerp(this.pitch, desiredPitch, 1 - Math.exp(-8 * dt));
    }

    const forward = this.getForwardVector();
    const right = new THREE.Vector3().crossVectors(forward, THREE.Object3D.DEFAULT_UP).normalize();

    let activeDistance = this.distance;
    let targetFov = this.baseFov;
    if (this.ultTimer > 0) {
      this.ultTimer = Math.max(0, this.ultTimer - dt);
      const t = 1 - this.ultTimer / this.ultDuration;
      const bell = Math.sin(t * Math.PI);
      activeDistance = this.distance - bell * 1.85;
      targetFov = this.baseFov + bell * 12;
    }

    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-16 * dt));
      this.camera.updateProjectionMatrix();
    }

    const backOffset = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    ).multiplyScalar(activeDistance);

    this.desiredPos
      .copy(this.currentPivot)
      .addScaledVector(right, this.shoulderOffset)
      .add(backOffset);

    // Prevent floor clipping
    this.desiredPos.y = Math.max(0.55, this.desiredPos.y);

    // Keep camera inside outer visual comfort bound & pull forward if blocked by pillar
    this.resolveCameraObstacles(this.currentPivot, this.desiredPos, pillars, arenaRadius + 3.5);

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.shakePhase += dt * 48;
      const decay = this.shakeTimer / this.shakeDuration;
      const amp = this.shakeIntensity * decay;
      this.desiredPos.x += Math.sin(this.shakePhase * 1.1) * amp;
      this.desiredPos.y += Math.cos(this.shakePhase * 1.7) * amp * 0.8;
      this.desiredPos.z += Math.sin(this.shakePhase * 0.9 + 1.3) * amp;
    }

    this.camera.position.copy(this.desiredPos);

    if (lockTargetPos) {
      this.lookTarget.set(
        THREE.MathUtils.lerp(this.currentPivot.x, lockTargetPos.x, 0.68),
        THREE.MathUtils.lerp(this.currentPivot.y, lockTargetPos.y + 1.15, 0.68),
        THREE.MathUtils.lerp(this.currentPivot.z, lockTargetPos.z, 0.68),
      );
    } else {
      const lookDir = new THREE.Vector3(
        -Math.sin(this.yaw) * Math.cos(this.pitch),
        -Math.sin(this.pitch),
        -Math.cos(this.yaw) * Math.cos(this.pitch),
      );
      this.lookTarget
        .copy(this.currentPivot)
        .addScaledVector(right, this.shoulderOffset * 0.55)
        .addScaledVector(lookDir, 22);
    }

    this.camera.lookAt(this.lookTarget);
  }

  private resolveCameraObstacles(
    pivot: THREE.Vector3,
    camPos: THREE.Vector3,
    pillars: readonly CylinderObstacle[],
    maxRadius: number,
  ): void {
    const radial = Math.hypot(camPos.x, camPos.z);
    if (radial > maxRadius) {
      const s = maxRadius / radial;
      camPos.x *= s;
      camPos.z *= s;
    }

    const segX = camPos.x - pivot.x;
    const segZ = camPos.z - pivot.z;
    const segLenSq = segX * segX + segZ * segZ;
    if (segLenSq < 1e-5) return;

    let minT = 1.0;
    for (const p of pillars) {
      const padR = p.radius + 0.38;
      const fx = pivot.x - p.x;
      const fz = pivot.z - p.z;
      const a = segLenSq;
      const b = 2 * (fx * segX + fz * segZ);
      const c = fx * fx + fz * fz - padR * padR;
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const sqrtD = Math.sqrt(disc);
        const t1 = (-b - sqrtD) / (2 * a);
        if (t1 > 0.08 && t1 < minT) {
          minT = t1;
        }
      }
    }

    if (minT < 1.0) {
      camPos.lerpVectors(pivot, camPos, Math.max(0.22, minT - 0.04));
    }
  }

  /** Horizontal forward vector on XZ plane */
  public getForwardVector(): THREE.Vector3 {
    return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
  }

  public getRightVector(): THREE.Vector3 {
    const fwd = this.getForwardVector();
    return new THREE.Vector3().crossVectors(fwd, THREE.Object3D.DEFAULT_UP).normalize();
  }

  /** 3D Aim direction from camera center */
  public getAimRay(): { origin: THREE.Vector3; direction: THREE.Vector3 } {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    return {
      origin: this.camera.position.clone(),
      direction: dir.normalize(),
    };
  }

  /** World ground point under crosshair clamped to arena */
  public getAimGroundPoint(fallbackOrigin: THREE.Vector3, maxRange = 24, arenaRadius = 23): THREE.Vector3 {
    const { origin, direction } = this.getAimRay();
    let hitPoint: THREE.Vector3;
    if (direction.y < -0.04) {
      const t = -origin.y / direction.y;
      hitPoint = origin.clone().addScaledVector(direction, Math.min(t, maxRange + 8));
    } else {
      const flat = new THREE.Vector3(direction.x, 0, direction.z).normalize();
      hitPoint = fallbackOrigin.clone().addScaledVector(flat, maxRange);
    }
    hitPoint.y = 0;

    // Clamp max range from caster
    const offset = hitPoint.clone().sub(fallbackOrigin);
    offset.y = 0;
    if (offset.length() > maxRange) {
      offset.setLength(maxRange);
      hitPoint.copy(fallbackOrigin).add(offset);
      hitPoint.y = 0;
    }

    // Clamp within arena
    const r = Math.hypot(hitPoint.x, hitPoint.z);
    if (r > arenaRadius - 1) {
      const scale = (arenaRadius - 1) / r;
      hitPoint.x *= scale;
      hitPoint.z *= scale;
    }
    return hitPoint;
  }
}

