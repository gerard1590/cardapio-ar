{
  const $ = (s) => document.querySelector(s);
  const C = window.CONFIG;

  // O GitHub Pages nao permite o cabecalho que proibe embutir o site em outro. Esta e a defesa possivel.
  if (window.top !== window.self) {
    const a = Object.assign(document.createElement("a"), { href: C.site, target: "_blank", rel: "noopener", textContent: "Abrir o cardápio" });
    document.body.replaceChildren(a);
    throw new Error("Pagina embutida em outro site");
  }

  // O navegador pode bloquear o armazenamento (aba anonima): o site segue funcionando.
  const ler = () => { try { return localStorage.getItem("aviso"); } catch { return null; } };
  const gravar = (v) => { try { v ? localStorage.setItem("aviso", v) : localStorage.removeItem("aviso"); } catch { /* sem armazenamento */ } };

  // ---------- estatisticas: so com config preenchida E "Aceitar" ----------
  let aceitou = ler() === "sim";
  function contar(caminho, evento) {
    if (!C.estatisticas || !aceitou) return;
    const q = new URLSearchParams({ p: caminho, t: document.title, rnd: Math.random().toString(36).slice(2) });
    if (evento) q.set("e", "true");
    new Image().src = `https://${C.estatisticas}.goatcounter.com/count?${q}`;
  }
  const pagina = $("#visor") ? "/cardapio" : "/regras";
  contar(pagina);

  const aviso = $("#aviso");
  if (aviso) {
    const r = ler();
    aviso.hidden = C.estatisticas ? r === "sim" || r === "nao" : !!r;
    for (const b of aviso.querySelectorAll("[data-aviso]")) b.addEventListener("click", () => {
      gravar(b.dataset.aviso);
      aviso.hidden = true;
      aceitou = b.dataset.aviso === "sim";
      contar(pagina);
    });
  }
  $("#mudar-escolha")?.addEventListener("click", () => {
    gravar(null);
    aceitou = false;
    $("#escolha-status").textContent = "Pronto. A contagem parou, e vamos perguntar de novo no cardápio.";
  });

  if ($("#visor")) cardapio();

  function cardapio() {
    const pratos = window.PRATOS, visor = $("#visor"), LIMITE = 20;
    const num = (n) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1 });
    const reais = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    const criar = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
    const prato = (id) => pratos.find((p) => p.id === id);
    const recado = (t) => { $("#ar-aviso").textContent = t; };
    let atual = pratos[0];
    const pedido = new Map();

    // ---------- 3D: a foto aparece na hora, o motor 3D vem depois ----------
    let motor;
    const carregar = () => (motor ??= import("./lib/model-viewer-4.0.0.min.js").catch((erro) => { motor = undefined; throw erro; }));
    const depois = () => (window.requestIdleCallback || ((f) => setTimeout(f, 200)))(() => carregar().catch(() => {}), { timeout: 1500 });
    if (document.readyState === "complete") depois(); else addEventListener("load", depois, { once: true });

    function mostrar(p) {
      const m = window.MEDIDAS[p.id];
      atual = p;
      visor.classList.remove("pronto");
      $("#capa").src = `modelos/${p.id}-capa.webp`;
      $("#capa").alt = p.alt;
      visor.setAttribute("alt", `${p.alt}. Modelo 3D, arraste para girar.`);
      visor.setAttribute("ios-src", `modelos/${p.id}.usdz`);
      visor.setAttribute("src", `modelos/${p.id}.glb`);
      $("#p-nome").textContent = p.nome;
      $("#p-desc").textContent = p.descricao;
      $("#p-med").textContent = `${num(m.largura)} cm de largura e ${num(m.altura)} cm de altura`;
      $("#p-alerg").textContent = p.alergenos;
      $("#p-preco").textContent = reais(p.preco);
      recado("");
      contar(`ver-3d-${p.id}`, true);
    }
    const escolhido = $("#escolha :checked"); // o navegador pode lembrar a escolha ao voltar
    if (escolhido && escolhido.value !== atual.id) mostrar(prato(escolhido.value));
    $("#escolha").addEventListener("change", (ev) => mostrar(prato(ev.target.value)));
    visor.addEventListener("progress", (ev) => visor.classList.toggle("pronto", ev.detail.totalProgress === 1));
    visor.addEventListener("error", () => recado("O modelo 3D não carregou. Confira a internet e escolha o prato de novo."));

    // ---------- realidade aumentada ----------
    const ajuda = () => { recado(""); if (!$("#d-ajuda").open) $("#d-ajuda").showModal(); };
    $("#ver-ar").addEventListener("click", async () => {
      try {
        if (!visor.loaded) {
          recado("Carregando o prato em 3D...");
          await carregar();
          for (let i = 0; i < 40 && !visor.loaded; i++) await new Promise((r) => setTimeout(r, 100));
        }
        if (!visor.canActivateAR) { ajuda(); return; }
        recado("Abrindo a câmera. Aponte para a mesa e mova o celular devagar.");
        contar(`abrir-ra-${atual.id}`, true);
        await visor.activateAR();
      } catch { ajuda(); }
    });
    visor.addEventListener("ar-status", (ev) => {
      if (ev.detail.status === "failed") ajuda();
      if (ev.detail.status === "not-presenting") recado("");
    });

    // ---------- pedido (fica so na memoria da pagina) ----------
    function mudar(p, n) {
      const q = Math.min(LIMITE, (pedido.get(p) || 0) + n);
      if (q > 0) pedido.set(p, q); else pedido.delete(p);
      desenhar();
    }
    const total = () => [...pedido].reduce((s, [p, q]) => s + p.preco * q, 0);
    function desenhar() {
      const qtd = [...pedido.values()].reduce((a, b) => a + b, 0);
      $("#qtd").textContent = qtd;
      $("#abrir-pedido").setAttribute("aria-label", `Pedido ${qtd} ${qtd === 1 ? "item" : "itens"}`);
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
    $("#por-pedido").addEventListener("click", () => { mudar(atual, 1); recado(`${atual.nome} foi para o pedido.`); });
    $("#lista").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-por]");
      if (b) mudar(prato(b.dataset.por), 1);
    });
    $("#abrir-pedido").addEventListener("click", () => $("#d-pedido").showModal());
    for (const b of document.querySelectorAll("[data-fechar]")) b.addEventListener("click", () => b.closest("dialog").close());
    $("#imprimir").addEventListener("click", () => window.print());

    const mesa = new URLSearchParams(location.search).get("mesa");
    if (/^\d{1,4}$/.test(mesa || "")) $("#f-mesa").value = mesa;

    $("#form").addEventListener("submit", (ev) => {
      ev.preventDefault();
      const nome = $("#f-nome"), m = $("#f-mesa"), ok = $("#f-ok");
      const limpo = nome.value.replace(/[^\p{L}\p{M}' -]/gu, "").trim().slice(0, 40);
      const erros = [
        [nome, "#e-nome", limpo ? "" : "Escreva seu primeiro nome, só com letras."],
        [m, "#e-mesa", /^\d{1,4}$/.test(m.value.trim()) ? "" : "Escreva o número da mesa, só com algarismos."],
        [ok, "#e-ok", ok.checked ? "" : "Marque para podermos receber seu pedido."]
      ];
      for (const [campo, id, txt] of erros) { $(id).textContent = txt; campo.setAttribute("aria-invalid", String(!!txt)); }
      const ruim = erros.find((x) => x[2]);
      if (ruim) { ruim[0].focus(); return; }
      if (!pedido.size) { $("#f-status").textContent = "Escolha pelo menos um prato."; return; }
      const texto = [`Pedido da mesa ${m.value.trim()}`, `Nome: ${limpo}`,
        ...[...pedido].map(([p, q]) => `${q} x ${p.nome}`), `Total: ${reais(total())}`].join("\n");
      contar("pedido-iniciado", true);
      if (!/^\d{12,13}$/.test(C.whatsapp)) {
        $("#f-status").textContent = `Demonstração: nada foi enviado. A mensagem seria:\n\n${texto}`;
      } else {
        window.open(`https://wa.me/${C.whatsapp}?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
        $("#f-status").textContent = "Confira a mensagem no WhatsApp e toque em enviar. O pedido só vale depois disso.";
      }
      $("#f-status").scrollIntoView({ block: "nearest" });
    });
    desenhar();
  }
}
