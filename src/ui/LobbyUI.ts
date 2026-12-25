import type { ArchetypeId } from '@/character/ProceduralRig';
import { CHARACTER_LIST, getCharacterBlueprint } from '@/characters/registry';

export type PlayableArchetypeId = 'vanguard' | 'arcanist' | 'phantom';

export interface MatchConfig {
  playerArchetype: PlayableArchetypeId;
  enemyArchetype: ArchetypeId;
  gameMode: 'duel' | 'boss' | 'training';
  difficulty: 'normal' | 'hard' | 'nightmare';
}

export class LobbyUI {
  private readonly root: HTMLElement;
  private readonly onStart: (cfg: MatchConfig) => void;
  private readonly onPreviewChange: (archetype: PlayableArchetypeId) => void;
  private container: HTMLDivElement | null = null;

  private config: MatchConfig = {
    playerArchetype: 'vanguard',
    enemyArchetype: 'phantom',
    gameMode: 'duel',
    difficulty: 'normal',
  };

  constructor(
    root: HTMLElement,
    onStart: (cfg: MatchConfig) => void,
    onPreviewChange: (archetype: PlayableArchetypeId) => void,
  ) {
    this.root = root;
    this.onStart = onStart;
    this.onPreviewChange = onPreviewChange;
  }

  public show(): void {
    this.hide();
    this.container = document.createElement('div');
    this.container.className = 'lobby-overlay interactive';
    this.root.appendChild(this.container);
    this.render();
    this.onPreviewChange(this.config.playerArchetype);
  }

  public hide(): void {
    if (this.container) {
      this.container.remove();
      this.container = null;
    }
  }

