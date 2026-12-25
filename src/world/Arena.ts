import * as THREE from 'three';
import type { CylinderObstacle } from '@/physics/CollisionTypes';

export class Arena {
  public static readonly RADIUS = 23.5;

  public readonly group = new THREE.Group();
  public readonly pillars: CylinderObstacle[] = [];

  private floorMaterial!: THREE.MeshStandardMaterial;
  private rimMaterial!: THREE.MeshStandardMaterial;
  private pillarGlowMaterial!: THREE.MeshStandardMaterial;
  private barrierMaterial!: THREE.MeshBasicMaterial;
  private dustMaterial!: THREE.PointsMaterial;
  private barrierRing!: THREE.Mesh;
  private dustPoints!: THREE.Points;
  private readonly pillarRings: THREE.Mesh[] = [];
  private elapsed = 0;

  constructor() {
    this.buildFloor();
    this.buildBoundaryBarrier();
    this.buildPillars();
    this.buildAmbientDust();
    this.buildOuterMonoliths();
  }

  private buildFloor(): void {
    const { diffuseTex, emissiveTex } = this.createProceduralRuneTextures();

    const floorGeo = new THREE.CylinderGeometry(Arena.RADIUS, Arena.RADIUS + 1.2, 1.4, 72);
    this.floorMaterial = new THREE.MeshStandardMaterial({
      map: diffuseTex,
      emissiveMap: emissiveTex,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 1.15,
      roughness: 0.62,
      metalness: 0.28,
    });

    const floorMesh = new THREE.Mesh(floorGeo, this.floorMaterial);
    floorMesh.position.y = -0.7;
    floorMesh.receiveShadow = true;
    this.group.add(floorMesh);

    // Outer metallic rim bevel
    const rimGeo = new THREE.TorusGeometry(Arena.RADIUS, 0.34, 16, 96);
    rimGeo.rotateX(Math.PI / 2);
    this.rimMaterial = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.45,
      metalness: 0.85,
      roughness: 0.25,
    });
    const rimMesh = new THREE.Mesh(rimGeo, this.rimMaterial);
    rimMesh.position.y = 0.02;
    this.group.add(rimMesh);
  }

  private createProceduralRuneTextures(): {
    diffuseTex: THREE.CanvasTexture;
    emissiveTex: THREE.CanvasTexture;
  } {
    const size = 1024;
    const diffCanvas = document.createElement('canvas');
    diffCanvas.width = size;
    diffCanvas.height = size;
    const dCtx = diffCanvas.getContext('2d')!;

    const emCanvas = document.createElement('canvas');
    emCanvas.width = size;
    emCanvas.height = size;
    const eCtx = emCanvas.getContext('2d')!;

    const cx = size / 2;
    const cy = size / 2;

    // Stone base gradient
    const grad = dCtx.createRadialGradient(cx, cy, 30, cx, cy, cx);
    grad.addColorStop(0, '#161f35');
    grad.addColorStop(0.65, '#0f1628');
    grad.addColorStop(1, '#090d19');
    dCtx.fillStyle = grad;
    dCtx.fillRect(0, 0, size, size);

    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, size, size);

    // Subtle stone tile radial lines & rings
    dCtx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    dCtx.lineWidth = 2;
    for (const r of [90, 180, 275, 370, 455]) {
      dCtx.beginPath();
      dCtx.arc(cx, cy, r, 0, Math.PI * 2);
      dCtx.stroke();
    }

    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      dCtx.beginPath();
      dCtx.moveTo(cx + Math.cos(ang) * 90, cy + Math.sin(ang) * 90);
      dCtx.lineTo(cx + Math.cos(ang) * 485, cy + Math.sin(ang) * 485);
      dCtx.stroke();
    }

    // Glowing arcane rune rings on emissive map
    eCtx.strokeStyle = '#38bdf8';
    eCtx.lineWidth = 4;
    for (const r of [115, 295, 468]) {
      eCtx.beginPath();
      eCtx.arc(cx, cy, r, 0, Math.PI * 2);
      eCtx.stroke();
    }

    // Geometric hexagram / star lines
    eCtx.strokeStyle = 'rgba(129, 140, 248, 0.85)';
    eCtx.lineWidth = 3;
    for (let offset = 0; offset < 2; offset++) {
      eCtx.beginPath();
      for (let i = 0; i <= 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + offset * (Math.PI / 6);
        const px = cx + Math.cos(ang) * 295;
        const py = cy + Math.sin(ang) * 295;
        if (i === 0) eCtx.moveTo(px, py);
        else eCtx.lineTo(px, py);
      }
      eCtx.stroke();
    }

    // Procedural rune glyphs around ring
    eCtx.strokeStyle = '#7dd3fc';
    eCtx.lineWidth = 2.5;
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2;
      const rx = cx + Math.cos(ang) * 320;
      const ry = cy + Math.sin(ang) * 320;
      eCtx.save();
      eCtx.translate(rx, ry);
      eCtx.rotate(ang + Math.PI / 2);
      eCtx.strokeRect(-7, -7, 14, 14);
      if (i % 2 === 0) {
        eCtx.beginPath();
        eCtx.moveTo(-7, 0);
        eCtx.lineTo(7, 0);
        eCtx.stroke();
      }
      eCtx.restore();
    }

    const diffuseTex = new THREE.CanvasTexture(diffCanvas);
    diffuseTex.anisotropy = 4;
    const emissiveTex = new THREE.CanvasTexture(emCanvas);
    emissiveTex.anisotropy = 4;
    return { diffuseTex, emissiveTex };
  }

  private buildBoundaryBarrier(): void {
    const geo = new THREE.CylinderGeometry(Arena.RADIUS, Arena.RADIUS, 2.2, 72, 1, true);
    this.barrierMaterial = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.07,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.barrierRing = new THREE.Mesh(geo, this.barrierMaterial);
    this.barrierRing.position.y = 1.1;
    this.group.add(this.barrierRing);
  }

  private buildPillars(): void {
    const pillarCount = 6;
    const ringRadius = 13.2;
    const pillarRadius = 1.25;
    const pillarHeight = 6.2;

    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.55,
      metalness: 0.35,
    });

    this.pillarGlowMaterial = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const glowMat = this.pillarGlowMaterial;

    for (let i = 0; i < pillarCount; i++) {
      // Offset by 30 deg so spawn line (Z axis) is completely clear
      const angle = (i / pillarCount) * Math.PI * 2 + Math.PI / 6;
      const px = Math.cos(angle) * ringRadius;
      const pz = Math.sin(angle) * ringRadius;

      this.pillars.push({
        x: px,
        z: pz,
        radius: pillarRadius,
        height: pillarHeight,
      });

      const pGroup = new THREE.Group();
      pGroup.position.set(px, 0, pz);

      const baseGeo = new THREE.CylinderGeometry(pillarRadius * 1.18, pillarRadius * 1.3, 0.7, 8);
      const baseMesh = new THREE.Mesh(baseGeo, stoneMat);
      baseMesh.position.y = 0.35;
      baseMesh.castShadow = true;
      baseMesh.receiveShadow = true;
      pGroup.add(baseMesh);

      const shaftGeo = new THREE.CylinderGeometry(pillarRadius * 0.94, pillarRadius, pillarHeight, 8);
      const shaftMesh = new THREE.Mesh(shaftGeo, stoneMat);
      shaftMesh.position.y = pillarHeight / 2;
      shaftMesh.castShadow = true;
      shaftMesh.receiveShadow = true;
      pGroup.add(shaftMesh);

      // Glowing floating rune band around pillar
      const bandGeo = new THREE.TorusGeometry(pillarRadius * 1.08, 0.075, 10, 24);
      bandGeo.rotateX(Math.PI / 2);
      const bandMesh = new THREE.Mesh(bandGeo, glowMat);
      bandMesh.position.y = 2.6;
      pGroup.add(bandMesh);
      this.pillarRings.push(bandMesh);

      // Floating crystal on top
      const crystalGeo = new THREE.OctahedronGeometry(0.55, 0);
      const crystalMesh = new THREE.Mesh(crystalGeo, glowMat);
      crystalMesh.position.y = pillarHeight + 0.85;
      pGroup.add(crystalMesh);
      this.pillarRings.push(crystalMesh);

      this.group.add(pGroup);
    }
  }

  private buildOuterMonoliths(): void {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x312e81,
      emissiveIntensity: 0.4,
      roughness: 0.7,
    });
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const dist = 36 + (i % 3) * 5;
      const h = 14 + (i % 4) * 5;
      const geo = new THREE.BoxGeometry(2.6, h, 2.6);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(Math.cos(ang) * dist, h * 0.35 - 4, Math.sin(ang) * dist);
      m.rotation.y = ang;
      m.rotation.z = 0.08 * ((i % 2) * 2 - 1);
      this.group.add(m);
    }
  }

  private buildAmbientDust(): void {
    const count = 260;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(Math.random()) * (Arena.RADIUS + 8);
      const theta = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = 0.4 + Math.random() * 11;
      positions[i * 3 + 2] = Math.sin(theta) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.dustMaterial = new THREE.PointsMaterial({
      color: 0x7dd3fc,
      size: 0.14,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geo, this.dustMaterial);
    this.group.add(this.dustPoints);
  }

  public setThemeColor(hexColor: number): void {
    this.floorMaterial.emissive.setHex(hexColor);
    this.rimMaterial.emissive.setHex(hexColor);
    this.pillarGlowMaterial.color.setHex(hexColor);
    this.pillarGlowMaterial.emissive.setHex(hexColor);
    this.barrierMaterial.color.setHex(hexColor);
    this.dustMaterial.color.setHex(hexColor);
  }

  public update(dt: number): void {
    this.elapsed += dt;
    this.floorMaterial.emissiveIntensity = 0.95 + Math.sin(this.elapsed * 1.8) * 0.25;
    this.dustPoints.rotation.y += dt * 0.03;

    for (let i = 0; i < this.pillarRings.length; i++) {
      const obj = this.pillarRings[i];
      obj.rotation.y += dt * (i % 2 === 0 ? 0.8 : -1.4);
      if (i % 2 === 1) {
        obj.position.y = 7.05 + Math.sin(this.elapsed * 2.4 + i) * 0.22;
      }
    }
  }
}

