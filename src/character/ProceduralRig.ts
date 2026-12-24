import * as THREE from 'three';

export type ArchetypeId = 'vanguard' | 'arcanist' | 'phantom';

export interface ArchetypeVisualStyle {
  id: ArchetypeId;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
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
  private readonly floatingRunes: THREE.Object3D[] = [];
  private scarfTail: THREE.Mesh | null = null;
  private hitFlashTimer = 0;
  private elapsed = 0;
  private readonly accentHex: number;

  constructor(style: ArchetypeVisualStyle) {
    this.accentHex = style.accentColor;

    const armorMat = new THREE.MeshStandardMaterial({
      color: style.primaryColor,
      roughness: 0.42,
      metalness: 0.58,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: style.secondaryColor,
      roughness: 0.55,
      metalness: 0.35,
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: style.accentColor,
      emissive: style.accentColor,
      emissiveIntensity: 2.3,
      roughness: 0.2,
      metalness: 0.1,
    });

    this.bodyMaterials.push(armorMat, darkMat);

    // Hierarchy setup
    this.root.add(this.pelvis);
    this.pelvis.position.y = 0.92;

    this.pelvis.add(this.torso);
    this.torso.position.y = 0.14;

    this.torso.add(this.head);
    this.head.position.y = 0.56;

    const shoulderWidth = style.id === 'vanguard' ? 0.36 : style.id === 'phantom' ? 0.28 : 0.31;
    this.torso.add(this.shoulderL);
    this.shoulderL.position.set(-shoulderWidth, 0.42, 0);
    this.shoulderL.add(this.elbowL);
    this.elbowL.position.set(0, -0.32, 0);
    this.elbowL.add(this.weaponMountL);
    this.weaponMountL.position.set(0, -0.3, 0);

    this.torso.add(this.shoulderR);
    this.shoulderR.position.set(shoulderWidth, 0.42, 0);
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

    // Build core humanoid geometry
    this.buildCoreBody(style, armorMat, darkMat, glowMat);
    this.buildArchetypeSpecifics(style, armorMat, darkMat, glowMat);

    // Shadow Mark ring indicator around waist (visible when marked by Phantom)
    const markGeo = new THREE.TorusGeometry(0.62, 0.035, 8, 28);
    markGeo.rotateX(Math.PI / 2);
    const markMat = new THREE.MeshBasicMaterial({
      color: 0xfb7185,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    });
    this.markIndicatorRing = new THREE.Mesh(markGeo, markMat);
    this.markIndicatorRing.position.y = 1.1;
    this.markIndicatorRing.visible = false;
    this.root.add(this.markIndicatorRing);
  }

