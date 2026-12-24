import * as THREE from 'three';
import { GameLoop } from '@/core/GameLoop';
import { Renderer } from '@/core/Renderer';
import { InputManager } from '@/core/InputManager';
import { ThirdPersonCamera } from '@/core/ThirdPersonCamera';
import { Arena } from '@/world/Arena';
import { VFXManager } from '@/vfx/VFXManager';
import { SynthAudio } from '@/audio/SynthAudio';
import { Fighter } from '@/combat/Fighter';
import { ProjectileManager } from '@/combat/ProjectileManager';
import type { CombatWorldAPI, DamagePayload, GroundZoneConfig, HitReport, ProjectileConfig } from '@/combat/CombatTypes';
import type { AttackShape, CylinderObstacle } from '@/physics/CollisionTypes';
import { resolveFighterSeparation, testAttackShapeVsCapsule } from '@/physics/SpatialSolver';
import { getCharacterBlueprint } from '@/characters/registry';
import { PlayerController } from '@/controllers/PlayerController';
import { AIController, type AIMode } from '@/controllers/AIController';
import { LobbyUI, type MatchConfig } from '@/ui/LobbyUI';
import { CombatHUD } from '@/ui/CombatHUD';

type MatchPhase = 'LOBBY' | 'INTRO' | 'FIGHTING' | 'ROUND_END' | 'MATCH_END';

export class MatchManager implements CombatWorldAPI {
  private readonly renderer: Renderer;
  private readonly loop: GameLoop;
  private readonly input: InputManager;
  private readonly tpCam: ThirdPersonCamera;
  private readonly arena: Arena;
  public readonly vfx: VFXManager;
  public readonly audio: SynthAudio;
  private readonly projectiles: ProjectileManager;

  private readonly playerController = new PlayerController();
  private readonly aiController = new AIController('normal');
  private readonly lobbyUI: LobbyUI;
  private readonly hud: CombatHUD;

  private phase: MatchPhase = 'LOBBY';
  private config: MatchConfig | null = null;
  private player: Fighter | null = null;
  private enemy: Fighter | null = null;

  private roundNumber = 1;
  private playerWins = 0;
  private enemyWins = 0;
  private phaseTimer = 0;
  private lobbyOrbitAngle = 0;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.renderer = new Renderer(canvas);
    this.input = new InputManager(canvas);
    this.tpCam = new ThirdPersonCamera(this.renderer.camera);
    this.arena = new Arena();
    this.renderer.scene.add(this.arena.group);

    this.vfx = new VFXManager(this.renderer.scene);
    this.audio = new SynthAudio();
    this.projectiles = new ProjectileManager(this.renderer.scene);

    this.hud = new CombatHUD(uiRoot);
    this.lobbyUI = new LobbyUI(uiRoot, (cfg) => this.startMatch(cfg));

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

