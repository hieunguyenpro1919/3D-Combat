import type { ArchetypeId } from '@/character/ProceduralRig';
import { CHARACTER_LIST, getCharacterBlueprint } from '@/characters/registry';

export interface MatchConfig {
  playerArchetype: ArchetypeId;
  enemyArchetype: ArchetypeId;
  gameMode: 'duel' | 'training';
  difficulty: 'normal' | 'hard';
}

export class LobbyUI {
  private readonly root: HTMLElement;
  private readonly onStart: (cfg: MatchConfig) => void;
  private container: HTMLDivElement | null = null;

  private config: MatchConfig = {
    playerArchetype: 'vanguard',
    enemyArchetype: 'phantom',
    gameMode: 'duel',
    difficulty: 'normal',
  };

  constructor(root: HTMLElement, onStart: (cfg: MatchConfig) => void) {
    this.root = root;
    this.onStart = onStart;
  }

  public show(): void {
    this.hide();
    this.container = document.createElement('div');
    this.container.className = 'lobby-overlay interactive';
    this.root.appendChild(this.container);
    this.render();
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

    this.container.innerHTML = `
      <div class="lobby-header">
        <div class="lobby-title">AETHER ARENA</div>
        <div class="lobby-subtitle">3D PROCEDURAL ACTION COMBAT · TYPESCRIPT + THREE.JS</div>
      </div>

      <div class="lobby-grid">
        <div class="panel-card">
          <div class="panel-heading">1. Chọn Nhân Vật Của Bạn</div>
          <div class="roster-cards">${rosterHtml}</div>
          <div class="panel-heading" style="margin-top: 6px;">Bộ Kỹ Năng — ${selected.name}</div>
          <div class="skill-preview-list">${skillsHtml}</div>
        </div>

        <div class="panel-card">
          <div class="panel-heading">2. Thiết Lập Trận Đấu</div>

          <div class="setup-group">
            <span class="setup-label">Chế độ chơi</span>
            <div class="option-pills">
              <button class="pill-btn ${this.config.gameMode === 'duel' ? 'active' : ''}" data-mode="duel">Quyết Đấu (Best-of-3)</button>
              <button class="pill-btn ${this.config.gameMode === 'training' ? 'active' : ''}" data-mode="training">Phòng Tập Dummy</button>
            </div>
          </div>

          <div class="setup-group">
            <span class="setup-label">Đối thủ AI</span>
            <div class="option-pills">${enemyPills}</div>
          </div>

          ${
            this.config.gameMode === 'duel'
              ? `
            <div class="setup-group">
              <span class="setup-label">Độ khó AI</span>
              <div class="option-pills">
                <button class="pill-btn ${this.config.difficulty === 'normal' ? 'active' : ''}" data-diff="normal">Normal</button>
                <button class="pill-btn ${this.config.difficulty === 'hard' ? 'active' : ''}" data-diff="hard">Hard (Phản xạ cao)</button>
              </div>
            </div>
          `
              : ''
          }

          <div class="controls-guide">
            <kbd>WASD</kbd> Di chuyển · <kbd>Space</kbd> Nhảy · <kbd>Shift</kbd> Lướt né (i-frames)<br/>
            <kbd>Chuột Trái</kbd> Combo đánh thường · <kbd>Chuột Phải</kbd> Đỡ / <strong>Perfect Parry</strong><br/>
            <kbd>Q</kbd> <kbd>E</kbd> <kbd>F</kbd> Kỹ năng · <kbd>R</kbd> Chiêu cuối · <kbd>Tab</kbd>/<kbd>MMB</kbd> Khóa mục tiêu
          </div>

          <button class="start-btn" id="btn-start-match">VÀO ĐẤU TRƯỜNG</button>
        </div>
      </div>

      <div style="text-align:center;color:#64748b;font-size:0.78rem;">
        100% Procedural 3D Geometry · UnrealBloomPass · Custom 3D Spatial Hitbox · Web Audio Synthesis
      </div>
    `;

    this.container.querySelectorAll<HTMLElement>('[data-player]').forEach((el) => {
      el.addEventListener('click', () => {
        this.config.playerArchetype = el.dataset.player as ArchetypeId;
        this.render();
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
        this.config.gameMode = el.dataset.mode as 'duel' | 'training';
        this.render();
      });
    });

    this.container.querySelectorAll<HTMLElement>('[data-diff]').forEach((el) => {
      el.addEventListener('click', () => {
        this.config.difficulty = el.dataset.diff as 'normal' | 'hard';
        this.render();
      });
    });

    this.container.querySelector('#btn-start-match')?.addEventListener('click', () => {
      this.onStart({ ...this.config });
    });
  }
}