  private render(): void {
    if (!this.container) return;
    const selected = getCharacterBlueprint(this.config.playerArchetype);

    const rosterHtml = CHARACTER_LIST.map((c) => {
      const isSel = c.id === this.config.playerArchetype;
      return `
        <button class="char-card ${isSel ? 'selected' : ''}" data-player="${c.id}"
          style="--accent: ${c.accentCss}; --accent-glow: ${c.accentCss}55;">
          <div class="char-role">${c.title}</div>
          <div class="char-name">${c.name}</div>
          <div class="char-stats-mini">
            HP: ${c.stats.maxHp} · Poise: ${c.stats.maxPoise}<br/>
            Speed: ${c.stats.moveSpeed} · Combo: ${c.basicCombo.length} hit
          </div>
        </button>
      `;
    }).join('');

    const skillsHtml = (['Q', 'E', 'F', 'R'] as const)
      .map((slot) => {
        const sk = selected.skills[slot];
        const cdLabel = slot === 'R' ? 'ULT 100%' : `${sk.cooldown}s`;
        return `
          <div class="skill-preview-item">
            <div class="skill-key-badge">${slot}</div>
            <div class="skill-preview-text">
              <strong>${sk.name}</strong> <span style="color:#64748b;font-size:0.74rem;">(${cdLabel})</span>
              <p>${sk.description}</p>
            </div>
          </div>
        `;
      })
      .join('');

    const enemyPills = CHARACTER_LIST.map(
      (c) =>
        `<button class="pill-btn ${this.config.enemyArchetype === c.id ? 'active' : ''}" data-enemy="${c.id}">${c.name}</button>`,
    ).join('');

    const isBoss = this.config.gameMode === 'boss';

    this.container.innerHTML = `
      <div class="lobby-header">
        <div class="lobby-title">AETHER ARENA</div>
        <div class="lobby-subtitle">3D PROCEDURAL ACTION COMBAT · VÒNG KHẮC CHẾ: VANGUARD &gt; PHANTOM &gt; ARCANIST &gt; VANGUARD</div>
      </div>

      <div class="lobby-grid" style="grid-template-columns: 420px 1fr 410px; max-width: 1460px;">
        <div class="panel-card">
          <div class="panel-heading">1. Chọn Nhân Vật (${selected.name})</div>
          <div class="roster-cards" style="grid-template-columns: 1fr; gap: 8px;">${rosterHtml}</div>
          <div class="panel-heading" style="margin-top: 6px;">Bộ Kỹ Năng</div>
          <div class="skill-preview-list">${skillsHtml}</div>
        </div>

        <div style="pointer-events:none; display:flex; flex-direction:column; align-items:center; justify-content:flex-end; min-height: 440px;">
          <div style="background:rgba(10,14,28,0.68); border:1px solid ${selected.accentCss}66; border-radius:999px; padding:6px 18px; font-size:0.78rem; letter-spacing:0.12em; color:${selected.accentCss}; font-weight:800;">
            3D LIVE SHOWCASE · ${selected.name.toUpperCase()}
          </div>
        </div>

        <div class="panel-card">
          <div class="panel-heading">2. Thiết Lập Trận Đấu</div>

          <div class="setup-group">
            <span class="setup-label">Chế độ chơi</span>
            <div class="option-pills">
              <button class="pill-btn ${this.config.gameMode === 'duel' ? 'active' : ''}" data-mode="duel">Duel (Bo3)</button>
              <button class="pill-btn ${isBoss ? 'active' : ''}" data-mode="boss" style="${isBoss ? 'border-color:#f97316;background:rgba(249,115,22,0.22);' : ''}">Boss Raid (2 Phase)</button>
              <button class="pill-btn ${this.config.gameMode === 'training' ? 'active' : ''}" data-mode="training">Phòng Tập</button>
            </div>
          </div>

          ${
            isBoss
              ? `
            <div class="setup-group" style="background:rgba(124,45,18,0.25); border:1px solid rgba(251,146,60,0.4); border-radius:10px; padding:12px;">
              <div style="color:#fb923c; font-weight:800; font-size:0.86rem; letter-spacing:0.08em;">BOSS: OBSIDIAN WARDEN (2600 HP)</div>
              <p style="color:#cbd5e1; font-size:0.78rem; margin-top:6px; line-height:1.45;">
                • <strong>Seismic Ring</strong>: Bấm <kbd>Space</kbd> nhảy qua sóng địa chấn.<br/>
                • <strong>Phase 2 (≤ 50% HP)</strong>: Mở khóa <strong>Oblivion Sweep</strong> — nấp sau cột đá để chặn tia Laser quét 360°!
              </p>
            </div>
          `
              : `
            <div class="setup-group">
              <span class="setup-label">Đối thủ AI</span>
              <div class="option-pills">${enemyPills}</div>
            </div>
          `
          }

          ${
            this.config.gameMode === 'duel'
              ? `
            <div class="setup-group">
              <span class="setup-label">Độ khó AI</span>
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
            <kbd>WASD</kbd> Di chuyển · <kbd>Space</kbd> Nhảy né sóng đất · <kbd>Shift</kbd> Lướt (i-frames)<br/>
            <kbd>LMB</kbd> Combo · <kbd>RMB</kbd> Đỡ / <strong>Perfect Parry</strong> · <kbd>Tab</kbd> Lock-on<br/>
            <kbd>Q</kbd> <kbd>E</kbd> <kbd>F</kbd> Kỹ năng · <kbd>R</kbd> Chiêu cuối · <kbd>M</kbd> Tắt/Bật BGM
          </div>

          <button class="start-btn" id="btn-start-match">${isBoss ? 'KHIÊU CHIẾN BOSS' : 'VÀO ĐẤU TRƯỜNG'}</button>
        </div>
      </div>

      <div style="text-align:center;color:#64748b;font-size:0.78rem;">
        GLSL Combat Shaders · Procedural Articulated Armor · Adaptive AI · Web Audio Dynamic BGM
      </div>
    `;

    this.container.querySelectorAll<HTMLElement>('[data-player]').forEach((el) => {
      el.addEventListener('click', () => {
        this.config.playerArchetype = el.dataset.player as PlayableArchetypeId;
        this.render();
        this.onPreviewChange(this.config.playerArchetype);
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
