import * as THREE from 'three';
import type {
  CombatWorldAPI,
  ExpandingRingWaveConfig,
  GroundZoneConfig,
  ProjectileConfig,
  SweepingBeamConfig,
} from './CombatTypes';
import { clipBeamAgainstPillars, testAttackShapeVsCapsule } from '@/physics/SpatialSolver';
import { createShockwaveRingMaterial } from '@/vfx/CombatShaders';

interface ActiveProjectile {
  cfg: ProjectileConfig;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  traveled: number;
  hitIds: Set<string>;
  mesh: THREE.Object3D | null;
}

interface ActiveGroundZone {
  cfg: GroundZoneConfig;
  age: number;
  mesh: THREE.Group | null;
}

interface ActiveRingWave {
  cfg: ExpandingRingWaveConfig;
  currentRadius: number;
  hitIds: Set<string>;
  mesh: THREE.Mesh | null;
  mat: THREE.ShaderMaterial | null;
}

interface ActiveSweepingBeam {
  cfg: SweepingBeamConfig;
  age: number;
  tickCooldown: number;
  meshGroup: THREE.Group | null;
  outerMesh: THREE.Mesh | null;
  coreMesh: THREE.Mesh | null;
}

export class ProjectileManager {
  private readonly scene: THREE.Scene | null;
  private readonly projectiles: ActiveProjectile[] = [];
  private readonly zones: ActiveGroundZone[] = [];
  private readonly ringWaves: ActiveRingWave[] = [];
  private readonly sweepingBeams: ActiveSweepingBeam[] = [];

  constructor(scene: THREE.Scene | null) {
    this.scene = scene;
  }

  public spawnProjectile(cfg: ProjectileConfig): void {
    const dir = cfg.direction.clone().normalize();
    let mesh: THREE.Object3D | null = null;

    if (this.scene) {
      mesh = this.createProjectileMesh(cfg);
      mesh.position.copy(cfg.origin);
      mesh.lookAt(cfg.origin.clone().add(dir));
      this.scene.add(mesh);
    }

    this.projectiles.push({
      cfg,
      position: cfg.origin.clone(),
      velocity: dir.multiplyScalar(cfg.speed),
      traveled: 0,
      hitIds: new Set(),
      mesh,
    });
  }

  public spawnGroundZone(cfg: GroundZoneConfig): void {
    let mesh: THREE.Group | null = null;
    if (this.scene) {
      mesh = new THREE.Group();
      mesh.position.set(cfg.center.x, 0.06, cfg.center.z);

      const ringGeo = new THREE.RingGeometry(cfg.radius - 0.16, cfg.radius, 40);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: cfg.colorHex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const innerGeo = new THREE.CircleGeometry(cfg.radius, 36);
      innerGeo.rotateX(-Math.PI / 2);
      const innerMat = new THREE.MeshBasicMaterial({
        color: cfg.colorHex,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      mesh.add(new THREE.Mesh(ringGeo, ringMat), new THREE.Mesh(innerGeo, innerMat));
      this.scene.add(mesh);
    }

    this.zones.push({ cfg, age: 0, mesh });
  }

  public spawnRingWave(cfg: ExpandingRingWaveConfig): void {
    let mesh: THREE.Mesh | null = null;
    let mat: THREE.ShaderMaterial | null = null;
    if (this.scene) {
      const geo = new THREE.PlaneGeometry(2, 2);
      geo.rotateX(-Math.PI / 2);
      mat = createShockwaveRingMaterial(cfg.colorHex);
      mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cfg.center.x, 0.14, cfg.center.z);
      mesh.scale.setScalar(cfg.startRadius);
      this.scene.add(mesh);
    }

    this.ringWaves.push({
      cfg,
      currentRadius: cfg.startRadius,
      hitIds: new Set(),
      mesh,
      mat,
    });
  }

  public spawnSweepingBeam(cfg: SweepingBeamConfig): void {
    let meshGroup: THREE.Group | null = null;
    let outerMesh: THREE.Mesh | null = null;
    let coreMesh: THREE.Mesh | null = null;

    if (this.scene) {
      meshGroup = new THREE.Group();
      const outerGeo = new THREE.CylinderGeometry(cfg.radius, cfg.radius, 1, 12, 1, true);
      outerGeo.translate(0, 0.5, 0);
      outerGeo.rotateX(-Math.PI / 2);
      const outerMat = new THREE.MeshBasicMaterial({
        color: cfg.colorHex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });

      const coreGeo = new THREE.CylinderGeometry(cfg.radius * 0.42, cfg.radius * 0.42, 1, 8);
      coreGeo.translate(0, 0.5, 0);
      coreGeo.rotateX(-Math.PI / 2);
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      outerMesh = new THREE.Mesh(outerGeo, outerMat);
      coreMesh = new THREE.Mesh(coreGeo, coreMat);
      meshGroup.add(outerMesh, coreMesh);
      this.scene.add(meshGroup);
    }

    this.sweepingBeams.push({
      cfg,
      age: 0,
      tickCooldown: 0,
      meshGroup,
      outerMesh,
      coreMesh,
    });
  }

  private createProjectileMesh(cfg: ProjectileConfig): THREE.Object3D {
    const mat = new THREE.MeshBasicMaterial({
      color: cfg.colorHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
    });

    if (cfg.shape === 'crescent') {
      const geo = new THREE.RingGeometry(cfg.radius * 0.55, cfg.radius * 1.15, 18, 1, -Math.PI * 0.42, Math.PI * 0.84);
      geo.rotateX(-Math.PI / 2);
      geo.rotateY(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mat.side = THREE.DoubleSide;
      return mesh;
    }

    if (cfg.shape === 'kunai') {
      const group = new THREE.Group();
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.72, 4), mat);
      blade.rotation.x = Math.PI / 2;
      group.add(blade);
      return group;
    }

    if (cfg.shape === 'meteor') {
      const group = new THREE.Group();
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(cfg.radius, 0), mat);
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(cfg.radius * 0.55, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
      );
      group.add(rock, core);
      return group;
    }

