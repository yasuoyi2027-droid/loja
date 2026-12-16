import type { Config } from 'tailwindcss';
import plugin from 'tailwindcss/plugin';
export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#EE4D2D',
          dark: '#D73211',
          light: '#FFF4F0',
          bar: '#F53D2D',
        },
        shop: '#26AA99', // verde dos botões e do frete
        star: '#FFB21D',
        line: '#ebebeb',
        ink: { DEFAULT: '#222', soft: '#666', faint: '#999' },
        // identidade do site da transportadora (separada da loja)
        rn: { DEFAULT: '#1257e0', dark: '#0c44b5', navy: '#071a35', deep: '#0b2752', light: '#edf3ff' },
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
    },
  },
  // roomy: vale quando o bloco (container-type: inline-size) tem espaço para as colunas da tabela
  plugins: [plugin(({ addVariant }) => addVariant('roomy', '@container (min-width: 680px)'))],
} satisfies Config;
