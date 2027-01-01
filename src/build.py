"""Monta site/index.html (portal do cliente) e site/admin/index.html (administração)."""
import os, re
R = os.path.dirname(os.path.abspath(__file__))
J = lambda *p: os.path.join(R, *p)
ler = lambda p: open(p, encoding='utf-8').read()

head = re.sub(r'<title>.*?</title>', '<title>__TITLE__</title>', ler(J('base.html')), count=1)  # cabeçalho + estilos comuns

MARCA = """
/* ---- marca Japinha San: vermelho e preto ---- */
:root{--bg:#f2f2f2;--surface:#ffffff;--surface-2:#f6f6f6;--ink:#141414;--muted:#5f5f5f;--line:#dadada;
  --accent:#c8102e;--accent-ink:#ffffff;--signal:#c8102e;--signal-ink:#ffffff;--kiosk:#141414;--kiosk-ink:#f5f5f5;}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--bg:#0d0d0d;--surface:#171717;--surface-2:#1f1f1f;--ink:#f2f2f2;--muted:#a6a6a6;--line:#303030;
  --accent:#ff4a5a;--accent-ink:#141414;--signal:#ff4a5a;--signal-ink:#141414;--kiosk:#000000;--kiosk-ink:#f5f5f5;color-scheme:dark}}
:root[data-theme="dark"]{--bg:#0d0d0d;--surface:#171717;--surface-2:#1f1f1f;--ink:#f2f2f2;--muted:#a6a6a6;--line:#303030;
  --accent:#ff4a5a;--accent-ink:#141414;--signal:#ff4a5a;--signal-ink:#141414;--kiosk:#000000;--kiosk-ink:#f5f5f5;color-scheme:dark}
.topbar{background:var(--kiosk);color:var(--kiosk-ink);border-bottom:3px solid var(--accent)}
.topbar .who-admin{color:var(--kiosk-ink);opacity:.9}
.topbar .btn{background:transparent;color:var(--kiosk-ink);border-color:rgba(255,255,255,.35)}
.brand strong{font-family:var(--f-display);font-size:24px;letter-spacing:.04em}
.brand strong em,.brand-big b em{font-style:normal;color:#ff3b4b}
.brand small{color:rgba(255,255,255,.7)}
.brand-big{display:flex;gap:12px;align-items:center}
.brand-big svg{width:56px;height:56px}
.brand-big b{display:block;font-family:var(--f-display);font-size:32px;letter-spacing:.04em;line-height:1}
.brand-big b em{color:var(--accent)}
.brand-big span{color:var(--muted);font-size:14px}
.badge-n{display:inline-grid;place-items:center;min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:var(--accent);color:var(--accent-ink);font-size:12px;font-weight:700;margin-left:4px}
.loading .actions{justify-content:center}
"""

FAV = "data:image/svg+xml," + "%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='9' fill='%23141414'/%3E%3Ccircle cx='20' cy='20' r='12.5' fill='%23D7192A'/%3E%3C/svg%3E"

def pagina(titulo, sub, js, extra_head='', libs=(), css=''):
    corpo = f"""{MARCA}{css}
</style>
<link rel="icon" href="{FAV}">
<meta name="theme-color" content="#141414">
{extra_head}
</head>
<body>
<header class="topbar">
  <div class="brand"><span id="logoBox"></span><div><strong id="brandName">JAPINHA <em>SAN</em></strong><small>{sub}</small></div></div>
  <div class="top-right"><span class="who-admin" id="whoBox" hidden><span id="whoName"></span><button class="btn small" type="button" data-act="sair">Sair</button></span></div>
</header>
<nav class="subnav" id="subnav" hidden></nav>
<main id="app"><div class="loading"><p>Carregando…</p></div></main>
<div class="dlg" id="dlg" hidden></div>
<div class="toast" id="toast" role="status" hidden></div>
<script src="config.js"></script>
<script src="supabase.js"></script>
{"".join(f'<script src="{x}"></script>' for x in libs)}
<script>
(function(){{
'use strict';
{ler(J('common.js'))}
document.getElementById('logoBox').innerHTML=LOGO;
{js}
}})();
</script>
</body>
</html>
"""
    return head.replace('__TITLE__', titulo) + corpo

site = os.path.join(R, '..', 'site')
os.makedirs(os.path.join(site, 'admin'), exist_ok=True)
open(os.path.join(site, 'index.html'), 'w', encoding='utf-8').write(
    pagina('Japinha San · Pedidos', 'Pedidos on-line', ler(J('portal.js')),
           '<link rel="manifest" href="manifest.webmanifest">'))
