import type { PaletteSeedId } from './types';

export interface Palette {
  id: PaletteSeedId;
  label: string;
  bg: string; surface: string; surfaceAlt: string;
  text: string; muted: string; border: string;
  primary: string; primaryContrast: string;
  accent: string; accentContrast: string;
  scrim: string; glass: string; glassBorder: string;
}

const p = (
  id: PaletteSeedId, label: string,
  v: Omit<Palette, 'id' | 'label'>,
): Palette => ({ id, label, ...v });

export const PALETTES: Record<PaletteSeedId, Palette> = {
  savanna: p('savanna', 'Savanna', {
    bg: '#F7F1E7', surface: '#FFFDF8', surfaceAlt: '#F0E6D6',
    text: '#2B211A', muted: '#7A6A58', border: '#E2D5C1',
    primary: '#B4552F', primaryContrast: '#FFFFFF',
    accent: '#6E8B3D', accentContrast: '#FFFFFF',
    scrim: 'rgba(43,33,26,.55)', glass: 'rgba(255,253,248,.6)', glassBorder: 'rgba(255,255,255,.7)',
  }),
  ocean: p('ocean', 'Ocean', {
    bg: '#F4F8FC', surface: '#FFFFFF', surfaceAlt: '#E8F1F9',
    text: '#0B2233', muted: '#5B7488', border: '#D3E2EF',
    primary: '#0E4C7A', primaryContrast: '#FFFFFF',
    accent: '#19A0B8', accentContrast: '#04212B',
    scrim: 'rgba(6,26,42,.6)', glass: 'rgba(255,255,255,.55)', glassBorder: 'rgba(255,255,255,.65)',
  }),
  fynbos: p('fynbos', 'Fynbos', {
    bg: '#F4F8F4', surface: '#FFFFFF', surfaceAlt: '#E7F0E8',
    text: '#14251C', muted: '#5A6F60', border: '#D2E1D5',
    primary: '#2F6B4F', primaryContrast: '#FFFFFF',
    accent: '#D2557A', accentContrast: '#FFFFFF',
    scrim: 'rgba(10,30,20,.6)', glass: 'rgba(255,255,255,.55)', glassBorder: 'rgba(255,255,255,.65)',
  }),
  karoo: p('karoo', 'Karoo', {
    bg: '#F7F0E8', surface: '#FFFBF6', surfaceAlt: '#F1E4D4',
    text: '#2A2018', muted: '#7C6A58', border: '#E4D5C2',
    primary: '#A85A3C', primaryContrast: '#FFFFFF',
    accent: '#C99A5B', accentContrast: '#2A2018',
    scrim: 'rgba(42,32,24,.55)', glass: 'rgba(255,251,246,.6)', glassBorder: 'rgba(255,255,255,.7)',
  }),
  'city-slate': p('city-slate', 'City Slate', {
    bg: '#F7F8F9', surface: '#FFFFFF', surfaceAlt: '#EEF0F2',
    text: '#14181B', muted: '#616B73', border: '#DDE1E5',
    primary: '#2C333A', primaryContrast: '#FFFFFF',
    accent: '#E4572E', accentContrast: '#FFFFFF',
    scrim: 'rgba(10,12,14,.6)', glass: 'rgba(255,255,255,.55)', glassBorder: 'rgba(255,255,255,.65)',
  }),
  indigo: p('indigo', 'Indigo', {
    bg: '#F7F6FC', surface: '#FFFFFF', surfaceAlt: '#EFEDFA',
    text: '#1B1B33', muted: '#615F80', border: '#DCD9F0',
    primary: '#3B3B98', primaryContrast: '#FFFFFF',
    accent: '#B39DDB', accentContrast: '#1B1B33',
    scrim: 'rgba(15,15,40,.6)', glass: 'rgba(255,255,255,.55)', glassBorder: 'rgba(255,255,255,.65)',
  }),
  sunset: p('sunset', 'Sunset', {
    bg: '#FFF7F3', surface: '#FFFFFF', surfaceAlt: '#FFEAE1',
    text: '#331A12', muted: '#7E5A4C', border: '#F5D6C8',
    primary: '#F0562E', primaryContrast: '#FFFFFF',
    accent: '#E23E8C', accentContrast: '#FFFFFF',
    scrim: 'rgba(51,26,18,.55)', glass: 'rgba(255,255,255,.55)', glassBorder: 'rgba(255,255,255,.65)',
  }),
  forest: p('forest', 'Forest', {
    bg: '#FBF8F0', surface: '#FFFDF6', surfaceAlt: '#F1EBDC',
    text: '#14251B', muted: '#5B6B5F', border: '#DFD9C7',
    primary: '#1F5136', primaryContrast: '#FFFFFF',
    accent: '#C9A227', accentContrast: '#1B1608',
    scrim: 'rgba(10,26,16,.6)', glass: 'rgba(255,253,246,.6)', glassBorder: 'rgba(255,255,255,.7)',
  }),
  'gold-on-ink': p('gold-on-ink', 'Gold on Ink', {
    bg: '#0E0E10', surface: '#17171A', surfaceAlt: '#1F1F23',
    text: '#F3EFE6', muted: '#A9A29A', border: '#2E2E34',
    primary: '#C8A24A', primaryContrast: '#16130A',
    accent: '#E4D9B0', accentContrast: '#16130A',
    scrim: 'rgba(0,0,0,.62)', glass: 'rgba(255,255,255,.08)', glassBorder: 'rgba(255,255,255,.16)',
  }),
  monochrome: p('monochrome', 'Monochrome', {
    bg: '#FFFFFF', surface: '#FFFFFF', surfaceAlt: '#F4F4F5',
    text: '#0A0A0A', muted: '#6B6B6B', border: '#E0E0E0',
    primary: '#0A0A0A', primaryContrast: '#FFFFFF',
    accent: '#6B6B6B', accentContrast: '#FFFFFF',
    scrim: 'rgba(0,0,0,.6)', glass: 'rgba(255,255,255,.6)', glassBorder: 'rgba(0,0,0,.08)',
  }),
  'pastel-pop': p('pastel-pop', 'Pastel Pop', {
    bg: '#FDF9FF', surface: '#FFFFFF', surfaceAlt: '#F4ECFF',
    text: '#2A1F3D', muted: '#6C6183', border: '#E6DCF7',
    primary: '#7C4DFF', primaryContrast: '#FFFFFF',
    accent: '#FF6FB5', accentContrast: '#2A1F3D',
    scrim: 'rgba(42,31,61,.55)', glass: 'rgba(255,255,255,.6)', glassBorder: 'rgba(255,255,255,.75)',
  }),
  ubuntu: p('ubuntu', 'Ubuntu', {
    bg: '#FBFBFB', surface: '#FFFFFF', surfaceAlt: '#F2F2F2',
    text: '#1A1A1A', muted: '#666666', border: '#E2E2E2',
    primary: '#0B6E4F', primaryContrast: '#FFFFFF',
    accent: '#E8B23A', accentContrast: '#1A1A1A',
    scrim: 'rgba(0,0,0,.55)', glass: 'rgba(255,255,255,.6)', glassBorder: 'rgba(255,255,255,.7)',
  }),
};