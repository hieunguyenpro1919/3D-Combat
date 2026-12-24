export class GameLoop {
  public static readonly FIXED_DT = 1 / 60;

  private running = false;
  private rafId = 0;
  private lastTimeMs = 0;
  private accumulator = 0;
  private hitstopTimer = 0;
  public timeScale = 1.0;
  private slowMoTimer = 0;

  private readonly onFixedUpdate: (dt: number) => void;
  private readonly onRender: (frameDt: number, alpha: number) => void;

  constructor(
    onFixedUpdate: (dt: number) => void,
    onRender: (frameDt: number, alpha: number) => void,
  ) {
    this.onFixedUpdate = onFixedUpdate;
    this.onRender = onRender;
  }

  public triggerHitstop(durationSec: number): void {
    this.hitstopTimer = Math.max(this.hitstopTimer, durationSec);
  }

  public triggerSlowMo(scale: number, durationSec: number): void {
    this.timeScale = scale;
    this.slowMoTimer = durationSec;
  }

  public resetModifiers(): void {
    this.hitstopTimer = 0;
    this.slowMoTimer = 0;
    this.timeScale = 1.0;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimeMs = performance.now();
    this.accumulator = 0;
    this.rafId = requestAnimationFrame(this.tick);
  }

  public stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  private readonly tick = (nowMs: number): void => {
    if (!this.running) return;

    const rawDt = Math.min((nowMs - this.lastTimeMs) / 1000, 0.1);
    this.lastTimeMs = nowMs;

    if (this.slowMoTimer > 0) {
      this.slowMoTimer -= rawDt;
      if (this.slowMoTimer <= 0) {
        this.timeScale = 1.0;
      }
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
    } else {
      this.accumulator += rawDt * this.timeScale;
      while (this.accumulator >= GameLoop.FIXED_DT) {
        this.onFixedUpdate(GameLoop.FIXED_DT);
        this.accumulator -= GameLoop.FIXED_DT;
      }
    }

    const alpha = this.accumulator / GameLoop.FIXED_DT;
    this.onRender(rawDt, alpha);
    this.rafId = requestAnimationFrame(this.tick);
  };
}

