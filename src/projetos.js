// Os modelos à mostra no hero. O primeiro abre a página (a cor dele está também em style.css e no <head>).
// cor: a cor do site com este modelo; cor2: o tom fundo da onda de baixo; corpo: a cor da chapa do contêiner.
// vista: giro (graus) e escala para o modelo caber no vão como os outros.
export const projetos = [
  {
    slug: 'escritorio',
    nome: 'Escritório 20 pés',
    tipo: 'Módulo escritório',
    modelo: 'escritorio',
    cor: '#e8641e',
    cor2: '#5a1f0a',
    corpo: '#d9581a',
    vista: { giro: -28, escala: 1 },
  },
  {
    slug: 'casa',
    nome: 'Casa 40 pés',
    tipo: 'Moradia',
    modelo: 'casa',
    cor: '#5b8fd6',
    cor2: '#1c2f52',
    corpo: '#3f6aa8',
    vista: { giro: -24, escala: 1 },
  },
  {
    slug: 'loja',
    nome: 'Loja pop-up',
    tipo: 'Comercial',
    modelo: 'loja',
    cor: '#3fae7a',
    cor2: '#123f2c',
    corpo: '#2f8c5f',
    vista: { giro: -30, escala: 1 },
  },
  {
    slug: 'duplex',
    nome: 'Casa duplex',
    tipo: 'Moradia · 2 módulos',
    modelo: 'duplex',
    cor: '#e3b23c',
    cor2: '#4d3a0c',
    corpo: '#d9a52e',
    corpo2: '#2b2b2d',
    vista: { giro: -32, escala: 1 },
  },
];

// As maquetes brancas dos serviços, na mesma ordem dos itens em index.html.
export const servicos = [
  { modelo: 'casa', vista: { giro: -26, escala: 1 } },
  { modelo: 'loja', vista: { giro: -30, escala: 1 } },
  { modelo: 'canteiro', vista: { giro: -36, escala: 0.95 } },
];
