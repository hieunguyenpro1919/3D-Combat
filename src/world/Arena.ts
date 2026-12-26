import * as THREE from 'three';
import type { CylinderObstacle } from '@/physics/CollisionTypes';
import type { EnvironmentLightingConfig } from '@/core/Renderer';

export type ArenaMapId = 'school' | 'underground' | 'ruins';

export interface ArenaMapMetadata {
  id: ArenaMapId;
  name: string;
  shortName: string;
  radius: number;
  description: string;
  lighting: EnvironmentLightingConfig;
}

export const ARENA_MAPS: Record<ArenaMapId, ArenaMapMetadata> = {
  school: {
    id: 'school',
    name: 'Sân Đấu Trường Học',
    shortName: 'Trường Học',
    radius: 23.0,
    description: 'Sân thể chất kẻ vạch buổi chiều nắng nhẹ, có dãy lớp học, hàng rào & bồn cây.',
    lighting: {
      skyColor: 0x7ab4e8,
      fogColor: 0x9ac8f0,
      fogDensity: 0.0085,
      hemiSky: 0xdbeafe,
      hemiGround: 0x64748b,
      hemiIntensity: 1.05,
      sunColor: 0xfff3d6,
      sunIntensity: 2.1,
      sunPos: [22, 34, 18],
      rimColor: 0x93c5fd,
      rimIntensity: 0.5,
      bloomStrength: 0.38,
      exposure: 1.02,
    },
  },
  underground: {
    id: 'underground',
    name: 'Sàn Đấu Underground',
    shortName: 'Underground',
    radius: 20.5,
    description: 'Hầm đấu ngầm chật & kịch tính với lồng thép, đèn neon đỏ-vàng & thùng container.',
    lighting: {
      skyColor: 0x101218,
      fogColor: 0x16141d,
      fogDensity: 0.017,
      hemiSky: 0x9ca3af,
      hemiGround: 0x271e1a,
      hemiIntensity: 0.72,
      sunColor: 0xffd1a3,
      sunIntensity: 1.65,
      sunPos: [10, 22, 8],
      rimColor: 0xf43f5e,
      rimIntensity: 0.85,
      bloomStrength: 0.58,
      exposure: 1.12,
    },
  },
  ruins: {
    id: 'ruins',
    name: 'Bãi Đổ Nát (Rộng Nhất)',
    shortName: 'Bãi Đổ Nát',
    radius: 31.0,
    description: 'Chiến trường hoàng hôn siêu rộng (31m) đầy tường sập, cột đá gãy & bụi cát.',
    lighting: {
      skyColor: 0xc27b5c,
      fogColor: 0xa66b58,
      fogDensity: 0.0095,
      hemiSky: 0xfed7aa,
      hemiGround: 0x573b2c,
      hemiIntensity: 0.92,
      sunColor: 0xffc38c,
      sunIntensity: 2.25,
      sunPos: [-28, 19, -22],
      rimColor: 0x7c3aed,
      rimIntensity: 0.55,
      bloomStrength: 0.44,
      exposure: 1.06,
    },
  },
};

export const ARENA_MAP_LIST: readonly ArenaMapMetadata[] = [
  ARENA_MAPS.school,
  ARENA_MAPS.underground,
  ARENA_MAPS.ruins,
];

export class Arena {
  public static RADIUS = 23.0;

  public readonly group = new THREE.Group();
  public pillars: CylinderObstacle[] = [];
  public currentMapId: ArenaMapId = 'school';
  public radius = 23.0;

  private readonly contentGroup = new THREE.Group();
  private accentMaterials: THREE.MeshStandardMaterial[] = [];
  private barrierMaterial: THREE.MeshBasicMaterial | null = null;
  private dustPoints: THREE.Points | null = null;
  private rotatingDecor: THREE.Object3D[] = [];
  private elapsed = 0;

  constructor(initialMap: ArenaMapId = 'school') {
    this.group.add(this.contentGroup);
    this.loadMap(initialMap);
  }

