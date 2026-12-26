import * as THREE from 'three';
import { createHologramCardMaterial } from '@/vfx/CombatShaders';

interface HologramStand {
  group: THREE.Group;
  cardMesh: THREE.Mesh;
  beamMesh: THREE.Mesh;
  material: THREE.ShaderMaterial | null;
  ultPulseTimer: number;
  baseY: number;
}

export class ArenaCardDisplay {
  public readonly group = new THREE.Group();
  private readonly playerStand: HologramStand;
  private readonly enemyStand: HologramStand;
  private elapsed = 0;

  constructor() {
    // Placed on opposite ends outside the 23.5m arena perimeter so both combatants' cards are always visible
    this.playerStand = this.createStand(0, 26.2, Math.PI, 0x38bdf8);
    this.enemyStand = this.createStand(0, -26.2, 0, 0xfb7185);
    this.group.add(this.playerStand.group, this.enemyStand.group);
  }

  private createStand(x: number, z: number, rotY: number, initialColor: number): HologramStand {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    // Hologram emitter pedestal
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.4,
      metalness: 0.8,
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 1.1, 8), baseMat);
    base.position.y = 0.55;
    group.add(base);

    // Upward light cone projector
    const beamGeo = new THREE.ConeGeometry(3.2, 5.2, 16, 1, true);
    beamGeo.rotateX(Math.PI);
    const beamMat = new THREE.MeshBasicMaterial({
      color: initialColor,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.y = 3.6;
    group.add(beamMesh);

    // Giant 5.4m x 8.1m Hologram Card billboard (2:3 ratio)
    const cardGeo = new THREE.PlaneGeometry(5.4, 8.1);
    const cardMesh = new THREE.Mesh(
      cardGeo,
      new THREE.MeshBasicMaterial({ color: initialColor, transparent: true, opacity: 0.3, side: THREE.DoubleSide }),
    );
    const baseY = 8.4;
    cardMesh.position.y = baseY;
    cardMesh.rotation.x = 0.08; // Slight tilt downward toward arena center
    group.add(cardMesh);

    return {
      group,
      cardMesh,
      beamMesh,
      material: null,
      ultPulseTimer: 0,
      baseY,
    };
  }

  public setArenaRadius(radius: number): void {
    const zDist = radius + 2.8;
    this.playerStand.group.position.set(0, 0, zDist);
    this.enemyStand.group.position.set(0, 0, -zDist);
  }

  public setCards(
    playerTex: THREE.Texture,
    playerAccent: number,
    enemyTex: THREE.Texture,
    enemyAccent: number,
  ): void {
    this.applyStandCard(this.playerStand, playerTex, playerAccent);
    this.applyStandCard(this.enemyStand, enemyTex, enemyAccent);
  }

  public setLobbyPreviewCard(tex: THREE.Texture, accent: number): void {
    // Show player's selected card on the backdrop stand right behind the Showcase Automaton!
    this.applyStandCard(this.enemyStand, tex, accent);
    this.playerStand.group.visible = false;
    this.enemyStand.group.visible = true;
  }

  public setMatchModeVisibility(visible: boolean): void {
    this.playerStand.group.visible = visible;
    this.enemyStand.group.visible = visible;
  }

  private applyStandCard(stand: HologramStand, tex: THREE.Texture, accentHex: number): void {
    if (stand.material) {
      stand.material.dispose();
    }
    stand.material = createHologramCardMaterial(tex, accentHex);
    stand.cardMesh.material = stand.material;
    (stand.beamMesh.material as THREE.MeshBasicMaterial).color.setHex(accentHex);
  }

  public triggerUltPulse(side: 'player' | 'enemy'): void {
    const stand = side === 'player' ? this.playerStand : this.enemyStand;
    stand.ultPulseTimer = 1.0;
  }

  public update(dt: number): void {
    this.elapsed += dt;
    for (const [idx, stand] of [this.playerStand, this.enemyStand].entries()) {
      stand.cardMesh.position.y = stand.baseY + Math.sin(this.elapsed * 1.7 + idx * Math.PI) * 0.28;
      if (stand.ultPulseTimer > 0) {
        stand.ultPulseTimer = Math.max(0, stand.ultPulseTimer - dt * 1.2);
      }
      const scale = 1 + stand.ultPulseTimer * 0.14;
      stand.cardMesh.scale.setScalar(scale);

      if (stand.material) {
        stand.material.uniforms.uTime.value = this.elapsed;
        stand.material.uniforms.uUltFlash.value = stand.ultPulseTimer;
      }
    }
  }
}