    const group = new THREE.Group();
    const outer = new THREE.Mesh(new THREE.SphereGeometry(cfg.radius, 14, 14), mat);
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(cfg.radius * 0.5, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    group.add(outer, core);
    return group;
  }

  public update(dt: number, world: CombatWorldAPI): void {
    this.updateProjectiles(dt, world);
    this.updateGroundZones(dt, world);
    this.updateRingWaves(dt, world);
    this.updateSweepingBeams(dt, world);
  }

  private updateProjectiles(dt: number, world: CombatWorldAPI): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (p.cfg.gravity) {
        p.velocity.y -= p.cfg.gravity * dt;
      }

      const step = p.velocity.clone().multiplyScalar(dt);
      p.position.add(step);
      p.traveled += step.length();

      if (p.mesh) {
        p.mesh.position.copy(p.position);
        if (p.cfg.shape === 'meteor') {
          p.mesh.rotation.x += dt * 6;
          p.mesh.rotation.y += dt * 4;
        }
      }

      let destroy = false;

      if (p.position.y <= 0.12) {
        p.position.y = 0.12;
        destroy = true;
      }

      if (Math.hypot(p.position.x, p.position.z) > world.arenaRadius + 1.5 || p.traveled >= p.cfg.maxRange) {
        destroy = true;
      }

      if (!destroy) {
        for (const pillar of world.pillars) {
          if (p.position.y <= pillar.height) {
            const dist = Math.hypot(p.position.x - pillar.x, p.position.z - pillar.z);
            if (dist <= pillar.radius + p.cfg.radius * 0.65) {
              destroy = true;
              break;
            }
          }
        }
      }

      const target = world.getOpponentOf(p.cfg.owner);
      if (!destroy && target && target.isAlive && !p.hitIds.has(target.id)) {
        const hit = testAttackShapeVsCapsule(
          { kind: 'sphere', center: p.position, radius: p.cfg.radius },
          target.body,
        );
        if (hit) {
          p.hitIds.add(target.id);
          if (p.cfg.explodeRadius) {
            destroy = true;
          } else {
            const dir = p.velocity.clone().setY(0).normalize();
            const payload = {
              ...p.cfg.payload,
              knockback: p.cfg.payload.knockback.clone().lengthSq() > 0
                ? p.cfg.payload.knockback
                : dir.multiplyScalar(4.5),
            };
            world.applyShapeHit(
              p.cfg.owner,
              { kind: 'sphere', center: p.position, radius: p.cfg.radius + 0.35 },
              payload,
            );
            if (!p.cfg.piercing) {
              destroy = true;
            }
          }
        }
      }

      if (destroy) {
        if (p.cfg.explodeRadius && p.cfg.explodeRadius > 0) {
          world.vfx?.spawnShockwave(p.position, p.cfg.colorHex, p.cfg.explodeRadius, 0.36);
          world.vfx?.spawnBurst(p.position, p.cfg.colorHex, 24, 9.5, 1.25);
          world.audio?.playExplosion();
          world.addCameraShake(0.28, 0.24);
          world.applyShapeHit(
            p.cfg.owner,
            { kind: 'sphere', center: p.position, radius: p.cfg.explodeRadius },
            p.cfg.payload,
          );
        } else {
          world.vfx?.spawnBurst(p.position, p.cfg.colorHex, 8, 5, 0.7);
        }

        this.removeMesh(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateGroundZones(dt: number, world: CombatWorldAPI): void {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.age += dt;

      if (z.mesh) {
        z.mesh.rotation.y += dt * 1.9;
        const pulse = 1 + Math.sin(z.age * 12) * 0.04;
        z.mesh.scale.set(pulse, 1, pulse);
      }

      const enemy = world.getOpponentOf(z.cfg.owner);
      if (enemy && enemy.isAlive) {
        const dx = z.cfg.center.x - enemy.body.position.x;
        const dz = z.cfg.center.z - enemy.body.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= z.cfg.radius + enemy.body.radius) {
          enemy.applyExternalSlow(z.cfg.slowFactor, 0.15);
          if (z.cfg.pullStrength > 0 && dist > 0.35) {
            enemy.body.position.x += (dx / dist) * z.cfg.pullStrength * dt;
            enemy.body.position.z += (dz / dist) * z.cfg.pullStrength * dt;
          }
        }
      }

      if (z.age >= z.cfg.duration) {
        world.vfx?.spawnShockwave(z.cfg.center, z.cfg.colorHex, z.cfg.radius * 1.15, 0.38);
        world.vfx?.spawnBurst(
          z.cfg.center.clone().add(new THREE.Vector3(0, 0.6, 0)),
          z.cfg.colorHex,
          28,
          10.5,
          1.3,
        );
        world.audio?.playExplosion();
        world.addCameraShake(0.32, 0.25);
        world.applyShapeHit(
          z.cfg.owner,
          { kind: 'sphere', center: z.cfg.center.clone().add(new THREE.Vector3(0, 0.8, 0)), radius: z.cfg.radius },
          z.cfg.detonatePayload,
        );

        this.removeMesh(z.mesh);
        this.zones.splice(i, 1);
      }
    }
  }

