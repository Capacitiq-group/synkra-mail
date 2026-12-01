import { renderToString } from 'react-dom/server';
import App from '../src/demo/App';
import { SiteSystemRoot } from '../src/theme/ThemeProvider';
import { defaultSiteSystem } from '../src/tokens';
import { LANGUAGE_IDS } from '../src/tokens/catalog';
import { Button } from '../src/components/Button';
import { SECTION_REGISTRY, SECTION_COUNT, VARIANT_COUNT } from '../src/demo/registry';

let failed = 0;

// 1. The full playground renders end-to-end.
const html = renderToString(<App />);
console.log('Playground HTML length:', html.length);
for (const probe of ['hr__headline', 'hd__bar', 'ft__inner', 'data-pf=', 'data-sp=', 'data-pd=', 'data-cart=', 'data-ck=', 'data-oc=', 'data-ns=', 'data-fm=', 'data-cn=', 'data-bk=', 'data-tm=', 'data-mp=', 'data-bl=', 'data-bp=', 'data-ts=', 'data-st=', 'data-lg=', 'data-fq=', 'data-pr=', 'data-ctb=', 'data-jb=', 'data-jd=', 'data-nf=', 'data-sr=', 'data-lp=', 'data-cc=', 'data-an=', 'data-mn=']) {
  const ok = html.includes(probe);
  if (!ok) { console.error(`  probe ${probe}: MISSING`); failed++; }
}
if (html.length < 20000) { console.error('Playground render suspiciously small'); failed++; }

// 2. Every one of the 12 design languages produces a themed root with vars.
for (const lang of LANGUAGE_IDS) {
  const sys = defaultSiteSystem(lang);
  const out = renderToString(
    <SiteSystemRoot system={sys}><Button>Go</Button></SiteSystemRoot>,
  );
  const themed = out.includes(`data-language="${lang}"`) && out.includes('--c-primary') && out.includes('--font-display');
  if (!themed) { console.error(`  language ${lang}: root vars MISSING`); failed++; }
}
console.log('  12 language skins: ok');

// 3. EVERY section x EVERY variant renders under Aurora and Monolith (SSR smoke).
let rendered = 0;
for (const entry of SECTION_REGISTRY) {
  for (const lang of ['aurora', 'monolith'] as const) {
    const sys = defaultSiteSystem(lang);
    for (const variant of entry.variants) {
      let out = '';
      try {
        out = renderToString(<SiteSystemRoot system={sys}>{entry.render(variant)}</SiteSystemRoot>);
      } catch (err) {
        console.error(`  ${entry.key} ${variant} [${lang}]: THREW — ${(err as Error).message}`);
        failed++;
        continue;
      }
      const bad = /data-language="undefined"|>undefined<|>NaN</.test(out);
      if (out.length < 60 || bad) {
        console.error(`  ${entry.key} ${variant} [${lang}]: empty/broken output (${out.length} chars${bad ? ', undefined/NaN in DOM' : ''})`);
        failed++;
      }
      rendered++;
    }
  }
}
console.log(`  catalog render: ${rendered} section-variant-language combos (${SECTION_COUNT} categories, ${VARIANT_COUNT} variants)`);

if (failed > 0) { console.error(`SMOKE FAILED: ${failed} problem(s)`); process.exit(1); }
console.log('SMOKE PASSED');
