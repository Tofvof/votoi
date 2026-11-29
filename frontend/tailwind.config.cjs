/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: 'rgb(var(--color-primary) / <alpha-value>)',
          hover: 'rgb(var(--color-primary-hover) / <alpha-value>)',
          light: 'rgb(var(--color-primary) / 0.12)',
        },
        accent: {
          DEFAULT: 'rgb(var(--color-primary) / <alpha-value>)',
          hover: 'rgb(var(--color-primary-hover) / <alpha-value>)',
          light: 'rgb(var(--color-primary) / 0.12)',
        },
        background: {
          DEFAULT: 'rgb(var(--color-background) / <alpha-value>)',
          alt: 'rgb(var(--color-background) / 0.94)',
        },
        surface: {
          DEFAULT: 'rgb(var(--color-surface) / <alpha-value>)',
          raised: 'rgb(var(--color-surface-raised) / <alpha-value>)',
          soft: 'rgb(var(--color-surface-soft) / <alpha-value>)',
          highlight: 'rgb(var(--color-border) / 0.42)',
        },
        success: 'rgb(var(--color-success) / <alpha-value>)',
        warning: 'rgb(var(--color-warning) / <alpha-value>)',
        error: 'rgb(var(--color-error) / <alpha-value>)',
        brandAccent: 'rgb(var(--color-accent) / <alpha-value>)',
        border: {
          DEFAULT: 'rgb(var(--color-border) / 1)',
          subtle: 'rgb(var(--color-border) / 0.64)',
          glow: 'rgb(var(--color-primary) / 0.2)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Geist', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgb(23 25 29 / 0.04)',
        'card-hover': '0 8px 24px -16px rgb(23 25 29 / 0.18)',
        'glow-violet': '0 1px 2px rgb(23 25 29 / 0.04)',
        'glow-cyan': '0 1px 2px rgb(23 25 29 / 0.04)',
        'glow-emerald': '0 1px 2px rgb(23 25 29 / 0.04)',
        'glow-amber': '0 1px 2px rgb(23 25 29 / 0.04)',
      },
      backgroundImage: {
        'hero-mesh': 'none',
      },
    },
  },
  plugins: [],
};
