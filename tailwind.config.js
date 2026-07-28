/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#173A37',
        canvas: '#F8F5ED',
        paper: '#FFFDF8',
        teal: {
          50: '#E8F5F1',
          100: '#D1ECE5',
          500: '#148879',
          600: '#0E6E63',
          700: '#0A574F',
        },
        coral: '#E8755B',
        sun: '#F5BD45',
      },
      fontFamily: {
        display: ['Fredoka', 'sans-serif'],
        body: ['Nunito Sans', 'sans-serif'],
      },
      boxShadow: {
        lift: '0 10px 30px rgba(23, 58, 55, 0.09)',
        soft: '0 4px 14px rgba(23, 58, 55, 0.07)',
      },
    },
  },
  plugins: [],
}