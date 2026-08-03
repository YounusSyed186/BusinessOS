import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#eef2ff',
          500: '#6366f1',
          600: '#4f46e5',
          700: '#3730a3',
        },
      },
      boxShadow: { card: '0 1px 3px rgb(15 23 42 / .06), 0 12px 28px rgb(15 23 42 / .04)' },
    },
  },
  plugins: [],
}

export default config
