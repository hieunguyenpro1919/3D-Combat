import type { ArchetypeId } from '@/character/ProceduralRig';
import { CHARACTER_LIST, getCharacterBlueprint } from '@/characters/registry';
import { resolveBlueprintForms } from '@/combat/CombatTypes';
import type { CardTextureManager } from '@/cards/CardTextureManager';
import { ARENA_MAP_LIST, type ArenaMapId } from '@/world/Arena';

export type PlayableArchetypeId = ArchetypeId;

export interface MatchConfig {
  playerArchetype: PlayableArchetypeId;
  enemyArchetype: ArchetypeId;
  gameMode: 'duel' | 'boss' | 'training';
  difficulty: 'normal' | 'hard' | 'nightmare';
  mapId: ArenaMapId;
}

export class LobbyUI {
  private readonly root: HTMLElement;
  private readonly cardTextures: CardTextureManager;
  private readonly onStart: (cfg: MatchConfig) => void;
  private readonly onPreviewChange: (archetype: PlayableArchetypeId) => void;
  private readonly onMapChange: (mapId: ArenaMapId) => void;
  private container: HTMLDivElement | null = null;
  private unsubscribeCards: (() => void) | null = null;

  private config: MatchConfig = {
    playerArchetype: 'vanguard',
    enemyArchetype: 'phantom',
    gameMode: 'duel',
    difficulty: 'normal',
    mapId: 'school',
  };

  constructor(
    root: HTMLElement,
    cardTextures: CardTextureManager,
    onStart: (cfg: MatchConfig) => void,
    onPreviewChange: (archetype: PlayableArchetypeId) => void,
    onMapChange: (mapId: ArenaMapId) => void,
  ) {
    this.root = root;
    this.cardTextures = cardTextures;
    this.onStart = onStart;
    this.onPreviewChange = onPreviewChange;
    this.onMapChange = onMapChange;
  }

  public show(): void {
    this.hide();
    this.container = document.createElement('div');
    this.container.className = 'lobby-overlay interactive';
    this.root.appendChild(this.container);
    this.unsubscribeCards = this.cardTextures.onCardUpdated(() => this.render());
    this.render();
    this.onPreviewChange(this.config.playerArchetype);
  }

  public hide(): void {
    if (this.unsubscribeCards) {
      this.unsubscribeCards();
      this.unsubscribeCards = null;
    }
    if (this.container) {
      this.container.remove();
      this.container = null;
    }
  }

