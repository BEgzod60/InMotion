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
        // Loading mascot: a running bounce, its ground shadow, a sweeping bar and pulsing dots.
        "mascot-run": {
          "0%, 100%": { transform: "translateY(0) rotate(-3deg)" },
          "50%": { transform: "translateY(-16px) rotate(3deg)" },
        },
        "mascot-shadow": {
          "0%, 100%": { transform: "scaleX(1)", opacity: "0.35" },
          "50%": { transform: "scaleX(0.7)", opacity: "0.15" },
        },
        // Greeting mascot: slow hover with a tiny sway, like it is waving hello.
        "mascot-hover": {
          "0%, 100%": { transform: "translateY(0) rotate(-1.5deg)" },
          "50%": { transform: "translateY(-10px) rotate(2deg)" },
        },
        "bubble-pop": {
          "0%": { opacity: "0", transform: "scale(0.4) translateY(10px)" },
          "60%": { opacity: "1", transform: "scale(1.08) translateY(0)" },
          "100%": { opacity: "1", transform: "scale(1) translateY(0)" },
        },
        "bubble-bob": {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-4px)" },
        },
        // Neon speech: letters spring in one by one, the glow breathes.
        "letter-in": {
          "0%": { opacity: "0", transform: "translateY(10px) scale(0.6)" },
          "70%": { opacity: "1", transform: "translateY(-2px) scale(1.1)" },
          "100%": { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        "neon-glow": {
          "0%, 100%": {
            textShadow: "0 0 4px #7cc0ff, 0 0 10px #2f8cff, 0 0 22px #0165fe",
            boxShadow: "0 0 10px rgba(47,140,255,0.55), inset 0 0 10px rgba(47,140,255,0.25)",
          },
          "50%": {
            textShadow: "0 0 6px #b5dbff, 0 0 16px #4aa0ff, 0 0 34px #1a74ff",
            boxShadow: "0 0 18px rgba(47,140,255,0.85), inset 0 0 14px rgba(47,140,255,0.4)",
          },
        },
        // Yellow neon variant for the greeting bubble.
        "neon-gold": {
          "0%, 100%": {
            textShadow: "0 0 2px rgba(255,242,176,0.7), 0 0 8px rgba(255,210,63,0.75)",
            boxShadow: "0 0 12px rgba(255,210,63,0.5), inset 0 0 12px rgba(255,210,63,0.18)",
          },
          "50%": {
            textShadow: "0 0 3px rgba(255,251,224,0.8), 0 0 12px rgba(255,224,102,0.9)",
            boxShadow: "0 0 24px rgba(255,210,63,0.85), inset 0 0 16px rgba(255,210,63,0.32)",
          },
        },
        // Lively greeting: a hop with squash-and-stretch, then a tilting wave, then a rest.
        "mascot-dance": {
          "0%, 100%": { transform: "translateY(0) rotate(0deg) scale(1, 1)" },
          "10%": { transform: "translateY(0) rotate(0deg) scale(1.06, 0.92)" },
          "25%": { transform: "translateY(-26px) rotate(-6deg) scale(0.97, 1.05)" },
          "40%": { transform: "translateY(0) rotate(0deg) scale(1.06, 0.93)" },
          "50%": { transform: "translateY(-8px) rotate(5deg) scale(1, 1)" },
          "60%": { transform: "translateY(-4px) rotate(-5deg)" },
          "70%": { transform: "translateY(-8px) rotate(5deg)" },
          "80%": { transform: "translateY(0) rotate(-2deg)" },
        },
        "sparkle": {
          "0%, 100%": { opacity: "0", transform: "scale(0.4) rotate(0deg)" },
          "50%": { opacity: "1", transform: "scale(1) rotate(25deg)" },
        },
        "load-bar": {
          "0%": { transform: "translateX(-110%)" },
          "100%": { transform: "translateX(260%)" },
        },
        "dot-blink": {
          "0%, 80%, 100%": { opacity: "0.25" },
          "40%": { opacity: "1" },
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
        "mascot-run": "mascot-run 0.7s ease-in-out infinite",
        "mascot-shadow": "mascot-shadow 0.7s ease-in-out infinite",
        "mascot-hover": "mascot-hover 6s ease-in-out infinite",
        "bubble-pop": "bubble-pop 0.5s cubic-bezier(0.22, 1, 0.36, 1) both",
        "bubble-bob": "bubble-bob 3s ease-in-out infinite",
        "letter-in": "letter-in 0.45s cubic-bezier(0.22, 1, 0.36, 1) both",
        "neon-glow": "neon-glow 2.4s ease-in-out infinite",
        "neon-gold": "neon-gold 2.2s ease-in-out infinite",
        "mascot-dance": "mascot-dance 3.6s ease-in-out infinite",
        sparkle: "sparkle 2s ease-in-out infinite",
        "load-bar": "load-bar 1.4s ease-in-out infinite",
        "dot-blink": "dot-blink 1.2s infinite",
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
