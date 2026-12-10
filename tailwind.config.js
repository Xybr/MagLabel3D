// Same theme the page used with the Tailwind CDN; compiled ahead of time for offline use.
module.exports = {
  content: ['./app/index.html'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      colors: {
        cad: {
          bg: '#0b0e14',
          panel: '#111620',
          card: '#161d29',
          border: '#232e42',
          hover: '#1d2636',
          accent: '#10b981',
          accentHover: '#059669',
          blue: '#3b82f6',
          amber: '#f59e0b',
        },
      },
    },
  },
};
