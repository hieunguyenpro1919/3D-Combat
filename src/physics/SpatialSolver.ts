import * as THREE from 'three';
import type { AttackShape, CapsuleBody, CylinderObstacle } from './CollisionTypes';

export const GRAVITY = -28.0;

export function resolveCharacterMovement(
  body: CapsuleBody,
  dt: number,
  pillars: readonly CylinderObstacle[],
  arenaRadius: number,
  applyGravity = true,
): void {
  if (applyGravity && (!body.onGround || body.velocity.y > 0)) {
    body.velocity.y += GRAVITY * dt;
  }

  body.position.addScaledVector(body.velocity, dt);

  // Ground plane y = 0
  if (body.position.y <= 0) {
    body.position.y = 0;
    if (body.velocity.y < 0) {
      body.velocity.y = 0;
    }
    body.onGround = true;
  } else {
    body.onGround = false;
  }

  // Push out from cylindrical pillars
  for (const p of pillars) {
    if (body.position.y >= p.height) continue;
    const dx = body.position.x - p.x;
    const dz = body.position.z - p.z;
    const minDist = body.radius + p.radius;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq);
      const nx = dist > 1e-5 ? dx / dist : 1;
      const nz = dist > 1e-5 ? dz / dist : 0;
      const overlap = minDist - dist;
      body.position.x += nx * overlap;
      body.position.z += nz * overlap;

      // Cancel inward velocity component for smooth sliding
      const vn = body.velocity.x * nx + body.velocity.z * nz;
      if (vn < 0) {
        body.velocity.x -= vn * nx;
        body.velocity.z -= vn * nz;
      }
    }
  }

  // Clamp inside circular arena boundary
  const maxR = Math.max(0.5, arenaRadius - body.radius);
  const rSq = body.position.x * body.position.x + body.position.z * body.position.z;
  if (rSq > maxR * maxR) {
    const r = Math.sqrt(rSq);
    const nx = body.position.x / r;
    const nz = body.position.z / r;
    body.position.x = nx * maxR;
    body.position.z = nz * maxR;

    const vn = body.velocity.x * nx + body.velocity.z * nz;
    if (vn > 0) {
      body.velocity.x -= vn * nx;
      body.velocity.z -= vn * nz;
    }
  }
}

export function resolveFighterSeparation(
  a: CapsuleBody,
  b: CapsuleBody,
  arenaRadius: number,
): void {
  // Check vertical overlap first
  if (a.position.y > b.position.y + b.height || b.position.y > a.position.y + a.height) {
    return;
  }

  const dx = b.position.x - a.position.x;
  const dz = b.position.z - a.position.z;
  const minDist = a.radius + b.radius;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) return;

  const dist = Math.sqrt(distSq);
  const nx = dist > 1e-5 ? dx / dist : 1;
  const nz = dist > 1e-5 ? dz / dist : 0;
  const push = (minDist - dist) * 0.5;

  a.position.x -= nx * push;
  a.position.z -= nz * push;
  b.position.x += nx * push;
  b.position.z += nz * push;

  // Keep both inside arena after separation
  for (const body of [a, b]) {
    const maxR = arenaRadius - body.radius;
    const r = Math.hypot(body.position.x, body.position.z);
    if (r > maxR) {
      body.position.x = (body.position.x / r) * maxR;
      body.position.z = (body.position.z / r) * maxR;
    }
  }
}

/** Returns clipped length of a 3D ray/beam against cylindrical pillars */
export function clipBeamAgainstPillars(
  start: THREE.Vector3,
  direction: THREE.Vector3,
  maxLength: number,
  pillars: readonly CylinderObstacle[],
  beamRadius = 0.05,
): number {
  const dirXZLenSq = direction.x * direction.x + direction.z * direction.z;
  if (dirXZLenSq < 1e-6) return maxLength;

  let clipped = maxLength;
  for (const p of pillars) {
    const r = p.radius + beamRadius;
    const fx = start.x - p.x;
    const fz = start.z - p.z;
    const a = dirXZLenSq;
    const b = 2 * (fx * direction.x + fz * direction.z);
    const c = fx * fx + fz * fz - r * r;
    const disc = b * b - 4 * a * c;
    if (disc < 0) continue;

    const sqrtD = Math.sqrt(disc);
    const t = (-b - sqrtD) / (2 * a);
    if (t >= 0 && t < clipped) {
      const hitY = start.y + direction.y * t;
      if (hitY >= 0 && hitY <= p.height) {
        clipped = t;
      }
    }
  }
  return clipped;
}

