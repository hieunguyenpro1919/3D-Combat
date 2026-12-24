import * as THREE from 'three';
import type { SkillDefinition, SkillExecutionContext } from './CombatTypes';

export class SkillRunner {
  public currentSkill: SkillDefinition | null = null;
  public elapsed = 0;
  private firedIndices = new Set<number>();
  private ctx: SkillExecutionContext | null = null;

  public start(skill: SkillDefinition, ctx: SkillExecutionContext): void {
    this.currentSkill = skill;
    this.elapsed = 0;
    this.firedIndices.clear();
    this.ctx = ctx;
  }

  public cancel(): void {
    this.currentSkill = null;
    this.elapsed = 0;
    this.firedIndices.clear();
    this.ctx = null;
  }

  public get isActive(): boolean {
    return this.currentSkill !== null;
  }

  public get isInWindup(): boolean {
    return this.currentSkill !== null && this.elapsed < this.currentSkill.windupEnd;
  }

  public get isInActiveFrames(): boolean {
    return (
      this.currentSkill !== null &&
      this.elapsed >= this.currentSkill.windupEnd &&
      this.elapsed <= this.currentSkill.activeEnd
    );
  }

  public get isInRecovery(): boolean {
    return this.currentSkill !== null && this.elapsed > this.currentSkill.activeEnd;
  }

  /** Returns root motion displacement vector for this step if any */
  public update(dt: number): { rootMotion: THREE.Vector3 | null; finished: boolean } {
    if (!this.currentSkill || !this.ctx) {
      return { rootMotion: null, finished: false };
    }

    const prevTime = this.elapsed;
    this.elapsed += dt;

    for (let i = 0; i < this.currentSkill.events.length; i++) {
      const ev = this.currentSkill.events[i];
      if (!this.firedIndices.has(i) && this.elapsed >= ev.time && prevTime <= this.elapsed) {
        this.firedIndices.add(i);
        ev.execute(this.ctx);
      }
    }

    let rootMotion: THREE.Vector3 | null = null;
    if (this.currentSkill.rootMotion) {
      rootMotion = this.currentSkill.rootMotion(this.elapsed, dt, this.ctx.caster, this.ctx);
    }

    if (this.elapsed >= this.currentSkill.totalDuration) {
      this.cancel();
      return { rootMotion, finished: true };
    }

    return { rootMotion, finished: false };
  }
}

