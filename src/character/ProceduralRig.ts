import * as THREE from 'three';
import type { EquipmentStyle } from '@/cards/CardTypes';

export type ArchetypeId = string;

export interface ArchetypeVisualStyle {
  id: ArchetypeId;
  equipmentStyle?: EquipmentStyle;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  scale?: number;
}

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

function createLimbGeo(topR: number, botR: number, len: number): THREE.CylinderGeometry {
  return new THREE.CylinderGeometry(topR, botR, len, 6);
}

/**
 * Unified 3D Automaton (Mecha) Chassis with a glowing chest Card Core Slot
 * and 7 standardized Attachment Sockets dynamically swapped via equipLoadout().
 */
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

  // 7 Standardized Attachment Sockets
  public readonly socketHead = new THREE.Group();
  public readonly socketBack = new THREE.Group();
  public readonly socketShoulderL = new THREE.Group();
  public readonly socketShoulderR = new THREE.Group();
  public readonly socketForearmL = new THREE.Group();
  public readonly socketWeaponR = new THREE.Group();
  public readonly socketWeaponL = new THREE.Group();

  public readonly weaponBaseR = new THREE.Object3D();
  public readonly weaponTipR = new THREE.Object3D();
  public readonly weaponBaseL = new THREE.Object3D();
  public readonly weaponTipL = new THREE.Object3D();

  public aegisShieldMesh: THREE.Mesh | null = null;
  public markIndicatorRing: THREE.Mesh;

  private readonly chassisArmorMat: THREE.MeshStandardMaterial;
  private readonly chassisDarkMat: THREE.MeshStandardMaterial;
  private readonly trimMat: THREE.MeshStandardMaterial;
  private readonly glowMat: THREE.MeshStandardMaterial;
  private readonly whiteCoreMat: THREE.MeshStandardMaterial;
  private readonly bodyMaterials: THREE.MeshStandardMaterial[];

  private readonly floatingRunes: THREE.Object3D[] = [];
  private readonly clothSegments: THREE.Group[] = [];
  private hitFlashTimer = 0;
  private elapsed = 0;
  private accentHex: number;
  public currentEquipment: EquipmentStyle;

  constructor(style: ArchetypeVisualStyle) {
    this.accentHex = style.accentColor;
    const initialEquip: EquipmentStyle =
      style.equipmentStyle ??
      (style.id === 'vanguard' ||
      style.id === 'arcanist' ||
      style.id === 'phantom' ||
      style.id === 'boss_warden' ||
      style.id === 'single_sword' ||
      style.id === 'gauntlets'
        ? style.id
        : 'single_sword');
    this.currentEquipment = initialEquip;

    if (style.scale && style.scale !== 1) {
      this.root.scale.setScalar(style.scale);
    }

    // Unified Automaton Mecha Chassis materials:
    // High-contrast satin pearl-slate armor + dark graphite inner frame so bevels & silhouette POP!
    this.chassisArmorMat = new THREE.MeshStandardMaterial({
      color: style.id === 'boss_warden' ? 0x27272a : 0x7a8ca6,
      roughness: 0.34,
      metalness: 0.52,
    });
    this.chassisDarkMat = new THREE.MeshStandardMaterial({
      color: style.id === 'boss_warden' ? 0x0f1014 : 0x1a2232,
      roughness: 0.48,
      metalness: 0.62,
    });
    this.trimMat = new THREE.MeshStandardMaterial({
      color: style.id === 'boss_warden' ? 0xd4d4d8 : 0xe2e8f0,
      roughness: 0.24,
      metalness: 0.78,
    });
    this.glowMat = new THREE.MeshStandardMaterial({
      color: style.accentColor,
      emissive: style.accentColor,
      emissiveIntensity: 2.0,
      roughness: 0.15,
      metalness: 0.1,
    });
    this.whiteCoreMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 1.5,
      roughness: 0.1,
    });

    this.bodyMaterials = [this.chassisArmorMat, this.chassisDarkMat, this.trimMat];

    // Core skeleton hierarchy
    this.root.add(this.pelvis);
    this.pelvis.position.y = 0.92;
    this.pelvis.add(this.torso);
    this.torso.position.y = 0.14;
    this.torso.add(this.head);
    this.head.position.y = 0.57;

    const shoulderWidth = style.id === 'boss_warden' ? 0.42 : 0.34;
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

    // Mount the 7 standardized sockets onto their respective bones
    this.head.add(this.socketHead);
    this.torso.add(this.socketBack);
    this.shoulderL.add(this.socketShoulderL);
    this.shoulderR.add(this.socketShoulderR);
    this.elbowL.add(this.socketForearmL);
    this.weaponMountR.add(this.socketWeaponR, this.weaponBaseR, this.weaponTipR);
    this.weaponMountL.add(this.socketWeaponL, this.weaponBaseL, this.weaponTipL);

    this.buildAutomatonChassis();
    this.equipLoadout(this.currentEquipment, style.accentColor);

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

  private buildAutomatonChassis(): void {
    const armor = this.chassisArmorMat;
    const dark = this.chassisDarkMat;
    const trim = this.trimMat;
    const glow = this.glowMat;
    const core = this.whiteCoreMat;

    // ─── PELVIS, HYDRAULIC ABDOMEN & ARMORED WAIST SKIRTS ───
    this.addShadowMesh(this.pelvis, createBeveledChestGeo(0.36, 0.24, 0.18, 0.24), dark, [0, -0.09, 0]);
    this.addShadowMesh(this.pelvis, createBeveledChestGeo(0.18, 0.11, 0.2, 0.08), armor, [0, -0.1, -0.14]);
    this.addShadowMesh(this.pelvis, new THREE.BoxGeometry(0.18, 0.07, 0.3), trim, [0, 0.06, -0.01]);
    this.addShadowMesh(this.pelvis, new THREE.BoxGeometry(0.06, 0.04, 0.06), glow, [0, 0.06, -0.16]);

    // Front & Side Mecha Waist Skirts (iconic Gundam/Armored Core silhouette)
    for (const side of [-1, 1]) {
      const fSkirt = this.addShadowMesh(this.pelvis, createBeveledChestGeo(0.15, 0.12, 0.24, 0.04), armor, [side * 0.14, -0.14, -0.13]);
      fSkirt.rotation.x = 0.14;
      fSkirt.rotation.z = side * -0.12;
      const sSkirt = this.addShadowMesh(this.pelvis, createBeveledChestGeo(0.2, 0.14, 0.26, 0.05), dark, [side * 0.22, -0.13, 0]);
      sSkirt.rotation.y = Math.PI / 2;
      sSkirt.rotation.z = side * 0.18;
    }

    // Segmented Hydraulic Spine / Waist connecting pelvis to chest
    this.addShadowMesh(this.torso, new THREE.CylinderGeometry(0.11, 0.13, 0.16, 8), dark, [0, 0.03, 0]);
    for (const side of [-1, 1]) {
      const piston = this.addShadowMesh(this.torso, new THREE.CylinderGeometry(0.024, 0.024, 0.18, 6), trim, [side * 0.1, 0.03, -0.06]);
      piston.rotation.z = side * -0.22;
    }

    // ─── SCULPTED V-TAPERED CHEST + LAYERED PECTORAL PLATES + CARD CORE ───
    this.addShadowMesh(this.torso, createBeveledChestGeo(0.56, 0.32, 0.42, 0.26), dark, [0, 0.1, 0]);
    // Outer raised chest armor plates (left & right pectorals)
    for (const side of [-1, 1]) {
      const pec = this.addShadowMesh(this.torso, createBeveledChestGeo(0.24, 0.16, 0.26, 0.08), armor, [side * 0.16, 0.22, -0.12]);
      pec.rotation.y = side * -0.18;
      pec.rotation.x = -0.1;
      // Glowing shoulder intake slit
      this.addShadowMesh(this.torso, new THREE.BoxGeometry(0.11, 0.03, 0.05), glow, [side * 0.18, 0.37, -0.165]);
      // High armored collar fin
      const collar = this.addShadowMesh(this.torso, new THREE.BoxGeometry(0.04, 0.12, 0.24), trim, [side * 0.14, 0.54, 0.02]);
      collar.rotation.z = side * -0.25;
    }

    // Recessed Center Chest Card Core Slot (-Z)
    this.addShadowMesh(this.torso, new THREE.BoxGeometry(0.19, 0.26, 0.07), trim, [0, 0.31, -0.15]);
    this.addShadowMesh(this.torso, new THREE.BoxGeometry(0.14, 0.21, 0.075), dark, [0, 0.31, -0.156]);
    this.addShadowMesh(this.torso, new THREE.BoxGeometry(0.095, 0.16, 0.08), glow, [0, 0.31, -0.16]);
    this.addShadowMesh(this.torso, new THREE.BoxGeometry(0.045, 0.1, 0.085), core, [0, 0.31, -0.165]);

    // Sleek Back Reactor Pack + Angled Twin Thruster Fins (+Z)
    this.addShadowMesh(this.torso, createBeveledChestGeo(0.38, 0.28, 0.32, 0.14), armor, [0, 0.18, 0.17]);
    for (const side of [-1, 1]) {
      const nozzle = this.addShadowMesh(this.torso, new THREE.CylinderGeometry(0.055, 0.08, 0.18, 8), dark, [side * 0.13, 0.28, 0.24]);
      nozzle.rotation.x = 0.45;
      this.addShadowMesh(this.torso, new THREE.SphereGeometry(0.042, 8, 8), glow, [side * 0.13, 0.22, 0.29]);
      const fin = this.addShadowMesh(this.torso, new THREE.BoxGeometry(0.03, 0.24, 0.14), trim, [side * 0.2, 0.46, 0.22]);
      fin.rotation.x = -0.35;
      fin.rotation.z = side * -0.28;
    }

    // ─── SCULPTED MECHA HEAD (NECK, CHEEK GUARDS, BROW, VISOR, EAR ANTENNAS) ───
    this.addShadowMesh(this.head, new THREE.CylinderGeometry(0.068, 0.085, 0.11, 8), dark, [0, 0.02, 0]);
    this.addShadowMesh(this.head, new THREE.BoxGeometry(0.24, 0.25, 0.27), armor, [0, 0.17, 0.01]);
    // Sloped top crown cap
    this.addShadowMesh(this.head, createBeveledChestGeo(0.22, 0.26, 0.08, 0.25), trim, [0, 0.28, 0.01]);
    // Cheek / jawline guards
    for (const side of [-1, 1]) {
      const cheek = this.addShadowMesh(this.head, new THREE.BoxGeometry(0.05, 0.15, 0.22), trim, [side * 0.125, 0.12, -0.02]);
      cheek.rotation.y = side * -0.15;
      // Sleek swept-back ear sensor fins
      const ear = this.addShadowMesh(this.head, new THREE.BoxGeometry(0.025, 0.14, 0.12), trim, [side * 0.145, 0.22, 0.06]);
      ear.rotation.x = -0.45;
    }
    // Lower face mask plate + sharp V-visor
    this.addShadowMesh(this.head, new THREE.BoxGeometry(0.16, 0.08, 0.07), dark, [0, 0.09, -0.125]);
    this.addShadowMesh(this.head, new THREE.BoxGeometry(0.21, 0.055, 0.06), glow, [0, 0.18, -0.12]);
    this.addShadowMesh(this.head, new THREE.BoxGeometry(0.17, 0.025, 0.068), core, [0, 0.18, -0.126]);
    // Center brow ridge
    this.addShadowMesh(this.head, new THREE.BoxGeometry(0.05, 0.07, 0.08), armor, [0, 0.22, -0.13]);

    // ─── ARTICULATED ARMS (SHOULDER SPHERES, UPPER ARM, ELBOW, VAMBRACES, HANDS) ───
    const jointGeo = new THREE.SphereGeometry(0.086, 12, 12);
    for (const [sh, el, side] of [
      [this.shoulderL, this.elbowL, -1],
      [this.shoulderR, this.elbowR, 1],
    ] as const) {
      this.addShadowMesh(sh, jointGeo, dark);
      this.addShadowMesh(sh, createLimbGeo(0.082, 0.066, 0.28), dark, [0, -0.16, 0]);
      // Outer bicep armor plate
      this.addShadowMesh(sh, new THREE.BoxGeometry(0.11, 0.2, 0.14), armor, [side * 0.04, -0.15, 0]);

      this.addShadowMesh(el, new THREE.SphereGeometry(0.066, 10, 10), trim);
      // Forearm inner frame + flared sculpted vambrace
      this.addShadowMesh(el, createLimbGeo(0.068, 0.056, 0.28), dark, [0, -0.15, 0]);
      this.addShadowMesh(el, createBeveledChestGeo(0.12, 0.15, 0.24, 0.14), armor, [side * 0.015, -0.25, 0]);
      // Glowing wrist ring + mechanical fist
      this.addShadowMesh(el, new THREE.BoxGeometry(0.125, 0.032, 0.125), glow, [0, -0.26, 0]);
      this.addShadowMesh(el, new THREE.BoxGeometry(0.1, 0.095, 0.11), dark, [0, -0.33, 0]);
    }

    // ─── ARTICULATED LEGS (THIGH ARMOR, KNEE GUARD, FLARED GREAVE, MECHA BOOT) ───
    for (const [hip, knee] of [
      [this.hipL, this.kneeL],
      [this.hipR, this.kneeR],
    ] as const) {
      this.addShadowMesh(hip, new THREE.SphereGeometry(0.09, 10, 10), dark);
      this.addShadowMesh(hip, createLimbGeo(0.1, 0.08, 0.4), dark, [0, -0.21, 0]);
      // Layered thigh plate
      this.addShadowMesh(hip, createBeveledChestGeo(0.19, 0.14, 0.32, 0.16), armor, [0, -0.35, -0.02]);

      // Knee sphere + sharp protruding knee guard
      this.addShadowMesh(knee, new THREE.SphereGeometry(0.08, 10, 10), trim);
      const kneeCap = this.addShadowMesh(knee, createBeveledChestGeo(0.13, 0.09, 0.16, 0.08), trim, [0, -0.08, -0.09]);
      kneeCap.rotation.x = -0.12;

      // Flared armored greave + glowing shin vent
      this.addShadowMesh(knee, createLimbGeo(0.082, 0.068, 0.4), dark, [0, -0.21, 0]);
      this.addShadowMesh(knee, createBeveledChestGeo(0.16, 0.21, 0.34, 0.17), armor, [0, -0.38, 0.01]);
      this.addShadowMesh(knee, new THREE.BoxGeometry(0.06, 0.14, 0.04), glow, [0, -0.24, -0.085]);

      // Split armored mecha foot (heel + angled toe sabaton)
      this.addShadowMesh(knee, new THREE.BoxGeometry(0.15, 0.075, 0.16), dark, [0, -0.42, 0.03]);
      this.addShadowMesh(knee, createBeveledChestGeo(0.14, 0.16, 0.075, 0.16), trim, [0, -0.455, -0.09]);
    }
  }

  private clearSockets(): void {
    const sockets = [
      this.socketHead,
      this.socketBack,
      this.socketShoulderL,
      this.socketShoulderR,
      this.socketForearmL,
      this.socketWeaponR,
      this.socketWeaponL,
    ];
    for (const sock of sockets) {
      while (sock.children.length > 0) {
        const child = sock.children[0];
        sock.remove(child);
        child.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
          }
        });
      }
    }
    this.floatingRunes.length = 0;
    this.clothSegments.length = 0;
    this.aegisShieldMesh = null;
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
      // Anchor behind the back reactor pack (+Z = back, -Z = front)
      pivot.position.set(0, i === 0 ? 0.44 : -segLen, i === 0 ? 0.26 : 0);
      const w = width * (1 - i * 0.14);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(w, segLen * 1.08), mat);
      plate.position.set(0, -segLen * 0.5, 0);
      pivot.add(plate);
      currParent.add(pivot);
      this.clothSegments.push(pivot);
      currParent = pivot;
    }
  }

  /** Swaps all 7 Attachment Sockets and chassis core color to match the equipped Soul Card */
  public equipLoadout(style: EquipmentStyle, accentColor: number): void {
    this.clearSockets();
    this.currentEquipment = style;
    this.setAccentColor(accentColor);

    const armor = this.chassisArmorMat;
    const dark = this.chassisDarkMat;
    const trim = this.trimMat;
    const glow = this.glowMat;
    const core = this.whiteCoreMat;

    if (style === 'vanguard') {
      const pauldronGeo = createBeveledChestGeo(0.32, 0.22, 0.22, 0.28);
      this.addShadowMesh(this.socketShoulderL, pauldronGeo, armor, [-0.07, -0.05, 0]).rotation.z = 0.25;
      this.addShadowMesh(this.socketShoulderR, pauldronGeo.clone(), armor, [0.07, -0.05, 0]).rotation.z = -0.25;
      this.addShadowMesh(this.socketHead, new THREE.BoxGeometry(0.05, 0.12, 0.3), glow, [0, 0.35, 0.04]);
      this.buildClothChain(this.socketBack, 0.42, accentColor, 0.55, 4);

      const hilt = this.addShadowMesh(this.socketWeaponR, new THREE.CylinderGeometry(0.032, 0.032, 0.38, 8), dark);
      hilt.rotation.x = Math.PI / 2;
      this.addShadowMesh(this.socketWeaponR, createBeveledChestGeo(0.42, 0.24, 0.11, 0.09), trim, [0, -0.05, -0.2]);
      this.addShadowMesh(this.socketWeaponR, new THREE.BoxGeometry(0.16, 0.045, 1.56), glow, [0, 0, -1.0]);
      this.addShadowMesh(this.socketWeaponR, new THREE.BoxGeometry(0.06, 0.055, 1.48), core, [0, 0, -0.98]);
      const tip = this.addShadowMesh(this.socketWeaponR, new THREE.ConeGeometry(0.11, 0.28, 4), glow, [0, 0, -1.9]);
      tip.rotation.x = -Math.PI / 2;

      this.weaponBaseR.position.set(0, 0, -0.24);
      this.weaponTipR.position.set(0, 0, -2.0);

      const shieldGeo = new THREE.CylinderGeometry(0.64, 0.64, 0.06, 6);
      shieldGeo.rotateZ(Math.PI / 2);
      const shieldMat = new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      this.aegisShieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
      this.aegisShieldMesh.position.set(-0.15, -0.05, -0.15);
      this.aegisShieldMesh.visible = false;
      this.socketForearmL.add(this.aegisShieldMesh);
    } else if (style === 'arcanist') {
      const hornL = this.addShadowMesh(this.socketHead, new THREE.ConeGeometry(0.055, 0.28, 5), glow, [-0.13, 0.34, 0]);
      hornL.rotation.z = 0.32;
      const hornR = this.addShadowMesh(this.socketHead, new THREE.ConeGeometry(0.055, 0.28, 5), glow, [0.13, 0.34, 0]);
      hornR.rotation.z = -0.32;
      this.buildClothChain(this.socketBack, 0.34, accentColor, 0.48, 4);

      const haloGroup = new THREE.Group();
      haloGroup.position.set(0, 0.44, 0.3);
      haloGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.026, 8, 28), glow));
      haloGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.015, 6, 20), trim));
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2;
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), glow);
        shard.position.set(Math.cos(ang) * 0.48, Math.sin(ang) * 0.48, 0);
        haloGroup.add(shard);
      }
      this.socketBack.add(haloGroup);
      this.floatingRunes.push(haloGroup);

      const shaft = this.addShadowMesh(this.socketWeaponR, new THREE.CylinderGeometry(0.028, 0.022, 1.72, 8), dark, [0, 0, -0.48]);
      shaft.rotation.x = Math.PI / 2;
      const headRing = this.addShadowMesh(this.socketWeaponR, new THREE.TorusGeometry(0.22, 0.025, 8, 20), trim, [0, 0, -1.42]);
      const headCrystal = this.addShadowMesh(this.socketWeaponR, new THREE.OctahedronGeometry(0.14, 0), glow, [0, 0, -1.42]);
      this.floatingRunes.push(headRing, headCrystal);

      this.weaponBaseR.position.set(0, 0, -1.15);
      this.weaponTipR.position.set(0, 0, -1.58);
    } else if (style === 'phantom') {
      this.addShadowMesh(this.socketHead, new THREE.ConeGeometry(0.17, 0.2, 6), dark, [0, 0.33, 0.04]).rotation.x = -0.35;
      this.buildClothChain(this.socketBack, 0.25, accentColor, 0.85, 4);

      for (const [sock, base, tip] of [
        [this.socketWeaponR, this.weaponBaseR, this.weaponTipR],
        [this.socketWeaponL, this.weaponBaseL, this.weaponTipL],
      ] as const) {
        this.addShadowMesh(sock, new THREE.BoxGeometry(0.075, 0.04, 0.86), glow, [0, 0, -0.4]);
        this.addShadowMesh(sock, new THREE.BoxGeometry(0.03, 0.048, 0.82), core, [0, 0, -0.4]);
        const tipCone = this.addShadowMesh(sock, new THREE.ConeGeometry(0.055, 0.22, 4), glow, [0, 0, -0.92]);
        tipCone.rotation.x = -Math.PI / 2;
        base.position.set(0, 0, -0.05);
        tip.position.set(0, 0, -0.98);
      }
    } else if (style === 'single_sword') {
      // Sleek Focused Swordsman (1 radiant Jian/Katana + minimalist shoulder guard + flowing energy ribbon)
      const lightPauldron = createBeveledChestGeo(0.22, 0.16, 0.14, 0.22);
      this.addShadowMesh(this.socketShoulderL, lightPauldron, armor, [-0.04, -0.02, 0]).rotation.z = 0.2;
      this.addShadowMesh(this.socketHead, new THREE.TorusGeometry(0.17, 0.018, 6, 18), glow, [0, 0.25, 0]).rotation.x = Math.PI / 2;
      this.buildClothChain(this.socketBack, 0.28, accentColor, 0.72, 4);

      // Refined Single Sword (pommel emphasized for <Chuôi Kiếm> + razor energy blade)
      const hilt = this.addShadowMesh(this.socketWeaponR, new THREE.CylinderGeometry(0.026, 0.028, 0.36, 8), dark, [0, 0, 0.02]);
      hilt.rotation.x = Math.PI / 2;
      this.addShadowMesh(this.socketWeaponR, new THREE.OctahedronGeometry(0.065, 0), trim, [0, 0, 0.22]); // Heavy pommel
      this.addShadowMesh(this.socketWeaponR, new THREE.BoxGeometry(0.24, 0.05, 0.05), trim, [0, 0, -0.16]);
      this.addShadowMesh(this.socketWeaponR, new THREE.BoxGeometry(0.085, 0.03, 1.38), glow, [0, 0, -0.88]);
      this.addShadowMesh(this.socketWeaponR, new THREE.BoxGeometry(0.032, 0.038, 1.34), core, [0, 0, -0.87]);
      const bladeTip = this.addShadowMesh(this.socketWeaponR, new THREE.ConeGeometry(0.055, 0.26, 4), glow, [0, 0, -1.68]);
      bladeTip.rotation.x = -Math.PI / 2;

      this.weaponBaseR.position.set(0, 0, -0.18);
      this.weaponTipR.position.set(0, 0, -1.78);
    } else if (style === 'gauntlets') {
      // Heavy Mecha Power Gauntlets (Brawler / Martial Artist) + blazing aura mantle
      const pauldron = createBeveledChestGeo(0.28, 0.2, 0.19, 0.26);
      this.addShadowMesh(this.socketShoulderL, pauldron, armor, [-0.06, -0.04, 0]).rotation.z = 0.22;
      this.addShadowMesh(this.socketShoulderR, pauldron.clone(), armor, [0.06, -0.04, 0]).rotation.z = -0.22;
      this.buildClothChain(this.socketBack, 0.44, accentColor, 0.58, 4);

      for (const [sock, base, tip] of [
        [this.socketWeaponR, this.weaponBaseR, this.weaponTipR],
        [this.socketWeaponL, this.weaponBaseL, this.weaponTipL],
      ] as const) {
        this.addShadowMesh(sock, new THREE.BoxGeometry(0.24, 0.24, 0.34), armor, [0, 0, -0.04]);
        this.addShadowMesh(sock, new THREE.BoxGeometry(0.26, 0.12, 0.12), glow, [0, 0.04, -0.2]);
        this.addShadowMesh(sock, new THREE.BoxGeometry(0.2, 0.06, 0.08), core, [0, 0.04, -0.25]);
        base.position.set(0, 0, 0.05);
        tip.position.set(0, 0, -0.32);
      }
    } else {
      // Boss Warden loadout
      const pauldronGeo = createBeveledChestGeo(0.42, 0.28, 0.28, 0.34);
      this.addShadowMesh(this.socketShoulderL, pauldronGeo, armor, [-0.1, -0.02, 0]).rotation.z = 0.35;
      this.addShadowMesh(this.socketShoulderR, pauldronGeo.clone(), armor, [0.1, -0.02, 0]).rotation.z = -0.35;

      const hornL = this.addShadowMesh(this.socketHead, new THREE.ConeGeometry(0.075, 0.44, 5), glow, [-0.16, 0.4, 0]);
      hornL.rotation.z = 0.42;
      const hornR = this.addShadowMesh(this.socketHead, new THREE.ConeGeometry(0.075, 0.44, 5), glow, [0.16, 0.4, 0]);
      hornR.rotation.z = -0.42;

      const bossHalo = new THREE.Group();
      bossHalo.position.set(0, 0.56, 0.36);
      bossHalo.add(new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.038, 8, 32), glow));
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.28, 4), glow);
        spike.position.set(Math.cos(ang) * 0.72, Math.sin(ang) * 0.72, 0);
        spike.rotation.z = ang - Math.PI / 2;
        bossHalo.add(spike);
      }
      this.socketBack.add(bossHalo);
      this.floatingRunes.push(bossHalo);
      this.buildClothChain(this.socketBack, 0.56, accentColor, 0.65, 4);

      const pole = this.addShadowMesh(this.socketWeaponR, new THREE.CylinderGeometry(0.042, 0.036, 2.5, 8), dark, [0, 0, -0.95]);
      pole.rotation.x = Math.PI / 2;
      this.addShadowMesh(this.socketWeaponR, new THREE.BoxGeometry(0.28, 0.06, 1.35), glow, [0.06, 0, -1.78]);
      this.addShadowMesh(this.socketWeaponR, new THREE.BoxGeometry(0.09, 0.075, 1.25), core, [0.04, 0, -1.76]);
      const halberdTip = this.addShadowMesh(this.socketWeaponR, new THREE.ConeGeometry(0.14, 0.45, 4), glow, [0, 0, -2.55]);
      halberdTip.rotation.x = -Math.PI / 2;

      this.weaponBaseR.position.set(0, 0, -0.95);
      this.weaponTipR.position.set(0, 0, -2.72);
    }
  }

  public setAccentColor(colorHex: number): void {
    this.accentHex = colorHex;
    this.glowMat.color.setHex(colorHex);
    this.glowMat.emissive.setHex(colorHex);
    this.glowMat.emissiveIntensity = 2.6;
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

    // Negative X rotation swings downward cloth (0,-1,0) BACKWARD toward +Z (never through chest/groin!)
    for (let i = 0; i < this.clothSegments.length; i++) {
      const seg = this.clothSegments[i];
      const wave = Math.sin(this.elapsed * (6.5 + moveSpeed * 1.2) - i * 0.85) * (0.09 + i * 0.035);
      const windLift = i === 0 ? 0.28 + Math.min(0.68, moveSpeed * 0.075) : 0.06 + Math.min(0.16, moveSpeed * 0.02);
      seg.rotation.x = -(windLift + wave);
      seg.rotation.z = Math.cos(this.elapsed * 4.8 - i * 0.6) * (0.04 + i * 0.02);
    }

    if (this.markIndicatorRing.visible) {
      this.markIndicatorRing.rotation.z += dt * 3.5;
      const s = 1 + Math.sin(this.elapsed * 9) * 0.08;
      this.markIndicatorRing.scale.set(s, s, s);
    }
  }
}
