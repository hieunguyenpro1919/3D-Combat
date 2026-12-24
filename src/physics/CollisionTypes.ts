import * as THREE from 'three';

export interface CylinderObstacle {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface CapsuleBody {
  position: THREE.Vector3; // Foot position (y = 0 on ground)
  velocity: THREE.Vector3;
  radius: number;
  height: number;
  onGround: boolean;
}

export type AttackShape =
  | {
      kind: 'sector';
      origin: THREE.Vector3;
      forward: THREE.Vector3;
      radius: number;
      angleRad: number;
      halfHeight: number;
    }
  | {
      kind: 'obb';
      center: THREE.Vector3;
      forward: THREE.Vector3;
      halfExtents: THREE.Vector3; // x: halfWidth, y: halfHeight, z: halfLength
    }
  | {
      kind: 'sphere';
      center: THREE.Vector3;
      radius: number;
    }
  | {
      kind: 'beam';
      start: THREE.Vector3;
      direction: THREE.Vector3;
      length: number;
      radius: number;
    };

