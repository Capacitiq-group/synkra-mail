import type { CategoryKey, LanguageId, SiteSystem } from './types';
import { LANGUAGES, enabledStyles, LANGUAGE_LIST } from './languages';

export * from './types';
export * from './palettes';
export * from './fonts';
export { LANGUAGES, LANGUAGE_LIST, enabledStyles };

const CATEGORY_TO_KEY: Record<string, keyof SiteSystem> = {
  button: 'button', pagination: 'pagination', breadcrumb: 'breadcrumb', header: 'header',
  footer: 'footer', card: 'card', field: 'field', image: 'image', fonts: 'fonts', palette: 'palette',
};

/** Builds a complete, valid SiteSystem for a language (onboarding step 1 → 2). */
export function defaultSiteSystem(language: LanguageId): SiteSystem {
  const d = LANGUAGES[language].defaults;
  return {
    language,
    palette: d.palette, fonts: d.fonts, button: d.button, pagination: d.pagination,
    breadcrumb: d.breadcrumb, header: d.header, footer: d.footer, card: d.card,
    field: d.field, image: d.image,
  } as SiteSystem;
}

/**
 * Applies a partial change, re-validating against the language's enabled set.
 * Choosing a language first means clashing combinations are never offered.
 */
export function resolveSiteSystem(current: SiteSystem, patch: Partial<SiteSystem>): SiteSystem {
  const next: SiteSystem = { ...current, ...patch };
  if (patch.language && patch.language !== current.language) {
    const fresh = defaultSiteSystem(patch.language);
    // carry over only choices the new language still enables
    for (const cat of Object.keys(CATEGORY_TO_KEY) as CategoryKey[]) {
      const key = CATEGORY_TO_KEY[cat] as keyof SiteSystem;
      const allowed = enabledStyles(next.language, cat);
      const candidate = (current as any)[key] as string;
      (next as any)[key] = allowed.includes(candidate) ? candidate : (fresh as any)[key];
    }
  }
  for (const cat of Object.keys(CATEGORY_TO_KEY) as CategoryKey[]) {
    const key = CATEGORY_TO_KEY[cat] as keyof SiteSystem;
    const allowed = enabledStyles(next.language, cat);
    if (!allowed.includes((next as any)[key])) (next as any)[key] = (defaultSiteSystem(next.language) as any)[key];
  }
  return next;
}