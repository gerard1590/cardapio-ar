{
  const $ = (s) => document.querySelector(s);
  const C = window.CONFIG;
  const ROTULOS = {
    razaoSocial: "razão social", cnpj: "número", endereco: "endereço", cidade: "cidade", email: "e-mail",
    telefone: "telefone", horario: "horário", encarregado: "nome e contato", hospedagem: "hospedagem", revisadoEm: "data"
  };

  // ---------- partes comuns as duas paginas ----------
  for (const el of document.querySelectorAll("[data-cfg]")) {
    const k = el.dataset.cfg;
    el.textContent = C[k] || `[preencher: ${ROTULOS[k] || k}]`;
    if (!C[k]) el.className = "falta";
  }
  for (const el of document.querySelectorAll("[data-demo]")) el.hidden = !C.demonstracao;

  const [inicio, ...resto] = C.nome.split(" ");
  const marca = $(".marca"), fim = document.createElement("span");
  fim.textContent = resto.join(" ");
  marca.replaceChildren(inicio, fim);
  document.title = $("#visor") ? C.nome : `Regras e direitos | ${C.nome}`;

  // O navegador pode bloquear o armazenamento (aba anonima): o site segue funcionando.
  const lembrar = { ler: () => { try { return localStorage.getItem("aviso-lido"); } catch { return null; } },
                    gravar: () => { try { localStorage.setItem("aviso-lido", "1"); } catch { /* sem armazenamento */ } } };
  const aviso = $("#aviso");
  if (aviso) {
    aviso.hidden = lembrar.ler() === "1";
    $("#aviso-ok").addEventListener("click", () => { lembrar.gravar(); aviso.hidden = true; });
  }

  if ($("#visor")) cardapio();

  function cardapio() {
    const pratos = window.PRATOS, visor = $("#visor");
    const num = (n) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1 });
    const reais = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    const criar = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
    const foto = (p, alt = "") => criar("img", { src: `modelos/${p.id}.webp`, alt, width: 880, height: 880 });
    let atual = pratos[0];
    const pedido = new Map();

    function mostrar(p) {
      const m = window.MEDIDAS[p.id];
      atual = p;
      visor.classList.remove("pronto");
      visor.setAttribute("alt", `${p.alt}. Modelo 3D, arraste para girar.`);
      visor.setAttribute("poster", `modelos/${p.id}.webp`);
      visor.setAttribute("ios-src", `modelos/${p.id}.usdz`);
      visor.setAttribute("src", `modelos/${p.id}.glb`);
      $("#p-nome").textContent = p.nome;
      $("#p-desc").textContent = p.descricao;
      $("#p-med").textContent = `${num(m.largura)} cm de largura e ${num(m.altura)} cm de altura`;
      $("#p-alerg").textContent = p.alergenos;
      $("#p-preco").textContent = reais(p.preco);
      $("#ar-aviso").textContent = "";
    }

    pratos.forEach((p, i) => {
      const r = criar("input", { type: "radio", name: "prato", id: `r-${p.id}`, checked: i === 0 });
      r.addEventListener("change", () => mostrar(p));
      $("#escolha").append(criar("label", { htmlFor: r.id }, r, foto(p), criar("span", { textContent: p.nome })));

      const m = window.MEDIDAS[p.id];
      const f = criar("figure", {}, criar("div", { className: "foto" }, foto(p, p.alt)), criar("figcaption", { textContent: p.nome }));
      f.style.setProperty("--l", m.largura);
      f.style.setProperty("--a", m.altura);
      $("#regua").append(f);

      const b = criar("button", { type: "button", className: "contorno", textContent: "Pôr no pedido" });
      b.setAttribute("aria-label", `Pôr ${p.nome} no pedido`);
      b.addEventListener("click", () => mudar(p, 1));
      $("#lista").append(criar("li", {}, foto(p),
        criar("div", {}, criar("h3", { textContent: p.nome }), criar("p", { textContent: p.descricao }),
          criar("p", { textContent: `${num(m.largura)} × ${num(m.altura)} cm. ${p.alergenos}` })),
        criar("p", { className: "preco", textContent: reais(p.preco) }), b));
    });
    const cartao = criar("figure", {}, criar("div", { className: "foto" }, criar("div", { className: "cartao" })), criar("figcaption", { textContent: "Cartão" }));
    cartao.style.setProperty("--l", 8.56);
    cartao.style.setProperty("--a", 5.4);
    $("#regua").append(cartao);
    mostrar(atual);

    // ---------- realidade aumentada ----------
    $("#ver-ar").addEventListener("click", async () => {
      if (!visor.canActivateAR) { $("#d-ajuda").showModal(); return; }
      $("#ar-aviso").textContent = "Abrindo a câmera. Aponte para a mesa e mova o celular devagar.";
      try { await visor.activateAR(); } catch { $("#ar-aviso").textContent = ""; $("#d-ajuda").showModal(); }
    });
    visor.addEventListener("ar-status", (e) => {
      if (e.detail.status === "failed") { $("#ar-aviso").textContent = ""; $("#d-ajuda").showModal(); }
      if (e.detail.status === "not-presenting") $("#ar-aviso").textContent = "";
    });
    visor.addEventListener("load", () => visor.classList.add("pronto"));
    visor.addEventListener("error", () => { $("#ar-aviso").textContent = "O modelo 3D não carregou. Confira a internet e escolha o prato de novo."; });

    // ---------- pedido (fica so na memoria da pagina) ----------
    function mudar(p, n) {
      const q = (pedido.get(p) || 0) + n;
      if (q > 0) pedido.set(p, q); else pedido.delete(p);
      desenhar();
    }
    const total = () => [...pedido].reduce((s, [p, q]) => s + p.preco * q, 0);
    function desenhar() {
      const qtd = [...pedido.values()].reduce((a, b) => a + b, 0);
      $("#qtd").textContent = qtd;
      $("#abrir-pedido").setAttribute("aria-label", `Pedido, ${qtd} ${qtd === 1 ? "item" : "itens"}`);
      $("#itens").replaceChildren(...[...pedido].map(([p, q]) => {
        const botao = (txt, rot, n) => {
          const b = criar("button", { type: "button", className: "contorno", textContent: txt });
          b.setAttribute("aria-label", `${rot} ${p.nome}`);
          b.addEventListener("click", () => {
            mudar(p, n);
            (document.querySelector(`#itens [aria-label="${rot} ${p.nome}"]`) || $("#d-pedido [data-fechar]")).focus();
          });
          return b;
        };
        return criar("li", {}, criar("span", { textContent: `${q} × ${p.nome}` }), botao("−", "Tirar um", -1), botao("+", "Pôr mais um", 1));
      }));
      $("#total").textContent = pedido.size ? `Total ${reais(total())}` : "Nenhum prato ainda.";
      $("#f-status").textContent = "";
    }
    $("#por-pedido").addEventListener("click", () => { mudar(atual, 1); $("#ar-aviso").textContent = `${atual.nome} foi para o pedido.`; });
    $("#abrir-pedido").addEventListener("click", () => $("#d-pedido").showModal());
    for (const b of document.querySelectorAll("[data-fechar]")) b.addEventListener("click", () => b.closest("dialog").close());
    $("#imprimir").addEventListener("click", () => window.print());

    const mesa = new URLSearchParams(location.search).get("mesa");
    if (/^\d{1,4}$/.test(mesa || "")) $("#f-mesa").value = mesa;

    $("#form").addEventListener("submit", (ev) => {
      ev.preventDefault();
      const nome = $("#f-nome"), m = $("#f-mesa"), ok = $("#f-ok");
      const erros = [
        [nome, "#e-nome", nome.value.trim() ? "" : "Escreva seu primeiro nome."],
        [m, "#e-mesa", /^\d{1,4}$/.test(m.value.trim()) ? "" : "Escreva o número da mesa, só com algarismos."],
        [ok, "#e-ok", ok.checked ? "" : "Marque para podermos receber seu pedido."]
      ];
      for (const [campo, id, txt] of erros) { $(id).textContent = txt; campo.setAttribute("aria-invalid", String(!!txt)); }
      const ruim = erros.find((e) => e[2]);
      if (ruim) { ruim[0].focus(); return; }
      if (!pedido.size) { $("#f-status").textContent = "Escolha pelo menos um prato."; return; }
      const texto = [`Pedido da mesa ${m.value.trim()}`, `Nome: ${nome.value.trim()}`,
        ...[...pedido].map(([p, q]) => `${q} x ${p.nome}`), `Total: ${reais(total())}`].join("\n");
      if (!/^\d{12,13}$/.test(C.whatsapp)) {
        $("#f-status").textContent = `Demonstração: nada foi enviado. A mensagem seria:\n\n${texto}`;
        $("#f-status").scrollIntoView({ block: "nearest" });
        return;
      }
      window.open(`https://wa.me/${C.whatsapp}?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
      $("#f-status").textContent = "Confira a mensagem no WhatsApp e toque em enviar. O pedido só vale depois disso.";
    });
    desenhar();
  }
}
