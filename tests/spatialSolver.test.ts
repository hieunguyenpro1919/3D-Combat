import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  clipBeamAgainstPillars,
  resolveCharacterMovement,
  resolveFighterSeparation,
  testAttackShapeVsCapsule,
} from '@/physics/SpatialSolver';
import type { CapsuleBody, CylinderObstacle } from '@/physics/CollisionTypes';

function makeBody(x = 0, y = 0, z = 0, radius = 0.5, height = 1.8): CapsuleBody {
  return {
    position: new THREE.Vector3(x, y, z),
    velocity: new THREE.Vector3(),
    radius,
    height,
    onGround: y <= 0,
  };
}

describe('SpatialSolver', () => {
  it('clamps character inside arena boundary radius', () => {
    const body = makeBody(25, 0, 0, 0.5);
    resolveCharacterMovement(body, 1 / 60, [], 20);
    expect(Math.hypot(body.position.x, body.position.z)).toBeCloseTo(19.5, 3);
  });

  it('pushes character outside cylindrical pillar', () => {
    const pillar: CylinderObstacle = { x: 5, z: 0, radius: 1.5, height: 6 };
    const body = makeBody(6.0, 0, 0, 0.5);
    resolveCharacterMovement(body, 1 / 60, [pillar], 25);
    const dist = Math.hypot(body.position.x - pillar.x, body.position.z - pillar.z);
    expect(dist).toBeGreaterThanOrEqual(1.99);
  });

  it('separates two overlapping fighters', () => {
    const a = makeBody(0, 0, 0, 0.6);
    const b = makeBody(0.4, 0, 0, 0.6);
    resolveFighterSeparation(a, b, 20);
    expect(a.position.distanceTo(b.position)).toBeCloseTo(1.2, 3);
  });

  it('clips laser beam cleanly against a blocking pillar', () => {
    const pillar: CylinderObstacle = { x: 0, z: -10, radius: 1.5, height: 6 };
    const len = clipBeamAgainstPillars(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, -1),
      25,
      [pillar],
      0.1,
    );
    expect(len).toBeCloseTo(8.4, 2);
  });

  it('detects sector melee hits in front and rejects targets behind', () => {
    const targetFront = makeBody(0, 0, -2.2);
    const targetBehind = makeBody(0, 0, 2.2);
    const shape = {
      kind: 'sector' as const,
      origin: new THREE.Vector3(0, 1, 0),
      forward: new THREE.Vector3(0, 0, -1),
      radius: 3.0,
      angleRad: Math.PI * 0.6,
      halfHeight: 1.4,
    };

    expect(testAttackShapeVsCapsule(shape, targetFront)).toBe(true);
    expect(testAttackShapeVsCapsule(shape, targetBehind)).toBe(false);
  });

  it('blocks beam attack when a pillar stands between caster and target', () => {
    const pillar: CylinderObstacle = { x: 0, z: -6, radius: 1.5, height: 6 };
    const target = makeBody(0, 0, -12);
    const beam = {
      kind: 'beam' as const,
      start: new THREE.Vector3(0, 1.2, 0),
      direction: new THREE.Vector3(0, 0, -1),
      length: 20,
      radius: 0.5,
    };

    expect(testAttackShapeVsCapsule(beam, target, [pillar])).toBe(false);
    expect(testAttackShapeVsCapsule(beam, target, [])).toBe(true);
  });
});

