import * as THREE from 'three';
import type { Fighter } from '@/combat/Fighter';
import type { SkillKeyCode } from '@/combat/CombatTypes';
import type { MatchRankResult, MatchStatsData } from '@/game/MatchStats';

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
  private playerFormBadgeEl: HTMLElement | null = null;
  private bossPhaseEl: HTMLElement | null = null;
  private trainingStatusEl: HTMLElement | null = null;
  private skillsBarEl!: HTMLElement;
  private passiveBoxEl!: HTMLElement;
  private passiveNameEl!: HTMLElement;
  private passiveValEl!: HTMLElement;
  private passiveFillEl!: HTMLElement;

  private renderedFormId = '';
  private skillSlotEls = new Map<SkillKeyCode, { box: HTMLElement; cd: HTMLElement }>();

  constructor(root: HTMLElement) {
    this.root = root;
  }

  public mount(
    player: Fighter,
    enemy: Fighter,
    isTraining: boolean,
    playerCardUrl = '',
    enemyCardUrl = '',
  ): void {
    this.unmount();
    this.container = document.createElement('div');
    this.container.className = 'combat-hud';
    this.renderedFormId = '';

    this.container.innerHTML = `
      <div class="damage-layer" id="dmg-layer"></div>
      <div class="crosshair"></div>
      <div class="lockon-reticle" id="lockon-reticle"></div>

      <div class="enemy-hud hud-with-card">
        ${enemyCardUrl ? `<img class="hud-card-thumb" src="${enemyCardUrl}" alt="${enemy.blueprint.name}" style="border-color:${enemy.blueprint.accentCss};" />` : ''}
        <div class="hud-bars-col">
          <div class="hud-top-row">
            <div class="fighter-label" style="color:${enemy.blueprint.accentCss}">
              ${enemy.blueprint.id === 'boss_warden' ? 'BOSS · ' : 'AI · '}${enemy.blueprint.name}
              <span id="boss-phase-badge" style="margin-left:8px;font-size:0.72rem;padding:2px 7px;border-radius:6px;background:rgba(249,115,22,0.22);color:#fb923c;display:${enemy.blueprint.id === 'boss_warden' ? 'inline-block' : 'none'};">PHASE I</span>
            </div>
            <div style="display:flex;gap:12px;align-items:center;">
              <span id="enemy-hp-text" style="font-size:0.78rem;color:#cbd5e1;font-weight:700;"></span>
              <div class="round-pips" id="enemy-pips"></div>
            </div>
          </div>
          <div class="bar-track"><div class="bar-fill bar-hp-enemy" id="enemy-hp-fill"></div></div>
          <div class="bar-track bar-Track-sm"><div class="bar-fill bar-poise" id="enemy-poise-fill"></div></div>
        </div>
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
          <strong>LMB</strong> Đánh thường · <strong>RMB</strong> Đỡ / Parry<br/>
          <strong>Shift</strong> Né · <strong>Tab</strong> Khóa mục tiêu<br/>
          <strong>[ / ]</strong> Nhạy chuột · <strong>M</strong> BGM · <strong>ESC</strong> Dừng
        `
        }
      </div>

      <div class="player-hud hud-with-card" style="width: 385px;">
        ${playerCardUrl ? `<img class="hud-card-thumb" src="${playerCardUrl}" alt="${player.blueprint.name}" style="border-color:${player.blueprint.accentCss};" />` : ''}
        <div class="hud-bars-col">
          <div class="hud-top-row">
            <div class="fighter-label" style="color:${player.blueprint.accentCss}">
              ${player.blueprint.name}
              <span id="player-form-badge" style="margin-left:6px;font-size:0.68rem;padding:2px 6px;border-radius:5px;background:rgba(148,163,184,0.18);color:#cbd5e1;">${player.activeForm.name}</span>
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
      </div>

      <div class="passive-hud-box" id="passive-hud-box" style="display:none;">
        <div class="passive-hud-row">
          <span id="passive-hud-name">PASSIVE</span>
          <span id="passive-hud-val">0%</span>
        </div>
        <div class="bar-track bar-Track-sm"><div class="bar-fill" id="passive-hud-fill" style="width:0%;"></div></div>
      </div>

      <div class="skills-bar" id="skills-bar"></div>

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
    this.playerFormBadgeEl = this.container.querySelector('#player-form-badge');
    this.bossPhaseEl = this.container.querySelector('#boss-phase-badge');
    this.trainingStatusEl = this.container.querySelector('#training-status');
    this.skillsBarEl = this.container.querySelector('#skills-bar')!;
    this.passiveBoxEl = this.container.querySelector('#passive-hud-box')!;
    this.passiveNameEl = this.container.querySelector('#passive-hud-name')!;
    this.passiveValEl = this.container.querySelector('#passive-hud-val')!;
    this.passiveFillEl = this.container.querySelector('#passive-hud-fill')!;

    this.rebuildSkillBar(player);
  }

  private rebuildSkillBar(player: Fighter): void {
    this.renderedFormId = player.activeFormId;
    this.skillSlotEls.clear();
    if (this.playerFormBadgeEl) {
      this.playerFormBadgeEl.textContent = player.activeForm.name;
    }

    this.skillsBarEl.innerHTML = player.activeForm.skillSlots
      .map(
        (entry) => `
          <div class="skill-slot ${entry.isUltimate ? 'ult-slot' : ''}" id="slot-${entry.key}">
            <span class="skill-key">${entry.key}</span>
            <div class="skill-title">${entry.skill.name}</div>
            <div class="skill-cd-overlay" id="cd-${entry.key}" style="display:none;"></div>
          </div>
        `,
      )
      .join('');

    for (const entry of player.activeForm.skillSlots) {
      const box = this.skillsBarEl.querySelector<HTMLElement>(`#slot-${entry.key}`);
      const cd = this.skillsBarEl.querySelector<HTMLElement>(`#cd-${entry.key}`);
      if (box && cd) {
        this.skillSlotEls.set(entry.key, { box, cd });
      }
    }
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

  public setBossPhase(phase: 1 | 2): void {
    if (!this.bossPhaseEl) return;
    if (phase === 2) {
      this.bossPhaseEl.textContent = 'PHASE II · ENRAGED';
      this.bossPhaseEl.style.background = 'rgba(255, 42, 85, 0.28)';
      this.bossPhaseEl.style.color = '#ff2a55';
    } else {
      this.bossPhaseEl.textContent = 'PHASE I';
      this.bossPhaseEl.style.background = 'rgba(249, 115, 22, 0.22)';
      this.bossPhaseEl.style.color = '#fb923c';
    }
  }

  public showRankModal(
    title: string,
    subtitle: string,
    stats: MatchStatsData,
    rank: MatchRankResult,
    primaryLabel: string,
    onPrimary: () => void,
    secondaryLabel: string,
    onSecondary: () => void,
  ): void {
    if (!this.modalEl) return;
    this.modalEl.innerHTML = `
      <div class="modal-box" style="max-width:480px;">
        <h2>${title}</h2>
        <p style="margin-bottom:14px;">${subtitle}</p>
        <div style="display:flex;align-items:center;justify-content:center;gap:24px;margin-bottom:18px;background:rgba(8,12,24,0.75);padding:14px;border-radius:12px;border:1px solid ${rank.colorCss}55;">
          <div style="text-align:center;">
            <div style="font-size:0.72rem;color:#94a3b8;letter-spacing:0.12em;">RANK</div>
            <div style="font-size:3.4rem;font-weight:900;line-height:1;color:${rank.colorCss};text-shadow:0 0 24px ${rank.colorCss}88;">${rank.grade}</div>
            <div style="font-size:0.76rem;color:#cbd5e1;margin-top:4px;">${rank.score} PTS</div>
          </div>
          <div style="text-align:left;font-size:0.82rem;color:#cbd5e1;line-height:1.7;">
            Sát thương gây ra: <strong style="color:#f8fafc;">${Math.round(stats.damageDealt)}</strong><br/>
            Perfect Parry: <strong style="color:#fbbf24;">${stats.perfectParries}</strong><br/>
            Lướt né (Evade): <strong style="color:#38bdf8;">${stats.evades}</strong><br/>
            Phá Poise (Stagger): <strong style="color:#f59e0b;">${stats.staggersInflicted}</strong><br/>
            Thời gian: <strong style="color:#f8fafc;">${stats.elapsedSec.toFixed(1)}s</strong>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn-secondary" id="modal-sec">${secondaryLabel}</button>
          <button class="btn-primary" id="modal-pri">${primaryLabel}</button>
        </div>
      </div>
    `;
    this.modalEl.style.display = 'flex';
    this.modalEl.querySelector('#modal-pri')?.addEventListener('click', () => {
      this.hideModal();
      onPrimary();
    });
    this.modalEl.querySelector('#modal-sec')?.addEventListener('click', () => {
      this.hideModal();
      onSecondary();
    });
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

    if (player.activeFormId !== this.renderedFormId) {
      this.rebuildSkillBar(player);
    }

    // Bars (use activeForm.stats so Form transforms update bar caps seamlessly)
    this.enemyHpFill.style.width = `${(enemy.hp / enemy.stats.maxHp) * 100}%`;
    this.enemyPoiseFill.style.width = `${(enemy.poise / enemy.stats.maxPoise) * 100}%`;
    this.enemyHpText.textContent = `${Math.ceil(enemy.hp)} / ${enemy.stats.maxHp}`;

    this.playerHpFill.style.width = `${(player.hp / player.stats.maxHp) * 100}%`;
    this.playerStamFill.style.width = `${(player.stamina / player.stats.maxStamina) * 100}%`;
    this.playerPoiseFill.style.width = `${(player.poise / player.stats.maxPoise) * 100}%`;
    this.playerHpText.textContent = `${Math.ceil(player.hp)} / ${player.stats.maxHp}`;

    // Custom Passive Gauge Bar
    const passiveHud = player.activeForm.passive?.getHudState?.(player) ?? null;
    if (passiveHud) {
      this.passiveBoxEl.style.display = 'block';
      this.passiveBoxEl.style.borderColor = `${passiveHud.colorCss}88`;
      this.passiveNameEl.textContent = passiveHud.badge ? `${passiveHud.name} · ${passiveHud.badge}` : passiveHud.name;
      this.passiveNameEl.style.color = passiveHud.colorCss;
      this.passiveValEl.textContent = passiveHud.valueText;
      this.passiveFillEl.style.width = `${Math.max(0, Math.min(100, passiveHud.progressPct))}%`;
      this.passiveFillEl.style.background = passiveHud.colorCss;
    } else {
      this.passiveBoxEl.style.display = 'none';
    }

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

    // Dynamic Skills
    for (const entry of player.activeForm.skillSlots) {
      const ui = this.skillSlotEls.get(entry.key);
      if (!ui) continue;
      const cd = player.cooldowns[entry.key];

      if (cd > 0.05) {
        ui.cd.style.display = 'flex';
        ui.cd.textContent = cd.toFixed(1);
        ui.box.classList.remove('ready', 'ult-ready');
      } else if (entry.getHudStatus) {
        const st = entry.getHudStatus(player);
        if (st.ready) {
          ui.cd.style.display = 'none';
          ui.box.classList.add(entry.isUltimate ? 'ult-ready' : 'ready');
        } else {
          ui.box.classList.remove('ready', 'ult-ready');
          ui.cd.style.display = 'flex';
          ui.cd.textContent = st.text ?? 'LOCKED';
        }
      } else if (entry.requiresFullUltGauge ?? entry.isUltimate) {
        const pct = Math.floor(player.ultGauge);
        if (pct >= 100) {
          ui.cd.style.display = 'none';
          ui.box.classList.add('ult-ready');
        } else {
          ui.box.classList.remove('ult-ready');
          ui.cd.style.display = 'flex';
          ui.cd.textContent = `${pct}%`;
        }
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

