import * as THREE from 'three';
import type { Fighter } from '@/combat/Fighter';
import type { ActiveSkillSlot } from '@/combat/CombatTypes';

export class CombatHUD {
  private readonly root: HTMLElement;
  private container: HTMLDivElement | null = null;
  private damageLayer: HTMLDivElement | null = null;
  private lockonReticle: HTMLDivElement | null = null;
  private bannerEl: HTMLDivElement | null = null;
  private modalEl: HTMLDivElement | null = null;

  private bannerTimer = 0;

  // Cached DOM references for fast per-frame updates
  private enemyHpFill!: HTMLElement;
  private enemyPoiseFill!: HTMLElement;
  private enemyHpText!: HTMLElement;
  private enemyPipsEl!: HTMLElement;

  private playerHpFill!: HTMLElement;
  private playerStamFill!: HTMLElement;
  private playerPoiseFill!: HTMLElement;
  private playerHpText!: HTMLElement;
  private playerPipsEl!: HTMLElement;
  private trainingStatusEl: HTMLElement | null = null;

  private skillSlotEls!: Record<ActiveSkillSlot, { box: HTMLElement; cd: HTMLElement }>;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  public mount(player: Fighter, enemy: Fighter, isTraining: boolean): void {
    this.unmount();
    this.container = document.createElement('div');
    this.container.className = 'combat-hud';

    const skillBoxes = (['Q', 'E', 'F', 'R'] as const)
      .map((slot) => {
        const sk = player.blueprint.skills[slot];
        return `
          <div class="skill-slot ${slot === 'R' ? 'ult-slot' : ''}" id="slot-${slot}">
            <span class="skill-key">${slot}</span>
            <div class="skill-title">${sk.name}</div>
            <div class="skill-cd-overlay" id="cd-${slot}" style="display:none;"></div>
          </div>
        `;
      })
      .join('');

    this.container.innerHTML = `
      <div class="damage-layer" id="dmg-layer"></div>
      <div class="crosshair"></div>
      <div class="lockon-reticle" id="lockon-reticle"></div>

      <div class="enemy-hud">
        <div class="hud-top-row">
          <div class="fighter-label" style="color:${enemy.blueprint.accentCss}">
            AI · ${enemy.blueprint.name}
          </div>
          <div style="display:flex;gap:12px;align-items:center;">
            <span id="enemy-hp-text" style="font-size:0.78rem;color:#cbd5e1;font-weight:700;"></span>
            <div class="round-pips" id="enemy-pips"></div>
          </div>
        </div>
        <div class="bar-track"><div class="bar-fill bar-hp-enemy" id="enemy-hp-fill"></div></div>
        <div class="bar-track bar-Track-sm"><div class="bar-fill bar-poise" id="enemy-poise-fill"></div></div>
      </div>

      <div class="hud-corner-panel">
        ${
          isTraining
            ? `
          <strong>PHÒNG TẬP (TRAINING)</strong><br/>
          <span id="training-status">AI: Đứng yên · Fast CD: BẬT</span><br/>
          <strong>[1]</strong> Đứng yên · <strong>[2]</strong> Chỉ Đỡ · <strong>[3]</strong> Tự đánh<br/>
          <strong>[4]</strong> Đầy máu & 100% Ult · <strong>[0]</strong> Bật/Tắt Hồi chiêu nhanh<br/>
          <strong>[ESC]</strong> Tạm dừng / Về Sảnh
        `
            : `
          <strong>ĐIỀU KHIỂN NHANH</strong><br/>
          <strong>WASD</strong> Di chuyển · <strong>Space</strong> Nhảy<br/>
          <strong>LMB</strong> Combo · <strong>RMB</strong> Đỡ / Parry<br/>
          <strong>Shift</strong> Né · <strong>Tab</strong> Khóa mục tiêu<br/>
          <strong>ESC</strong> Tạm dừng / Về Sảnh
        `
        }
      </div>

      <div class="player-hud">
        <div class="hud-top-row">
          <div class="fighter-label" style="color:${player.blueprint.accentCss}">
            ${player.blueprint.name}
          </div>
          <div class="round-pips" id="player-pips"></div>
        </div>
        <div class="stat-row-label"><span>HP</span><span id="player-hp-text"></span></div>
        <div class="bar-track"><div class="bar-fill bar-hp-player" id="player-hp-fill"></div></div>
        <div class="stat-row-label"><span>STAMINA</span><span>Shift / RMB</span></div>
        <div class="bar-track bar-Track-sm"><div class="bar-fill bar-stamina" id="player-stam-fill"></div></div>
        <div class="stat-row-label"><span>POISE</span><span>Kháng choáng</span></div>
        <div class="bar-track bar-Track-sm"><div class="bar-fill bar-poise" id="player-poise-fill"></div></div>
      </div>

      <div class="skills-bar">${skillBoxes}</div>

      <div class="center-banner" id="center-banner" style="display:none;"></div>
      <div class="modal-backdrop interactive" id="hud-modal" style="display:none;"></div>
    `;

    this.root.appendChild(this.container);

    this.damageLayer = this.container.querySelector('#dmg-layer');
    this.lockonReticle = this.container.querySelector('#lockon-reticle');
    this.bannerEl = this.container.querySelector('#center-banner');
    this.modalEl = this.container.querySelector('#hud-modal');

    this.enemyHpFill = this.container.querySelector('#enemy-hp-fill')!;
    this.enemyPoiseFill = this.container.querySelector('#enemy-poise-fill')!;
    this.enemyHpText = this.container.querySelector('#enemy-hp-text')!;
    this.enemyPipsEl = this.container.querySelector('#enemy-pips')!;

    this.playerHpFill = this.container.querySelector('#player-hp-fill')!;
    this.playerStamFill = this.container.querySelector('#player-stam-fill')!;
    this.playerPoiseFill = this.container.querySelector('#player-poise-fill')!;
    this.playerHpText = this.container.querySelector('#player-hp-text')!;
    this.playerPipsEl = this.container.querySelector('#player-pips')!;
    this.trainingStatusEl = this.container.querySelector('#training-status');

    this.skillSlotEls = {
      Q: { box: this.container.querySelector('#slot-Q')!, cd: this.container.querySelector('#cd-Q')! },
      E: { box: this.container.querySelector('#slot-E')!, cd: this.container.querySelector('#cd-E')! },
      F: { box: this.container.querySelector('#slot-F')!, cd: this.container.querySelector('#cd-F')! },
      R: { box: this.container.querySelector('#slot-R')!, cd: this.container.querySelector('#cd-R')! },
    };
  }

