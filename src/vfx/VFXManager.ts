import * as THREE from 'three';
import {
  createEnergySlashMaterial,
  createGroundCrackMaterial,
  createHologramCardMaterial,
  createShockwaveRingMaterial,
} from './CombatShaders';

interface PooledParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  gravity: number;
  baseScale: number;
  color: THREE.Color;
}

interface PooledLight {
  light: THREE.PointLight;
  age: number;
  life: number;
  peakIntensity: number;
}

interface TransientEffect {
  object: THREE.Object3D;
  sharedGeo?: boolean;
  age: number;
  life: number;
  onUpdate: (t: number, dt: number) => void;
}

const MAX_SPARKS = 280;
const MAX_ORBS = 120;
const LIGHT_POOL_SIZE = 3;
const MAX_TRANSIENT_EFFECTS = 44;

export class VFXManager {
  private readonly scene: THREE.Scene;

  // InstancedMesh particle pools (ONLY 2 draw calls total for ALL particles in the game!)
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly sparkPool: PooledParticle[] = [];
  private sparkCursor = 0;

  private readonly orbMesh: THREE.InstancedMesh;
  private readonly orbPool: PooledParticle[] = [];
  private orbCursor = 0;

  // Fixed PointLight pool kept permanently in scene so Three.js NEVER recompiles shaders mid-combat!
  private readonly lightPool: PooledLight[] = [];
  private lightCursor = 0;

  // Shared geometries & scratch math objects (zero GC allocations per frame)
  private readonly sharedPlaneGeo: THREE.PlaneGeometry;
  private readonly sharedCardGeo: THREE.PlaneGeometry;
  private readonly dummyObj = new THREE.Object3D();
  private readonly tmpVec = new THREE.Vector3();
  private readonly zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

