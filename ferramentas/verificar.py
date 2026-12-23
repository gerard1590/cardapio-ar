# Confere o site. Uso: python verificar.py [--publicar]
import json, re, struct, subprocess, sys, zipfile
from html.parser import HTMLParser
from pathlib import Path

S = Path(__file__).resolve().parent.parent
erros, avisos = [], []
ler = lambda n: (S / n).read_text(encoding="utf-8")
checar = lambda ok, msg: None if ok else erros.append(msg)


# 1. medidas do site iguais as do modelo 3D (nos sem rotacao/escala, como o script exporta)
def medir(arq):
    b = arq.read_bytes()
    checar(b[:4] == b"glTF", f"{arq.name}: nao e GLB")
    j = json.loads(b[20:20 + struct.unpack("<I", b[12:16])[0]])
    pts = []
    for n in j["nodes"]:
        checar(not {"rotation", "scale", "matrix"} & n.keys(), f"{arq.name}: no com rotacao/escala, medida pode falhar")
        t = n.get("translation", [0, 0, 0])
        for p in j["meshes"][n["mesh"]]["primitives"] if "mesh" in n else []:
            a = j["accessors"][p["attributes"]["POSITION"]]
            pts += [[a[k][i] + t[i] for i in range(3)] for k in ("min", "max")]
    checar(abs(min(p[1] for p in pts)) < .001, f"{arq.name}: base fora da mesa")
    return [(max(p[i] for p in pts) - min(p[i] for p in pts)) * 100 for i in range(3)]


med = json.loads(ler("medidas.js").split("window.MEDIDAS =")[1].strip().rstrip(";"))
ids = re.findall(r'id: "(\w+)"', ler("config.js"))
checar(len(ids) > 0, "nenhum prato em config.js")
for i in ids:
    for f, limite in ((".glb", 1500), (".usdz", 1500), (".webp", 60), ("-mini.webp", 15), ("-capa.webp", 90)):
        q = S / f"modelos/{i}{f}"
        checar(q.exists(), f"falta {q.name}")
        checar(not q.exists() or q.stat().st_size < limite * 1024, f"{q.name}: passou de {limite} KB")
    x, y, z = medir(S / f"modelos/{i}.glb")
    m = med[i]
    for nome, v, w in (("largura", x, m["largura"]), ("altura", y, m["altura"]), ("profundidade", z, m["profundidade"])):
        checar(abs(v - w) < .15, f"{i}: {nome} no modelo {v:.1f} cm, no site {w} cm")
    # regras do USDZ: sem compressao, dados alinhados em 64 bytes, so formatos aceitos
    u = S / f"modelos/{i}.usdz"
    bruto = u.read_bytes()
    for k, f in enumerate(zipfile.ZipFile(u).infolist()):
        n, e = struct.unpack("<HH", bruto[f.header_offset + 26:f.header_offset + 30])
        checar(f.compress_type == 0, f"{u.name}: {f.filename} comprimido")
        checar((f.header_offset + 30 + n + e) % 64 == 0, f"{u.name}: {f.filename} desalinhado")
        checar(f.filename.rsplit(".", 1)[-1] in ("usdc", "usda", "png", "jpg", "jpeg"), f"{u.name}: formato {f.filename}")
        checar(k or f.filename.endswith(("usdc", "usda")), f"{u.name}: o primeiro arquivo deve ser USD")


# 2. HTML: links, ids, textos alternativos, rotulos, nada externo
class P(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags = []

    def handle_starttag(self, t, a):
        self.tags.append((t, dict(a)))


pag = {}
for n in ("index.html", "legal.html"):
    p = P()
    p.feed(ler(n))
    pag[n] = p.tags
idset = {n: [a["id"] for _, a in t if "id" in a] for n, t in pag.items()}
for n, tags in pag.items():
    checar(len(idset[n]) == len(set(idset[n])), f"{n}: id repetido")
    rot = {a.get("for") for t, a in tags if t == "label"}
    for t, a in tags:
        for k in ("src", "href"):
            v = a.get(k)
            if not v or a.get('rel') == 'canonical':
                continue
            checar(not re.match(r"(https?:)?//", v), f"{n}: recurso externo {v}")
            arq, _, anc = v.partition("#")
            arq = arq or n
            checar((S / arq).exists(), f"{n}: link quebrado {v}")
            checar(not anc or anc in idset.get(arq, []), f"{n}: ancora quebrada {v}")
        checar(t != "img" or "alt" in a, f"{n}: imagem sem alt")
        checar(t != "input" or a.get("id") in rot, f"{n}: campo sem rotulo {a.get('id')}")
        checar(a.get("type") != "checkbox" or "checked" not in a, f"{n}: consentimento ja vem marcado")
        for k in ("aria-labelledby", "aria-describedby"):
            checar(k not in a or a[k] in idset[n], f"{n}: {k} quebrado {a.get(k)}")
app = ler("app.js")
for i in set(re.findall(r'\$\("#([\w-]+)"\)', app)):
    checar(i in idset["index.html"] or i in ("mudar-escolha", "escolha-status"), f"app.js usa #{i}, que nao existe")
checar("document.cookie" not in app, "app.js usa cookie, mas a politica diz que nao")
checar(ler("config.js").count('alt: "') == len(ids), "prato sem texto alternativo")
r = subprocess.run(["node", str(S / "ferramentas/montar.js"), "--conferir"], capture_output=True, text=True)
checar(r.returncode == 0, (r.stdout + r.stderr).strip()[:200])
checar((S / "imagens/compartilhar.jpg").stat().st_size < 300 * 1024, "imagem do WhatsApp passou de 300 KB")
for w in ("innerHTML", "outerHTML", "insertAdjacentHTML", "eval(", "document.write"):
    checar(w not in app, f"app.js usa {w}, que abre porta para codigo malicioso")


# 3. contraste (WCAG AA: 4,5)
def lum(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]


css = ler("estilo.css")
cor = dict(re.findall(r"--(\w+):(#\w{6}|#\w{3})", css))
cor = {k: v if len(v) == 7 else "#" + "".join(c * 2 for c in v[1:]) for k, v in cor.items()}
cor.update(erro="#a5150d", falta="#fff1a8", hover="#4a2412")
for a, b, minimo in [("tinta", "mostarda", 4.5), ("tinta", "creme", 4.5), ("tinta", "branco", 4.5), ("branco", "tomate", 4.5),
                     ("creme", "tinta", 4.5), ("tinta", "falta", 4.5), ("erro", "creme", 4.5), ("branco", "hover", 4.5),
                     ("tomate", "mostarda", 3)]:  # a ultima so aparece no logotipo, que e texto grande
    x, y = sorted((lum(cor[a]), lum(cor[b])), reverse=True)
    r = (x + .05) / (y + .05)
    checar(r >= minimo, f"contraste {a}/{b} = {r:.1f}, minimo {minimo}")

# 4. dados que so o dono tem
vazios = re.findall(r'^\s+(?!estatisticas)(\w+): "",', ler("config.js"), re.M)
pend = [f"config.js: falta {v}" for v in vazios]
if "demonstracao: true" in ler("config.js"):
    pend.append("config.js: ainda em modo demonstracao")
if '"noindex"' in ler("index.html"):
    pend.append("index.html: escondido do Google enquanto for demonstracao")
(erros if "--publicar" in sys.argv else avisos).extend(pend)

for a in avisos:
    print("AVISO ", a)
for e in erros:
    print("ERRO  ", e)
print(f"{len(ids)} pratos, {len(erros)} erros, {len(avisos)} avisos")
sys.exit(bool(erros))
