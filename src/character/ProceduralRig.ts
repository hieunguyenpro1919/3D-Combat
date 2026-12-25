import * as THREE from 'three';

export type ArchetypeId = 'vanguard' | 'arcanist' | 'phantom' | 'boss_warden';

export interface ArchetypeVisualStyle {
  id: ArchetypeId;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  scale?: number;
}

/** Creates a beveled trapezoidal armor plate via ExtrudeGeometry */
function createBeveledChestGeo(topW: number, botW: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-botW * 0.5, 0);
  shape.lineTo(botW * 0.5, 0);
  shape.lineTo(topW * 0.5, height);
  shape.lineTo(-topW * 0.5, height);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

/** Tapered stylized limb segment (hexagonal beveled prism) */
function createLimbGeo(topR: number, botR: number, len: number): THREE.CylinderGeometry {
  return new THREE.CylinderGeometry(topR, botR, len, 6);
}

export class ProceduralRig {
  public readonly root = new THREE.Group();
  public readonly pelvis = new THREE.Group();
  public readonly torso = new THREE.Group();
  public readonly head = new THREE.Group();

  public readonly shoulderL = new THREE.Group();
  public readonly elbowL = new THREE.Group();
  public readonly shoulderR = new THREE.Group();
  public readonly elbowR = new THREE.Group();

  public readonly hipL = new THREE.Group();
  public readonly kneeL = new THREE.Group();
  public readonly hipR = new THREE.Group();
  public readonly kneeR = new THREE.Group();

  public readonly weaponMountR = new THREE.Group();
  public readonly weaponMountL = new THREE.Group();

  public readonly weaponBaseR = new THREE.Object3D();
  public readonly weaponTipR = new THREE.Object3D();
  public readonly weaponBaseL = new THREE.Object3D();
  public readonly weaponTipL = new THREE.Object3D();

  public aegisShieldMesh: THREE.Mesh | null = null;
  public markIndicatorRing: THREE.Mesh;

  private readonly bodyMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly glowMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly floatingRunes: THREE.Object3D[] = [];
  private readonly clothSegments: THREE.Group[] = [];
  private hitFlashTimer = 0;
  private elapsed = 0;
  private readonly accentHex: number;

