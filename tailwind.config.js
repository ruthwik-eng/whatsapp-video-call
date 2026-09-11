/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        wa: {
          dark: '#0b141a',
          card: '#111b21',
          hover: '#202c33',
          border: '#222e35',
          green: '#00a884',
          'green-hover': '#02906f',
          text: '#e9edef',
          muted: '#8696a0',
          red: '#ea0038',
          'red-hover': '#d00030',
        }
      }
    },
  },
  plugins: [],
}
