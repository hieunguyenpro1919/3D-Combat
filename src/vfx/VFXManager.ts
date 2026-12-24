import * as THREE from 'three';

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

  public spawnShockwave(
    origin: THREE.Vector3,
    colorHex: number,
    maxRadius = 4.5,
    duration = 0.36,
    yOffset = 0.08,
  ): void {
    const geo = new THREE.RingGeometry(0.68, 1.0, 32);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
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
        mat.opacity = (1 - t) * 0.92;
      },
    });
  }

  public spawnSlashArc(
    origin: THREE.Vector3,
    facingYaw: number,
    colorHex: number,
    radius = 2.5,
    tiltZ = 0,
    duration = 0.18,
  ): void {
    const geo = new THREE.RingGeometry(radius * 0.62, radius, 24, 1, -Math.PI * 0.45, Math.PI * 0.9);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = facingYaw + Math.PI * 0.5;
    mesh.rotation.z = tiltZ;
    this.scene.add(mesh);

    this.effects.push({
      object: mesh,
      age: 0,
      life: duration,
      onUpdate: (t) => {
        mesh.scale.setScalar(1 + t * 0.25);
        mat.opacity = 1 - t;
      },
    });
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
      wireframe: false,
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

