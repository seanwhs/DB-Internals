/**
 * Visual design tokens — documented single source of truth.
 * src/index.css mirrors these as CSS variables consumed by Tailwind v4
 * (@theme inline) and the SVG scene renderer.
 */
export const tokens = {
  canvas: { light: '#EFF1F5', dark: '#1E1E2E' },
  surface: { light: '#FFFFFF', dark: '#313244' },
  border: { light: '#CCD0DA', dark: '#45475A' },
  text: { light: '#4C4F69', dark: '#CDD6F4' },
  muted: { light: '#5C5F77', dark: '#A6ADC8' },
  semantic: {
    // Active Query Pointer — Cyan/Blue
    active: { light: '#8839EF', dark: '#CBA6F7' },
    // Lock/Conflict — Amber
    conflict: { light: '#D97706', dark: '#F59E0B' },
    // Dead/Abort — Red
    error: { light: '#DC2626', dark: '#F87171' },
    // Committed/Heap Hit — Emerald
    ok: { light: '#059669', dark: '#34D399' },
    // Dead Tuple/Spill — Slate/Dashed
    dead: { light: '#94A3B8', dark: '#475569' },
  },
  font: {
    mono: "'JetBrains Mono', 'IBM Plex Mono', ui-monospace, monospace",
    sans: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  },
} as const;

export type DesignTokens = typeof tokens;
