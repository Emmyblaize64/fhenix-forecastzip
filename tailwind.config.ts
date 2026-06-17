import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },

        // ── Fhenix Forecast brand palette ──
        // Sampled directly from the logo: navy #00263D, cyan #05E7DB
        navy: {
          50:  "#e8f1f6",
          100: "#c5dce9",
          200: "#9cc3d8",
          300: "#6ba3c2",
          400: "#3d7fa3",
          500: "#235f82",
          600: "#154763",
          700: "#0d3450",
          800: "#082841",
          900: "#00263d",   // brand navy (logo background)
          950: "#001825",
        },
        cyan: {
          50:  "#e6fdfb",
          100: "#c0faf5",
          200: "#8af4ec",
          300: "#4aece0",
          400: "#13e2d4",
          500: "#05e7db",   // brand cyan (logo asterisk) — primary accent
          600: "#02c4ba",
          700: "#039c95",
          800: "#087a76",
          900: "#0c6360",
          950: "#023836",
        },

        // ── Functional state colors (not brand — semantic only) ──
        locked: {
          DEFAULT: "#e05235",
          light: "#f87a5d",
          bg: "rgba(224,82,53,0.08)",
        },
        unlocked: {
          DEFAULT: "#05e7db",
          light: "#4aece0",
          bg: "rgba(5,231,219,0.08)",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "Inter", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "JetBrains Mono", "Fira Code", "monospace"],
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      backgroundImage: {
        "brand-gradient": "linear-gradient(135deg, #05e7db 0%, #13e2d4 50%, #039c95 100%)",
        "navy-gradient": "linear-gradient(180deg, #082841 0%, #00263d 100%)",
      },
      animation: {
        "pulse-slow": "pulse 2.5s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "fade-in": "fadeIn 0.4s ease-out",
        "slide-up": "slideUp 0.3s ease-out",
        "shimmer": "shimmer 2s linear infinite",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%": { transform: "translateY(8px)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-1000px 0" },
          "100%": { backgroundPosition: "1000px 0" },
        },
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
