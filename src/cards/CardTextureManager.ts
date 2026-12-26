import * as THREE from 'three';
import type { ArchetypeId } from '@/character/ProceduralRig';
import type { SoulCardMeta } from './CardTypes';

const STORAGE_PREFIX = 'aether_card_img_';

interface CachedCardEntry {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  meta: SoulCardMeta;
  loadedPortrait: HTMLImageElement | null;
  attemptedDefault: boolean;
}

export class CardTextureManager {
  private readonly cache = new Map<ArchetypeId, CachedCardEntry>();
  private readonly listeners = new Set<(id: ArchetypeId) => void>();

  public onCardUpdated(cb: (id: ArchetypeId) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public getCardTexture(meta: SoulCardMeta): THREE.CanvasTexture {
    return this.ensureEntry(meta).texture;
  }

  public getCardDataUrl(meta: SoulCardMeta): string {
    return this.ensureEntry(meta).canvas.toDataURL('image/png');
  }

  public hasCustomImage(id: ArchetypeId): boolean {
    try {
      return typeof localStorage !== 'undefined' && Boolean(localStorage.getItem(STORAGE_PREFIX + id));
    } catch {
      return false;
    }
  }

  public async setCustomImageFile(meta: SoulCardMeta, file: File): Promise<void> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read card image'));
      reader.readAsDataURL(file);
    });

    // Resize large images down to max 600px width before saving to localStorage
    const img = await this.loadImage(dataUrl);
    const compactUrl = this.compressPortrait(img);
    try {
      localStorage.setItem(STORAGE_PREFIX + meta.id, compactUrl);
    } catch {
      // Ignore quota exceeded; still keep in-memory portrait
    }

    const entry = this.ensureEntry(meta);
    entry.loadedPortrait = img;
    this.redrawCard(entry);
    this.notify(meta.id);
  }

  public resetCustomImage(meta: SoulCardMeta): void {
    try {
      localStorage.removeItem(STORAGE_PREFIX + meta.id);
    } catch {
      // ignore
    }
    const entry = this.ensureEntry(meta);
    entry.loadedPortrait = null;
    entry.attemptedDefault = false;
    this.redrawCard(entry);
    this.tryLoadDefaultImage(entry);
    this.notify(meta.id);
  }

  private ensureEntry(meta: SoulCardMeta): CachedCardEntry {
    const existing = this.cache.get(meta.id);
    if (existing) return existing;

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 768;

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;

    const entry: CachedCardEntry = {
      canvas,
      texture,
      meta,
      loadedPortrait: null,
      attemptedDefault: false,
    };
    this.cache.set(meta.id, entry);

    // Initial render with Procedural Stylized Emblem fallback
    this.redrawCard(entry);

    // Check localStorage custom uploaded image first, then /cards/<id>.png
    let stored: string | null = null;
    try {
      stored = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_PREFIX + meta.id) : null;
    } catch {
      stored = null;
    }

    if (stored) {
      this.loadImage(stored)
        .then((img) => {
          entry.loadedPortrait = img;
          this.redrawCard(entry);
          this.notify(meta.id);
        })
        .catch(() => this.tryLoadDefaultImage(entry));
    } else {
      this.tryLoadDefaultImage(entry);
    }

    return entry;
  }

  private tryLoadDefaultImage(entry: CachedCardEntry): void {
    if (entry.attemptedDefault) return;
    entry.attemptedDefault = true;
    const rawPath = entry.meta.defaultImagePath;
    const resolvedPath = rawPath.startsWith('/') ? rawPath.slice(1) : rawPath;
    this.loadImage(resolvedPath)
      .then((img) => {
        if (!entry.loadedPortrait) {
          entry.loadedPortrait = img;
          this.redrawCard(entry);
          this.notify(entry.meta.id);
        }
      })
      .catch(() => {
        // File in public/cards/ not present yet -> keep crisp procedural art fallback
      });
  }

  private loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Could not load ${src}`));
      img.src = src;
    });
  }

  private compressPortrait(img: HTMLImageElement): string {
    const maxW = 540;
    const scale = Math.min(1, maxW / Math.max(1, img.width));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.86);
  }

  private notify(id: ArchetypeId): void {
    for (const cb of this.listeners) cb(id);
  }

  private redrawCard(entry: CachedCardEntry): void {
    const { canvas, meta, loadedPortrait } = entry;
    const ctx = canvas.getContext('2d')!;
    const W = canvas.width;
    const H = canvas.height;
    const accent = meta.accentCss;

    ctx.clearRect(0, 0, W, H);

    // 1. Dark cosmic backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0d1426');
    bg.addColorStop(0.55, '#070b16');
    bg.addColorStop(1, '#04060d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 2. Portrait viewport (clipped rounded card art area)
    const artX = 24;
    const artY = 74;
    const artW = W - 48;
    const artH = 490;

    ctx.save();
    this.roundedRectPath(ctx, artX, artY, artW, artH, 16);
    ctx.clip();

    if (loadedPortrait) {
      // Cover-fit user's novel character portrait cleanly
      const imgRatio = loadedPortrait.width / Math.max(1, loadedPortrait.height);
      const boxRatio = artW / artH;
      let drawW = artW;
      let drawH = artH;
      let offsetX = artX;
      let offsetY = artY;
      if (imgRatio > boxRatio) {
        drawW = artH * imgRatio;
        offsetX = artX - (drawW - artW) * 0.5;
      } else {
        drawH = artW / imgRatio;
        offsetY = artY - (drawH - artH) * 0.2; // Bias slightly toward top so faces stay framed!
      }
      ctx.drawImage(loadedPortrait, offsetX, offsetY, drawW, drawH);

      // Subtle vignette at bottom of portrait for readability
      const vig = ctx.createLinearGradient(0, artY + artH * 0.65, 0, artY + artH);
      vig.addColorStop(0, 'rgba(6, 10, 20, 0)');
      vig.addColorStop(1, 'rgba(6, 10, 20, 0.85)');
      ctx.fillStyle = vig;
      ctx.fillRect(artX, artY, artW, artH);
    } else {
      this.drawProceduralEmblem(ctx, artX, artY, artW, artH, meta);
    }
    ctx.restore();

    // Portrait frame border
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    this.roundedRectPath(ctx, artX, artY, artW, artH, 16);
    ctx.stroke();

    // 3. Outer ornate metallic + neon card border
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.25)';
    ctx.lineWidth = 6;
    this.roundedRectPath(ctx, 10, 10, W - 20, H - 20, 22);
    ctx.stroke();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    this.roundedRectPath(ctx, 16, 16, W - 32, H - 32, 18);
    ctx.stroke();

    // 4. Top header bar: Role Tag + Soul Card badge
    ctx.fillStyle = accent;
    this.roundedRectPath(ctx, 28, 28, 152, 34, 8);
    ctx.fill();

    ctx.fillStyle = '#050812';
    ctx.font = '900 18px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.roleTag, 104, 46);

    ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
    ctx.font = '700 15px "Segoe UI", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('SOUL CARD · AETHER', W - 30, 46);

    // 5. Bottom nameplate & lore quote
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 38px "Segoe UI", sans-serif';
    ctx.fillText(meta.name.toUpperCase(), 30, 608);

    ctx.fillStyle = accent;
    ctx.font = '700 19px "Segoe UI", sans-serif';
    ctx.fillText(meta.epithet, 30, 642);

    // Divider line
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(30, 664);
    ctx.lineTo(W - 30, 664);
    ctx.stroke();

    // Lore quote wrapped nicely
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'italic 16px "Segoe UI", sans-serif';
    this.drawWrappedText(ctx, `"${meta.loreQuote}"`, 30, 692, W - 60, 22);

    entry.texture.needsUpdate = true;
  }

  private drawProceduralEmblem(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    meta: SoulCardMeta,
  ): void {
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;

    const rad = ctx.createRadialGradient(cx, cy, 20, cx, cy, w * 0.72);
    rad.addColorStop(0, `${meta.accentCss}44`);
    rad.addColorStop(0.55, '#0f172a');
    rad.addColorStop(1, '#050812');
    ctx.fillStyle = rad;
    ctx.fillRect(x, y, w, h);

    // Concentric arcane rings
    ctx.save();
    ctx.strokeStyle = `${meta.accentCss}66`;
    ctx.lineWidth = 3;
    for (const r of [165, 132, 92]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Geometric star behind emblem
    ctx.strokeStyle = `${meta.accentCss}44`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = i % 2 === 0 ? 185 : 92;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Stylized silhouette icon per equipment style
    ctx.shadowColor = meta.accentCss;
    ctx.shadowBlur = 24;
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = meta.accentCss;
    ctx.lineWidth = 5;

    if (meta.equipmentStyle === 'vanguard') {
      // Energy Greatsword + Hex Shield
      ctx.beginPath();
      ctx.moveTo(cx, cy - 155);
      ctx.lineTo(cx + 26, cy - 105);
      ctx.lineTo(cx + 20, cy + 75);
      ctx.lineTo(cx - 20, cy + 75);
      ctx.lineTo(cx - 26, cy - 105);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(cx - 64, cy + 70, 128, 18);
      ctx.fillRect(cx - 10, cy + 88, 20, 56);
    } else if (meta.equipmentStyle === 'arcanist') {
      // Crystal Staff & Orbiting Halo
      ctx.beginPath();
      ctx.moveTo(cx, cy - 150);
      ctx.lineTo(cx + 48, cy - 70);
      ctx.lineTo(cx, cy + 10);
      ctx.lineTo(cx - 48, cy - 70);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(cx - 7, cy + 12, 14, 150);
    } else if (meta.equipmentStyle === 'phantom') {
      // Twin Crossed Daggers
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(dir * 0.58);
        ctx.beginPath();
        ctx.moveTo(0, -145);
        ctx.lineTo(18, -30);
        ctx.lineTo(10, 85);
        ctx.lineTo(-10, 85);
        ctx.lineTo(-18, -30);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    } else if (meta.equipmentStyle === 'single_sword') {
      // Sleek Focused Single Sword (Jian/Katana) with inner mind-eye halo
      ctx.beginPath();
      ctx.moveTo(cx, cy - 165);
      ctx.lineTo(cx + 12, cy - 125);
      ctx.lineTo(cx + 9, cy + 72);
      ctx.lineTo(cx - 9, cy + 72);
      ctx.lineTo(cx - 12, cy - 125);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(cx - 42, cy + 70, 84, 12);
      ctx.fillRect(cx - 7, cy + 82, 14, 58);
      ctx.beginPath();
      ctx.arc(cx, cy - 30, 56, 0, Math.PI * 2);
      ctx.stroke();
    } else if (meta.equipmentStyle === 'gauntlets') {
      // Radiant Power Fist Emblem
      ctx.beginPath();
      ctx.roundRect(cx - 58, cy - 75, 116, 125, 22);
      ctx.fill();
      ctx.stroke();
      // Knuckle energy ridges
      for (const ox of [-36, -12, 12, 36]) {
        ctx.fillStyle = meta.accentCss;
        ctx.fillRect(cx + ox - 6, cy - 88, 12, 22);
      }
      ctx.beginPath();
      ctx.arc(cx, cy - 10, 96, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Obsidian Warden Crown + Halberd
      ctx.beginPath();
      ctx.moveTo(cx - 95, cy + 50);
      ctx.lineTo(cx - 75, cy - 85);
      ctx.lineTo(cx - 30, cy - 10);
      ctx.lineTo(cx, cy - 135);
      ctx.lineTo(cx + 30, cy - 10);
      ctx.lineTo(cx + 75, cy - 85);
      ctx.lineTo(cx + 95, cy + 50);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private roundedRectPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  private drawWrappedText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    lineHeight: number,
  ): void {
    const words = text.split(' ');
    let line = '';
    let currY = y;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, currY);
        line = w;
        currY += lineHeight;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, x, currY);
  }
}