  public unmount(): void {
    if (this.container) {
      this.container.remove();
      this.container = null;
    }
  }

  public setTrainingStatus(text: string): void {
    if (this.trainingStatusEl) {
      this.trainingStatusEl.textContent = text;
    }
  }

  public showBanner(title: string, subtitle = '', durationSec = 1.6): void {
    if (!this.bannerEl) return;
    this.bannerEl.innerHTML = `
      <div class="banner-main">${title}</div>
      ${subtitle ? `<div class="banner-sub">${subtitle}</div>` : ''}
    `;
    this.bannerEl.style.display = 'block';
    this.bannerTimer = durationSec;
  }

  public showModal(
    title: string,
    message: string,
    primaryLabel: string,
    onPrimary: () => void,
    secondaryLabel?: string,
    onSecondary?: () => void,
  ): void {
    if (!this.modalEl) return;
    this.modalEl.innerHTML = `
      <div class="modal-box">
        <h2>${title}</h2>
        <p>${message}</p>
        <div class="modal-actions">
          ${secondaryLabel ? `<button class="btn-secondary" id="modal-sec">${secondaryLabel}</button>` : ''}
          <button class="btn-primary" id="modal-pri">${primaryLabel}</button>
        </div>
      </div>
    `;
    this.modalEl.style.display = 'flex';
    this.modalEl.querySelector('#modal-pri')?.addEventListener('click', () => {
      this.hideModal();
      onPrimary();
    });
    if (secondaryLabel && onSecondary) {
      this.modalEl.querySelector('#modal-sec')?.addEventListener('click', () => {
        this.hideModal();
        onSecondary();
      });
    }
  }

