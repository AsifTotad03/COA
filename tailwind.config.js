/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      colors: {
        rail: {
          bg: '#050814',
          panel: '#0b1224',
          cyan: '#22d3ee',
          amber: '#f59e0b',
          emerald: '#10b981',
          crimson: '#f43f5e',
          indigo: '#6366f1',
        },
      },
      boxShadow: {
        neon: '0 0 25px rgba(34, 211, 238, 0.22)',
        amber: '0 0 25px rgba(245, 158, 11, 0.25)',
      },
    },
  },
  plugins: [],
};