open(os.path.join(site, 'admin', 'index.html'), 'w', encoding='utf-8').write(
    pagina('Japinha San · Administração', 'Administração', ler(J('admin.js'))))

# ---------- ponto dos funcionários ----------
CSS_PONTO = """
.pcard{background:var(--kiosk);color:var(--kiosk-ink);border-radius:16px;padding:20px;display:flex;flex-direction:column;gap:14px;border-bottom:6px solid #5f5f5f}
.pcard.trabalhando{border-bottom-color:#2fa866}.pcard.almoco{border-bottom-color:#e0a21a}.pcard.aguardando{border-bottom-color:#d7192a}
.pcard h1{font-size:36px}.pcard p{margin:0}.muted-k{font-size:14px;color:#bdbdbd}
.pcard .btn-big{background:#d7192a;color:#fff}.pcard .daymarks li{background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.2)}
.link-k{background:none;border:0;color:#fff;text-decoration:underline;text-underline-offset:3px;padding:10px;cursor:pointer;font-weight:600}
.cron{font-family:var(--f-display);font-weight:700;font-size:72px;line-height:.95;font-variant-numeric:tabular-nums}
.big-n{font-family:var(--f-display);font-size:28px;line-height:1.1}.big-n small{font-family:var(--f-body);font-size:14px;font-weight:400;color:var(--muted)}
.hor,.dias,.lista{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.hor li{display:grid;grid-template-columns:44px 1fr auto;gap:10px;padding:10px 8px;border-bottom:1px solid var(--line)}
.hor li:last-child,.dias li:last-child,.lista li:last-child{border-bottom:0}.hor li.off{color:var(--muted)}
.hor li.hj{background:color-mix(in srgb,var(--accent) 9%,var(--surface));border-radius:8px}
main>.dias{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:0 14px}
.dias li{padding:12px 0;border-bottom:1px solid var(--line);display:flex;flex-direction:column;gap:6px}.dias li.off{color:var(--muted)}
.dias li>div:not(.actions){display:flex;justify-content:space-between;gap:12px;align-items:baseline}
.lista li{border-bottom:1px solid var(--line)}.lista button:not(.btn){all:unset;box-sizing:border-box;width:100%;display:flex;justify-content:space-between;gap:12px;padding:12px 0;cursor:pointer}
.lista button:not(.btn):focus-visible{outline:3px solid var(--signal)}
.lista span{display:flex;flex-direction:column}.lista .r{text-align:right;white-space:nowrap}.lista small{color:var(--muted)}
.lista .linha{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:12px 0}.linha>div{display:flex;flex-direction:column}
.saldo{border-radius:12px;padding:16px;background:var(--off-bg);display:flex;flex-direction:column;gap:2px}.saldo b{font-family:var(--f-display);font-size:48px;line-height:1}
.saldo.pos{background:var(--ok-bg);color:var(--ok)}.saldo.neg{background:var(--bad-bg);color:var(--bad)}.saldo small{font-size:14px;color:var(--ink)}
.resumo-img{width:100%;max-width:620px;height:auto;display:block;border:1px solid var(--line);border-radius:8px;margin:0 auto}
#justF{display:flex;flex-direction:column;gap:12px}
.steps li .btn{justify-content:center}
.anexo{justify-content:center;padding:13px}.anexo:focus-within{outline:3px solid var(--signal)}
.cam{position:fixed;inset:0;z-index:70;background:#000;color:#fff;display:flex;flex-direction:column;justify-content:space-between;padding:calc(20px + env(safe-area-inset-top)) 18px calc(20px + env(safe-area-inset-bottom))}
.cam video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.cam-top,.cam .btn-big{position:relative;z-index:2}
.cam-top{background:rgba(0,0,0,.72);border-radius:12px;padding:12px 16px}.cam-top b{font-family:var(--f-display);font-size:26px}.cam-top p{margin:2px 0 0}.cam-top .ruim{color:#ffb3ab}
.mira{position:absolute;left:50%;top:50%;width:min(68vw,300px);aspect-ratio:1;transform:translate(-50%,-50%);border:4px solid #fff;border-radius:20px;box-shadow:0 0 0 2000px rgba(0,0,0,.35)}
.hgrid{display:flex;flex-direction:column;gap:10px}.hgrid fieldset{border:1px solid var(--line);border-radius:10px;padding:8px 12px 12px;margin:0;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;min-width:0}
.hgrid legend{font-weight:600;padding:0 4px}.hgrid label{font-size:12px;color:var(--muted);display:flex;flex-direction:column;gap:3px;min-width:0}
.hgrid input{background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:8px 6px;color:var(--ink);font-size:15px;width:100%;min-width:0}
.codigo{font-family:var(--f-display);font-weight:700;font-size:56px;text-align:center;letter-spacing:.06em;margin:0}
.cal-top{display:flex;justify-content:space-between;align-items:center;gap:10px}.cal-top .btn{font-size:24px;line-height:1;min-width:48px;justify-content:center}.cal-top .btn:disabled{opacity:.35}
.cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}.ch{text-align:center;font-size:12px;color:var(--muted)}
.cd{min-height:58px;min-width:0;border:1px solid var(--line);border-radius:10px;background:var(--surface);color:var(--ink);padding:5px 2px;display:flex;flex-direction:column;align-items:center;gap:1px;cursor:pointer;font:inherit;overflow:hidden}
.cd b{font-size:17px}.cd small{font-size:10.5px;line-height:1.15;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cd.fx,.leg .fx{background:var(--off-bg);color:var(--muted)}.cd.pt,.leg .pt{background:var(--warn-bg)}.cd.fg,.leg .fg{background:#c8102e;color:#fff;border-color:transparent}
.cd.hj b{text-decoration:underline;text-decoration-thickness:3px;text-underline-offset:4px}.cd.tr{opacity:.45}.cd[aria-pressed=true]{outline:3px solid var(--ink);outline-offset:-1px}
.leg{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px;color:var(--muted)}.leg i{display:inline-block;width:14px;height:14px;border-radius:4px;margin-right:6px;vertical-align:-2px;border:1px solid var(--line)}
.rol{overflow-x:auto;max-width:100%}.rol button{white-space:nowrap}
@media (max-width:700px){.hgrid fieldset{grid-template-columns:1fr 1fr}.tiles .tile b{font-size:30px}}
body.tab{background:var(--kiosk)}body.tab .topbar,body.tab .subnav{display:none}body.tab main{max-width:none;padding:0}
.tb{flex:1;display:grid;grid-template-columns:1fr 1.15fr;min-height:100vh;min-height:100dvh}
.tb-clock{background:#141414;color:#f5f5f5;padding:4vh 4vw;display:flex;flex-direction:column;justify-content:space-between;gap:24px}.tb-clock .brand-big b em{color:#ff3b4b}.tb-clock .brand-big span{color:#bdbdbd}
.tb-qr{background:#fff;color:#141414;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2vh;padding:3vh 3vw;text-align:center}.tb-qr .ok-t{color:#1f7a45}.tb-qr .muted{color:#5f5f5f;margin:0}
#qr{width:min(74vh,42vw);aspect-ratio:1;border:6px solid #c8102e;border-radius:20px;overflow:hidden;background:#fff}#qr svg{display:block;width:100%;height:100%}
.ult{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;font-size:17px}.ult b{font-family:var(--f-mono);font-weight:500;color:#ff8a93}
@media (orientation:portrait){.tb{grid-template-columns:1fr;grid-template-rows:auto 1fr}.tb-clock{padding:3vh 5vw;gap:14px}#qr{width:min(84vw,56vh)}}
"""
comum = ler(J('ponto_comum.js'))
for pasta, titulo, sub, arq, libs in (
    ('', 'Japinha San · Ponto', 'Ponto', 'ponto_func.js', ['jsqr.js']),
    ('tablet', 'Japinha San · Tablet do ponto', 'Tablet do ponto', 'ponto_tablet.js', ['qrcode.js']),
    ('painel', 'Japinha San · Painel do ponto', 'Painel do ponto', 'ponto_painel.js', [])):
    os.makedirs(os.path.join(site, 'ponto', pasta), exist_ok=True)
    man = '<link rel="manifest" href="manifest.webmanifest">' if not pasta else ''
    open(os.path.join(site, 'ponto', pasta, 'index.html'), 'w', encoding='utf-8').write(
        pagina(titulo, sub, comum + ler(J(arq)), man, libs, CSS_PONTO))
# página que abre o aplicativo instalado (link da mensagem de acesso)
os.makedirs(os.path.join(site, 'ponto', 'abrir'), exist_ok=True)
open(os.path.join(site, 'ponto', 'abrir', 'index.html'), 'w', encoding='utf-8').write(ler(J('ponto_abrir.html')))
print('ok')