  public getLightingConfig(): EnvironmentLightingConfig {
    return ARENA_MAPS[this.currentMapId].lighting;
  }

  public loadMap(mapId: ArenaMapId): EnvironmentLightingConfig {
    this.clearContent();
    this.currentMapId = mapId;
    const meta = ARENA_MAPS[mapId];
    this.radius = meta.radius;
    Arena.RADIUS = meta.radius;

    if (mapId === 'school') {
      this.buildSchoolArena(meta.radius);
    } else if (mapId === 'underground') {
      this.buildUndergroundArena(meta.radius);
    } else {
      this.buildRuinsArena(meta.radius);
    }

    return meta.lighting;
  }

  private clearContent(): void {
    this.contentGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.contentGroup.clear();
    this.pillars = [];
    this.accentMaterials = [];
    this.barrierMaterial = null;
    this.dustPoints = null;
    this.rotatingDecor = [];
  }

  // ==================== MAP 1: SÂN ĐẤU TRƯỜNG HỌC ====================
  private buildSchoolArena(r: number): void {
    // Painted outdoor concrete/sports court floor
    const courtTex = this.createSchoolCourtTexture();
    const floorGeo = new THREE.CylinderGeometry(r + 6, r + 6, 1.2, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      map: courtTex,
      roughness: 0.78,
      metalness: 0.06,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.6;
    floor.receiveShadow = true;
    this.contentGroup.add(floor);

    // Subtle ground surround grass skirt
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x3b7a47, roughness: 0.92 });
    const grass = new THREE.Mesh(new THREE.RingGeometry(r + 2.2, 95, 48), grassMat);
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = -0.02;
    grass.receiveShadow = true;
    this.contentGroup.add(grass);

