// Escreve no HTML tudo que vem de config.js e medidas.js (nome, pratos, textos para WhatsApp e Google).
// Uso: node ferramentas/montar.js            grava
//      node ferramentas/montar.js --conferir falha se o HTML estiver desatualizado
const fs = require("fs"), path = require("path"), vm = require("vm");
const raiz = path.join(__dirname, "..");
const ler = (f) => fs.readFileSync(path.join(raiz, f), "utf8");

const cx = { window: {} };
for (const f of ["config.js", "medidas.js"]) vm.runInNewContext(ler(f), cx);
const { CONFIG: C, PRATOS, MEDIDAS } = cx.window;

const e = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1 });
const reais = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const ROTULOS = {
  razaoSocial: "razão social", cnpj: "número", endereco: "endereço", cidade: "cidade", email: "e-mail",
  telefone: "telefone", horario: "horário", encarregado: "nome e contato", hospedagem: "hospedagem", revisadoEm: "data"
};

if (!/^https:\/\/.+\/$/.test(C.site)) throw new Error('config.js: "site" deve comecar com https:// e terminar com /');
if (C.estatisticas && !/^[a-z0-9-]+$/.test(C.estatisticas)) throw new Error('config.js: "estatisticas" aceita so letras minusculas, numeros e hifen');
for (const p of PRATOS) if (!/^[a-z0-9-]+$/.test(p.id)) throw new Error(`config.js: id invalido "${p.id}"`);

const contador = C.estatisticas ? ` https://${C.estatisticas}.goatcounter.com` : "";
const robos = C.demonstracao ? '\n<meta name="robots" content="noindex">' : "";
const cabeca = (titulo, descricao, pagina) => `
<title>${e(titulo)}</title>
<meta name="description" content="${e(descricao)}">${robos}
<link rel="canonical" href="${e(C.site + pagina)}">
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_BR">
<meta property="og:site_name" content="${e(C.nome)}">
<meta property="og:title" content="${e(titulo)}">
<meta property="og:description" content="${e(descricao)}">
<meta property="og:url" content="${e(C.site + pagina)}">
<meta property="og:image" content="${e(C.site)}imagens/compartilhar.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${e(C.imagemDescricao)}">
<meta name="twitter:card" content="summary_large_image">
`;
const [inicio, ...resto] = C.nome.split(" ");
const marca = `${e(inicio)}<span>${e(resto.join(" "))}</span>`;
const csp = (extra) => `
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'${extra ? " 'unsafe-inline'" : ""}; img-src 'self'${extra ? " blob: data:" : ""}${contador}; connect-src 'self'${extra ? " blob: data:" : ""}; ${extra ? "worker-src 'self' blob:; " : ""}base-uri 'none'; form-action 'none'">
`;
const foto = (p, tipo, tam, alt, mais = "") => `<img src="modelos/${p.id}${tipo}.webp" alt="${e(alt)}" width="${tam}" height="${tam}"${mais}>`;
const m = (p) => MEDIDAS[p.id];
const um = PRATOS[0];

