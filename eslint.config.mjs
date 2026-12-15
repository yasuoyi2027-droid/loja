import next from 'eslint-config-next';

export default [
  ...next,
  {
    rules: {
      // as telas buscam dados ao abrir e o carrinho lê o aparelho depois de montar
      'react-hooks/set-state-in-effect': 'off',
      // recarregar a página inteira ao entrar/sair é proposital: descarta dados do painel da memória
      '@next/next/no-location-assign-relative-destination': 'off',
      '@next/next/no-img-element': 'off',
      '@next/next/no-html-link-for-pages': 'off',
    },
  },
  { ignores: ['.next/**'] },
];
