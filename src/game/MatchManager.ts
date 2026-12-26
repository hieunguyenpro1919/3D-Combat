import * as THREE from 'three';
import { GameLoop } from '@/core/GameLoop';
import { Renderer } from '@/core/Renderer';
import { InputManager } from '@/core/InputManager';
import { ThirdPersonCamera } from '@/core/ThirdPersonCamera';
import { Arena, type ArenaMapId } from '@/world/Arena';
import { ArenaCardDisplay } from '@/world/ArenaCardDisplay';
import { CardTextureManager } from '@/cards/CardTextureManager';
import { VFXManager } from '@/vfx/VFXManager';
import { SynthAudio } from '@/audio/SynthAudio';
import { Fighter } from '@/combat/Fighter';
import { ProjectileManager } from '@/combat/ProjectileManager';
import { ProceduralRig } from '@/character/ProceduralRig';
import { PoseAnimator } from '@/character/PoseAnimator';
import type {
  CombatWorldAPI,
  DamagePayload,
  ExpandingRingWaveConfig,
  GroundZoneConfig,
  HitReport,
  ProjectileConfig,
  SweepingBeamConfig,
} from '@/combat/CombatTypes';
import type { AttackShape, CylinderObstacle } from '@/physics/CollisionTypes';
import { resolveFighterSeparation, testAttackShapeVsCapsule } from '@/physics/SpatialSolver';
import { getCharacterBlueprint } from '@/characters/registry';
import { PlayerController } from '@/controllers/PlayerController';
import { AIController, type AIMode } from '@/controllers/AIController';
import { LobbyUI, type MatchConfig, type PlayableArchetypeId } from '@/ui/LobbyUI';
import { CombatHUD } from '@/ui/CombatHUD';
import { computeMatchRank, createEmptyMatchStats, type MatchStatsData } from './MatchStats';

type MatchPhase = 'LOBBY' | 'INTRO' | 'FIGHTING' | 'ROUND_END' | 'MATCH_END';

export class MatchManager implements CombatWorldAPI {
  private readonly renderer: Renderer;
  private readonly loop: GameLoop;
  private readonly input: InputManager;
  private readonly tpCam: ThirdPersonCamera;
  private readonly arena: Arena;
  private readonly arenaCards: ArenaCardDisplay;
  private readonly cardTextures: CardTextureManager;
  public readonly vfx: VFXManager;
  public readonly audio: SynthAudio;
  private readonly projectiles: ProjectileManager;

  private readonly playerController = new PlayerController();
  private readonly aiController = new AIController('normal');
  private readonly lobbyUI: LobbyUI;
  private readonly hud: CombatHUD;

  // 3D Live Lobby Showcase (interactive drag-to-orbit + scroll-to-zoom)
  private showcaseRig: ProceduralRig | null = null;
  private showcaseAnimator: PoseAnimator | null = null;
  private showcaseKeyLight: THREE.PointLight | null = null;
  private showcaseYaw = Math.PI;
  private showcaseZoomDist = 4.95;
  private showcasePitch = 0.16;
  private showcaseDragging = false;
  private showcaseAutoSpin = true;
  private showcaseLastX = 0;
  private showcaseLastY = 0;

  private phase: MatchPhase = 'LOBBY';
  private config: MatchConfig | null = null;
  private player: Fighter | null = null;
  private enemy: Fighter | null = null;
  private stats: MatchStatsData = createEmptyMatchStats();

  private roundNumber = 1;
  private playerWins = 0;
  private enemyWins = 0;
  private phaseTimer = 0;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.renderer = new Renderer(canvas);
    this.input = new InputManager(canvas);
    this.tpCam = new ThirdPersonCamera(this.renderer.camera);
    this.arena = new Arena('school');
    this.renderer.scene.add(this.arena.group);
    this.renderer.setEnvironmentLighting(this.arena.getLightingConfig());

    this.cardTextures = new CardTextureManager();
    this.arenaCards = new ArenaCardDisplay();
    this.arenaCards.setArenaRadius(this.arena.radius);
    this.renderer.scene.add(this.arenaCards.group);

    this.vfx = new VFXManager(this.renderer.scene);
    this.audio = new SynthAudio();
    this.projectiles = new ProjectileManager(this.renderer.scene);

