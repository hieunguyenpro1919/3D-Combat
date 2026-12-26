import type { ArchetypeId } from '@/character/ProceduralRig';

export type EquipmentStyle = 'vanguard' | 'arcanist' | 'phantom' | 'boss_warden' | 'single_sword' | 'gauntlets';

export interface SoulCardMeta {
  id: ArchetypeId;
  characterGroup?: string; // Nhóm chung nếu là Form khác của nhân vật đã có (VD: 'cong_toan_y')
  name: string;
  epithet: string;
  roleTag: string;
  loreQuote: string;
  defaultImagePath: string;
  accentHex: number;
  accentCss: string;
  secondaryHex: number;
  equipmentStyle: EquipmentStyle;
}
