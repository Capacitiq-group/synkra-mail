import React, { createContext, useContext, useMemo } from 'react';
import type { SiteSystem } from '../tokens/types';
import { PALETTES } from '../tokens/palettes';
import { FONT_PAIRINGS } from '../tokens/fonts';
import { LANGUAGE_FEELS } from '../tokens/languages';
import { defaultSiteSystem, resolveSiteSystem } from '../tokens';

/**
 * §8.1 — the theme runtime. `ThemeProvider` owns the active SiteSystem and the
 * language-aware clamp on changes; `SiteSystemRoot` materialises it as CSS
 * custom properties on the root element (palette, fonts, language feel) plus
 * the `data-language` hook the style layer uses for per-language overrides.
 */

export interface ThemeContextValue {
  readonly system: SiteSystem;
  /** Patch the system; clamped to what the current language enables. */
  set(patch: Partial<SiteSystem>): void;
  /** Back to the language's defaults (onboarding step 1 choice kept). */
  reset(): void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({
  system, onChange, children,
}: {
  system: SiteSystem;
  onChange?: (next: SiteSystem) => void;
  children: React.ReactNode;
}) {
  const value = useMemo<ThemeContextValue>(() => ({
    system,
    set: (patch) => onChange?.(resolveSiteSystem(system, patch)),
    reset: () => onChange?.(defaultSiteSystem(system.language)),
  }), [system, onChange]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useSiteSystem(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useSiteSystem must be used inside <ThemeProvider>');
  return ctx;
}

/** Palette + fonts + language feel → the CSS custom properties the styles read. */
export function siteSystemVars(system: SiteSystem): React.CSSProperties {
  const p = PALETTES[system.palette];
  const f = FONT_PAIRINGS[system.fonts];
  const feel = LANGUAGE_FEELS[system.language];
  return {
    '--c-bg': p.bg,
    '--c-surface': p.surface,
    '--c-surface-alt': p.surfaceAlt,
    '--c-text': p.text,
    '--c-muted': p.muted,
    '--c-border': p.border,
    '--c-primary': p.primary,
    '--c-primary-contrast': p.primaryContrast,
    '--c-accent': p.accent,
    '--c-accent-contrast': p.accentContrast,
    '--c-scrim': p.scrim,
    '--c-glass': p.glass,
    '--c-glass-border': p.glassBorder,
    '--r-sm': feel.radius.sm,
    '--r-md': feel.radius.md,
    '--r-lg': feel.radius.lg,
    '--r-xl': feel.radius.xl,
    '--r-pill': '999px',
    '--border-w': feel.border,
    '--hairline-w': '1px',
    '--shadow-1': feel.shadow1,
    '--shadow-2': feel.shadow2,
    '--blur': feel.blur,
    '--font-display': f.display,
    '--font-body': f.body,
    '--display-weight': String(f.displayWeight),
    '--nav-transform': feel.navTransform,
    '--nav-tracking': feel.navTracking,
  } as React.CSSProperties;
}

export function SiteSystemRoot({
  system, children, className = '', ...rest
}: {
  system: SiteSystem;
  children: React.ReactNode;
} & React.HTMLAttributes<HTMLDivElement>) {
  // Standalone render (published site, SSR, tests) still needs the context:
  // fall back to a read-only one when no editing ThemeProvider sits above.
  const existing = useContext(ThemeContext);
  const value = useMemo<ThemeContextValue>(
    () => existing ?? {
      system,
      set: () => {},
      reset: () => {},
    },
    [existing, system],
  );
  return (
    <ThemeContext.Provider value={value}>
      <div className={`cl-root ${className}`} data-language={system.language} style={siteSystemVars(system)} {...rest}>
        {children}
      </div>
    </ThemeContext.Provider>
  );
}