  private render(): void {
    if (!this.container) return;
    const selected = getCharacterBlueprint(this.config.playerArchetype);
    const resolved = resolveBlueprintForms(selected);
    const defaultForm = resolved.forms[resolved.defaultFormId];

    const passiveHtml = defaultForm.passive
      ? `
        <div class="skill-preview-item" style="border-color:${selected.accentCss}55; background:rgba(30,24,14,0.68);">
          <div class="skill-key-badge" style="background:rgba(251,191,36,0.18);border-color:#fbbf24;color:#fde047;">NỘI</div>
          <div class="skill-preview-text">
            <strong>${defaultForm.passive.name}</strong>
            <p>${defaultForm.passive.description}</p>
          </div>
        </div>
      `
      : '';

    const basicHtml = defaultForm.basicCombo[0]
      ? `
        <div class="skill-preview-item">
          <div class="skill-key-badge">LMB</div>
          <div class="skill-preview-text">
            <strong>${defaultForm.basicCombo[0].name}</strong> <span style="color:#64748b;font-size:0.68rem;">(${defaultForm.basicCombo.length} hit)</span>
            <p>${defaultForm.basicCombo[0].description}</p>
          </div>
        </div>
      `
      : '';

    const skillsHtml =
      passiveHtml +
      basicHtml +
      defaultForm.skillSlots
        .map((entry) => {
          const sk = entry.skill;
          const cdLabel = entry.isUltimate
            ? entry.requiresFullUltGauge === false
              ? 'TỐI THƯỢNG'
              : 'ULT 100%'
            : `${sk.cooldown}s`;
          return `
            <div class="skill-preview-item">
              <div class="skill-key-badge">${entry.key}</div>
              <div class="skill-preview-text">
                <strong>${sk.name}</strong> <span style="color:#64748b;font-size:0.68rem;">(${cdLabel})</span>
                <p>${sk.description}</p>
              </div>
            </div>
          `;
        })
        .join('');

    const dockCardsHtml = CHARACTER_LIST.map((c) => {
      const isSel = c.id === this.config.playerArchetype;
      const imgUrl = this.cardTextures.getCardDataUrl(c.card);
      return `
        <button class="dock-card-btn ${isSel ? 'selected' : ''}" data-player="${c.id}"
          style="--accent: ${c.accentCss}; --accent-glow: ${c.accentCss}77;" title="${c.card.name} — ${c.card.epithet}">
          <img src="${imgUrl}" alt="${c.card.name}" />
          <span class="dock-card-label" style="${isSel ? `color:${c.accentCss};` : ''}">${c.card.name}</span>
        </button>
      `;
    }).join('');

    const enemyPills = CHARACTER_LIST.map((c) => {
      const active = this.config.enemyArchetype === c.id;
      return `
        <button class="enemy-pill-btn ${active ? 'active' : ''}" data-enemy="${c.id}" style="--e-accent:${c.accentCss};" title="${c.name}">
          <span class="enemy-dot"></span>
          <span>${c.name}</span>
        </button>
      `;
    }).join('');

    const mapPills = ARENA_MAP_LIST.map((m) => {
      const active = this.config.mapId === m.id;
      return `<button class="pill-btn ${active ? 'active' : ''}" data-map="${m.id}" title="${m.description}">${m.shortName}</button>`;
    }).join('');

    const isBoss = this.config.gameMode === 'boss';
    const hasCustom = this.cardTextures.hasCustomImage(selected.id);

    this.container.innerHTML = `
      <!-- Top Bar -->
      <div class="lobby-topbar">
        <div class="lobby-brand">
          <div class="lobby-title">AETHER ARENA</div>
          <div class="lobby-subtitle">AUTOMATON × SOUL CARDS · ${CHARACTER_LIST.length} THẺ BÀI</div>
        </div>

        <div class="mode-tabs">
          <button class="mode-tab-btn ${this.config.gameMode === 'duel' ? 'active' : ''}" data-mode="duel">⚔ Duel (Bo3)</button>
          <button class="mode-tab-btn boss ${isBoss ? 'active' : ''}" data-mode="boss">👑 Boss Raid (2 Phase)</button>
          <button class="mode-tab-btn ${this.config.gameMode === 'training' ? 'active' : ''}" data-mode="training">🎯 Phòng Tập</button>
        </div>

        <div style="min-width:170px; text-align:right; color:#94a3b8; font-size:0.72rem; line-height:1.4;">
          <strong style="color:#e2e8f0;">${selected.card.roleTag}</strong> · ${selected.card.name}<br/>
          <span>Mẹo: <code>public/cards/${selected.id}.png</code></span>
        </div>
      </div>

      <!-- Main 3-column Stage (Center stays 100% open & sharp!) -->
      <div class="lobby-stage">
        <!-- Left Panel: Selected Card Info & Full Skill List -->
        <div class="panel-card">
          <div class="selected-hero-header">
            <div>
              <span class="hero-role-pill" style="background:${selected.accentCss};">${selected.card.roleTag}</span>
              <div class="hero-name-lg">${selected.card.name}</div>
              <div class="hero-epithet">${selected.card.epithet}</div>
            </div>
          </div>

          <div class="hero-stats-strip">
            <div class="stat-chip"><span>HP</span><strong>${defaultForm.stats.maxHp}</strong></div>
            <div class="stat-chip"><span>POISE</span><strong>${defaultForm.stats.maxPoise}</strong></div>
            <div class="stat-chip"><span>SPEED</span><strong>${defaultForm.stats.moveSpeed}</strong></div>
          </div>

          <div class="card-upload-bar">
            <label class="card-upload-btn">
              Tải ảnh thẻ (.png/.jpg)
              <input type="file" id="card-file-input" accept="image/*" style="display:none;" />
            </label>
            ${hasCustom ? `<button class="card-reset-btn" id="btn-reset-card">Mặc định</button>` : ''}
          </div>

          <div class="panel-heading" style="margin-bottom:7px;">Nội Tại & Bộ Kỹ Năng</div>
          <div class="skill-preview-list">${skillsHtml}</div>
        </div>

        <!-- Center: Crystal-clear 3D Automaton + Hologram Card Showcase -->
        <div class="lobby-center-spacer">
          <div style="font-size:0.68rem; color:#cbd5e1; opacity:0.8; margin-bottom:6px; letter-spacing:0.08em; text-shadow:0 1px 4px rgba(0,0,0,0.9);">
            🖱 Kéo chuột để xoay 360° · Cuộn chuột để phóng to cận cảnh
          </div>
          <div class="showcase-badge" style="color:${selected.accentCss}; border-color:${selected.accentCss}66;">
            ${selected.card.name.toUpperCase()} · "${selected.card.loreQuote}"
          </div>
        </div>

        <!-- Right Panel: Match Setup -->
        <div class="panel-card">
          <div class="panel-heading">Thiết Lập Trận Đấu</div>

          <div class="setup-group">
            <span class="setup-label">Sàn Đấu (Map)</span>
            <div class="option-pills">${mapPills}</div>
          </div>

          ${
            isBoss
              ? `
            <div class="setup-group" style="background:rgba(124,45,18,0.28); border:1px solid rgba(251,146,60,0.45); border-radius:10px; padding:12px;">
              <div style="color:#fb923c; font-weight:800; font-size:0.84rem; letter-spacing:0.06em;">BOSS: OBSIDIAN WARDEN (1850 HP)</div>
              <p style="color:#cbd5e1; font-size:0.75rem; margin-top:6px; line-height:1.5;">
                • <strong>Seismic Ring</strong>: Bấm <kbd>Space</kbd> nhảy qua sóng địa chấn.<br/>
                • <strong>Phase 2 (≤ 50% HP)</strong>: Nấp sau cột đá để chặn tia Laser <strong>Oblivion Sweep</strong>!
              </p>
            </div>
          `
              : `
            <div class="setup-group">
              <span class="setup-label">Thẻ Đối Thủ AI</span>
              <div class="enemy-grid">${enemyPills}</div>
            </div>
          `
          }

          ${
            this.config.gameMode === 'duel'
              ? `
            <div class="setup-group">
              <span class="setup-label">Độ Khó AI</span>
              <div class="option-pills">
                <button class="pill-btn ${this.config.difficulty === 'normal' ? 'active' : ''}" data-diff="normal">Normal</button>
                <button class="pill-btn ${this.config.difficulty === 'hard' ? 'active' : ''}" data-diff="hard">Hard</button>
                <button class="pill-btn ${this.config.difficulty === 'nightmare' ? 'active' : ''}" data-diff="nightmare" style="${this.config.difficulty === 'nightmare' ? 'border-color:#fb7185;background:rgba(251,113,133,0.22);' : ''}">Nightmare</button>
              </div>
            </div>
          `
              : ''
          }

          <div class="controls-guide">
            <kbd>WASD</kbd> Di chuyển · <kbd>Space</kbd> Nhảy · <kbd>Shift</kbd> Lướt (i-frames)<br/>
            <kbd>LMB</kbd> Đánh thường · <kbd>RMB</kbd> Đỡ / <strong>Parry</strong> · <kbd>Tab</kbd> Lock-on<br/>
            <kbd>Q/E/F/R</kbd> Kỹ năng · <kbd>[ ]</kbd> Nhạy chuột · <kbd>M</kbd> BGM
          </div>

          <button class="start-btn" id="btn-start-match">${isBoss ? 'KHIÊU CHIẾN BOSS' : 'LẮP THẺ & VÀO TRẬN'}</button>
        </div>
      </div>

      <!-- Bottom Horizontal Soul Card Dock -->
      <div class="lobby-card-dock">${dockCardsHtml}</div>
    `;

    this.container.querySelectorAll<HTMLElement>('[data-player]').forEach((el) => {
      el.addEventListener('click', () => {
        this.config.playerArchetype = el.dataset.player as PlayableArchetypeId;
        this.render();
        this.onPreviewChange(this.config.playerArchetype);
      });
    });

    this.container.querySelector<HTMLInputElement>('#card-file-input')?.addEventListener('change', (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      void this.cardTextures.setCustomImageFile(selected.card, file);
    });

    this.container.querySelector('#btn-reset-card')?.addEventListener('click', () => {
      this.cardTextures.resetCustomImage(selected.card);
    });

    this.container.querySelectorAll<HTMLElement>('[data-map]').forEach((el) => {
      el.addEventListener('click', () => {
        this.config.mapId = el.dataset.map as ArenaMapId;
        this.render();
        this.onMapChange(this.config.mapId);
      });
    });

    this.container.querySelectorAll<HTMLElement>('[data-enemy]').forEach((el) => {
      el.addEventListener('click', () => {
        this.config.enemyArchetype = el.dataset.enemy as ArchetypeId;
        this.render();
      });
    });

    this.container.querySelectorAll<HTMLElement>('[data-mode]').forEach((el) => {
      el.addEventListener('click', () => {
        this.config.gameMode = el.dataset.mode as 'duel' | 'boss' | 'training';
        this.render();
      });
    });

    this.container.querySelectorAll<HTMLElement>('[data-diff]').forEach((el) => {
      el.addEventListener('click', () => {
        this.config.difficulty = el.dataset.diff as 'normal' | 'hard' | 'nightmare';
        this.render();
      });
    });

    this.container.querySelector('#btn-start-match')?.addEventListener('click', () => {
      const cfg: MatchConfig = {
        ...this.config,
        enemyArchetype: this.config.gameMode === 'boss' ? 'boss_warden' : this.config.enemyArchetype,
      };
      this.onStart(cfg);
    });
  }
}
