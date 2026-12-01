import { renderToString } from 'react-dom/server';
import App from '../src/demo/App';
import { SiteSystemRoot } from '../src/theme/ThemeProvider';
import { defaultSiteSystem } from '../src/tokens';
import { LANGUAGE_IDS } from '../src/tokens/catalog';
import { Button } from '../src/components/Button';

let failed = 0;

// 1. The full playground renders end-to-end.
const html = renderToString(<App />);
console.log('App HTML length:', html.length);
for (const probe of ['hr__headline', 'hd__bar', 'ft__inner', 'sv__', 'gl', 'pg', 'cl-root', 'data-language="aurora"']) {
  const ok = html.includes(probe);
  console.log(`  probe ${probe}: ${ok ? 'ok' : 'MISSING'}`);
  if (!ok) failed++;
}
if (html.length < 5000) { console.error('App render suspiciously small'); failed++; }

// 2. Every one of the 12 design languages produces a themed root with vars.
for (const lang of LANGUAGE_IDS) {
  const sys = defaultSiteSystem(lang);
  const out = renderToString(
    <SiteSystemRoot system={sys}><Button>Go</Button></SiteSystemRoot>,
  );
  const themed = out.includes(`data-language="${lang}"`) && out.includes('--c-primary') && out.includes('--font-display');
  if (!themed) { console.error(`  language ${lang}: root vars MISSING`); failed++; }
  else console.log(`  language ${lang}: ok`);
}

if (failed > 0) { console.error(`SMOKE FAILED: ${failed} problem(s)`); process.exit(1); }
console.log('SMOKE PASSED');
