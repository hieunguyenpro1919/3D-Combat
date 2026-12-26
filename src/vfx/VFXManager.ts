import * as THREE from 'three';
import {
  createEnergySlashMaterial,
  createGroundCrackMaterial,
  createHologramCardMaterial,
  createShockwaveRingMaterial,
} from './CombatShaders';

interface ParticleItem {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  life: number;
  gravity: number;
  baseScale: number;
}

interface TransientEffect {
  object: THREE.Object3D;
  age: number;
  life: number;
  onUpdate: (t: number, dt: number) => void;
}

export class VFXManager {
  private readonly scene: THREE.Scene;
  private readonly particles: ParticleItem[] = [];
  private readonly effects: TransientEffect[] = [];

  private readonly sparkGeo = new THREE.OctahedronGeometry(0.12, 0);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public spawnBurst(
    origin: THREE.Vector3,
    colorHex: number,
    count = 16,
    speed = 7.5,
    scale = 1.0,
    gravity = 12,
  ): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(origin);
      const s = scale * (0.65 + Math.random() * 0.85);
      mesh.scale.setScalar(s);

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = speed * (0.4 + Math.random() * 0.8);
      const vel = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * spd,
        Math.abs(Math.cos(phi)) * spd * 0.85 + 1.5,
        Math.sin(phi) * Math.sin(theta) * spd,
      );

      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel,
        age: 0,
        life: 0.25 + Math.random() * 0.28,
        gravity,
        baseScale: s,
      });
    }
  }

  /** Inward-sucking energy charge particles for heavy windups & Ultimates */
  public spawnChargeAura(origin: THREE.Vector3, colorHex: number, count = 16, radius = 2.4): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const offset = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * radius,
        Math.cos(phi) * radius * 0.7,
        Math.sin(phi) * Math.sin(theta) * radius,
      );
      mesh.position.copy(origin).add(offset);
      const s = 0.7 + Math.random() * 0.5;
      mesh.scale.setScalar(s);
      const life = 0.28 + Math.random() * 0.14;
      const vel = offset.clone().multiplyScalar(-1 / life);

      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel,
        age: 0,
        life,
        gravity: 0,
        baseScale: s,
      });
    }
  }

  /** Bright 4-point Sekiro-style glint signaling a Parryable (Gold) or Unblockable (Crimson) windup */
  public spawnTelegraphGlint(worldPos: THREE.Vector3, type: 'parryable' | 'unblockable'): void {
    const colorHex = type === 'unblockable' ? 0xff2a55 : 0xfbbf24;
    const group = new THREE.Group();
    group.position.copy(worldPos);

    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const spikeH = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.08), mat);
    const spikeV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.7, 0.08), mat);
    const spikeZ = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.7), mat);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), coreMat);
    group.add(spikeH, spikeV, spikeZ, core);
    this.scene.add(group);

    this.effects.push({
      object: group,
      age: 0,
      life: 0.28,
      onUpdate: (t, dt) => {
        const s = t < 0.35 ? 0.3 + (t / 0.35) * 1.1 : 1.4 * (1 - (t - 0.35) / 0.65);
        group.scale.setScalar(Math.max(0.05, s));
        group.rotation.z += dt * 7;
        group.rotation.y += dt * 5;
        mat.opacity = 1 - t;
        coreMat.opacity = 1 - t;
      },
    });
  }

  public spawnShockwave(
    origin: THREE.Vector3,
    colorHex: number,
    maxRadius = 4.5,
    duration = 0.36,
    yOffset = 0.08,
  ): void {
    const geo = new THREE.PlaneGeometry(2, 2);
    geo.rotateX(-Math.PI / 2);
    const mat = createShockwaveRingMaterial(colorHex);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(origin.x, origin.y + yOffset, origin.z);
    mesh.scale.setScalar(0.2);
    this.scene.add(mesh);

    this.effects.push({
      object: mesh,
      age: 0,
      life: duration,
      onUpdate: (t) => {
        const ease = 1 - Math.pow(1 - t, 3);
        const r = Math.max(0.2, maxRadius * ease);
        mesh.scale.setScalar(r);
        mat.uniforms.uOpacity.value = (1 - t) * 0.95;
      },
    });
  }

  /** Glowing procedural fracture decal on the arena floor for Earthshatter & Boss Slams */
  public spawnGroundCrack(
    origin: THREE.Vector3,
    radius: number,
    colorHex: number,
    duration = 1.9,
  ): void {
    const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
    geo.rotateX(-Math.PI / 2);
    const mat = createGroundCrackMaterial(colorHex);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(origin.x, 0.04, origin.z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(mesh);

    this.effects.push({
      object: mesh,
      age: 0,
      life: duration,
      onUpdate: (t) => {
        mat.uniforms.uProgress.value = t;
      },
    });
  }

  /** GLSL Energy-noise crescent slash arc */
  public spawnSlashArc(
    origin: THREE.Vector3,
    facingYaw: number,
    colorHex: number,
    radius = 2.5,
    tiltZ = 0,
    duration = 0.22,
  ): void {
    const geo = this.createPolarArcGeometry(radius * 0.52, radius, Math.PI * 0.95, 28);
    const mat = createEnergySlashMaterial(colorHex);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = facingYaw;
    mesh.rotation.z = tiltZ;
    this.scene.add(mesh);

    this.effects.push({
      object: mesh,
      age: 0,
      life: duration,
      onUpdate: (t) => {
        mat.uniforms.uProgress.value = t;
        mesh.scale.setScalar(1 + t * 0.18);
      },
    });
  }

  private createPolarArcGeometry(
    innerR: number,
    outerR: number,
    sweepRad: number,
    segments: number,
  ): THREE.BufferGeometry {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      // Sweep centered around -Z (character local forward)
      const angle = -Math.PI * 0.5 - sweepRad * 0.5 + u * sweepRad;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      positions.push(cos * innerR, 0, sin * innerR);
      uvs.push(u, 0);

      positions.push(cos * outerR, 0, sin * outerR);
      uvs.push(u, 1);

      if (i < segments) {
        const base = i * 2;
        indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  public spawnBeam(
    start: THREE.Vector3,
    end: THREE.Vector3,
    colorHex: number,
    radius = 0.28,
    duration = 0.28,
  ): void {
    const delta = new THREE.Vector3().subVectors(end, start);
    const len = Math.max(0.1, delta.length());
    const geo = new THREE.CylinderGeometry(radius, radius, len, 12, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const coreGeo = new THREE.CylinderGeometry(radius * 0.42, radius * 0.42, len, 8);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const group = new THREE.Group();
    const outer = new THREE.Mesh(geo, mat);
    const core = new THREE.Mesh(coreGeo, coreMat);
    group.add(outer, core);

    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
    group.position.copy(mid);
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    this.scene.add(group);

    this.effects.push({
      object: group,
      age: 0,
      life: duration,
      onUpdate: (t) => {
        const thin = Math.max(0.05, 1 - t);
        group.scale.set(thin, 1, thin);
        mat.opacity = (1 - t) * 0.95;
        coreMat.opacity = 1 - t;
      },
    });
  }

  public spawnAfterimage(position: THREE.Vector3, yaw: number, colorHex: number, duration = 0.3): void {
    const group = new THREE.Group();
    group.position.copy(position);
    group.rotation.y = yaw;

    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.92, 0.28), mat);
    body.position.y = 1.12;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.26), mat);
    head.position.y = 1.72;
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.72, 0.22), mat);
    legs.position.y = 0.4;
    group.add(body, head, legs);

    this.scene.add(group);
    this.effects.push({
      object: group,
      age: 0,
      life: duration,
      onUpdate: (t) => {
        mat.opacity = 0.55 * (1 - t);
        group.scale.setScalar(1 + t * 0.08);
      },
    });
  }

  /** Projects a glowing Hologram Soul Card behind the Automaton when activating Ultimate (R) */
  public spawnUltCardProjection(
    origin: THREE.Vector3,
    facingYaw: number,
    cardTexture: THREE.Texture,
    accentHex: number,
    duration = 0.72,
  ): void {
    const geo = new THREE.PlaneGeometry(2.3, 3.45);
    const mat = createHologramCardMaterial(cardTexture, accentHex);
    mat.uniforms.uUltFlash.value = 0.85;
    const mesh = new THREE.Mesh(geo, mat);

    const backDir = new THREE.Vector3(Math.sin(facingYaw), 0, Math.cos(facingYaw));
    mesh.position.copy(origin).addScaledVector(backDir, 1.35).add(new THREE.Vector3(0, 2.2, 0));
    mesh.rotation.y = facingYaw;
    mesh.scale.setScalar(0.35);
    this.scene.add(mesh);

    this.effects.push({
      object: mesh,
      age: 0,
      life: duration,
      onUpdate: (t, dt) => {
        const pop = t < 0.25 ? 0.35 + (t / 0.25) * 0.75 : 1.1 + (t - 0.25) * 0.25;
        mesh.scale.setScalar(pop);
        mesh.position.y += dt * 0.65;
        mat.uniforms.uTime.value += dt * 2.5;
        mat.uniforms.uUltFlash.value = Math.max(0, 1 - t * 1.4);
        mat.uniforms.uOpacity.value = t < 0.65 ? 0.95 : Math.max(0, 1 - (t - 0.65) / 0.35);
      },
    });
  }

  public spawnTelegraphRing(
    center: THREE.Vector3,
    radius: number,
    colorHex: number,
    duration: number,
  ): void {
    const outerGeo = new THREE.RingGeometry(radius - 0.14, radius, 40);
    outerGeo.rotateX(-Math.PI / 2);
    const outerMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const fillGeo = new THREE.CircleGeometry(radius, 36);
    fillGeo.rotateX(-Math.PI / 2);
    const fillMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const group = new THREE.Group();
    group.position.set(center.x, 0.06, center.z);
    const outer = new THREE.Mesh(outerGeo, outerMat);
    const fill = new THREE.Mesh(fillGeo, fillMat);
    fill.scale.setScalar(0.05);
    group.add(outer, fill);
    this.scene.add(group);

    this.effects.push({
      object: group,
      age: 0,
      life: duration,
      onUpdate: (t) => {
        fill.scale.setScalar(Math.max(0.05, t));
        fillMat.opacity = 0.15 + t * 0.28;
      },
    });
  }

  public update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 9;
      const t = p.age / p.life;
      p.mesh.scale.setScalar(p.baseScale * (1 - t));
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.age += dt;
      if (fx.age >= fx.life) {
        this.disposeObject(fx.object);
        this.scene.remove(fx.object);
        this.effects.splice(i, 1);
        continue;
      }
      fx.onUpdate(Math.min(1, fx.age / fx.life), dt);
    }
  }

  public clear(): void {
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles.length = 0;
    for (const fx of this.effects) {
      this.disposeObject(fx.object);
      this.scene.remove(fx.object);
    }
    this.effects.length = 0;
  }

  private disposeObject(obj: THREE.Object3D): void {
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    });
  }
}
