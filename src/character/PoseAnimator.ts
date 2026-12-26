import * as THREE from 'three';
import type { ArchetypeId, ProceduralRig } from './ProceduralRig';

export interface JointEuler {
  x?: number;
  y?: number;
  z?: number;
}

export interface PartialRigPose {
  pelvisY?: number;
  torso?: JointEuler;
  head?: JointEuler;
  shoulderL?: JointEuler;
  elbowL?: JointEuler;
  shoulderR?: JointEuler;
  elbowR?: JointEuler;
  hipL?: JointEuler;
  kneeL?: JointEuler;
  hipR?: JointEuler;
  kneeR?: JointEuler;
}

export interface SkillPoseKeyframe {
  time: number;
  pose: PartialRigPose;
}

interface FullRigPose {
  pelvisY: number;
  torso: THREE.Vector3;
  head: THREE.Vector3;
  shoulderL: THREE.Vector3;
  elbowL: THREE.Vector3;
  shoulderR: THREE.Vector3;
  elbowR: THREE.Vector3;
  hipL: THREE.Vector3;
  kneeL: THREE.Vector3;
  hipR: THREE.Vector3;
  kneeR: THREE.Vector3;
}

const JOINT_KEYS = [
  'torso',
  'head',
  'shoulderL',
  'elbowL',
  'shoulderR',
  'elbowR',
  'hipL',
  'kneeL',
  'hipR',
  'kneeR',
] as const;

export type BaseAnimState =
  | 'IDLE'
  | 'MOVE'
  | 'JUMP'
  | 'DASH'
  | 'BLOCK'
  | 'PARRY_FLASH'
  | 'HITSTUN'
  | 'STAGGERED'
  | 'DEAD';

export class PoseAnimator {
  private readonly rig: ProceduralRig;
  private readonly archetype: ArchetypeId;
  private readonly currentPose: FullRigPose;
  private cycleTime = 0;

  constructor(rig: ProceduralRig, archetype: ArchetypeId) {
    this.rig = rig;
    this.archetype = archetype;
    this.currentPose = this.createEmptyPose();
  }

  private createEmptyPose(): FullRigPose {
    return {
      pelvisY: 0.92,
      torso: new THREE.Vector3(),
      head: new THREE.Vector3(),
      shoulderL: new THREE.Vector3(),
      elbowL: new THREE.Vector3(),
      shoulderR: new THREE.Vector3(),
      elbowR: new THREE.Vector3(),
      hipL: new THREE.Vector3(),
      kneeL: new THREE.Vector3(),
      hipR: new THREE.Vector3(),
      kneeR: new THREE.Vector3(),
    };
  }

  public update(
    dt: number,
    state: BaseAnimState,
    horizSpeed: number,
    skillTrack: readonly SkillPoseKeyframe[] | null,
    skillElapsed: number,
  ): void {
    this.cycleTime += dt * (state === 'MOVE' ? Math.max(4, horizSpeed * 1.35) : 2.6);

    const target = skillTrack && skillTrack.length > 0
      ? this.sampleSkillTrack(skillTrack, skillElapsed)
      : this.computeBasePose(state, horizSpeed);

    const blend = 1 - Math.exp(-(skillTrack ? 26 : 16) * dt);
    this.currentPose.pelvisY = THREE.MathUtils.lerp(this.currentPose.pelvisY, target.pelvisY, blend);
    this.rig.pelvis.position.y = this.currentPose.pelvisY;

    for (const key of JOINT_KEYS) {
      this.currentPose[key].lerp(target[key], blend);
      const group = this.rig[key];
      group.rotation.set(
        this.currentPose[key].x,
        this.currentPose[key].y,
        this.currentPose[key].z,
      );
    }
  }

