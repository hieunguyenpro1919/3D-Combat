export interface MatchStatsData {
  damageDealt: number;
  damageTaken: number;
  perfectParries: number;
  evades: number;
  staggersInflicted: number;
  elapsedSec: number;
}

export type RankGrade = 'S' | 'A' | 'B' | 'C';

export interface MatchRankResult {
  grade: RankGrade;
  score: number;
  colorCss: string;
}

export function createEmptyMatchStats(): MatchStatsData {
  return {
    damageDealt: 0,
    damageTaken: 0,
    perfectParries: 0,
    evades: 0,
    staggersInflicted: 0,
    elapsedSec: 0,
  };
}

export function computeMatchRank(stats: MatchStatsData, won: boolean): MatchRankResult {
  let score = won ? 500 : 150;
  score += Math.min(450, Math.round(stats.damageDealt * 0.16));
  score += stats.perfectParries * 140;
  score += stats.evades * 55;
  score += stats.staggersInflicted * 110;
  score -= Math.min(350, Math.round(stats.damageTaken * 0.22));
  if (won && stats.elapsedSec > 0 && stats.elapsedSec < 55) {
    score += 120; // Speed bonus
  }

  score = Math.max(0, score);

  if (won && score >= 950) {
    return { grade: 'S', score, colorCss: '#fbbf24' };
  }
  if (won && score >= 700) {
    return { grade: 'A', score, colorCss: '#38bdf8' };
  }
  if (score >= 450) {
    return { grade: 'B', score, colorCss: '#c084fc' };
  }
  return { grade: 'C', score, colorCss: '#94a3b8' };
}

