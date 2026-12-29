/**
 * Visual design tokens — documented single source of truth.
 * src/index.css mirrors these as CSS variables consumed by Tailwind v4
 * (@theme inline) and the SVG scene renderer.
 */
export const tokens = {
  canvas: { light: '#F8FAFC', dark: '#0B1120' },
  surface: { light: '#FFFFFF', dark: '#111827' },
  border: { light: '#E2E8F0', dark: '#1F2937' },
  text: { light: '#0F172A', dark: '#E5E7EB' },
  muted: { light: '#64748B', dark: '#94A3B8' },
  semantic: {
    // Active Query Pointer — Cyan/Blue
    active: { light: '#0284C7', dark: '#38BDF8' },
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
