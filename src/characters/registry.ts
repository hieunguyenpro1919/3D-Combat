import type { ArchetypeId } from '@/character/ProceduralRig';
import type { CharacterBlueprint } from '@/combat/CombatTypes';
import { VANGUARD_BLUEPRINT } from './vanguard';
import { ARCANIST_BLUEPRINT } from './arcanist';
import { PHANTOM_BLUEPRINT } from './phantom';
import { CONG_TOAN_Y_BLUEPRINT } from './congToanY';
import { BOSS_WARDEN_BLUEPRINT } from './bossWarden';

export const CHARACTER_LIST: readonly CharacterBlueprint[] = [
  VANGUARD_BLUEPRINT,
  ARCANIST_BLUEPRINT,
  PHANTOM_BLUEPRINT,
  CONG_TOAN_Y_BLUEPRINT,
];

export const CHARACTER_MAP: Record<ArchetypeId, CharacterBlueprint> = {
  vanguard: VANGUARD_BLUEPRINT,
  arcanist: ARCANIST_BLUEPRINT,
  phantom: PHANTOM_BLUEPRINT,
  cong_toan_y: CONG_TOAN_Y_BLUEPRINT,
  boss_warden: BOSS_WARDEN_BLUEPRINT,
};

export function getCharacterBlueprint(id: ArchetypeId): CharacterBlueprint {
  return CHARACTER_MAP[id] ?? VANGUARD_BLUEPRINT;
}
