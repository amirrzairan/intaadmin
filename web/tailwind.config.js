export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Vazirmatn', 'IRANSans', 'Segoe UI', 'Tahoma', 'system-ui', 'sans-serif'],
        display: ['Vazirmatn', 'IRANSans', 'Segoe UI', 'Tahoma', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#eef4ff', 100: '#dae6ff', 200: '#bcd2ff', 300: '#8eb4ff',
          400: '#598cff', 500: '#3563ff', 600: '#1f42f5', 700: '#1a32e1',
          800: '#1c2cb6', 900: '#1c2b8f', 950: '#131d5c'
        },
        ink: {
          900: '#0b1020', 800: '#0e1430', 700: '#111735', 600: '#161d42',
        },
      },
      borderRadius: { '2xl': '1rem', '3xl': '1.25rem' },
      boxShadow: {
        card: '0 1px 2px rgba(16,24,40,.05), 0 1px 3px rgba(16,24,40,.08)',
        glow: '0 0 0 1px rgba(53,99,255,.15), 0 8px 30px -6px rgba(53,99,255,.35)',
      },
    },
  },
  plugins: [],
};