    window.addEventListener('keydown', this.handleTrainingHotkeys);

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
    return Arena.RADIUS;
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
    return target.receiveHit(payload, attacker, this);
  }

  public spawnProjectile(cfg: ProjectileConfig): void {
    this.projectiles.spawnProjectile(cfg);
  }

  public spawnGroundZone(cfg: GroundZoneConfig): void {
    this.projectiles.spawnGroundZone(cfg);
  }

  public triggerHitstop(durationSec: number): void {
    this.loop.triggerHitstop(durationSec);
  }

  public addCameraShake(intensity: number, durationSec: number): void {
    this.tpCam.addShake(intensity, durationSec);
  }

  public spawnFloatingText(worldPos: THREE.Vector3, text: string, colorCss: string): void {
    this.hud.spawnFloatingText(worldPos, text, colorCss, this.renderer.camera);
  }

  private startMatch(cfg: MatchConfig): void {
    this.audio.unlock();
    this.config = cfg;
    this.lobbyUI.hide();
    this.cleanupFighters();

    this.player = new Fighter('player', getCharacterBlueprint(cfg.playerArchetype), this.renderer.scene);
    this.enemy = new Fighter('enemy', getCharacterBlueprint(cfg.enemyArchetype), this.renderer.scene);

    const isTraining = cfg.gameMode === 'training';
    this.player.fastCooldowns = isTraining;
    this.aiController.mode = isTraining ? 'dummy_idle' : cfg.difficulty;

    this.roundNumber = 1;
    this.playerWins = 0;
    this.enemyWins = 0;

    this.hud.mount(this.player, this.enemy, isTraining);
    this.input.enabled = true;
    this.input.requestLock();

    this.beginRound();
  }

  private beginRound(): void {
    if (!this.player || !this.enemy || !this.config) return;
    this.loop.resetModifiers();
    this.projectiles.clear();
    this.vfx.clear();

    this.player.resetForRound(new THREE.Vector3(0, 0, 9.5), 0);
    this.enemy.resetForRound(new THREE.Vector3(0, 0, -9.5), Math.PI);
    this.playerController.lockedOn = false;
    this.tpCam.snapBehind(this.player.body.position, 0);

    if (this.config.gameMode === 'training') {
      this.player.ultGauge = 100;
      this.phase = 'FIGHTING';
      this.hud.showBanner('TRAINING ROOM', 'Phím 1-3 đổi hành vi Dummy · Phím 4 nạp 100% Ult', 2.0);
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

  private readonly handleTrainingHotkeys = (e: KeyboardEvent): void => {
    if (this.phase !== 'FIGHTING' || !this.config || this.config.gameMode !== 'training') return;
    if (!this.player || !this.enemy) return;

    const updateLabel = (): void => {
      const modeNames: Record<AIMode, string> = {
        dummy_idle: 'Đứng yên',
        dummy_block: 'Chỉ đỡ đòn',
        dummy_fight: 'Tự đánh trả',
        normal: 'Normal',
        hard: 'Hard',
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
    if (this.phase === 'LOBBY') {
      return;
    }

    if (!this.player || !this.enemy || !this.config) return;

    // Pause combat when pointer is unlocked during active fight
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
      this.playerController.update(dt, this.player, this.enemy, this.input, this.tpCam, this);
      this.aiController.update(dt, this.enemy, this.player, this);

      this.player.fixedUpdate(dt, this);
      this.enemy.fixedUpdate(dt, this);
      resolveFighterSeparation(this.player.body, this.enemy.body, Arena.RADIUS);
      this.projectiles.update(dt, this);

      // Check round victory / training respawn
      if (!this.player.isAlive || !this.enemy.isAlive) {
        if (this.config.gameMode === 'training') {
          const dead = !this.enemy.isAlive ? this.enemy : this.player;
          dead.resetForRound(dead === this.enemy ? new THREE.Vector3(0, 0, -9.5) : new THREE.Vector3(0, 0, 9.5), dead === this.enemy ? Math.PI : 0);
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
        if (this.playerWins >= 2 || this.enemyWins >= 2) {
          this.phase = 'MATCH_END';
          this.input.exitLock();
          const won = this.playerWins >= 2;
          this.hud.showModal(
            won ? 'CHIẾN THẮNG!' : 'THẤT BẠI',
            `Tỉ số chung cuộc: ${this.playerWins} – ${this.enemyWins}`,
            'Đấu Lại Ngay',
            () => this.startMatch(this.config!),
            'Chọn Tướng Khác',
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
    if (!this.player || !this.enemy) return;
    this.phase = 'ROUND_END';
    this.phaseTimer = 2.4;
    this.loop.triggerSlowMo(0.32, 1.0);
    this.audio.playExplosion();

    if (this.player.isAlive) {
      this.playerWins++;
      this.hud.showBanner('K.O.!', `Bạn thắng Hiệp ${this.roundNumber} (${this.playerWins} - ${this.enemyWins})`, 2.2);
    } else {
      this.enemyWins++;
      this.hud.showBanner('DEFEATED', `AI thắng Hiệp ${this.roundNumber} (${this.playerWins} - ${this.enemyWins})`, 2.2);
    }
  }

  private renderFrame(frameDt: number): void {
    this.arena.update(frameDt);
    this.vfx.update(frameDt);

    if (this.phase === 'LOBBY') {
      this.lobbyOrbitAngle += frameDt * 0.16;
      const r = 21;
      this.renderer.camera.position.set(
        Math.cos(this.lobbyOrbitAngle) * r,
        9.5,
        Math.sin(this.lobbyOrbitAngle) * r,
      );
      this.renderer.camera.lookAt(0, 1.5, 0);
    } else if (this.player && this.enemy && this.config) {
      this.player.updateVisuals(frameDt);
      this.enemy.updateVisuals(frameDt);

      const lockTarget = this.playerController.lockedOn && this.enemy.isAlive
        ? this.enemy.body.position
        : null;
      this.tpCam.update(frameDt, this.player.body.position, lockTarget, this.arena.pillars, Arena.RADIUS);

      this.hud.update(
        frameDt,
        this.player,
        this.enemy,
        this.playerWins,
        this.enemyWins,
        this.config.gameMode === 'training',
        this.playerController.lockedOn,
        this.renderer.camera,
      );
    }

    this.renderer.render();
  }
}

