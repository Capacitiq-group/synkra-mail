import type { FontPairingId } from './types';

export interface FontPairing {
  id: FontPairingId;
  label: string;
  display: string;
  body: string;
  displayWeight: number;
}

const S = (name: string, fallback: string) => `"${name}", ${fallback}`;

export const FONT_PAIRINGS: Record<FontPairingId, FontPairing> = {
  'playfair-inter':     { id: 'playfair-inter',     label: 'Playfair Display + Inter',      display: S('Playfair Display', 'Georgia, serif'),  body: S('Inter', 'system-ui, sans-serif'),      displayWeight: 600 },
  'dmserif-dmsans':     { id: 'dmserif-dmsans',     label: 'DM Serif Display + DM Sans',    display: S('DM Serif Display', 'Georgia, serif'),  body: S('DM Sans', 'system-ui, sans-serif'),    displayWeight: 400 },
  'spacegrotesk-inter': { id: 'spacegrotesk-inter', label: 'Space Grotesk + Inter',         display: S('Space Grotesk', 'system-ui, sans-serif'), body: S('Inter', 'system-ui, sans-serif'),   displayWeight: 700 },
  'fraunces-worksans':  { id: 'fraunces-worksans',  label: 'Fraunces + Work Sans',          display: S('Fraunces', 'Georgia, serif'),          body: S('Work Sans', 'system-ui, sans-serif'),  displayWeight: 600 },
  'poppins-poppins':    { id: 'poppins-poppins',    label: 'Poppins + Poppins',             display: S('Poppins', 'system-ui, sans-serif'),    body: S('Poppins', 'system-ui, sans-serif'),    displayWeight: 600 },
  'merriweather-sourcesans': { id: 'merriweather-sourcesans', label: 'Merriweather + Source Sans 3', display: S('Merriweather', 'Georgia, serif'), body: S('Source Sans 3', 'system-ui, sans-serif'), displayWeight: 700 },
  'montserrat-opensans':{ id: 'montserrat-opensans',label: 'Montserrat + Open Sans',        display: S('Montserrat', 'system-ui, sans-serif'), body: S('Open Sans', 'system-ui, sans-serif'),  displayWeight: 700 },
  'lora-lato':          { id: 'lora-lato',          label: 'Lora + Lato',                   display: S('Lora', 'Georgia, serif'),              body: S('Lato', 'system-ui, sans-serif'),       displayWeight: 600 },
  'oswald-roboto':      { id: 'oswald-roboto',      label: 'Oswald + Roboto',               display: S('Oswald', 'Impact, sans-serif'),        body: S('Roboto', 'system-ui, sans-serif'),     displayWeight: 600 },
  'baskerville-ptsans': { id: 'baskerville-ptsans', label: 'Libre Baskerville + PT Sans',   display: S('Libre Baskerville', 'Georgia, serif'), body: S('PT Sans', 'system-ui, sans-serif'),    displayWeight: 400 },
  'sora-manrope':       { id: 'sora-manrope',       label: 'Sora + Manrope',                display: S('Sora', 'system-ui, sans-serif'),       body: S('Manrope', 'system-ui, sans-serif'),    displayWeight: 700 },
  'jetbrains-inter':    { id: 'jetbrains-inter',    label: 'JetBrains Mono + Inter',        display: S('JetBrains Mono', 'monospace'),         body: S('Inter', 'system-ui, sans-serif'),      displayWeight: 700 },
};