  private updateRingWaves(dt: number, world: CombatWorldAPI): void {
    for (let i = this.ringWaves.length - 1; i >= 0; i--) {
      const w = this.ringWaves[i];
      w.currentRadius += w.cfg.expandSpeed * dt;

      if (w.mesh && w.mat) {
        w.mesh.scale.setScalar(w.currentRadius);
        const progress = (w.currentRadius - w.cfg.startRadius) / Math.max(0.1, w.cfg.maxRadius - w.cfg.startRadius);
        w.mat.uniforms.uOpacity.value = Math.max(0, 1 - progress * 0.75);
      }

      const target = world.getOpponentOf(w.cfg.owner);
      if (target && target.isAlive && !w.hitIds.has(target.id)) {
        const dist = Math.hypot(
          target.body.position.x - w.cfg.center.x,
          target.body.position.z - w.cfg.center.z,
        );
        const inRingBand = Math.abs(dist - w.currentRadius) <= w.cfg.thickness * 0.5 + target.body.radius * 0.5;
        // Jumping above maxHitHeight cleanly jumps over the ground wave!
        if (inRingBand && target.body.position.y <= w.cfg.maxHitHeight) {
          w.hitIds.add(target.id);
          target.receiveHit(w.cfg.payload, w.cfg.owner, world);
        }
      }

      if (w.currentRadius >= w.cfg.maxRadius) {
        this.removeMesh(w.mesh);
        this.ringWaves.splice(i, 1);
      }
    }
  }

  private updateSweepingBeams(dt: number, world: CombatWorldAPI): void {
    for (let i = this.sweepingBeams.length - 1; i >= 0; i--) {
      const b = this.sweepingBeams[i];
      b.age += dt;
      b.tickCooldown -= dt;

      if (!b.cfg.owner.isAlive || b.cfg.owner.state === 'STAGGERED' || b.age >= b.cfg.duration) {
        this.removeMesh(b.meshGroup);
        this.sweepingBeams.splice(i, 1);
        continue;
      }

      const progress = b.age / b.cfg.duration;
      const currentYaw = b.cfg.startYaw + b.cfg.sweepAngleRad * progress;
      b.cfg.owner.facingYaw = currentYaw;

      const start = b.cfg.owner.centerWorldPos.clone();
      const dir = new THREE.Vector3(-Math.sin(currentYaw), 0, -Math.cos(currentYaw)).normalize();
      const clippedLen = clipBeamAgainstPillars(start, dir, b.cfg.length, world.pillars, 0.14);

      if (b.meshGroup && b.outerMesh && b.coreMesh) {
        b.meshGroup.position.copy(start);
        b.meshGroup.rotation.y = currentYaw;
        b.outerMesh.scale.set(1, 1, clippedLen);
        b.coreMesh.scale.set(1, 1, clippedLen);
      }

      if (b.tickCooldown <= 0) {
        b.tickCooldown = b.cfg.tickInterval;
        world.applyShapeHit(
          b.cfg.owner,
          { kind: 'beam', start, direction: dir, length: b.cfg.length, radius: b.cfg.radius },
          b.cfg.payload,
        );
      }
    }
  }

  public clear(): void {
    for (const p of this.projectiles) this.removeMesh(p.mesh);
    this.projectiles.length = 0;
    for (const z of this.zones) this.removeMesh(z.mesh);
    this.zones.length = 0;
    for (const w of this.ringWaves) this.removeMesh(w.mesh);
    this.ringWaves.length = 0;
    for (const b of this.sweepingBeams) this.removeMesh(b.meshGroup);
    this.sweepingBeams.length = 0;
  }

  private removeMesh(obj: THREE.Object3D | null): void {
    if (!obj || !this.scene) return;
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    });
    this.scene.remove(obj);
  }
}
