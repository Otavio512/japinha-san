# Japinha San · Sistema de Pedidos

| Parte | Onde fica | Para quem |
|---|---|---|
| **Site de pedidos** | https://otavio512.github.io/japinha-san/ | Clientes (login com usuário e senha dados pela Japinha San) |
| **Administração (web)** | https://otavio512.github.io/japinha-san/admin/ | Administração, pelo computador |
| **App de administração (APK)** | aba *Releases* deste repositório | Administração, pelo celular |
| **Banco de dados** | Supabase, projeto `japinha-san` | — |

## Como funciona
- `supabase/setup.sql`: tabelas, regras de segurança e funções. Cole no Supabase (SQL Editor) e rode. Pode rodar de novo sem perder dados.
- As regras de horário (pedido para o mesmo dia até 08h00, domingo até sábado 08h00, datas bloqueadas), o catálogo e os preços são conferidos **no servidor**, pelo horário de Brasília.
- Cada pedido guarda o preço do momento em que foi feito.
- `site/`: o site dos clientes (`index.html`) e a administração (`admin/index.html`). São gerados a partir de `src/` com `python3 src/build.py`.
- `site/config.js`: endereço do Supabase e chave *publishable* (pode ser pública).
- A cada envio para `main`, o GitHub publica o site e gera um APK novo em *Releases*.

## Acesso de administrador
Criado no Supabase em *Authentication → Users* (ex.: `admin@japinhasan.app`). No app, basta digitar `admin`.
A primeira conta que entrar vira administradora. Deixe desligado o cadastro público em *Authentication → Sign In / Providers*.

## Ponto dos funcionários

- `supabase/ponto.sql`: banco do ponto. Rodar depois do `setup.sql`. Pode rodar de novo sem perder dados.
- `site/ponto/` (app do funcionário), `site/ponto/tablet/` (QR Code), `site/ponto/painel/` (dono). Gerados por `src/build.py` a partir de `src/ponto_*.js`.
- `apk-ponto/`: base dos três APKs.
- Semana de domingo a sábado. Fecha na saída final do sábado (ou no dia seguinte, se a pessoa não trabalhar no sábado). Resumos fechados não mudam.
- Bibliotecas: jsQR (Apache 2.0) e qrcode-generator (MIT).
