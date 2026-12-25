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
    const skill = this.currentSkill;
    const ctx = this.ctx;
    if (!skill || !ctx) {
      return { rootMotion: null, finished: false };
    }

    const prevTime = this.elapsed;
    this.elapsed += dt;

    for (let i = 0; i < skill.events.length; i++) {
      // Stop immediately if a counter/parry/hitstun cancelled or replaced this skill
      if (this.currentSkill !== skill || !this.ctx) {
        return { rootMotion: null, finished: false };
      }
      const ev = skill.events[i];
      if (!this.firedIndices.has(i) && this.elapsed >= ev.time && prevTime <= this.elapsed) {
        this.firedIndices.add(i);
        ev.execute(ctx);
      }
    }

    // Re-check after executing timeline events (e.g. Aegis Counter / Perfect Parry interrupted caster)
    if (this.currentSkill !== skill || !this.ctx) {
      return { rootMotion: null, finished: false };
    }

    let rootMotion: THREE.Vector3 | null = null;
    if (skill.rootMotion) {
      rootMotion = skill.rootMotion(this.elapsed, dt, ctx.caster, ctx);
    }

    if (this.elapsed >= skill.totalDuration) {
      this.cancel();
      return { rootMotion, finished: true };
    }

    return { rootMotion, finished: false };
  }
}

