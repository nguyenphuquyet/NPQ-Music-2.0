import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/app/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-be-vietnam)", "sans-serif"],
      },
      colors: {
        brand: {
          50: "#eefcf5",
          100: "#d5f7e6",
          200: "#adeecd",
          300: "#75deac",
          400: "#3ec687",
          500: "#1aab6c",
          600: "#0f8a57",
          700: "#0d6f48",
          800: "#0e583b",
          900: "#0c4832",
          950: "#062a1d",
        },
        surface: {
          light: "#ffffff",
          "light-alt": "#f4f7f5",
          dark: "#0e1512",
          "dark-alt": "#161f1a",
        },
      },
      boxShadow: {
        pop: "0 8px 30px -6px rgba(15, 138, 87, 0.35)",
        card: "0 2px 10px -2px rgba(0,0,0,0.08)",
      },
      keyframes: {
        "spin-slow": {
          from: { transform: "rotate(0deg)" },
          to: { transform: "rotate(360deg)" },
        },
        "fade-in": {
          from: { opacity: "0", transform: "translateY(6px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "scale-in": {
          from: { opacity: "0", transform: "scale(0.96)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        marquee: {
          "0%": { transform: "translateX(0%)" },
          "100%": { transform: "translateX(-50%)" },
        },
      },
      animation: {
        "spin-slow": "spin-slow 3s linear infinite",
        "fade-in": "fade-in 0.35s ease-out both",
        "scale-in": "scale-in 0.25s ease-out both",
        marquee: "marquee 8s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