  private addShadowMesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, pos?: [number, number, number]): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  private buildCoreBody(
    style: ArchetypeVisualStyle,
    armorMat: THREE.Material,
    darkMat: THREE.Material,
    glowMat: THREE.Material,
  ): void {
    // Pelvis
    this.addShadowMesh(this.pelvis, new THREE.BoxGeometry(0.36, 0.18, 0.24), darkMat, [0, 0, 0]);

    // Torso chest + glowing core
    const chestW = style.id === 'vanguard' ? 0.54 : style.id === 'phantom' ? 0.42 : 0.46;
    this.addShadowMesh(this.torso, new THREE.BoxGeometry(chestW, 0.5, 0.28), armorMat, [0, 0.26, 0]);
    this.addShadowMesh(this.torso, new THREE.OctahedronGeometry(0.11, 0), glowMat, [0, 0.3, -0.14]);

    // Head + glowing visor facing -Z (character local forward is -Z)
    this.addShadowMesh(this.head, new THREE.BoxGeometry(0.27, 0.3, 0.28), armorMat, [0, 0.14, 0]);
    this.addShadowMesh(this.head, new THREE.BoxGeometry(0.22, 0.065, 0.06), glowMat, [0, 0.15, -0.13]);

    // Arms
    this.addShadowMesh(this.shoulderL, new THREE.BoxGeometry(0.15, 0.32, 0.15), darkMat, [0, -0.16, 0]);
    this.addShadowMesh(this.elbowL, new THREE.BoxGeometry(0.13, 0.3, 0.13), armorMat, [0, -0.15, 0]);
    this.addShadowMesh(this.shoulderR, new THREE.BoxGeometry(0.15, 0.32, 0.15), darkMat, [0, -0.16, 0]);
    this.addShadowMesh(this.elbowR, new THREE.BoxGeometry(0.13, 0.3, 0.13), armorMat, [0, -0.15, 0]);

    // Legs
    this.addShadowMesh(this.hipL, new THREE.BoxGeometry(0.17, 0.42, 0.18), darkMat, [0, -0.21, 0]);
    this.addShadowMesh(this.kneeL, new THREE.BoxGeometry(0.15, 0.44, 0.17), armorMat, [0, -0.22, 0]);
    this.addShadowMesh(this.hipR, new THREE.BoxGeometry(0.17, 0.42, 0.18), darkMat, [0, -0.21, 0]);
    this.addShadowMesh(this.kneeR, new THREE.BoxGeometry(0.15, 0.44, 0.17), armorMat, [0, -0.22, 0]);
  }

  private buildArchetypeSpecifics(
    style: ArchetypeVisualStyle,
    armorMat: THREE.Material,
    darkMat: THREE.Material,
    glowMat: THREE.Material,
  ): void {
    if (style.id === 'vanguard') {
      // Heavy pauldrons & helm crest
      this.addShadowMesh(this.shoulderL, new THREE.BoxGeometry(0.28, 0.22, 0.3), armorMat, [-0.04, 0.02, 0]);
      this.addShadowMesh(this.shoulderR, new THREE.BoxGeometry(0.28, 0.22, 0.3), armorMat, [0.04, 0.02, 0]);
      this.addShadowMesh(this.head, new THREE.BoxGeometry(0.06, 0.16, 0.34), glowMat, [0, 0.3, 0]);

      // Energy Greatsword extending along -Z from right hand
      const hilt = this.addShadowMesh(this.weaponMountR, new THREE.CylinderGeometry(0.03, 0.03, 0.34, 8), darkMat);
      hilt.rotation.x = Math.PI / 2;
      this.addShadowMesh(this.weaponMountR, new THREE.BoxGeometry(0.34, 0.08, 0.09), armorMat, [0, 0, -0.18]);
      this.addShadowMesh(this.weaponMountR, new THREE.BoxGeometry(0.13, 0.045, 1.55), glowMat, [0, 0, -0.98]);

      this.weaponBaseR.position.set(0, 0, -0.22);
      this.weaponTipR.position.set(0, 0, -1.82);
      this.weaponMountR.add(this.weaponBaseR, this.weaponTipR);

      // Left-arm holographic Aegis Shield (shown during Block / Aegis Counter)
      const shieldGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.06, 6);
      shieldGeo.rotateZ(Math.PI / 2);
      const shieldMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      this.aegisShieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
      this.aegisShieldMesh.position.set(-0.14, -0.05, -0.15);
      this.aegisShieldMesh.visible = false;
      this.elbowL.add(this.aegisShieldMesh);
    } else if (style.id === 'arcanist') {
      // Arcane crown horns & floating robe panels
      const hornL = this.addShadowMesh(this.head, new THREE.ConeGeometry(0.05, 0.24, 5), glowMat, [-0.12, 0.33, 0]);
      hornL.rotation.z = 0.3;
      const hornR = this.addShadowMesh(this.head, new THREE.ConeGeometry(0.05, 0.24, 5), glowMat, [0.12, 0.33, 0]);
      hornR.rotation.z = -0.3;

      this.addShadowMesh(this.pelvis, new THREE.ConeGeometry(0.34, 0.72, 6, 1, true), armorMat, [0, -0.32, 0]);

      // Floating Halo Rune Ring behind back
      const haloGroup = new THREE.Group();
      haloGroup.position.set(0, 0.42, 0.28);
      const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.025, 8, 24), glowMat);
      haloGroup.add(haloRing);
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2;
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), glowMat);
        shard.position.set(Math.cos(ang) * 0.45, Math.sin(ang) * 0.45, 0);
        haloGroup.add(shard);
      }
      this.torso.add(haloGroup);
      this.floatingRunes.push(haloGroup);

      // Crystalline Staff in right hand
      const shaft = this.addShadowMesh(this.weaponMountR, new THREE.CylinderGeometry(0.026, 0.022, 1.65, 8), darkMat, [0, 0, -0.45]);
      shaft.rotation.x = Math.PI / 2;
      const headCrystal = this.addShadowMesh(this.weaponMountR, new THREE.OctahedronGeometry(0.16, 0), glowMat, [0, 0, -1.36]);
      this.floatingRunes.push(headCrystal);

      this.weaponBaseR.position.set(0, 0, -1.15);
      this.weaponTipR.position.set(0, 0, -1.48);
      this.weaponMountR.add(this.weaponBaseR, this.weaponTipR);
    } else {
      // Phantom: Sleek assassin hood, energy scarf & dual reverse-grip daggers
      const scarfMat = new THREE.MeshBasicMaterial({
        color: style.accentColor,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const scarfGeo = new THREE.PlaneGeometry(0.24, 0.95, 1, 4);
      scarfGeo.translate(0, -0.47, 0);
      this.scarfTail = new THREE.Mesh(scarfGeo, scarfMat);
      this.scarfTail.position.set(0, 0.48, 0.16);
      this.scarfTail.rotation.x = 0.55;
      this.torso.add(this.scarfTail);

      // Dual Daggers (Right & Left)
      this.addShadowMesh(this.weaponMountR, new THREE.BoxGeometry(0.06, 0.04, 0.85), glowMat, [0, 0, -0.38]);
      this.weaponBaseR.position.set(0, 0, -0.05);
      this.weaponTipR.position.set(0, 0, -0.85);
      this.weaponMountR.add(this.weaponBaseR, this.weaponTipR);

      this.addShadowMesh(this.weaponMountL, new THREE.BoxGeometry(0.06, 0.04, 0.85), glowMat, [0, 0, -0.38]);
      this.weaponBaseL.position.set(0, 0, -0.05);
      this.weaponTipL.position.set(0, 0, -0.85);
      this.weaponMountL.add(this.weaponBaseL, this.weaponTipL);
    }

    // Default left markers if unused
    if (!this.weaponBaseL.parent) {
      this.weaponMountL.add(this.weaponBaseL, this.weaponTipL);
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

    if (this.scarfTail) {
      const flutter = Math.sin(this.elapsed * (8 + moveSpeed * 1.5)) * 0.16;
      this.scarfTail.rotation.x = 0.45 + Math.min(0.85, moveSpeed * 0.08) + flutter;
      this.scarfTail.rotation.z = Math.cos(this.elapsed * 6) * 0.12;
    }

    if (this.markIndicatorRing.visible) {
      this.markIndicatorRing.rotation.z += dt * 3.5;
      const s = 1 + Math.sin(this.elapsed * 9) * 0.08;
      this.markIndicatorRing.scale.set(s, s, s);
    }
  }
}

