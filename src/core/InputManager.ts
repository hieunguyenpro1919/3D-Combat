export type BufferedAction = 'basic' | 'dash' | 'parry' | 'Q' | 'E' | 'F' | 'R' | 'C' | 'V' | 'jump';

export class InputManager {
  private readonly canvas: HTMLCanvasElement;
  private readonly downKeys = new Set<string>();
  private readonly justPressedKeys = new Set<string>();
  private readonly downButtons = new Set<number>();
  private readonly justPressedButtons = new Set<number>();

  private mouseDX = 0;
  private mouseDY = 0;
  private readonly actionBuffer = new Map<BufferedAction, number>();
  private lockChangeCallbacks: Array<(locked: boolean) => void> = [];

  public enabled = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      const code = e.code;
      if (code === 'Tab') {
        e.preventDefault();
      }
      if (!this.downKeys.has(code)) {
        this.justPressedKeys.add(code);
        this.autoBufferKey(code);
      }
      this.downKeys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.downKeys.delete(e.code);
    });

    window.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      if (!this.isPointerLocked) return;
      if (!this.downButtons.has(e.button)) {
        this.justPressedButtons.add(e.button);
        if (e.button === 0) this.bufferAction('basic');
        if (e.button === 2) this.bufferAction('parry');
      }
      this.downButtons.add(e.button);
    });

    window.addEventListener('mouseup', (e) => {
      this.downButtons.delete(e.button);
    });

    window.addEventListener('contextmenu', (e) => {
      if (this.enabled) e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.enabled || !this.isPointerLocked) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    });

    document.addEventListener('pointerlockchange', () => {
      const locked = this.isPointerLocked;
      if (!locked) {
        this.clearTransientState();
      }
      for (const cb of this.lockChangeCallbacks) {
        cb(locked);
      }
    });

    window.addEventListener('blur', () => {
      this.clearTransientState();
    });
  }

  private autoBufferKey(code: string): void {
    switch (code) {
      case 'ShiftLeft':
      case 'ShiftRight':
        this.bufferAction('dash');
        break;
      case 'Space':
        this.bufferAction('jump');
        break;
      case 'KeyQ':
        this.bufferAction('Q');
        break;
      case 'KeyE':
        this.bufferAction('E');
        break;
      case 'KeyF':
        this.bufferAction('F');
        break;
      case 'KeyR':
        this.bufferAction('R');
        break;
      case 'KeyC':
        this.bufferAction('C');
        break;
      case 'KeyV':
        this.bufferAction('V');
        break;
    }
  }

  public get isPointerLocked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  public requestLock(): void {
    if (!this.isPointerLocked) {
      void this.canvas.requestPointerLock?.();
    }
  }

  public exitLock(): void {
    if (this.isPointerLocked) {
      document.exitPointerLock?.();
    }
  }

  public onPointerLockChange(cb: (locked: boolean) => void): void {
    this.lockChangeCallbacks.push(cb);
  }

  public bufferAction(action: BufferedAction, ttlSec = 0.16): void {
    this.actionBuffer.set(action, ttlSec);
  }

  public consumeBuffered(action: BufferedAction): boolean {
    if ((this.actionBuffer.get(action) ?? 0) > 0) {
      this.actionBuffer.delete(action);
      return true;
    }
    return false;
  }

  public isKeyDown(code: string): boolean {
    return this.downKeys.has(code);
  }

  public wasKeyJustPressed(code: string): boolean {
    return this.justPressedKeys.has(code);
  }

  public isMouseDown(button: number): boolean {
    return this.downButtons.has(button);
  }

  public wasMouseJustPressed(button: number): boolean {
    return this.justPressedButtons.has(button);
  }

  public consumeMouseDelta(): { dx: number; dy: number } {
    const dx = this.mouseDX;
    const dy = this.mouseDY;
    this.mouseDX = 0;
    this.mouseDY = 0;
    return { dx, dy };
  }

  public endFixedStep(dt: number): void {
    this.justPressedKeys.clear();
    this.justPressedButtons.clear();
    for (const [key, rem] of this.actionBuffer.entries()) {
      const next = rem - dt;
      if (next <= 0) {
        this.actionBuffer.delete(key);
      } else {
        this.actionBuffer.set(key, next);
      }
    }
  }

  public clearTransientState(): void {
    this.downKeys.clear();
    this.justPressedKeys.clear();
    this.downButtons.clear();
    this.justPressedButtons.clear();
    this.actionBuffer.clear();
    this.mouseDX = 0;
    this.mouseDY = 0;
  }
}