    // Chain-link schoolyard fence posts & subtle barrier
    this.buildBoundaryRing(r, 0x94a3b8, 0.05, 2.6);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.4 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.5, roughness: 0.5 });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.2, 6), postMat);
      p.position.set(Math.cos(a) * r, 1.6, Math.sin(a) * r);
      p.castShadow = true;
      this.contentGroup.add(p);

      // Top rail bar segment
      const rail = new THREE.Mesh(new THREE.BoxGeometry((2 * Math.PI * r) / 24 + 0.15, 0.1, 0.1), railMat);
      rail.position.set(Math.cos(a + Math.PI / 24) * r, 3.1, Math.sin(a + Math.PI / 24) * r);
      rail.rotation.y = -(a + Math.PI / 24) + Math.PI / 2;
      this.contentGroup.add(rail);
    }

    // 4 Concrete Schoolyard Lamp/Cover Pillars (clear of Z spawn line)
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72 });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.65,
    });
    this.accentMaterials.push(stripeMat);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const px = Math.cos(ang) * 12.2;
      const pz = Math.sin(ang) * 12.2;
      this.pillars.push({ x: px, z: pz, radius: 1.15, height: 5.8 });

      const g = new THREE.Group();
      g.position.set(px, 0, pz);
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.65, 2.2), postMat);
      base.position.y = 0.32;
      base.castShadow = true;
      base.receiveShadow = true;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 5.2, 8), pillarMat);
      shaft.position.y = 2.9;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.32, 8), stripeMat);
      band.position.y = 2.2;
      g.add(base, shaft, band);
      this.contentGroup.add(g);
    }

    // School Classroom Buildings on 2 sides (classic cream walls + blue window grid + terracotta roof)
    this.buildSchoolBuilding(0, -37, 0, 38, 12);
    this.buildSchoolBuilding(-39, 0, Math.PI / 2, 32, 10);

    // Stylized Trees around the courtyard
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e8b57, roughness: 0.8 });
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + 0.25;
      const tx = Math.cos(ang) * (r + 5.5 + (i % 2) * 2.5);
      const tz = Math.sin(ang) * (r + 5.5 + (i % 2) * 2.5);
      if (Math.abs(tx) < 7 && Math.abs(tz) > r) continue; // Keep card display clear
      const tg = new THREE.Group();
      tg.position.set(tx, 0, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 2.8, 6), trunkMat);
      trunk.position.y = 1.4;
      trunk.castShadow = true;
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2 + (i % 2) * 0.5, 0), leafMat);
      crown.position.y = 4.2;
      crown.castShadow = true;
      tg.add(trunk, crown);
      this.contentGroup.add(tg);
    }

    // Light afternoon dust/pollen motes
    this.buildDust(r + 12, 0xfff8dc, 120, 0.11, 0.45);
  }

  private buildSchoolBuilding(x: number, z: number, rotY: number, width: number, height: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf1ece1, roughness: 0.85 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x993a2e, roughness: 0.72 });
    const winMat = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      roughness: 0.18,
      metalness: 0.55,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, 8), wallMat);
    body.position.y = height / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 1.2, 0.85, 9.2), roofMat);
    roof.position.y = height + 0.4;
    g.add(roof);

    // Rows of classroom windows
    const cols = Math.floor(width / 4.2);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < cols; col++) {
        const wx = -width / 2 + 2.4 + col * 4.2;
        const wy = 3.2 + row * 4.2;
        const win = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.0, 0.2), winMat);
        win.position.set(wx, wy, 4.05);
        g.add(win);
      }
    }
    this.contentGroup.add(g);
  }

  private createSchoolCourtTexture(): THREE.CanvasTexture {
    const size = 1024;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;

    ctx.fillStyle = '#536275';
    ctx.fillRect(0, 0, size, size);

    // Subtle concrete noise speckles
    for (let i = 0; i < 6500; i++) {
      const a = 0.03 + Math.random() * 0.05;
      ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
      ctx.fillRect(Math.random() * size, Math.random() * size, 3, 3);
    }

    // Court center inner blue circle + green sports court paint
    ctx.fillStyle = '#2d6a8e';
    ctx.fillRect(140, 140, size - 280, size - 280);

    ctx.strokeStyle = 'rgba(248, 250, 252, 0.88)';
    ctx.lineWidth = 8;
    ctx.strokeRect(148, 148, size - 296, size - 296);

    // Center line & circle
    ctx.beginPath();
    ctx.moveTo(148, size / 2);
    ctx.lineTo(size - 148, size / 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 118, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#fbbf24';
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  // ==================== MAP 2: SÀN ĐẤU UNDERGROUND ====================
  private buildUndergroundArena(r: number): void {
    const tex = this.createUndergroundTexture();
    const floorMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.82,
      metalness: 0.18,
    });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(r + 8, r + 8, 1.4, 48), floorMat);
    floor.position.y = -0.7;
    floor.receiveShadow = true;
    this.contentGroup.add(floor);

    // Glowing octagon steel fighting ring rim
    const neonMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xf43f5e,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    this.accentMaterials.push(neonMat);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.22, 10, 64), neonMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.08;
    this.contentGroup.add(rim);

    this.buildBoundaryRing(r, 0xf43f5e, 0.08, 2.4);

    // Enclosing concrete bunker wall ring
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x262933, roughness: 0.88, side: THREE.BackSide });
    const bunkerWall = new THREE.Mesh(new THREE.CylinderGeometry(r + 7.5, r + 7.5, 16, 24, 1, true), wallMat);
    bunkerWall.position.y = 7.8;
    this.contentGroup.add(bunkerWall);

    // Overhead steel girder ring & warm spotlight bars
    const girderMat = new THREE.MeshStandardMaterial({ color: 0x1e2028, metalness: 0.78, roughness: 0.42 });
    const upperRing = new THREE.Mesh(new THREE.TorusGeometry(r + 2, 0.55, 8, 32), girderMat);
    upperRing.rotation.x = Math.PI / 2;
    upperRing.position.y = 12.5;
    this.contentGroup.add(upperRing);

    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b5,
      emissive: 0xffb347,
      emissiveIntensity: 2.2,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const px = Math.cos(a) * 11.4;
      const pz = Math.sin(a) * 11.4;
      this.pillars.push({ x: px, z: pz, radius: 1.15, height: 6.2 });

      const g = new THREE.Group();
      g.position.set(px, 0, pz);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 12.5, 8), girderMat);
      col.position.y = 6.25;
      col.castShadow = true;
      col.receiveShadow = true;
      const hazard = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.08, 8, 20), neonMat);
      hazard.rotation.x = Math.PI / 2;
      hazard.position.y = 2.4;
      const lightBar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2.2, 0.25), lampMat);
      lightBar.position.set(0, 7.5, 0);
      g.add(col, hazard, lightBar);
      this.contentGroup.add(g);
    }

    // Shipping crates / barrels around perimeter outside arena
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x5b3423, roughness: 0.78 });
    const crateAlt = new THREE.MeshStandardMaterial({ color: 0x264152, roughness: 0.72 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.35;
      const cx = Math.cos(a) * (r + 4.2);
      const cz = Math.sin(a) * (r + 4.2);
      if (Math.abs(cx) < 6.5) continue; // Keep card holograms visible
      const crate = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.6 + (i % 2) * 1.4, 2.2), i % 2 === 0 ? crateMat : crateAlt);
      crate.position.set(cx, 1.3 + (i % 2) * 0.7, cz);
      crate.rotation.y = -a + Math.PI / 2;
      crate.castShadow = true;
      this.contentGroup.add(crate);
    }

    this.buildDust(r + 6, 0xff9e80, 150, 0.1, 0.5);
  }

  private createUndergroundTexture(): THREE.CanvasTexture {
    const size = 1024;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    const cx = size / 2;
    const cy = size / 2;

    const grad = ctx.createRadialGradient(cx, cy, 40, cx, cy, cx);
    grad.addColorStop(0, '#3a3b42');
    grad.addColorStop(0.65, '#25262d');
    grad.addColorStop(1, '#16171d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Painted fighting ring & hazard chevrons
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.78)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 380, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
    ctx.lineWidth = 6;
    ctx.setLineDash([28, 18]);
    ctx.beginPath();
    ctx.arc(cx, cy, 190, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Cracks & grit
    for (let i = 0; i < 4500; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(Math.random() * size, Math.random() * size, 3, 3);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  // ==================== MAP 3: BÃI ĐỔ NÁT (RỘNG NHẤT - 31m) ====================
  private buildRuinsArena(r: number): void {
    const tex = this.createRuinsTexture();
    const floorMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.94,
      metalness: 0.04,
    });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(r + 12, r + 14, 1.4, 64), floorMat);
    floor.position.y = -0.7;
    floor.receiveShadow = true;
    this.contentGroup.add(floor);

    // Expansive desert/rubble ground plane outside
    const wasteMat = new THREE.MeshStandardMaterial({ color: 0x6b4c3b, roughness: 0.98 });
    const waste = new THREE.Mesh(new THREE.RingGeometry(r + 8, 130, 48), wasteMat);
    waste.rotation.x = -Math.PI / 2;
    waste.position.y = -0.04;
    waste.receiveShadow = true;
    this.contentGroup.add(waste);

    this.buildBoundaryRing(r, 0xfb923c, 0.055, 2.2);

    // 8 Broken Ruin Cover Pillars spaced wide across the 31m battlefield
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x7c6a5c, roughness: 0.92 });
    const rustMat = new THREE.MeshStandardMaterial({ color: 0x5c3626, roughness: 0.85, metalness: 0.35 });
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xf97316,
      emissiveIntensity: 0.75,
    });
    this.accentMaterials.push(emberMat);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const dist = i % 2 === 0 ? 14.5 : 21.5;
      const px = Math.cos(a) * dist;
      const pz = Math.sin(a) * dist;
      const h = 4.2 + (i % 3) * 1.4;
      this.pillars.push({ x: px, z: pz, radius: 1.45, height: h });

      const g = new THREE.Group();
      g.position.set(px, 0, pz);
      const col = new THREE.Mesh(new THREE.BoxGeometry(2.6, h, 2.4), stoneMat);
      col.position.y = h / 2;
      col.rotation.y = a;
      col.castShadow = true;
      col.receiveShadow = true;
      const rebar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.8, 0.18), rustMat);
      rebar.position.set(0.4, h + 0.6, -0.3);
      rebar.rotation.z = 0.25;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.35, 2.6), stoneMat);
      slab.position.set(0.2, 0.25, 0.3);
      slab.rotation.x = 0.12;
      g.add(col, rebar, slab);
      this.contentGroup.add(g);
    }

    // Distant Collapsed City Walls & Skewed Monoliths
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const dist = r + 10 + (i % 3) * 7;
      const wx = Math.cos(a) * dist;
      const wz = Math.sin(a) * dist;
      if (Math.abs(wx) < 7 && Math.abs(wz) > r) continue;
      const h = 9 + (i % 4) * 5;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(5.5 + (i % 3) * 3, h, 3.2), i % 2 === 0 ? stoneMat : rustMat);
      wall.position.set(wx, h * 0.42, wz);
      wall.rotation.y = a + 0.2;
      wall.rotation.z = ((i % 2) * 2 - 1) * 0.1;
      wall.castShadow = true;
      this.contentGroup.add(wall);
    }

    this.buildDust(r + 16, 0xffd2a1, 220, 0.15, 0.55);
  }

  private createRuinsTexture(): THREE.CanvasTexture {
    const size = 1024;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    const cx = size / 2;
    const cy = size / 2;

    const grad = ctx.createRadialGradient(cx, cy, 40, cx, cy, cx);
    grad.addColorStop(0, '#8d725d');
    grad.addColorStop(0.6, '#715645');
    grad.addColorStop(1, '#584134');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Cracked concrete lines
    ctx.strokeStyle = 'rgba(42, 28, 20, 0.42)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 60, cy + Math.sin(a) * 60);
      ctx.lineTo(cx + Math.cos(a + 0.15) * 280, cy + Math.sin(a + 0.15) * 280);
      ctx.lineTo(cx + Math.cos(a - 0.08) * 480, cy + Math.sin(a - 0.08) * 480);
      ctx.stroke();
    }

    // Sand & pebble speckles
    for (let i = 0; i < 7500; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,220,180,0.06)' : 'rgba(30,18,12,0.08)';
      ctx.fillRect(Math.random() * size, Math.random() * size, 3, 3);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  private buildBoundaryRing(r: number, colorHex: number, opacity: number, height: number): void {
    const geo = new THREE.CylinderGeometry(r, r, height, 64, 1, true);
    this.barrierMaterial = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(geo, this.barrierMaterial);
    ring.position.y = height / 2;
    this.contentGroup.add(ring);
  }

  private buildDust(spreadR: number, colorHex: number, count: number, size: number, opacity: number): void {
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const rr = Math.sqrt(Math.random()) * spreadR;
      const theta = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(theta) * rr;
      positions[i * 3 + 1] = 0.4 + Math.random() * 10;
      positions[i * 3 + 2] = Math.sin(theta) * rr;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: colorHex,
      size,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.contentGroup.add(this.dustPoints);
  }

  public setThemeColor(hexColor: number): void {
    for (const m of this.accentMaterials) {
      m.emissive.setHex(hexColor);
    }
    if (this.barrierMaterial) {
      this.barrierMaterial.color.setHex(hexColor);
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;
    if (this.dustPoints) {
      this.dustPoints.rotation.y += dt * 0.025;
    }
    for (let i = 0; i < this.rotatingDecor.length; i++) {
      this.rotatingDecor[i].rotation.y += dt * 0.8;
    }
    void this.elapsed;
  }
}
