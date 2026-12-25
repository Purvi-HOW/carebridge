import type { Config } from "tailwindcss";

// Workframe "Paper" palette, used for CareBridge.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#f2f2ee",
        raised: "#ffffff",
        line: "#d2d2cf",
        soft: "#e3e3df",
        "line-strong": "#b8b9b7",
        ink: "#0b0d13",
        muted: "#4a4d55",
        subtle: "#62656c",
        lime: "#bff749",
        olive: "#4a6400",
        ok: { DEFAULT: "#3d5300", bg: "#e9f2cf" },
        wait: { DEFAULT: "#7a4a00", bg: "#f6e6c6" },
        bad: { DEFAULT: "#9b2318", bg: "#fbeeec" },
        move: { DEFAULT: "#26407a", bg: "#e2e7f1" },
        neutral: { DEFAULT: "#4a4d55", bg: "#e8e8e4" },
      },
      fontFamily: {
        display: ['"Inter Tight"', '"Helvetica Neue"', "Arial", "sans-serif"],
        sans: ["Inter", '"Helvetica Neue"', "Arial", "sans-serif"],
        mono: ['"JetBrains Mono"', "SFMono-Regular", "Menlo", "monospace"],
      },
      borderRadius: { none: "0", DEFAULT: "0" },
    },
  },
  plugins: [],
};
export default config;