export function isSegmentBlockedByPillars(
  a: THREE.Vector3,
  b: THREE.Vector3,
  pillars: readonly CylinderObstacle[],
): boolean {
  const sub = new THREE.Vector3().subVectors(b, a);
  const len = sub.length();
  if (len < 1e-4) return false;
  sub.divideScalar(len);
  const clipped = clipBeamAgainstPillars(a, sub, len, pillars, 0);
  return clipped < len - 0.05;
}

export function testAttackShapeVsCapsule(
  shape: AttackShape,
  target: CapsuleBody,
  pillars: readonly CylinderObstacle[] = [],
): boolean {
  const targetCenter = new THREE.Vector3(
    target.position.x,
    target.position.y + target.height * 0.5,
    target.position.z,
  );

  switch (shape.kind) {
    case 'sphere': {
      const clampedY = THREE.MathUtils.clamp(
        shape.center.y,
        target.position.y,
        target.position.y + target.height,
      );
      const dx = target.position.x - shape.center.x;
      const dy = clampedY - shape.center.y;
      const dz = target.position.z - shape.center.z;
      const rSum = shape.radius + target.radius;
      if (dx * dx + dy * dy + dz * dz > rSum * rSum) return false;
      if (pillars.length > 0 && isSegmentBlockedByPillars(shape.center, targetCenter, pillars)) {
        return false;
      }
      return true;
    }

    case 'sector': {
      const minY = shape.origin.y - shape.halfHeight;
      const maxY = shape.origin.y + shape.halfHeight;
      if (target.position.y + target.height < minY || target.position.y > maxY) {
        return false;
      }

      const dx = target.position.x - shape.origin.x;
      const dz = target.position.z - shape.origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist > shape.radius + target.radius) return false;

      // Close point-blank hits always connect
      if (dist > target.radius * 1.25) {
        const fwdLen = Math.hypot(shape.forward.x, shape.forward.z);
        if (fwdLen > 1e-5) {
          const fx = shape.forward.x / fwdLen;
          const fz = shape.forward.z / fwdLen;
          const dot = (dx / dist) * fx + (dz / dist) * fz;
          // Expand effective angle slightly by target angular radius
          const angularPad = Math.asin(Math.min(0.95, target.radius / dist));
          const cosLimit = Math.cos(Math.min(Math.PI, shape.angleRad * 0.5 + angularPad));
          if (dot < cosLimit) return false;
        }
      }

      if (pillars.length > 0 && isSegmentBlockedByPillars(shape.origin, targetCenter, pillars)) {
        return false;
      }
      return true;
    }

    case 'obb': {
      const fwd = new THREE.Vector3(shape.forward.x, 0, shape.forward.z);
      if (fwd.lengthSq() < 1e-5) fwd.set(0, 0, -1);
      else fwd.normalize();
      const right = new THREE.Vector3().crossVectors(fwd, THREE.Object3D.DEFAULT_UP).normalize();

      const rel = new THREE.Vector3().subVectors(targetCenter, shape.center);
      const localX = rel.dot(right);
      const localY = rel.y;
      const localZ = rel.dot(fwd);

      const cx = THREE.MathUtils.clamp(localX, -shape.halfExtents.x, shape.halfExtents.x);
      const cy = THREE.MathUtils.clamp(localY, -shape.halfExtents.y, shape.halfExtents.y);
      const cz = THREE.MathUtils.clamp(localZ, -shape.halfExtents.z, shape.halfExtents.z);

      const dx = localX - cx;
      const dy = localY - cy;
      const dz = localZ - cz;
      const padR = target.radius + 0.15;
      if (dx * dx + dy * dy + dz * dz > padR * padR) return false;
      if (pillars.length > 0 && isSegmentBlockedByPillars(shape.center, targetCenter, pillars)) {
        return false;
      }
      return true;
    }

    case 'beam': {
      const dir = shape.direction.clone().normalize();
      const effectiveLen = clipBeamAgainstPillars(shape.start, dir, shape.length, pillars, 0.05);

      // Closest point on beam segment to targetCenter, then re-clamp Y to target capsule
      const toCenter = new THREE.Vector3().subVectors(targetCenter, shape.start);
      const t = THREE.MathUtils.clamp(toCenter.dot(dir), 0, effectiveLen);
      const beamPt = shape.start.clone().addScaledVector(dir, t);

      const capsuleY = THREE.MathUtils.clamp(
        beamPt.y,
        target.position.y,
        target.position.y + target.height,
      );
      const dx = target.position.x - beamPt.x;
      const dy = capsuleY - beamPt.y;
      const dz = target.position.z - beamPt.z;
      const rSum = shape.radius + target.radius;
      return dx * dx + dy * dy + dz * dz <= rSum * rSum;
    }
  }
}