    this.aiController.setBossPhase2Callback(() => {
      this.hud.setBossPhase(2);
      this.hud.showBanner('PHASE II — ENRAGED', 'OBSIDIAN WARDEN MỞ KHÓA OBLIVION SWEEP!', 2.4);
      this.audio.setBgmIntensity('boss_p2');
    });

    this.hud = new CombatHUD(uiRoot);
    this.lobbyUI = new LobbyUI(
      uiRoot,
      this.cardTextures,
      (cfg) => this.startMatch(cfg),
      (arch) => this.setLobbyShowcase(arch),
      (mapId) => this.switchArenaMap(mapId),
    );

    this.input.onPointerLockChange((locked) => {
      if (this.phase === 'LOBBY' || this.phase === 'MATCH_END') return;
      if (!locked) {
        this.hud.showModal(
          'TẠM DỪNG',
          'Chuột đã được mở khóa. Nhấn Tiếp Tục để khóa chuột và chiến đấu tiếp.',
          'Tiếp Tục Chiến Đấu',
          () => {
            this.audio.unlock();
            this.input.requestLock();
          },
          'Về Sảnh Chọn Tướng',
          () => this.returnToLobby(),
        );
      } else {
        this.hud.hideModal();
      }
    });

    window.addEventListener('keydown', this.handleGlobalHotkeys);
    window.addEventListener('pointerdown', this.handleShowcasePointerDown);
    window.addEventListener('pointermove', this.handleShowcasePointerMove);
    window.addEventListener('pointerup', this.handleShowcasePointerUp);
    window.addEventListener('wheel', this.handleShowcaseWheel, { passive: true });