  private readonly effects: TransientEffect[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // 1. Velocity-stretched spark needle pool
    const sparkGeo = new THREE.ConeGeometry(0.065, 0.56, 4);
    sparkGeo.rotateX(Math.PI / 2);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparkMesh.setMatrixAt(i, this.zeroMat);
      this.sparkMesh.setColorAt(i, new THREE.Color(0xffffff));
      this.sparkPool.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        life: 0.3,
        gravity: 12,
        baseScale: 1,
        color: new THREE.Color(0xffffff),
      });
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.sparkMesh);

    // 2. Orb / charge particle pool
    const orbGeo = new THREE.OctahedronGeometry(0.11, 0);
    const orbMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.orbMesh = new THREE.InstancedMesh(orbGeo, orbMat, MAX_ORBS);
    this.orbMesh.frustumCulled = false;
    this.orbMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX_ORBS; i++) {
      this.orbMesh.setMatrixAt(i, this.zeroMat);
      this.orbMesh.setColorAt(i, new THREE.Color(0xffffff));
      this.orbPool.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        life: 0.3,
        gravity: 0,
        baseScale: 1,
        color: new THREE.Color(0xffffff),
      });
    }
    this.orbMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.orbMesh);

    // 3. Permanent PointLight pool (NUM_POINT_LIGHTS stays constant forever -> ZERO shader stalls!)
    for (let i = 0; i < LIGHT_POOL_SIZE; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 14, 1.6);
      light.position.set(0, -100, 0);
      this.scene.add(light);
      this.lightPool.push({
        light,
        age: 0,
        life: 0.001,
        peakIntensity: 0,
      });
    }

    // 4. Shared reusable geometries
    this.sharedPlaneGeo = new THREE.PlaneGeometry(2, 2);
    this.sharedPlaneGeo.rotateX(-Math.PI / 2);
    this.sharedCardGeo = new THREE.PlaneGeometry(2.3, 3.45);
  }

  /** Reuses a permanent pooled PointLight — 0 allocations, 0 shader recompilation! */
  public spawnImpactLight(origin: THREE.Vector3, colorHex: number, intensity = 24, distance = 12, duration = 0.24): void {
    const slot = this.lightPool[this.lightCursor];
    this.lightCursor = (this.lightCursor + 1) % LIGHT_POOL_SIZE;
    slot.light.color.setHex(colorHex);
    slot.light.position.set(origin.x, origin.y + 0.9, origin.z);
    slot.light.distance = distance;
    slot.light.intensity = intensity;
    slot.peakIntensity = intensity;
    slot.age = 0;
    slot.life = Math.max(0.05, duration);
  }

  private pushEffect(fx: TransientEffect): void {
    if (this.effects.length >= MAX_TRANSIENT_EFFECTS) {
      const oldest = this.effects.shift()!;
      this.disposeObject(oldest.object, Boolean(oldest.sharedGeo));
      this.scene.remove(oldest.object);
    }
    this.effects.push(fx);
  }

  /** Rising translucent vertical energy pillar for Ultimates & heavy ground slams */
  public spawnEnergyPillar(origin: THREE.Vector3, colorHex: number, radius = 1.8, height = 10, duration = 0.52): void {
    const group = new THREE.Group();
    group.position.set(origin.x, 0, origin.z);

    const outerMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const outerGeo = new THREE.CylinderGeometry(radius * 0.72, radius * 1.15, height, 18, 1, true);
    outerGeo.translate(0, height * 0.5, 0);
    const innerGeo = new THREE.CylinderGeometry(radius * 0.26, radius * 0.45, height, 12, 1, true);
    innerGeo.translate(0, height * 0.5, 0);

    group.add(new THREE.Mesh(outerGeo, outerMat), new THREE.Mesh(innerGeo, innerMat));
    this.scene.add(group);

    this.pushEffect({
      object: group,
      age: 0,
      life: duration,
      onUpdate: (t) => {
        const shrink = 1 + t * 0.45;
        group.scale.set(shrink, 1 + t * 0.3, shrink);
        outerMat.opacity = 0.72 * Math.pow(1 - t, 1.5);
        innerMat.opacity = 0.85 * Math.pow(1 - t, 2.0);
      },
    });
  }

  public spawnBurst(
    origin: THREE.Vector3,
    colorHex: number,
    count = 16,
    speed = 7.5,
    scale = 1.0,
    gravity = 12,
  ): void {
    if (count >= 16) {
      this.spawnImpactLight(origin, colorHex, Math.min(34, count * 1.1), 11, 0.24);
    }

    for (let i = 0; i < count; i++) {
      const isOrb = i % 4 === 0;
      const pool = isOrb ? this.orbPool : this.sparkPool;
      const mesh = isOrb ? this.orbMesh : this.sparkMesh;
      const idx = isOrb ? this.orbCursor : this.sparkCursor;
      if (isOrb) this.orbCursor = (this.orbCursor + 1) % MAX_ORBS;
      else this.sparkCursor = (this.sparkCursor + 1) % MAX_SPARKS;

      const p = pool[idx];
      p.active = true;
      p.pos.copy(origin);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = speed * (0.45 + Math.random() * 0.9);
      p.vel.set(
        Math.sin(phi) * Math.cos(theta) * spd,
        Math.abs(Math.cos(phi)) * spd * 0.85 + 1.8,
        Math.sin(phi) * Math.sin(theta) * spd,
      );
      p.age = 0;
      p.life = 0.24 + Math.random() * 0.28;
      p.gravity = gravity;
      p.baseScale = scale * (0.65 + Math.random() * 0.85);
      p.color.setHex(i % 3 === 0 ? 0xffffff : colorHex);
      mesh.setColorAt(idx, p.color);
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  /** Inward-sucking energy charge particles for heavy windups & Ultimates */
  public spawnChargeAura(origin: THREE.Vector3, colorHex: number, count = 16, radius = 2.4): void {
    for (let i = 0; i < count; i++) {
      const idx = this.orbCursor;
      this.orbCursor = (this.orbCursor + 1) % MAX_ORBS;
      const p = this.orbPool[idx];

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      this.tmpVec.set(
        Math.sin(phi) * Math.cos(theta) * radius,
        Math.cos(phi) * radius * 0.7,
        Math.sin(phi) * Math.sin(theta) * radius,
      );

      p.active = true;
      p.pos.copy(origin).add(this.tmpVec);
      p.life = 0.28 + Math.random() * 0.14;
      p.vel.copy(this.tmpVec).multiplyScalar(-1 / p.life);
      p.age = 0;
      p.gravity = 0;
      p.baseScale = 0.75 + Math.random() * 0.5;
      p.color.setHex(i % 3 === 0 ? 0xffffff : colorHex);
      this.orbMesh.setColorAt(idx, p.color);
    }
    if (this.orbMesh.instanceColor) this.orbMesh.instanceColor.needsUpdate = true;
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

    this.pushEffect({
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
    const mat = createShockwaveRingMaterial(colorHex);
    const mesh = new THREE.Mesh(this.sharedPlaneGeo, mat);
    mesh.position.set(origin.x, origin.y + yOffset, origin.z);
    mesh.scale.setScalar(0.2);
    this.scene.add(mesh);

    this.pushEffect({
      object: mesh,
      sharedGeo: true,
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

  /** Glowing procedural fracture decal + rising energy pillar for Earthshatter & Heavy Slams */
  public spawnGroundCrack(
    origin: THREE.Vector3,
    radius: number,
    colorHex: number,
    duration = 1.9,
  ): void {
    const mat = createGroundCrackMaterial(colorHex);
    const mesh = new THREE.Mesh(this.sharedPlaneGeo, mat);
    mesh.position.set(origin.x, 0.04, origin.z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.scale.setScalar(radius);
    this.scene.add(mesh);

    this.pushEffect({
      object: mesh,
      sharedGeo: true,
      age: 0,
      life: duration,
      onUpdate: (t) => {
        mat.uniforms.uProgress.value = t;
      },
    });

    if (radius >= 2.8) {
      this.spawnEnergyPillar(origin, colorHex, Math.min(3.2, radius * 0.42), 6.5 + radius * 0.9, 0.52);
      this.spawnImpactLight(origin, colorHex, 32, 16, 0.34);
    }
  }

  /** Double-layered GLSL Energy-noise crescent slash arc with pooled hit-flash light */
  public spawnSlashArc(
    origin: THREE.Vector3,
    facingYaw: number,
    colorHex: number,
    radius = 2.5,
    tiltZ = 0,
    duration = 0.22,
  ): void {
    const group = new THREE.Group();
    group.position.copy(origin);
    group.rotation.order = 'YXZ';
    group.rotation.y = facingYaw;
    group.rotation.z = tiltZ;

    const outerGeo = this.createPolarArcGeometry(radius * 0.46, radius, Math.PI * 1.02, 24);
    const outerMat = createEnergySlashMaterial(colorHex);
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);

    const innerGeo = this.createPolarArcGeometry(radius * 0.28, radius * 0.72, Math.PI * 0.85, 18);
    const innerMat = createEnergySlashMaterial(0xffffff);
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.position.y = 0.04;

    group.add(outerMesh, innerMesh);
    this.scene.add(group);

    this.spawnImpactLight(origin, colorHex, 14, 8, 0.14);

    this.pushEffect({
      object: group,
      age: 0,
      life: duration,
      onUpdate: (t) => {
        outerMat.uniforms.uProgress.value = t;
        innerMat.uniforms.uProgress.value = Math.min(1, t * 1.15);
        group.scale.setScalar(1 + t * 0.22);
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
    group.add(new THREE.Mesh(geo, mat), new THREE.Mesh(coreGeo, coreMat));

    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
    group.position.copy(mid);
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    this.scene.add(group);

    this.spawnImpactLight(mid, colorHex, 22, 15, 0.24);

    this.pushEffect({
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
    this.pushEffect({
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
    const mat = createHologramCardMaterial(cardTexture, accentHex);
    mat.uniforms.uUltFlash.value = 0.85;
    const mesh = new THREE.Mesh(this.sharedCardGeo, mat);

    const backDir = new THREE.Vector3(Math.sin(facingYaw), 0, Math.cos(facingYaw));
    mesh.position.copy(origin).addScaledVector(backDir, 1.35).add(new THREE.Vector3(0, 2.2, 0));
    mesh.rotation.y = facingYaw;
    mesh.scale.setScalar(0.35);
    this.scene.add(mesh);

    this.pushEffect({
      object: mesh,
      sharedGeo: true,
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
    const outerGeo = new THREE.RingGeometry(radius - 0.14, radius, 36);
    outerGeo.rotateX(-Math.PI / 2);
    const outerMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const fillGeo = new THREE.CircleGeometry(radius, 32);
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

    this.pushEffect({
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
    // Update InstancedMesh particle pools in 2 compact loops
    this.updateParticlePool(this.sparkPool, this.sparkMesh, dt, true);
    this.updateParticlePool(this.orbPool, this.orbMesh, dt, false);

    // Update fixed PointLight pool
    for (const slot of this.lightPool) {
      if (slot.light.intensity <= 0) continue;
      slot.age += dt;
      if (slot.age >= slot.life) {
        slot.light.intensity = 0;
        slot.light.position.y = -100;
      } else {
        const t = slot.age / slot.life;
        slot.light.intensity = slot.peakIntensity * Math.pow(1 - t, 2);
      }
    }

    // Update transient mesh/shader effects
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.age += dt;
      if (fx.age >= fx.life) {
        this.disposeObject(fx.object, Boolean(fx.sharedGeo));
        this.scene.remove(fx.object);
        this.effects.splice(i, 1);
        continue;
      }
      fx.onUpdate(Math.min(1, fx.age / fx.life), dt);
    }
  }

  private updateParticlePool(
    pool: PooledParticle[],
    mesh: THREE.InstancedMesh,
    dt: number,
    stretchToVel: boolean,
  ): void {
    let dirty = false;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      dirty = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        mesh.setMatrixAt(i, this.zeroMat);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      const s = p.baseScale * (1 - p.age / p.life);
      this.dummyObj.position.copy(p.pos);
      if (stretchToVel && p.vel.lengthSq() > 0.05) {
        this.tmpVec.copy(p.pos).add(p.vel);
        this.dummyObj.lookAt(this.tmpVec);
      } else {
        this.dummyObj.rotation.set(p.age * 6, p.age * 8, 0);
      }
      this.dummyObj.scale.setScalar(Math.max(0.01, s));
      this.dummyObj.updateMatrix();
      mesh.setMatrixAt(i, this.dummyObj.matrix);
    }
    if (dirty) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public clear(): void {
    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparkPool[i].active = false;
      this.sparkMesh.setMatrixAt(i, this.zeroMat);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_ORBS; i++) {
      this.orbPool[i].active = false;
      this.orbMesh.setMatrixAt(i, this.zeroMat);
    }
    this.orbMesh.instanceMatrix.needsUpdate = true;

    for (const slot of this.lightPool) {
      slot.light.intensity = 0;
      slot.light.position.y = -100;
    }

    for (const fx of this.effects) {
      this.disposeObject(fx.object, Boolean(fx.sharedGeo));
      this.scene.remove(fx.object);
    }
    this.effects.length = 0;
  }

  private disposeObject(obj: THREE.Object3D, skipGeometry: boolean): void {
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (!skipGeometry) child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    });
  }
}