  private computeBasePose(state: BaseAnimState, speed: number): FullRigPose {
    const p = this.createEmptyPose();
    const t = this.cycleTime;

    switch (state) {
      case 'IDLE': {
        const breath = Math.sin(t) * 0.025;
        p.pelvisY = 0.92 + breath * 0.45;
        // NOTE: In Three.js (forward = -Z), for downward-hanging arms:
        //   shoulderL (-X side): NEGATIVE rotation.z swings arm OUTWARD (-X)
        //   shoulderR (+X side): POSITIVE rotation.z swings arm OUTWARD (+X)
        if (this.archetype === 'vanguard') {
          p.torso.set(0.04, -0.18, 0);
          p.head.set(0, 0.16, 0);
          p.shoulderR.set(0.32, -0.12, 0.24);
          p.elbowR.set(0.5, 0, 0);
          p.shoulderL.set(0.18, 0.1, -0.22);
          p.elbowL.set(0.38, 0, 0);
          p.hipL.set(-0.08, 0, -0.05);
          p.hipR.set(0.08, 0, 0.05);
        } else if (this.archetype === 'arcanist' || this.archetype === 'ton_thieu_gia') {
          p.pelvisY = 0.98 + Math.sin(t * 1.1) * 0.045;
          p.torso.set(0.03, -0.12, 0);
          p.shoulderR.set(0.45, 0, 0.2);
          p.elbowR.set(0.45, 0, 0);
          p.shoulderL.set(0.28, 0.12, -0.24);
          p.elbowL.set(0.55, 0, 0);
        } else if (this.archetype === 'phantom' || this.archetype === 'vo_hu_dong') {
          // Wide dynamic assassin stance with dual daggers flared OUTWARD
          p.pelvisY = 0.87 + breath * 0.4;
          p.torso.set(0.16, 0, 0);
          p.head.set(-0.12, 0, 0);
          p.shoulderR.set(-0.22, -0.15, 0.34);
          p.elbowR.set(0.42, 0, 0);
          p.shoulderL.set(-0.22, 0.15, -0.34);
          p.elbowL.set(0.42, 0, 0);
          p.hipL.set(-0.14, 0, -0.08);
          p.kneeL.set(-0.2, 0, 0);
          p.hipR.set(0.14, 0, 0.08);
          p.kneeR.set(-0.2, 0, 0);
        } else {
          // Tall heroic martial stance for Cong Toan Y, Luu Hoang, Nguyen Tan, Thuan Vo Dich, Boss
          p.torso.set(0.05, -0.1, 0);
          p.head.set(0, 0.08, 0);
          p.shoulderR.set(0.18, 0, 0.22);
          p.elbowR.set(0.42, 0, 0);
          p.shoulderL.set(0.18, 0, -0.22);
          p.elbowL.set(0.42, 0, 0);
          p.hipL.set(-0.06, 0, -0.06);
          p.hipR.set(0.06, 0, 0.06);
        }
        break;
      }

      case 'MOVE': {
        const stride = Math.sin(t);
        const opp = Math.sin(t + Math.PI);
        const lean = Math.min(0.3, speed * 0.03);
        p.pelvisY = 0.9 + Math.abs(Math.cos(t)) * 0.05;
        p.torso.set(lean, stride * 0.1, 0);
        p.head.set(-lean * 0.6, -stride * 0.08, 0);

        p.hipL.set(stride * 0.65, 0, 0);
        p.kneeL.set(-Math.max(0, -stride) * 0.8 - 0.1, 0, 0);
        p.hipR.set(opp * 0.65, 0, 0);
        p.kneeR.set(-Math.max(0, -opp) * 0.8 - 0.1, 0, 0);

        if (this.archetype === 'phantom' || this.archetype === 'vo_hu_dong') {
          p.torso.x = lean + 0.16;
          p.shoulderL.set(-0.62, 0, -0.28);
          p.shoulderR.set(-0.62, 0, 0.28);
          p.elbowL.set(0.25, 0, 0);
          p.elbowR.set(0.25, 0, 0);
        } else {
          p.shoulderL.set(opp * 0.42, 0, -0.18);
          p.elbowL.set(0.48, 0, 0);
          p.shoulderR.set(stride * 0.28 + 0.2, 0, 0.2);
          p.elbowR.set(0.5, 0, 0);
        }
        break;
      }

      case 'JUMP': {
        p.pelvisY = 0.96;
        p.torso.set(0.12, 0, 0);
        p.shoulderL.set(0.45, 0, -0.35);
        p.shoulderR.set(0.45, 0, 0.35);
        p.hipL.set(0.45, 0, 0);
        p.kneeL.set(-0.75, 0, 0);
        p.hipR.set(0.2, 0, 0);
        p.kneeR.set(-0.4, 0, 0);
        break;
      }

      case 'DASH': {
        p.pelvisY = 0.78;
        p.torso.set(0.52, 0, 0);
        p.head.set(-0.35, 0, 0);
        p.shoulderL.set(-0.75, 0, -0.3);
        p.shoulderR.set(-0.75, 0, 0.3);
        p.hipL.set(0.55, 0, 0);
        p.kneeL.set(-0.65, 0, 0);
        p.hipR.set(-0.55, 0, 0);
        p.kneeR.set(-0.35, 0, 0);
        break;
      }

      case 'BLOCK': {
        p.pelvisY = 0.86;
        p.torso.set(0.08, 0.35, 0);
        p.head.set(0, -0.3, 0);
        p.shoulderL.set(1.05, 0.55, 0.2);
        p.elbowL.set(0.85, 0, 0);
        p.shoulderR.set(0.75, -0.4, -0.2);
        p.elbowR.set(0.9, 0, 0);
        p.hipL.set(0.25, 0, -0.1);
        p.kneeL.set(-0.3, 0, 0);
        p.hipR.set(-0.2, 0, 0.1);
        p.kneeR.set(-0.25, 0, 0);
        break;
      }

      case 'PARRY_FLASH': {
        p.pelvisY = 0.9;
        p.torso.set(-0.1, -0.45, 0);
        p.shoulderL.set(0.95, -0.7, 0.75);
        p.shoulderR.set(0.8, 0.3, -0.6);
        break;
      }

      case 'HITSTUN': {
        p.pelvisY = 0.88;
        p.torso.set(-0.32, 0.18, 0.08);
        p.head.set(-0.25, 0, 0);
        p.shoulderL.set(0.4, 0, -0.55);
        p.shoulderR.set(0.4, 0, 0.55);
        break;
      }

      case 'STAGGERED': {
        const wobble = Math.sin(t * 2.5) * 0.08;
        p.pelvisY = 0.62;
        p.torso.set(0.48, wobble, wobble * 0.6);
        p.head.set(0.35, 0, 0);
        p.shoulderL.set(0.25, 0, -0.25);
        p.shoulderR.set(0.25, 0, 0.25);
        p.hipL.set(0.75, 0, 0);
        p.kneeL.set(-1.35, 0, 0);
        p.hipR.set(0.55, 0, 0);
        p.kneeR.set(-1.1, 0, 0);
        break;
      }

      case 'DEAD': {
        p.pelvisY = 0.22;
        p.torso.set(1.38, 0.15, 0.2);
        p.head.set(0.3, 0.4, 0);
        p.shoulderL.set(0.2, 0, -1.1);
        p.shoulderR.set(0.2, 0, 1.1);
        p.hipL.set(-0.2, 0, -0.2);
        p.hipR.set(-0.1, 0, 0.25);
        break;
      }
    }

    return p;
  }

