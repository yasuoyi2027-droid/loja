import type { Product } from './products';

// Produtos além do espelho. Depois da primeira edição em /admin/produtos vale o que está salvo no banco.
// Medidas e características: só o que aparece nas fotos. O que falta é completado no painel.
const WARRANTY = { k: 'Garantia', v: '90 dias contra defeitos de fabricação' };

export const DEFAULT_EXTRAS: Product[] = [
  {
    slug: 'poltrona-veludo-cinza-base-dourada', sku: 'POLT-VELUDO', name: 'Poltrona Veludo Cinza',
    title: 'Poltrona Decorativa Veludo Cinza com Base em Metal Dourado e Almofada',
    price: 1279.9, priceFrom: 1279.9, stock: 10, active: true, images: ['/images/produtos/poltrona-veludo-cinza.webp'],
    description: 'Poltrona com encosto envolvente, almofada solta e base em metal dourado. Combina com sala, quarto, closet ou recepção.\n\n• Estofado cinza\n• Base em metal dourado\n• Almofada inclusa\n• Suporta até 120 kg',
    specs: [{ k: 'Cor', v: 'Cinza com dourado' }, { k: 'Base', v: 'Metal dourado' }, { k: 'Peso suportado', v: '120 kg' }, { k: 'Conteúdo da embalagem', v: '1 poltrona + 1 almofada' }, WARRANTY],
  },
  {
    slug: 'poltrona-boucle-off-white', sku: 'POLT-BOUCLE', name: 'Poltrona Bouclé Off White',
    title: 'Poltrona Decorativa Bouclé Off White Redonda com Encosto Curvo',
    price: 1499.9, priceFrom: 1499.9, stock: 10, active: true, images: ['/images/produtos/poltrona-boucle.webp'],
    description: 'Poltrona redonda com encosto curvo que abraça o assento, revestida em tecido bouclé off white. Peça de destaque para sala, quarto ou canto de leitura.\n\n• Tecido bouclé off white\n• Formato redondo\n• Encosto curvo',
    specs: [{ k: 'Cor', v: 'Off white' }, { k: 'Tecido', v: 'Bouclé' }, { k: 'Formato', v: 'Redondo com encosto curvo' }, { k: 'Conteúdo da embalagem', v: '1 poltrona' }, WARRANTY],
  },
  {
    slug: 'recamier-diva-organico-bege', sku: 'RECAMIER', name: 'Recamier Orgânico Bege',
    title: 'Recamier Divã Orgânico Curvo Bege Claro para Sala e Quarto',
    price: 699.9, priceFrom: 699.9, stock: 10, active: true, images: ['/images/produtos/recamier-organico.webp'],
    description: 'Recamier de linhas orgânicas, com assento curvo e encosto em onda. Serve como divã na sala, aos pés da cama ou no closet.\n\n• Design orgânico\n• Estofado bege claro com costura aparente\n• Base inteiriça, sem pés aparentes',
    specs: [{ k: 'Cor', v: 'Bege claro' }, { k: 'Formato', v: 'Orgânico, assento curvo' }, { k: 'Conteúdo da embalagem', v: '1 recamier' }, WARRANTY],
  },
  {
    slug: 'mesa-de-cabeceira-industrial-1-gaveta', sku: 'CAB-INDUSTRIAL', name: 'Mesa de Cabeceira Industrial',
    title: 'Mesa de Cabeceira Industrial 1 Gaveta e Nicho com Pés em Metal Preto 61,5 cm',
    price: 199.9, priceFrom: 199.9, stock: 10, active: true, images: ['/images/produtos/mesa-industrial.webp'],
    description: 'Mesa de cabeceira estilo industrial, com uma gaveta, um nicho aberto e estrutura em metal preto.\n\n• 61,5 cm de altura, 38,5 cm de largura e 33,2 cm de comprimento\n• 1 gaveta e 1 nicho\n• Suporta até 5 kg',
    specs: [{ k: 'Altura', v: '61,5 cm' }, { k: 'Largura', v: '38,5 cm' }, { k: 'Comprimento', v: '33,2 cm' }, { k: 'Peso suportado', v: '5 kg' }, { k: 'Cor', v: 'Amadeirado com preto' }, { k: 'Base', v: 'Metal preto' }, { k: 'Conteúdo da embalagem', v: '1 mesa de cabeceira' }, WARRANTY],
  },
  {
    slug: 'kit-2-mesas-de-cabeceira-ripadas', sku: 'CAB-RIPADA-2', name: 'Kit 2 Mesas Ripadas',
    title: 'Kit 2 Mesas de Cabeceira Ripadas 2 Gavetas com Pés e Puxadores Dourados',
    price: 799.9, priceFrom: 799.9, stock: 10, active: true, images: ['/images/produtos/mesas-ripadas.webp'],
    description: 'Par de mesas de cabeceira com frente ripada, duas gavetas em cada, pés e puxadores dourados.\n\n• Kit com 2 mesas\n• 2 gavetas em cada mesa\n• Frente ripada\n• Pés e puxadores dourados',
    specs: [{ k: 'Cor', v: 'Tom claro com dourado' }, { k: 'Gavetas', v: '2 em cada mesa' }, { k: 'Pés e puxadores', v: 'Dourados' }, { k: 'Conteúdo da embalagem', v: '2 mesas de cabeceira' }, WARRANTY],
  },
  {
    slug: 'estante-arco-dourada-6-prateleiras', sku: 'ESTANTE-ARCO', name: 'Estante Arco Dourada',
    title: 'Estante Arco Dourada 6 Prateleiras Brancas 200 x 80 cm',
    price: 1699.9, priceFrom: 1699.9, stock: 10, active: true, images: ['/images/produtos/estante-arco.webp'],
    description: 'Estante em arco com estrutura dourada e seis prateleiras brancas. Para livros, plantas e objetos de decoração.\n\n• 200 cm de altura e 80 cm de largura\n• 6 prateleiras\n• Estrutura dourada em arco',
    specs: [{ k: 'Altura', v: '200 cm' }, { k: 'Largura', v: '80 cm' }, { k: 'Prateleiras', v: '6' }, { k: 'Cor', v: 'Dourado com branco' }, { k: 'Conteúdo da embalagem', v: '1 estante' }, WARRANTY],
  },
  {
    slug: 'estante-industrial-5-prateleiras', sku: 'ESTANTE-IND', name: 'Estante Industrial 5 Prateleiras',
    title: 'Estante Industrial 5 Prateleiras Amadeiradas com Estrutura Preta',
    price: 399.9, priceFrom: 399.9, stock: 10, active: true, images: ['/images/produtos/estante-industrial.webp'],
    description: 'Estante aberta estilo industrial, com cinco prateleiras amadeiradas e estrutura preta. Vai bem em sala, escritório, cozinha ou lavanderia.\n\n• 5 prateleiras\n• Estrutura preta\n• Pés niveladores',
    specs: [{ k: 'Prateleiras', v: '5' }, { k: 'Cor', v: 'Amadeirado com preto' }, { k: 'Conteúdo da embalagem', v: '1 estante' }, WARRANTY],
  },
];
