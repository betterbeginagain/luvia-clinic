import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "#FAF8F5",
        surface: {
          DEFAULT: "#FFFFFF",
          muted: "#F3EFE9",
          subtle: "#EAE4DA",
        },
        border: {
          DEFAULT: "#E4DDD2",
          strong: "#D4CABE",
        },
        ink: {
          DEFAULT: "#1F2D2B",
          secondary: "#4D5D5A",
          muted: "#6F7F7B",
        },
        sage: {
          50: "#F2F6F3",
          100: "#E4ECE6",
          200: "#C9D9CD",
          300: "#A5BEA9",
          400: "#7FA087",
          500: "#5A7D6C",
          600: "#476556",
          700: "#395145",
        },
        slatec: {
          50: "#F2F5F7",
          100: "#E2E9EE",
          200: "#C6D3DC",
          500: "#526675",
          600: "#41525E",
        },
        amberc: {
          50: "#FCF6EF",
          100: "#F6E8D8",
          200: "#EBD0B3",
          500: "#B87D4B",
          600: "#986337",
        },
        terracotta: {
          50: "#FBF3F1",
          100: "#F5E1DC",
          200: "#E8C3B9",
          500: "#A85E4E",
          600: "#8A4A3D",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        serif: ["var(--font-lora)", "Georgia", "serif"],
      },
      boxShadow: {
        soft: "0 1px 2px rgba(31, 45, 43, 0.04), 0 4px 16px rgba(31, 45, 43, 0.04)",
        card: "0 1px 3px rgba(31, 45, 43, 0.05), 0 1px 2px rgba(31, 45, 43, 0.03)",
      },
    },
  },
  plugins: [],
};

export default config;