  constructor(style: ArchetypeVisualStyle) {
    this.accentHex = style.accentColor;

    if (style.scale && style.scale !== 1) {
      this.root.scale.setScalar(style.scale);
    }

    const armorMat = new THREE.MeshStandardMaterial({
      color: style.primaryColor,
      roughness: 0.32,
      metalness: 0.72,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: style.secondaryColor,
      roughness: 0.52,
      metalness: 0.42,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.24,
      metalness: 0.88,
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: style.accentColor,
      emissive: style.accentColor,
      emissiveIntensity: 2.5,
      roughness: 0.15,
      metalness: 0.1,
    });
    const whiteCoreMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 2.0,
      roughness: 0.1,
    });

    this.bodyMaterials.push(armorMat, darkMat, trimMat);
    this.glowMaterials.push(glowMat);

    // Hierarchy setup
    this.root.add(this.pelvis);
    this.pelvis.position.y = 0.92;

    this.pelvis.add(this.torso);
    this.torso.position.y = 0.14;

    this.torso.add(this.head);
    this.head.position.y = 0.57;

    const shoulderWidth =
      style.id === 'boss_warden' ? 0.44 : style.id === 'vanguard' ? 0.37 : style.id === 'phantom' ? 0.29 : 0.32;
    this.torso.add(this.shoulderL);
    this.shoulderL.position.set(-shoulderWidth, 0.43, 0);
    this.shoulderL.add(this.elbowL);
    this.elbowL.position.set(0, -0.32, 0);
    this.elbowL.add(this.weaponMountL);
    this.weaponMountL.position.set(0, -0.3, 0);

    this.torso.add(this.shoulderR);
    this.shoulderR.position.set(shoulderWidth, 0.43, 0);
    this.shoulderR.add(this.elbowR);
    this.elbowR.position.set(0, -0.32, 0);
    this.elbowR.add(this.weaponMountR);
    this.weaponMountR.position.set(0, -0.3, 0);

    this.pelvis.add(this.hipL);
    this.hipL.position.set(-0.16, -0.05, 0);
    this.hipL.add(this.kneeL);
    this.kneeL.position.set(0, -0.42, 0);

    this.pelvis.add(this.hipR);
    this.hipR.position.set(0.16, -0.05, 0);
    this.hipR.add(this.kneeR);
    this.kneeR.position.set(0, -0.42, 0);

    this.buildSculptedCoreBody(style, armorMat, darkMat, trimMat, glowMat, whiteCoreMat);
    this.buildArchetypeSpecifics(style, armorMat, darkMat, trimMat, glowMat, whiteCoreMat);

    // Shadow Mark indicator ring
    const markGeo = new THREE.TorusGeometry(0.64, 0.036, 8, 28);
    markGeo.rotateX(Math.PI / 2);
    const markMat = new THREE.MeshBasicMaterial({
      color: 0xfb7185,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    });
    this.markIndicatorRing = new THREE.Mesh(markGeo, markMat);
    this.markIndicatorRing.position.y = 1.1;
    this.markIndicatorRing.visible = false;
    this.root.add(this.markIndicatorRing);
  }

  private addShadowMesh(
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos?: [number, number, number],
  ): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  private buildClothChain(parent: THREE.Object3D, width: number, colorHex: number, opacity: number, segments = 4): void {
    let currParent = parent;
    const segLen = 0.24;
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.85,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      roughness: 0.35,
    });

    for (let i = 0; i < segments; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(0, i === 0 ? 0.46 : -segLen, i === 0 ? 0.17 : 0);
      const w = width * (1 - i * 0.14);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(w, segLen * 1.08), mat);
      plate.position.set(0, -segLen * 0.5, 0);
      pivot.add(plate);
      currParent.add(pivot);
      this.clothSegments.push(pivot);
      currParent = pivot;
    }
  }

  private buildSculptedCoreBody(
    style: ArchetypeVisualStyle,
    armorMat: THREE.Material,
    darkMat: THREE.Material,
    trimMat: THREE.Material,
    glowMat: THREE.Material,
    whiteCoreMat: THREE.Material,
  ): void {
    // Sculpted Pelvis & Belt Buckle
    this.addShadowMesh(this.pelvis, createBeveledChestGeo(0.38, 0.26, 0.2, 0.22), darkMat, [0, -0.09, 0]);
    this.addShadowMesh(this.pelvis, new THREE.BoxGeometry(0.14, 0.08, 0.28), trimMat, [0, 0.04, -0.02]);
    this.addShadowMesh(this.pelvis, new THREE.OctahedronGeometry(0.045, 0), glowMat, [0, 0.04, -0.16]);

    // Beveled V-tapered Armored Chest
    const topW = style.id === 'boss_warden' ? 0.68 : style.id === 'vanguard' ? 0.58 : style.id === 'phantom' ? 0.44 : 0.48;
    const botW = topW * 0.66;
    this.addShadowMesh(this.torso, createBeveledChestGeo(topW, botW, 0.5, 0.24), armorMat, [0, 0.02, 0]);
    // Collar trim
    this.addShadowMesh(this.torso, new THREE.TorusGeometry(0.14, 0.032, 8, 16), trimMat, [0, 0.52, 0]).rotation.x = Math.PI / 2;
    // Dual-layer glowing chest reactor core
    this.addShadowMesh(this.torso, new THREE.OctahedronGeometry(0.115, 0), glowMat, [0, 0.31, -0.15]);
    this.addShadowMesh(this.torso, new THREE.OctahedronGeometry(0.06, 0), whiteCoreMat, [0, 0.31, -0.17]);

    // Sculpted Angular Helmet + Glowing Visor (-Z forward)
    this.addShadowMesh(this.head, new THREE.CylinderGeometry(0.135, 0.16, 0.29, 6), armorMat, [0, 0.15, 0]);
    this.addShadowMesh(this.head, new THREE.BoxGeometry(0.24, 0.055, 0.08), glowMat, [0, 0.16, -0.12]);
    this.addShadowMesh(this.head, new THREE.BoxGeometry(0.18, 0.025, 0.085), whiteCoreMat, [0, 0.16, -0.13]);

    // Articulated Ball Joints (Shoulders, Elbows, Knees)
    const jointGeo = new THREE.SphereGeometry(0.085, 10, 10);
    this.addShadowMesh(this.shoulderL, jointGeo, trimMat);
    this.addShadowMesh(this.shoulderR, jointGeo, trimMat);
    this.addShadowMesh(this.elbowL, new THREE.SphereGeometry(0.068, 8, 8), trimMat);
    this.addShadowMesh(this.elbowR, new THREE.SphereGeometry(0.068, 8, 8), trimMat);
    this.addShadowMesh(this.kneeL, new THREE.SphereGeometry(0.082, 8, 8), trimMat);
    this.addShadowMesh(this.kneeR, new THREE.SphereGeometry(0.082, 8, 8), trimMat);

    // Tapered Armored Arms + Forearm Vambraces
    this.addShadowMesh(this.shoulderL, createLimbGeo(0.082, 0.068, 0.3), darkMat, [0, -0.16, 0]);
    this.addShadowMesh(this.elbowL, createLimbGeo(0.075, 0.06, 0.28), armorMat, [0, -0.15, 0]);
    this.addShadowMesh(this.shoulderR, createLimbGeo(0.082, 0.068, 0.3), darkMat, [0, -0.16, 0]);
    this.addShadowMesh(this.elbowR, createLimbGeo(0.075, 0.06, 0.28), armorMat, [0, -0.15, 0]);

    // Tapered Armored Legs + Greaves + Sabatons
    this.addShadowMesh(this.hipL, createLimbGeo(0.105, 0.082, 0.4), darkMat, [0, -0.21, 0]);
    this.addShadowMesh(this.kneeL, createLimbGeo(0.088, 0.072, 0.42), armorMat, [0, -0.22, 0]);
    this.addShadowMesh(this.kneeL, new THREE.BoxGeometry(0.14, 0.08, 0.24), trimMat, [0, -0.42, -0.04]);

    this.addShadowMesh(this.hipR, createLimbGeo(0.105, 0.082, 0.4), darkMat, [0, -0.21, 0]);
    this.addShadowMesh(this.kneeR, createLimbGeo(0.088, 0.072, 0.42), armorMat, [0, -0.22, 0]);
    this.addShadowMesh(this.kneeR, new THREE.BoxGeometry(0.14, 0.08, 0.24), trimMat, [0, -0.42, -0.04]);
  }

  private buildArchetypeSpecifics(
    style: ArchetypeVisualStyle,
    armorMat: THREE.Material,
    darkMat: THREE.Material,
    trimMat: THREE.Material,
    glowMat: THREE.Material,
    whiteCoreMat: THREE.Material,
  ): void {
    if (style.id === 'vanguard') {
      // Layered Beveled Pauldrons + Glowing Trim
      const pauldronGeo = createBeveledChestGeo(0.32, 0.22, 0.22, 0.28);
      this.addShadowMesh(this.shoulderL, pauldronGeo, armorMat, [-0.07, -0.05, 0]).rotation.z = 0.25;
      this.addShadowMesh(this.shoulderR, pauldronGeo, armorMat, [0.07, -0.05, 0]).rotation.z = -0.25;
      this.addShadowMesh(this.head, new THREE.BoxGeometry(0.05, 0.2, 0.38), glowMat, [0, 0.32, 0]);

      // Flowing half-cape
      this.buildClothChain(this.torso, 0.42, style.accentColor, 0.55, 4);

      // Multi-tier Energy Greatsword
      const hilt = this.addShadowMesh(this.weaponMountR, new THREE.CylinderGeometry(0.032, 0.032, 0.38, 8), darkMat);
      hilt.rotation.x = Math.PI / 2;
      this.addShadowMesh(this.weaponMountR, createBeveledChestGeo(0.42, 0.24, 0.11, 0.09), trimMat, [0, -0.05, -0.2]);
      this.addShadowMesh(this.weaponMountR, new THREE.BoxGeometry(0.16, 0.045, 1.56), glowMat, [0, 0, -1.0]);
      this.addShadowMesh(this.weaponMountR, new THREE.BoxGeometry(0.06, 0.055, 1.48), whiteCoreMat, [0, 0, -0.98]);
      const tip = this.addShadowMesh(this.weaponMountR, new THREE.ConeGeometry(0.11, 0.28, 4), glowMat, [0, 0, -1.9]);
      tip.rotation.x = -Math.PI / 2;

      this.weaponBaseR.position.set(0, 0, -0.24);
      this.weaponTipR.position.set(0, 0, -2.0);
      this.weaponMountR.add(this.weaponBaseR, this.weaponTipR);

      // Holographic Aegis Hex Shield
      const shieldGeo = new THREE.CylinderGeometry(0.64, 0.64, 0.06, 6);
      shieldGeo.rotateZ(Math.PI / 2);
      const shieldMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      this.aegisShieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
      this.aegisShieldMesh.position.set(-0.15, -0.05, -0.15);
      this.aegisShieldMesh.visible = false;
      this.elbowL.add(this.aegisShieldMesh);
    } else if (style.id === 'arcanist') {
      // Crystal Crown Horns & Floating Waist Tassets
      const hornL = this.addShadowMesh(this.head, new THREE.ConeGeometry(0.055, 0.28, 5), glowMat, [-0.13, 0.34, 0]);
      hornL.rotation.z = 0.32;
      const hornR = this.addShadowMesh(this.head, new THREE.ConeGeometry(0.055, 0.28, 5), glowMat, [0.13, 0.34, 0]);
      hornR.rotation.z = -0.32;

      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const flap = this.addShadowMesh(this.pelvis, createBeveledChestGeo(0.18, 0.12, 0.56, 0.03), armorMat);
        flap.position.set(Math.cos(ang) * 0.24, -0.58, Math.sin(ang) * 0.24);
        flap.rotation.y = -ang + Math.PI / 2;
        flap.rotation.x = 0.16;
      }

      this.buildClothChain(this.torso, 0.34, style.accentColor, 0.48, 4);

      // Orbiting Arcane Halo Ring + 3 Floating Crystals
      const haloGroup = new THREE.Group();
      haloGroup.position.set(0, 0.44, 0.3);
      haloGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.026, 8, 28), glowMat));
      haloGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.015, 6, 20), trimMat));
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2;
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), glowMat);
        shard.position.set(Math.cos(ang) * 0.48, Math.sin(ang) * 0.48, 0);
        haloGroup.add(shard);
      }
      this.torso.add(haloGroup);
      this.floatingRunes.push(haloGroup);

      // Multi-ring Crystalline Staff
      const shaft = this.addShadowMesh(this.weaponMountR, new THREE.CylinderGeometry(0.028, 0.022, 1.72, 8), darkMat, [0, 0, -0.48]);
      shaft.rotation.x = Math.PI / 2;
      const headRing = this.addShadowMesh(this.weaponMountR, new THREE.TorusGeometry(0.22, 0.025, 8, 20), trimMat, [0, 0, -1.42]);
      const headCrystal = this.addShadowMesh(this.weaponMountR, new THREE.OctahedronGeometry(0.14, 0), glowMat, [0, 0, -1.42]);
      this.floatingRunes.push(headRing, headCrystal);

      this.weaponBaseR.position.set(0, 0, -1.15);
      this.weaponTipR.position.set(0, 0, -1.58);
      this.weaponMountR.add(this.weaponBaseR, this.weaponTipR);
    } else if (style.id === 'phantom') {
      // Sleek Assassin Hood Crest + 4-Segment Energy Scarf
      this.addShadowMesh(this.head, new THREE.ConeGeometry(0.17, 0.2, 6), darkMat, [0, 0.33, 0.04]).rotation.x = -0.35;
      this.buildClothChain(this.torso, 0.25, style.accentColor, 0.85, 4);

      // Dual Multi-layer Curved Energy Daggers
      for (const [mount, base, tip] of [
        [this.weaponMountR, this.weaponBaseR, this.weaponTipR],
        [this.weaponMountL, this.weaponBaseL, this.weaponTipL],
      ] as const) {
        this.addShadowMesh(mount, new THREE.BoxGeometry(0.075, 0.04, 0.86), glowMat, [0, 0, -0.4]);
        this.addShadowMesh(mount, new THREE.BoxGeometry(0.03, 0.048, 0.82), whiteCoreMat, [0, 0, -0.4]);
        const tipCone = this.addShadowMesh(mount, new THREE.ConeGeometry(0.055, 0.22, 4), glowMat, [0, 0, -0.92]);
        tipCone.rotation.x = -Math.PI / 2;
        base.position.set(0, 0, -0.05);
        tip.position.set(0, 0, -0.98);
        mount.add(base, tip);
      }
    } else {
      // BOSS: OBSIDIAN WARDEN — Towering horned sovereign with floating crown monoliths & colossal Halberd
      const pauldronGeo = createBeveledChestGeo(0.42, 0.28, 0.28, 0.34);
      this.addShadowMesh(this.shoulderL, pauldronGeo, armorMat, [-0.1, -0.02, 0]).rotation.z = 0.35;
      this.addShadowMesh(this.shoulderR, pauldronGeo, armorMat, [0.1, -0.02, 0]).rotation.z = -0.35;

      // Twin obsidian horns + orbiting crown monoliths
      const hornL = this.addShadowMesh(this.head, new THREE.ConeGeometry(0.075, 0.44, 5), glowMat, [-0.16, 0.4, 0]);
      hornL.rotation.z = 0.42;
      const hornR = this.addShadowMesh(this.head, new THREE.ConeGeometry(0.075, 0.44, 5), glowMat, [0.16, 0.4, 0]);
      hornR.rotation.z = -0.42;

      const bossHalo = new THREE.Group();
      bossHalo.position.set(0, 0.56, 0.36);
      bossHalo.add(new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.038, 8, 32), glowMat));
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.28, 4), glowMat);
        spike.position.set(Math.cos(ang) * 0.72, Math.sin(ang) * 0.72, 0);
        spike.rotation.z = ang - Math.PI / 2;
        bossHalo.add(spike);
      }
      this.torso.add(bossHalo);
      this.floatingRunes.push(bossHalo);
      this.buildClothChain(this.torso, 0.56, style.accentColor, 0.65, 4);

      // Colossal Obsidian Halberd / Greatsword
      const pole = this.addShadowMesh(this.weaponMountR, new THREE.CylinderGeometry(0.042, 0.036, 2.5, 8), darkMat, [0, 0, -0.95]);
      pole.rotation.x = Math.PI / 2;
      this.addShadowMesh(this.weaponMountR, new THREE.BoxGeometry(0.28, 0.06, 1.35), glowMat, [0.06, 0, -1.78]);
      this.addShadowMesh(this.weaponMountR, new THREE.BoxGeometry(0.09, 0.075, 1.25), whiteCoreMat, [0.04, 0, -1.76]);
      const halberdTip = this.addShadowMesh(this.weaponMountR, new THREE.ConeGeometry(0.14, 0.45, 4), glowMat, [0, 0, -2.55]);
      halberdTip.rotation.x = -Math.PI / 2;

      this.weaponBaseR.position.set(0, 0, -0.95);
      this.weaponTipR.position.set(0, 0, -2.72);
      this.weaponMountR.add(this.weaponBaseR, this.weaponTipR);
    }

    if (!this.weaponBaseL.parent) {
      this.weaponMountL.add(this.weaponBaseL, this.weaponTipL);
    }
  }

  /** Dynamically recolors glowing emissive channels (used for Boss Phase 2 Enrage) */
  public setAccentColor(colorHex: number): void {
    for (const mat of this.glowMaterials) {
      mat.color.setHex(colorHex);
      mat.emissive.setHex(colorHex);
      mat.emissiveIntensity = 3.2;
    }
  }

  public triggerHitFlash(durationSec = 0.11): void {
    this.hitFlashTimer = durationSec;
    for (const mat of this.bodyMaterials) {
      mat.emissive.setHex(0xffffff);
      mat.emissiveIntensity = 1.6;
    }
  }

  public setSuperArmorGlow(active: boolean, colorHex?: number): void {
    if (this.hitFlashTimer > 0) return;
    for (const mat of this.bodyMaterials) {
      if (active) {
        mat.emissive.setHex(colorHex ?? this.accentHex);
        mat.emissiveIntensity = 0.65;
      } else {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    }
  }

  public getWeaponWorldSegment(hand: 'R' | 'L' = 'R'): { base: THREE.Vector3; tip: THREE.Vector3 } {
    const base = new THREE.Vector3();
    const tip = new THREE.Vector3();
    if (hand === 'R') {
      this.weaponBaseR.getWorldPosition(base);
      this.weaponTipR.getWorldPosition(tip);
    } else {
      this.weaponBaseL.getWorldPosition(base);
      this.weaponTipL.getWorldPosition(tip);
    }
    return { base, tip };
  }

  public updateVisualEffects(dt: number, moveSpeed: number): void {
    this.elapsed += dt;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      if (this.hitFlashTimer <= 0) {
        for (const mat of this.bodyMaterials) {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      }
    }

    for (const r of this.floatingRunes) {
      r.rotation.z += dt * 1.6;
      r.rotation.y += dt * 0.9;
    }

    // Multi-segment trailing cloth simulation
    for (let i = 0; i < this.clothSegments.length; i++) {
      const seg = this.clothSegments[i];
      const wave = Math.sin(this.elapsed * (6.5 + moveSpeed * 1.2) - i * 0.85) * (0.1 + i * 0.04);
      const windLift = i === 0 ? 0.34 + Math.min(0.8, moveSpeed * 0.085) : 0.06 + Math.min(0.18, moveSpeed * 0.02);
      seg.rotation.x = windLift + wave;
      seg.rotation.z = Math.cos(this.elapsed * 4.8 - i * 0.6) * (0.04 + i * 0.025);
    }

    if (this.markIndicatorRing.visible) {
      this.markIndicatorRing.rotation.z += dt * 3.5;
      const s = 1 + Math.sin(this.elapsed * 9) * 0.08;
      this.markIndicatorRing.scale.set(s, s, s);
    }
  }
}
