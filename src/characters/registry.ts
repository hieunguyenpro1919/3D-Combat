import type { ArchetypeId } from '@/character/ProceduralRig';
import type { CharacterBlueprint } from '@/combat/CombatTypes';
import { VANGUARD_BLUEPRINT } from './vanguard';
import { ARCANIST_BLUEPRINT } from './arcanist';
import { PHANTOM_BLUEPRINT } from './phantom';
import { CONG_TOAN_Y_BLUEPRINT } from './congToanY';
import { CONG_TOAN_Y_VO_GIA_BLUEPRINT } from './congToanYVoGia';
import { CONG_TOAN_Y_TON_KIEM_BLUEPRINT } from './congToanYTonKiem';
import { CONG_TOAN_Y_SONG_KIEM_THAN_MA_BLUEPRINT } from './congToanYSongKiemThanMa';
import { LUU_HOANG_BLUEPRINT } from './luuHoang';
import { TON_THIEU_GIA_BLUEPRINT } from './tonThieuGia';
import { VO_HU_DONG_BLUEPRINT } from './voHuDong';
import { NGUYEN_TAN_BLUEPRINT } from './nguyenTan';
import { THUAN_VO_DICH_BLUEPRINT } from './thuanVoDich';
import { BOSS_WARDEN_BLUEPRINT } from './bossWarden';

export const CHARACTER_LIST: readonly CharacterBlueprint[] = [
  VANGUARD_BLUEPRINT,
  ARCANIST_BLUEPRINT,
  PHANTOM_BLUEPRINT,
  CONG_TOAN_Y_BLUEPRINT,
  CONG_TOAN_Y_VO_GIA_BLUEPRINT,
  CONG_TOAN_Y_TON_KIEM_BLUEPRINT,
  CONG_TOAN_Y_SONG_KIEM_THAN_MA_BLUEPRINT,
  LUU_HOANG_BLUEPRINT,
  TON_THIEU_GIA_BLUEPRINT,
  VO_HU_DONG_BLUEPRINT,
  NGUYEN_TAN_BLUEPRINT,
  THUAN_VO_DICH_BLUEPRINT,
];

export const CHARACTER_MAP: Record<ArchetypeId, CharacterBlueprint> = {
  vanguard: VANGUARD_BLUEPRINT,
  arcanist: ARCANIST_BLUEPRINT,
  phantom: PHANTOM_BLUEPRINT,
  cong_toan_y: CONG_TOAN_Y_BLUEPRINT,
  cong_toan_y_vo_gia: CONG_TOAN_Y_VO_GIA_BLUEPRINT,
  cong_toan_y_ton_kiem: CONG_TOAN_Y_TON_KIEM_BLUEPRINT,
  cong_toan_y_song_kiem_than_ma: CONG_TOAN_Y_SONG_KIEM_THAN_MA_BLUEPRINT,
  luu_hoang: LUU_HOANG_BLUEPRINT,
  ton_thieu_gia: TON_THIEU_GIA_BLUEPRINT,
  vo_hu_dong: VO_HU_DONG_BLUEPRINT,
  nguyen_tan: NGUYEN_TAN_BLUEPRINT,
  thuan_vo_dich: THUAN_VO_DICH_BLUEPRINT,
  boss_warden: BOSS_WARDEN_BLUEPRINT,
};

export function getCharacterBlueprint(id: ArchetypeId): CharacterBlueprint {
  return CHARACTER_MAP[id] ?? VANGUARD_BLUEPRINT;
}