const blocos = {
  "index.html": {
    seguranca: csp(true),
    cabeca: cabeca(C.titulo, C.descricao, ""),
    marca,
    prato: `
        <h2 id="p-nome">${e(um.nome)}</h2>
        <p id="p-desc">${e(um.descricao)}</p>
        <p class="medida" id="p-med">${num(m(um).largura)} cm de largura e ${num(m(um).altura)} cm de altura</p>
        <p class="alerg" id="p-alerg">${e(um.alergenos)}</p>
      `,
    preco: reais(um.preco),
    visor: `
      <model-viewer id="visor" src="modelos/${um.id}.glb" ios-src="modelos/${um.id}.usdz" alt="${e(um.alt)}. Modelo 3D, arraste para girar."
        ar ar-modes="webxr scene-viewer quick-look" ar-scale="fixed" ar-placement="floor"
        camera-controls touch-action="pan-y" camera-orbit="25deg 74deg 105%" environment-image="neutral"
        exposure="0.85" shadow-intensity="1.1" shadow-softness="0.8" interaction-prompt="none" loading="eager">
        ${foto(um, "-capa", 800, um.alt, ' slot="poster" id="capa" fetchpriority="high"')}
        <button slot="ar-button" hidden></button>
      </model-viewer>
      `,
    escolha: PRATOS.map((p, i) => `
        <label for="r-${p.id}"><input type="radio" name="prato" id="r-${p.id}" value="${p.id}"${i ? "" : " checked"}>${foto(p, "-mini", 240, "")}<span>${e(p.nome)}</span></label>`).join("") + "\n      ",
    regua: PRATOS.map((p) => `
      <figure style="--l:${m(p).largura};--a:${m(p).altura}"><div class="foto">${foto(p, "", 880, p.alt, ` title="${e(p.nome)}: ${num(m(p).largura)} × ${num(m(p).altura)} cm" loading="lazy"`)}</div><figcaption>${e(p.nome)}</figcaption></figure>`).join("") + `
      <figure style="--l:8.56;--a:5.4"><div class="foto"><div class="cartao"></div></div><figcaption>Cartão</figcaption></figure>
    `,
    lista: PRATOS.map((p) => `
      <li>${foto(p, "-mini", 240, "", ' loading="lazy"')}
        <div><h3>${e(p.nome)}</h3><p>${e(p.descricao)}</p><p>${num(m(p).largura)} × ${num(m(p).altura)} cm. ${e(p.alergenos)}</p></div>
        <p class="preco">${reais(p.preco)}</p>
        <button type="button" class="contorno" data-por="${p.id}" aria-label="Pôr no pedido: ${e(p.nome)}">Pôr no pedido</button></li>`).join("") + "\n    ",
    aviso: C.estatisticas ? `
  <p>Podemos contar sua visita? Queremos saber quantas pessoas abrem o cardápio e quais pratos veem. Sem cookies e sem o seu nome. <a href="legal.html#cookies">Saiba mais</a></p>
  <div class="acoes"><button type="button" class="contorno" data-aviso="nao">Recusar</button><button type="button" class="contorno" data-aviso="sim">Aceitar</button></div>
` : `
  <p>Este site não usa cookies nem rastreadores. Só guardamos no seu aparelho que você já leu este aviso. <a href="legal.html#cookies">Saiba mais</a></p>
  <button type="button" class="escuro" data-aviso="lido">Entendi</button>
`
  },
  "legal.html": {
    seguranca: csp(false),
    cabeca: cabeca(`Regras e direitos | ${C.nome}`, `Privacidade, cookies, termos de uso, troca e reembolso e acessibilidade do cardápio ${C.nome}.`, "legal.html"),
    marca,
    estatisticas: C.estatisticas ? `
      <li><strong>Estatísticas (GoatCounter):</strong> só se você aceitar. Ele recebe as páginas e os pratos vistos e, como em qualquer acesso, o endereço IP e o tipo de navegador, para contar visitas. Não recebe seu nome, mesa nem pedido.</li>
    ` : "",
    cookies: C.estatisticas ? `
    <p>Este site <strong>não usa cookies</strong>, pixels de anúncio nem conteúdo incorporado de outros sites.</p>
    <p>Se você aceitar, contamos visitas, pratos vistos, uso da realidade aumentada e pedidos iniciados com o GoatCounter, um serviço de estatística sem cookies. Se recusar, nada é enviado e o cardápio funciona igual.</p>
    <p>Guardamos no seu navegador só a sua resposta, com o nome <code>aviso</code>.</p>
    <p><button type="button" class="contorno" id="mudar-escolha">Apagar minha escolha</button></p>
    <p id="escolha-status" role="status"></p>
    ` : `
    <p>Este site <strong>não usa cookies</strong>, ferramentas de estatística, pixels de anúncio nem conteúdo incorporado de outros sites.</p>
    <p>Guardamos uma única informação no seu navegador, chamada <code>aviso</code>, para não repetir o aviso de cookies. Ela não identifica você e não é enviada a ninguém. Para apagar, limpe os dados do site no navegador.</p>
    <p>Se um dia usarmos estatísticas, elas só vão funcionar depois que você aceitar, e recusar será tão fácil quanto aceitar.</p>
    `
  }
};

let velho = false;
for (const [arq, partes] of Object.entries(blocos)) {
  const antes = ler(arq);
  let h = antes;
  for (const [nome, html] of Object.entries(partes)) {
    const re = new RegExp(`(<!--${nome}-->)[\\s\\S]*?(<!--/${nome}-->)`);
    if (!re.test(h)) throw new Error(`${arq}: falta o bloco ${nome}`);
    h = h.replace(re, (_, a, b) => a + html + b);
  }
  h = h.replace(/<span data-cfg="(\w+)"[^>]*>[^<]*<\/span>/g, (_, k) =>
    `<span data-cfg="${k}"${C[k] ? "" : ' class="falta"'}>${C[k] ? e(C[k]) : `[preencher: ${ROTULOS[k]}]`}</span>`);
  h = h.replace(/ data-demo(?: hidden)?>/g, C.demonstracao ? " data-demo>" : " data-demo hidden>");
  if (h === antes) continue;
  velho = true;
  if (!process.argv.includes("--conferir")) fs.writeFileSync(path.join(raiz, arq), h);
}
if (process.argv.includes("--conferir")) {
  console.log(velho ? "HTML desatualizado: rode node ferramentas/montar.js" : "HTML em dia");
  process.exit(velho ? 1 : 0);
}
console.log(velho ? "HTML atualizado" : "Nada mudou");
