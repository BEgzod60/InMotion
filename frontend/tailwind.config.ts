import type { Config } from "tailwindcss";

/**
 * Royal Blue + White — the palette the approved design is built on.
 * Everything is a CSS variable so the optional dark variant (toggled via
 * `data-theme="dark"` on <html>) swaps values without a second class tree.
 */
const config: Config = {
  darkMode: ["class", '[data-theme="dark"]'],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./features/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "rgb(var(--bg) / <alpha-value>)",
        sidebar: "rgb(var(--sidebar) / <alpha-value>)",
        card: "rgb(var(--card) / <alpha-value>)",
        "card-hover": "rgb(var(--card-hover) / <alpha-value>)",
        line: "rgb(var(--line) / <alpha-value>)",
        ink: "rgb(var(--ink) / <alpha-value>)",
        muted: "rgb(var(--muted) / <alpha-value>)",
        primary: {
          DEFAULT: "rgb(var(--primary) / <alpha-value>)",
          soft: "rgb(var(--primary-soft) / <alpha-value>)",
        },
        gold: "rgb(var(--gold) / <alpha-value>)",
        surface: "rgb(var(--surface) / <alpha-value>)",
        "primary-tint": "rgb(var(--primary-tint) / <alpha-value>)",
        "on-primary": "rgb(var(--on-primary) / <alpha-value>)",
        navy: "rgb(var(--navy) / <alpha-value>)",
        sky: "rgb(var(--sky) / <alpha-value>)",
        // The exam screen is a deliberate white, College-Board-like replica.
        brand: {
          DEFAULT: "#0165FE",
          dark: "#004FD6",
        },
      },
      borderRadius: {
        xl: "0.875rem",
        "2xl": "1.125rem",
        "3xl": "1.5rem",
      },
      boxShadow: {
        card: "0 1px 2px rgb(0 0 0 / 0.25), 0 8px 24px -12px rgb(0 0 0 / 0.45)",
        lift: "0 8px 32px -12px rgb(0 0 0 / 0.55)",
      },
      keyframes: {
        "fade-up": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        // Hero entrance: a longer travel than `fade-up`, which is tuned for
        // small things like dropdowns and the auth sheet.
        "rise-in": {
          from: { opacity: "0", transform: "translateY(22px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-10px)" },
        },
        // Very slow push-in on the hero photograph. Kept under 6% so it
        // reads as depth rather than as movement.
        "ken-burns": {
          from: { transform: "scale(1)" },
          to: { transform: "scale(1.06)" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
        // Rotating headline word: drops in from below with a slight blur.
        "word-in": {
          from: { opacity: "0", transform: "translateY(60%)", filter: "blur(6px)" },
          to: { opacity: "1", transform: "translateY(0)", filter: "blur(0)" },
        },
        // Testimonial swap: the new card slides in from the right.
        "card-in": {
          from: { opacity: "0", transform: "translateX(28px) scale(0.97)" },
          to: { opacity: "1", transform: "translateX(0) scale(1)" },
        },
        // Progress card: a breathing glow, a tilting flame, and a slow orbit.
        "glow-pulse": {
          "0%, 100%": { filter: "drop-shadow(0 0 4px rgba(141,207,248,0.35))" },
          "50%": { filter: "drop-shadow(0 0 16px rgba(167,139,250,0.9))" },
        },
        wiggle: {
          "0%, 100%": { transform: "rotate(-9deg) scale(1)" },
          "50%": { transform: "rotate(9deg) scale(1.15)" },
        },
        // Dialog exit: the sheet sinks and fades while the backdrop clears.
        "overlay-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "overlay-out": { from: { opacity: "1" }, to: { opacity: "0" } },
        "modal-out": {
          from: { opacity: "1", transform: "translateY(0) scale(1)" },
          to: { opacity: "0", transform: "translateY(16px) scale(0.96)" },
        },
        // Bottom sheet rising from the screen edge.
        "sheet-up": { from: { transform: "translateY(100%)" }, to: { transform: "translateY(0)" } },
        // Slow wandering for the decorative icons behind call-to-action blocks.
        drift: {
          "0%, 100%": { transform: "translate3d(0, 0, 0) rotate(-6deg)" },
          "50%": { transform: "translate3d(10px, -22px, 0) rotate(8deg)" },
        },
        // Fills the active carousel dot over the dwell time.
        "progress-fill": {
          from: { transform: "scaleX(0)" },
          to: { transform: "scaleX(1)" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.35s ease-out both",
        "rise-in": "rise-in 0.65s cubic-bezier(0.22, 1, 0.36, 1) both",
        "fade-in": "fade-in 0.8s ease-out both",
        float: "float 6s ease-in-out infinite",
        "ken-burns": "ken-burns 22s ease-in-out infinite alternate",
        shimmer: "shimmer 1.6s infinite",
        "glow-pulse": "glow-pulse 3s ease-in-out infinite",
        wiggle: "wiggle 1.6s ease-in-out infinite",
        "spin-slow": "spin 7s linear infinite",
        "word-in": "word-in 0.55s cubic-bezier(0.22, 1, 0.36, 1) both",
        "card-in": "card-in 0.6s cubic-bezier(0.22, 1, 0.36, 1) both",
        "overlay-in": "overlay-in 0.22s ease-out both",
        "overlay-out": "overlay-out 0.22s ease-in both",
        "modal-out": "modal-out 0.22s cubic-bezier(0.4, 0, 1, 1) both",
        "progress-fill": "progress-fill 6s linear both",
        drift: "drift 7s ease-in-out infinite",
        "sheet-up": "sheet-up 0.32s cubic-bezier(0.22, 1, 0.36, 1) both",
      },
    },
  },
  plugins: [],
};

export default config;