    this.loop = new GameLoop(
      (dt) => this.fixedUpdate(dt),
      (frameDt) => this.renderFrame(frameDt),
    );
    this.loop.start();
    this.lobbyUI.show();
  }

  public get pillars(): readonly CylinderObstacle[] {
    return this.arena.pillars;
  }

  public get arenaRadius(): number {
    return this.arena.radius;
  }

  private switchArenaMap(mapId: ArenaMapId): void {
    const lighting = this.arena.loadMap(mapId);
    this.renderer.setEnvironmentLighting(lighting);
    this.arenaCards.setArenaRadius(this.arena.radius);
  }

  public getOpponentOf(fighter: Fighter): Fighter | null {
    if (fighter === this.player) return this.enemy;
    if (fighter === this.enemy) return this.player;
    return null;
  }

  public applyShapeHit(attacker: Fighter, shape: AttackShape, payload: DamagePayload): HitReport | null {
    const target = this.getOpponentOf(attacker);
    if (!target || !target.isAlive) return null;
    if (!testAttackShapeVsCapsule(shape, target.body, this.arena.pillars)) {
      return null;
    }
    const report = target.receiveHit(payload, attacker, this);
    this.recordHitStats(attacker, target, report);
    return report;
  }

  private recordHitStats(attacker: Fighter, target: Fighter, report: HitReport): void {
    if (attacker === this.player) {
      this.stats.damageDealt += report.finalDamage;
      if (report.staggerTriggered) this.stats.staggersInflicted++;
    } else if (target === this.player) {
      this.stats.damageTaken += report.finalDamage;
      if (report.outcome === 'PARRIED') this.stats.perfectParries++;
      if (report.outcome === 'EVADED') this.stats.evades++;
    }
  }

  public spawnProjectile(cfg: ProjectileConfig): void {
    this.projectiles.spawnProjectile(cfg);
  }

  public spawnGroundZone(cfg: GroundZoneConfig): void {
    this.projectiles.spawnGroundZone(cfg);
  }

  public spawnRingWave(cfg: ExpandingRingWaveConfig): void {
    this.projectiles.spawnRingWave(cfg);
  }

  public spawnSweepingBeam(cfg: SweepingBeamConfig): void {
    this.projectiles.spawnSweepingBeam(cfg);
  }

  public triggerHitstop(durationSec: number): void {
    this.loop.triggerHitstop(durationSec);
  }

  public addCameraShake(intensity: number, durationSec: number): void {
    this.tpCam.addShake(intensity, durationSec);
  }

  public triggerUltCinematic(durationSec = 0.48): void {
    this.tpCam.triggerUltCinematic(durationSec);
  }

  public triggerUltCardEffect(caster: Fighter): void {
    const tex = this.cardTextures.getCardTexture(caster.blueprint.card);
    this.vfx.spawnUltCardProjection(
      caster.body.position,
      caster.facingYaw,
      tex,
      caster.blueprint.card.accentHex,
      0.72,
    );
    this.arenaCards.triggerUltPulse(caster === this.player ? 'player' : 'enemy');
  }

  public setArenaThemeColor(colorHex: number): void {
    this.arena.setThemeColor(colorHex);
  }

  public spawnFloatingText(worldPos: THREE.Vector3, text: string, colorCss: string): void {
    this.hud.spawnFloatingText(worldPos, text, colorCss, this.renderer.camera);
  }

  private setLobbyShowcase(arch: PlayableArchetypeId): void {
    const bp = getCharacterBlueprint(arch);
    // Keep 1 persistent Automaton Chassis in the lobby and dynamically swap its Card Core & 7 Equipment Sockets!
    if (!this.showcaseRig) {
      this.showcaseRig = new ProceduralRig(bp.visual);
      this.showcaseRig.root.position.set(0, 0, 0);
      this.showcaseYaw = Math.PI;
      this.showcaseRig.root.rotation.y = this.showcaseYaw;
      this.renderer.scene.add(this.showcaseRig.root);
    } else {
      this.showcaseRig.equipLoadout(bp.card.equipmentStyle, bp.card.accentHex);
    }
    if (!this.showcaseKeyLight) {
      this.showcaseKeyLight = new THREE.PointLight(0xffffff, 18, 12, 1.4);
      this.showcaseKeyLight.position.set(1.8, 2.8, 3.2);
      this.renderer.scene.add(this.showcaseKeyLight);
    }
    this.showcaseKeyLight.color.setHex(0xe2e8f0);
    this.showcaseAnimator = new PoseAnimator(this.showcaseRig, arch);
    this.arena.setThemeColor(bp.card.accentHex);

    const cardTex = this.cardTextures.getCardTexture(bp.card);
    this.arenaCards.setLobbyPreviewCard(cardTex, bp.card.accentHex);

    this.vfx.spawnShockwave(new THREE.Vector3(0, 0, 0), bp.card.accentHex, 3.2, 0.45);
    this.vfx.spawnBurst(new THREE.Vector3(0, 1.15, 0), bp.card.accentHex, 20, 6.5, 0.9);
  }

  private clearLobbyShowcase(): void {
    if (this.showcaseRig) {
      this.renderer.scene.remove(this.showcaseRig.root);
      this.showcaseRig = null;
      this.showcaseAnimator = null;
    }
    if (this.showcaseKeyLight) {
      this.renderer.scene.remove(this.showcaseKeyLight);
      this.showcaseKeyLight = null;
    }
  }

  private startMatch(cfg: MatchConfig): void {
    this.audio.unlock();
    this.clearLobbyShowcase();
    this.config = cfg;
    this.lobbyUI.hide();
    this.cleanupFighters();
    this.switchArenaMap(cfg.mapId);
    this.arena.setThemeColor(cfg.gameMode === 'boss' ? 0xf97316 : 0x38bdf8);

    this.player = new Fighter('player', getCharacterBlueprint(cfg.playerArchetype), this.renderer.scene);
    this.enemy = new Fighter('enemy', getCharacterBlueprint(cfg.enemyArchetype), this.renderer.scene);

    // Mount both Soul Cards onto the giant 3D Arena Hologram Billboards!
    const pCard = this.player.blueprint.card;
    const eCard = this.enemy.blueprint.card;
    this.arenaCards.setMatchModeVisibility(true);
    this.arenaCards.setCards(
      this.cardTextures.getCardTexture(pCard),
      pCard.accentHex,
      this.cardTextures.getCardTexture(eCard),
      eCard.accentHex,
    );

    const isTraining = cfg.gameMode === 'training';
    this.player.fastCooldowns = isTraining;
    this.enemy.damageScale =
      cfg.gameMode === 'boss'
        ? 1.0
        : cfg.difficulty === 'normal'
          ? 0.7
          : cfg.difficulty === 'hard'
            ? 0.95
            : 1.08;
    this.aiController.mode =
      cfg.gameMode === 'boss' ? 'boss_warden' : isTraining ? 'dummy_idle' : cfg.difficulty;

    this.roundNumber = 1;
    this.playerWins = 0;
    this.enemyWins = 0;
    this.stats = createEmptyMatchStats();

    this.hud.mount(
      this.player,
      this.enemy,
      isTraining,
      this.cardTextures.getCardDataUrl(pCard),
      this.cardTextures.getCardDataUrl(eCard),
    );
    this.input.enabled = true;
    this.input.requestLock();
    this.audio.setBgmIntensity('combat');

    this.beginRound();
  }

  private beginRound(): void {
    if (!this.player || !this.enemy || !this.config) return;
    this.loop.resetModifiers();
    this.projectiles.clear();
    this.vfx.clear();
    this.aiController.resetForRound();

    this.player.resetForRound(new THREE.Vector3(0, 0, 9.5), 0);
    this.enemy.resetForRound(new THREE.Vector3(0, 0, -9.5), Math.PI);
    // Auto-enable Lock-on by default so camera tracks opponent smoothly (Tab / MMB toggles freely)
    this.playerController.lockedOn = this.config.gameMode !== 'training';
    this.tpCam.snapBehind(this.player.body.position, 0);

    if (this.config.gameMode === 'training') {
      this.player.ultGauge = 100;
      this.phase = 'FIGHTING';
      this.hud.showBanner('TRAINING ROOM', 'Phím 1-3 đổi Dummy · Phím 4 nạp 100% Ult · Phím M tắt BGM', 2.2);
    } else if (this.config.gameMode === 'boss') {
      this.hud.setBossPhase(1);
      this.phase = 'INTRO';
      this.phaseTimer = 1.65;
      this.audio.playRoundBell();
      this.hud.showBanner('BOSS RAID', 'OBSIDIAN WARDEN — NHẢY QUA SÓNG & NẤP SAU CỘT ĐÁ', 1.6);
    } else {
      this.phase = 'INTRO';
      this.phaseTimer = 1.45;
      this.audio.playRoundBell();
      this.hud.showBanner(`ROUND ${this.roundNumber}`, 'PREPARE FOR COMBAT', 1.35);
    }
  }

  private returnToLobby(): void {
    this.input.exitLock();
    this.input.enabled = false;
    this.hud.hideModal();
    this.hud.unmount();
    this.cleanupFighters();
    this.projectiles.clear();
    this.vfx.clear();
    this.audio.setBgmIntensity('lobby');
    this.phase = 'LOBBY';
    this.lobbyUI.show();
  }

  private cleanupFighters(): void {
    if (this.player) {
      this.player.dispose(this.renderer.scene);
      this.player = null;
    }
    if (this.enemy) {
      this.enemy.dispose(this.renderer.scene);
      this.enemy = null;
    }
  }

  private readonly handleShowcasePointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'LOBBY') return;
    const target = e.target as HTMLElement | null;
    // Only orbit when dragging on the open center 3D stage (not buttons/panels)
    if (target && target.closest('.panel-card, .mode-tabs, .lobby-card-dock, button, label, input')) return;
    this.showcaseDragging = true;
    this.showcaseAutoSpin = false;
    this.showcaseLastX = e.clientX;
    this.showcaseLastY = e.clientY;
  };

  private readonly handleShowcasePointerMove = (e: PointerEvent): void => {
    if (this.phase !== 'LOBBY' || !this.showcaseDragging) return;
    const dx = e.clientX - this.showcaseLastX;
    const dy = e.clientY - this.showcaseLastY;
    this.showcaseLastX = e.clientX;
    this.showcaseLastY = e.clientY;
    this.showcaseYaw += dx * 0.012;
    this.showcasePitch = THREE.MathUtils.clamp(this.showcasePitch + dy * 0.008, -0.15, 0.72);
  };

  private readonly handleShowcasePointerUp = (): void => {
    this.showcaseDragging = false;
  };

  private readonly handleShowcaseWheel = (e: WheelEvent): void => {
    if (this.phase !== 'LOBBY') return;
    const target = e.target as HTMLElement | null;
    if (target && target.closest('.skill-preview-list, .lobby-card-dock')) return;
    this.showcaseZoomDist = THREE.MathUtils.clamp(this.showcaseZoomDist + e.deltaY * 0.003, 2.35, 7.5);
  };

  private readonly handleGlobalHotkeys = (e: KeyboardEvent): void => {
    if (e.code === 'KeyM') {
      const muted = this.audio.toggleMute();
      if (this.phase === 'FIGHTING') {
        this.hud.showBanner(muted ? 'AUDIO MUTED' : 'AUDIO ON', '', 0.8);
      }
      return;
    }

    if (e.code === 'BracketRight' || e.code === 'BracketLeft') {
      const delta = e.code === 'BracketRight' ? 0.0005 : -0.0005;
      this.tpCam.sensitivity = THREE.MathUtils.clamp(this.tpCam.sensitivity + delta, 0.001, 0.007);
      if (this.phase === 'FIGHTING') {
        this.hud.showBanner(`MOUSE SENS: ${(this.tpCam.sensitivity * 1000).toFixed(1)}`, '[ / ] để chỉnh', 0.8);
      }
      return;
    }

    if (this.phase !== 'FIGHTING' || !this.config || this.config.gameMode !== 'training') return;
    if (!this.player || !this.enemy) return;

    const updateLabel = (): void => {
      const modeNames: Record<AIMode, string> = {
        dummy_idle: 'Đứng yên',
        dummy_block: 'Chỉ đỡ đòn',
        dummy_fight: 'Tự đánh trả',
        normal: 'Normal',
        hard: 'Hard',
        nightmare: 'Nightmare',
        boss_warden: 'Boss',
      };
      this.hud.setTrainingStatus(
        `AI: ${modeNames[this.aiController.mode]} · Fast CD: ${this.player!.fastCooldowns ? 'BẬT' : 'TẮT'}`,
      );
    };

    if (e.code === 'Digit1') {
      this.aiController.mode = 'dummy_idle';
      updateLabel();
    } else if (e.code === 'Digit2') {
      this.aiController.mode = 'dummy_block';
      updateLabel();
    } else if (e.code === 'Digit3') {
      this.aiController.mode = 'dummy_fight';
      updateLabel();
    } else if (e.code === 'Digit4') {
      this.player.hp = this.player.blueprint.stats.maxHp;
      this.player.stamina = this.player.blueprint.stats.maxStamina;
      this.player.ultGauge = 100;
      this.enemy.hp = this.enemy.blueprint.stats.maxHp;
      this.enemy.poise = this.enemy.blueprint.stats.maxPoise;
      this.hud.showBanner('REFILL!', 'Full HP & 100% Ultimate', 0.9);
    } else if (e.code === 'Digit0') {
      this.player.fastCooldowns = !this.player.fastCooldowns;
      updateLabel();
    }
  };

  private fixedUpdate(dt: number): void {
    if (this.phase === 'LOBBY') return;
    if (!this.player || !this.enemy || !this.config) return;

    if (!this.input.isPointerLocked && (this.phase === 'FIGHTING' || this.phase === 'INTRO')) {
      return;
    }

    if (this.phase === 'INTRO') {
      this.phaseTimer -= dt;
      this.player.fixedUpdate(dt, this);
      this.enemy.fixedUpdate(dt, this);
      if (this.phaseTimer <= 0) {
        this.phase = 'FIGHTING';
        this.audio.playRoundBell();
        this.hud.showBanner('FIGHT!', '', 0.85);
      }
      this.input.endFixedStep(dt);
      return;
    }

    if (this.phase === 'FIGHTING') {
      this.stats.elapsedSec += dt;
      this.playerController.update(dt, this.player, this.enemy, this.input, this.tpCam, this);
      this.aiController.update(dt, this.enemy, this.player, this);

      this.player.fixedUpdate(dt, this);
      this.enemy.fixedUpdate(dt, this);
      resolveFighterSeparation(this.player.body, this.enemy.body, this.arena.radius);
      this.projectiles.update(dt, this);

      if (!this.player.isAlive || !this.enemy.isAlive) {
        if (this.config.gameMode === 'training') {
          const dead = !this.enemy.isAlive ? this.enemy : this.player;
          dead.resetForRound(
            dead === this.enemy ? new THREE.Vector3(0, 0, -9.5) : new THREE.Vector3(0, 0, 9.5),
            dead === this.enemy ? Math.PI : 0,
          );
          this.hud.showBanner('DUMMY RESPAWNED', '', 0.9);
        } else {
          this.handleRoundFinished();
        }
      }
    } else if (this.phase === 'ROUND_END') {
      this.phaseTimer -= dt;
      this.player.fixedUpdate(dt, this);
      this.enemy.fixedUpdate(dt, this);
      this.projectiles.update(dt, this);
      if (this.phaseTimer <= 0) {
        const winsNeeded = this.config.gameMode === 'boss' ? 1 : 2;
        if (this.playerWins >= winsNeeded || this.enemyWins >= winsNeeded) {
          this.phase = 'MATCH_END';
          this.input.exitLock();
          this.audio.setBgmIntensity('lobby');
          const won = this.playerWins >= winsNeeded;
          const rank = computeMatchRank(this.stats, won);
          const subtitle =
            this.config.gameMode === 'boss'
              ? won
                ? 'Bạn đã hạ gục Trùm Cổ Ngữ OBSIDIAN WARDEN!'
                : 'Obsidian Warden đã áp đảo đấu trường.'
              : `Tỉ số chung cuộc: ${this.playerWins} – ${this.enemyWins}`;

          this.hud.showRankModal(
            won ? 'CHIẾN THẮNG!' : 'THẤT BẠI',
            subtitle,
            this.stats,
            rank,
            'Đấu Lại Ngay',
            () => this.startMatch(this.config!),
            'Về Sảnh Chọn Tướng',
            () => this.returnToLobby(),
          );
        } else {
          this.roundNumber++;
          this.beginRound();
        }
      }
    }

    this.input.endFixedStep(dt);
  }

  private handleRoundFinished(): void {
    if (!this.player || !this.enemy || !this.config) return;
    this.phase = 'ROUND_END';
    this.phaseTimer = 2.4;
    this.loop.triggerSlowMo(0.32, 1.0);
    this.audio.playExplosion();

    if (this.player.isAlive) {
      this.playerWins++;
      this.hud.showBanner(
        this.config.gameMode === 'boss' ? 'BOSS SLAIN!' : 'K.O.!',
        this.config.gameMode === 'boss'
          ? 'OBSIDIAN WARDEN ĐÃ BỊ TIÊU DIỆT'
          : `Bạn thắng Hiệp ${this.roundNumber} (${this.playerWins} - ${this.enemyWins})`,
        2.2,
      );
    } else {
      this.enemyWins++;
      this.hud.showBanner(
        'DEFEATED',
        this.config.gameMode === 'boss'
          ? 'Bạn đã gục ngã trước Boss'
          : `AI thắng Hiệp ${this.roundNumber} (${this.playerWins} - ${this.enemyWins})`,
        2.2,
      );
    }
  }

  private renderFrame(frameDt: number): void {
    this.arena.update(frameDt);
    this.arenaCards.update(frameDt);
    this.vfx.update(frameDt);

    if (this.phase === 'LOBBY') {
      if (this.showcaseRig && this.showcaseAnimator) {
        if (this.showcaseAutoSpin && !this.showcaseDragging) {
          this.showcaseYaw += frameDt * 0.45;
        }
        this.showcaseRig.root.rotation.y = this.showcaseYaw;
        this.showcaseAnimator.update(frameDt, 'IDLE', 0, null, 0);
        this.showcaseRig.updateVisualEffects(frameDt, 1.6);
      }
      const camY = 0.95 + Math.sin(this.showcasePitch) * this.showcaseZoomDist;
      const camZ = Math.cos(this.showcasePitch) * this.showcaseZoomDist;
      this.renderer.camera.position.set(0, Math.max(0.45, camY), camZ);
      this.renderer.camera.lookAt(0, 0.92, 0);
    } else if (this.player && this.enemy && this.config) {
      this.player.updateVisuals(frameDt);
      this.enemy.updateVisuals(frameDt);

      const lockTarget = this.playerController.lockedOn && this.enemy.isAlive
        ? this.enemy.body.position
        : null;
      this.tpCam.update(frameDt, this.player.body.position, lockTarget, this.arena.pillars, this.arena.radius);

      this.hud.update(
        frameDt,
        this.player,
        this.enemy,
        this.playerWins,
        this.enemyWins,
        this.config.gameMode === 'training' || this.config.gameMode === 'boss',
        this.playerController.lockedOn,
        this.renderer.camera,
      );
    }

    this.renderer.render();
  }
}
