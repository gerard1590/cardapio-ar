// Dados do restaurante. Preencha tudo que esta vazio ("") ANTES de publicar.
// O que ficar vazio aparece no site como "[preencher: ...]".
// DEPOIS DE MUDAR QUALQUER COISA AQUI, rode:  node ferramentas/montar.js
// Este arquivo e publico: nunca ponha senha, CPF ou endereco de casa.
window.CONFIG = {
  nome: "Palmo Burger",
  site: "https://gerard1590.github.io/cardapio-ar/", // endereco publicado, com / no fim

  // O que aparece ao mandar o link no WhatsApp e na busca do Google
  titulo: "Palmo Burger: veja o prato na sua mesa antes de pedir",
  descricao: "Cardápio em 3D: gire o hambúrguer, compare os tamanhos e veja o prato na sua mesa pela câmera do celular. Sem baixar aplicativo.",
  imagemDescricao: "Hambúrguer duplo em 3D ao lado da frase Veja o tamanho antes de pedir",

  demonstracao: true, // troque para false quando pratos, precos e dados forem reais

  // Dados da empresa
  razaoSocial: "",
  cnpj: "",
  endereco: "",
  cidade: "",
  email: "",
  telefone: "",
  horario: "",

  // Pedidos: numero com pais e DDD, so digitos. Ex.: "5511999999999"
  whatsapp: "",

  // Contagem de visitas: codigo da sua conta em goatcounter.com. Vazio = nao conta nada.
  estatisticas: "",

  // Quem responde sobre dados pessoais (LGPD)
  encarregado: "",

  // Empresa que hospeda o site (aparece na politica de privacidade)
  hospedagem: "",

  // Data em que os textos legais foram revisados. Ex.: "23/12/2026"
  revisadoEm: ""
};

// Cardapio. As medidas vem sozinhas do modelo 3D (medidas.js).
window.PRATOS = [
  {
    id: "classico", nome: "Clássico", preco: 28,
    descricao: "Um hambúrguer, queijo, tomate e alface no pão com gergelim.",
    alergenos: "Contém glúten, leite e gergelim.",
    alt: "Hambúrguer com pão de gergelim, queijo derretido, uma carne, tomate e alface"
  },
  {
    id: "duplo", nome: "Duplo", preco: 38,
    descricao: "Dois hambúrgueres, queijo em dobro, tomate e alface.",
    alergenos: "Contém glúten, leite e gergelim.",
    alt: "Hambúrguer alto com duas carnes, duas fatias de queijo, tomate e alface"
  },
  {
    id: "batata", nome: "Batata frita", preco: 16,
    descricao: "Palitos grossos, servidos na caixinha.",
    alergenos: "Pode conter glúten.",
    alt: "Caixinha creme com faixa vermelha cheia de batatas fritas"
  },
  {
    id: "shake", nome: "Shake de morango", preco: 22,
    descricao: "Copo com chantilly e uma cereja em cima.",
    alergenos: "Contém leite.",
    alt: "Copo listrado de milk-shake com chantilly, cereja e canudo vermelho"
  }
];