  public hideModal(): void {
    if (this.modalEl) {
      this.modalEl.style.display = 'none';
    }
  }

  public spawnFloatingText(
    worldPos: THREE.Vector3,
    text: string,
    colorCss: string,
    camera: THREE.Camera,
  ): void {
    if (!this.damageLayer) return;
    const projected = worldPos.clone().project(camera);
    if (projected.z > 1) return;

    const x = (projected.x * 0.5 + 0.5) * window.innerWidth + (Math.random() - 0.5) * 26;
    const y = (-projected.y * 0.5 + 0.5) * window.innerHeight - 10;

    const el = document.createElement('div');
    el.className = 'dmg-float';
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.color = colorCss;
    this.damageLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 860);
  }

  public update(
    dt: number,
    player: Fighter,
    enemy: Fighter,
    playerWins: number,
    enemyWins: number,
    isTraining: boolean,
    lockedOn: boolean,
    camera: THREE.Camera,
  ): void {
    if (!this.container) return;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0 && this.bannerEl) {
        this.bannerEl.style.display = 'none';
      }
    }

    // Bars
    this.enemyHpFill.style.width = `${(enemy.hp / enemy.blueprint.stats.maxHp) * 100}%`;
    this.enemyPoiseFill.style.width = `${(enemy.poise / enemy.blueprint.stats.maxPoise) * 100}%`;
    this.enemyHpText.textContent = `${Math.ceil(enemy.hp)} / ${enemy.blueprint.stats.maxHp}`;

    this.playerHpFill.style.width = `${(player.hp / player.blueprint.stats.maxHp) * 100}%`;
    this.playerStamFill.style.width = `${(player.stamina / player.blueprint.stats.maxStamina) * 100}%`;
    this.playerPoiseFill.style.width = `${(player.poise / player.blueprint.stats.maxPoise) * 100}%`;
    this.playerHpText.textContent = `${Math.ceil(player.hp)} / ${player.blueprint.stats.maxHp}`;

    // Round Pips (Best-of-3 -> first to 2 wins)
    if (!isTraining) {
      this.playerPipsEl.innerHTML = [0, 1]
        .map((i) => `<span class="pip ${i < playerWins ? 'won' : ''}"></span>`)
        .join('');
      this.enemyPipsEl.innerHTML = [0, 1]
        .map((i) => `<span class="pip ${i < enemyWins ? 'won' : ''}"></span>`)
        .join('');
    } else {
      this.playerPipsEl.innerHTML = '';
      this.enemyPipsEl.innerHTML = '';
    }

    // Skills
    for (const slot of ['Q', 'E', 'F', 'R'] as const) {
      const ui = this.skillSlotEls[slot];
      const cd = player.cooldowns[slot];

      if (slot === 'R') {
        const pct = Math.floor(player.ultGauge);
        if (pct >= 100 && cd <= 0) {
          ui.cd.style.display = 'none';
          ui.box.classList.add('ult-ready');
        } else {
          ui.box.classList.remove('ult-ready');
          ui.cd.style.display = 'flex';
          ui.cd.textContent = `${pct}%`;
        }
      } else if (cd > 0.05) {
        ui.cd.style.display = 'flex';
        ui.cd.textContent = cd.toFixed(1);
        ui.box.classList.remove('ready');
      } else {
        ui.cd.style.display = 'none';
        ui.box.classList.add('ready');
      }
    }

    // Lock-on Reticle
    if (this.lockonReticle) {
      if (lockedOn && enemy.isAlive) {
        const p = enemy.centerWorldPos.clone().project(camera);
        if (p.z <= 1) {
          this.lockonReticle.style.display = 'block';
          this.lockonReticle.style.left = `${(p.x * 0.5 + 0.5) * window.innerWidth}px`;
          this.lockonReticle.style.top = `${(-p.y * 0.5 + 0.5) * window.innerHeight}px`;
        } else {
          this.lockonReticle.style.display = 'none';
        }
      } else {
        this.lockonReticle.style.display = 'none';
      }
    }
  }
}

