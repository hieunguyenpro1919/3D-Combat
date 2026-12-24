import * as THREE from 'three';
import type { CombatWorldAPI, GroundZoneConfig, ProjectileConfig } from './CombatTypes';
import { testAttackShapeVsCapsule } from '@/physics/SpatialSolver';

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

export class ProjectileManager {
  private readonly scene: THREE.Scene | null;
  private readonly projectiles: ActiveProjectile[] = [];
  private readonly zones: ActiveGroundZone[] = [];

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

    this.zones.push({
      cfg,
      age: 0,
      mesh,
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

    // Default glowing orb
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
    // Update projectiles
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

      // Ground impact (especially for meteors)
      if (p.position.y <= 0.12) {
        p.position.y = 0.12;
        destroy = true;
      }

      // Arena boundary check
      if (Math.hypot(p.position.x, p.position.z) > world.arenaRadius + 1.5 || p.traveled >= p.cfg.maxRange) {
        destroy = true;
      }

      // Pillar collision check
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

      // Opponent collision check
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

    // Update ground zones (e.g. Arcanist Gravity Sigil)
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

  public clear(): void {
    for (const p of this.projectiles) this.removeMesh(p.mesh);
    this.projectiles.length = 0;
    for (const z of this.zones) this.removeMesh(z.mesh);
    this.zones.length = 0;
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