  private sampleSkillTrack(track: readonly SkillPoseKeyframe[], time: number): FullRigPose {
    if (time <= track[0].time) {
      return this.partialToFull(track[0].pose);
    }
    const last = track[track.length - 1];
    if (time >= last.time) {
      return this.partialToFull(last.pose);
    }

    for (let i = 0; i < track.length - 1; i++) {
      const k0 = track[i];
      const k1 = track[i + 1];
      if (time >= k0.time && time <= k1.time) {
        const span = Math.max(1e-4, k1.time - k0.time);
        const rawT = (time - k0.time) / span;
        const smoothT = rawT * rawT * (3 - 2 * rawT);
        const p0 = this.partialToFull(k0.pose);
        const p1 = this.partialToFull(k1.pose);
        p0.pelvisY = THREE.MathUtils.lerp(p0.pelvisY, p1.pelvisY, smoothT);
        for (const key of JOINT_KEYS) {
          p0[key].lerp(p1[key], smoothT);
        }
        return p0;
      }
    }
    return this.partialToFull(last.pose);
  }

  private partialToFull(partial: PartialRigPose): FullRigPose {
    const f = this.createEmptyPose();
    if (partial.pelvisY !== undefined) f.pelvisY = partial.pelvisY;
    for (const key of JOINT_KEYS) {
      const j = partial[key];
      if (j) {
        f[key].set(j.x ?? 0, j.y ?? 0, j.z ?? 0);
      }
    }
    return f;
  }
}

