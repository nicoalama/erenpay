/**
 * Tailwind preset for ErenPay UI components (React web).
 * Maps ErenPay token class names to CSS variables (see styles.css).
 * Usage: presets: [require('@erenpay/react/tailwind-preset')] or import { erenpayTailwindPreset }.
 */
export const erenpayTailwindPreset = {
  theme: {
    extend: {
      colors: {
        primary: "var(--eren-primary)",
        "on-primary": "var(--eren-on-primary)",
        surface: "var(--eren-surface)",
        "surface-container-lowest": "var(--eren-surface-container-lowest)",
        "surface-container-low": "var(--eren-surface-container-low)",
        "surface-container": "var(--eren-surface-container)",
        "surface-container-high": "var(--eren-surface-container-high)",
        "on-surface": "var(--eren-on-surface)",
        "on-surface-variant": "var(--eren-on-surface-variant)",
        "outline-variant": "var(--eren-outline-variant)",
        error: "var(--eren-error)",
      },
      borderRadius: {
        DEFAULT: "var(--eren-radius)",
      },
      fontFamily: {
        display: ["var(--eren-font-display)"],
        headline: ["var(--eren-font-display)"],
        body: ["var(--eren-font-body)"],
        label: ["var(--eren-font-body)"],
        code: ["var(--eren-font-code)"],
      },
    },
  },
} as const;

export default erenpayTailwindPreset;
