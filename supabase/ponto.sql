-- =====================================================================
--  JAPINHA SAN · Ponto dos funcionários · estrutura do banco (Supabase)
--  Rode DEPOIS do setup.sql. Cole tudo no Supabase: SQL Editor → Run.
--  Pode rodar de novo sem perder dados (só recria regras e funções).
--  Semana = domingo a sábado. Tempos em minutos. Dinheiro em centavos.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

create or replace function public.agora_br() returns timestamp
language sql stable as $$ select (now() at time zone 'America/Sao_Paulo') $$;

-- ---------- tabelas ----------
create table if not exists public.ponto_config (
  id int primary key default 1 check (id = 1),
  empresa text not null default 'Japinha San',
  adicional int not null default 50 check (adicional between 0 and 300),       -- % da hora extra
  limite_atraso int not null default 30 check (limite_atraso between 1 and 240),
  tolerancia int not null default 0 check (tolerancia between 0 and 60)        -- saldo do dia até X min vira zero
);
insert into public.ponto_config (id) values (1) on conflict (id) do nothing;

create table if not exists public.ponto_admins (
  user_id uuid primary key,
  criado_em timestamptz not null default now()
);

create table if not exists public.ponto_funcionarios (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 120),
  cpf text not null unique check (cpf ~ '^[0-9]{11}$'),
  cargo text not null default '',
  telefone text not null default '',
  salario int not null check (salario >= 0),                                   -- mensal, em centavos
  divisor int check (divisor is null or divisor between 1 and 400),            -- horas por mês; vazio = carga semanal x 5
  horario jsonb not null,                                                      -- 7 itens, domingo a sábado: null ou {e,as,av,s}
  senha_hash text not null,
  conta_desde date not null,
  desligado_em date,
  criado_em timestamptz not null default now()
);

create table if not exists public.ponto_dias (
  funcionario_id uuid not null references public.ponto_funcionarios(id),
  data date not null,
  previsto jsonb,
  folga text,                                                                  -- motivo da folga, feriado ou férias
  prev_min int not null default 0,
  entrada time, alm_saida time, alm_volta time, saida time,
  trab_min int not null default 0,
  atraso_ent int not null default 0,
  atraso_alm int not null default 0,
  abono_min int not null default 0,
  saldo_min int not null default 0,
  situacao text not null default 'aguardando',
  direto_ok boolean not null default false,                                    -- o dono confirmou que não houve almoço
  corrigido boolean not null default false,
  semana_id uuid,
  primary key (funcionario_id, data)
);
create index if not exists ponto_dias_aberto_idx on public.ponto_dias (funcionario_id, data) where semana_id is null;

-- registros originais: nunca mudam
create table if not exists public.ponto_batidas (
  id bigint generated always as identity primary key,
  funcionario_id uuid not null references public.ponto_funcionarios(id),
  data date not null,
  tipo text not null check (tipo in ('entrada','alm_saida','alm_volta','saida')),
  hora time not null,
  tablet_id uuid,
  criado_em timestamptz not null default now()
);
create index if not exists ponto_batidas_idx on public.ponto_batidas (funcionario_id, data);

create table if not exists public.ponto_justificativas (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references public.ponto_funcionarios(id),
  data date not null,
  tipo text not null check (tipo in ('entrada','almoco','falta')),
  texto text not null default '',
  anexo_nome text, anexo_mime text, anexo text,                                -- arquivo em base64
  situacao text not null default 'pendente' check (situacao in ('pendente','abonada','ciente')),
  criado_em timestamp not null default public.agora_br(),
  decidido_em timestamp
);
create index if not exists ponto_just_idx on public.ponto_justificativas (funcionario_id, data);

create table if not exists public.ponto_semanas (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references public.ponto_funcionarios(id),
  inicio date not null, fim date not null,
  saldo_min int not null, abatido_min int not null, extra_min int not null, valor int not null,
  resumo jsonb not null,
  fechado_em timestamp not null default public.agora_br(),
  enviado_em timestamp,
  unique (funcionario_id, inicio)
);
create table if not exists public.ponto_meses (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references public.ponto_funcionarios(id),
  mes date not null,
  resumo jsonb not null,
  fechado_em timestamp not null default public.agora_br(),
  enviado_em timestamp,
  unique (funcionario_id, mes)
);
-- banco de horas: extrato; negativo = a pessoa deve
create table if not exists public.ponto_banco (
  id bigint generated always as identity primary key,
  funcionario_id uuid not null references public.ponto_funcionarios(id),
  data date not null,
  minutos int not null,
  motivo text not null,
  semana_id uuid,
  criado_em timestamp not null default public.agora_br()
);
create index if not exists ponto_banco_idx on public.ponto_banco (funcionario_id);

create table if not exists public.ponto_ajustes (
  id bigint generated always as identity primary key,
  funcionario_id uuid not null references public.ponto_funcionarios(id),
  data date not null,
  antes jsonb not null, depois jsonb not null, motivo text not null,
  criado_em timestamp not null default public.agora_br()
);
create table if not exists public.ponto_folgas (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid references public.ponto_funcionarios(id),                -- vazio = todos
  de date not null, ate date not null, motivo text not null,
  check (ate >= de)
);
create table if not exists public.ponto_tablets (
  id uuid primary key default gen_random_uuid(),
  nome text not null default 'Tablet',
  codigo text, codigo_expira timestamptz,
  token uuid unique, segredo text not null,
  visto_em timestamptz, criado_em timestamptz not null default now()
);
create table if not exists public.ponto_sessoes (
  token uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references public.ponto_funcionarios(id),
  expira timestamptz not null default now() + interval '30 days'
);
create table if not exists public.ponto_tentativas (
  chave text not null,
  quando timestamptz not null default now()
);

-- ---------- histórico protegido: não apaga e não altera ----------
create or replace function public._ponto_protege() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and tg_table_name in ('ponto_semanas','ponto_meses')
     and (to_jsonb(new) - 'enviado_em') = (to_jsonb(old) - 'enviado_em') then
    return new;                                                                -- só pode marcar como enviado
  end if;
  raise exception 'HISTORICO_PROTEGIDO';
end $$;
do $$
declare t text;
begin
  foreach t in array array['ponto_batidas','ponto_semanas','ponto_meses','ponto_banco','ponto_ajustes'] loop
    execute format('drop trigger if exists protege on public.%I', t);
    execute format('create trigger protege before update or delete on public.%I for each row execute function public._ponto_protege()', t);
  end loop;
end $$;

-- ---------- contas ----------
create or replace function public._ponto_min(t time) returns int
language sql immutable as $$ select (extract(hour from t) * 60 + extract(minute from t))::int $$;

create or replace function public._ponto_hm(t time) returns text
language sql immutable as $$ select to_char(t, 'HH24:MI') $$;

create or replace function public._ponto_semana(d date) returns date
language sql immutable as $$ select d - extract(dow from d)::int $$;

-- minutos previstos de um dia do horário
create or replace function public._ponto_prev(h jsonb) returns int
language sql immutable as $$
  select case when h is null or jsonb_typeof(h) <> 'object' then 0 else
    public._ponto_min((h->>'s')::time) - public._ponto_min((h->>'e')::time)
    - case when h->>'as' is null then 0 else public._ponto_min((h->>'av')::time) - public._ponto_min((h->>'as')::time) end end;
$$;

create or replace function public._ponto_carga(h jsonb) returns int
language sql immutable as $$ select coalesce(sum(public._ponto_prev(x)), 0)::int from jsonb_array_elements(h) x $$;

create or replace function public._ponto_divisor(f public.ponto_funcionarios) returns int
language sql immutable as $$
  select coalesce(f.divisor, nullif(round(public._ponto_carga(f.horario) * 5 / 60.0)::int, 0), 220);
$$;

-- valor em centavos de X minutos de hora extra
create or replace function public._ponto_valor(f public.ponto_funcionarios, p_min int) returns int
language sql stable security definer set search_path = public as $$
  select case when p_min <= 0 then 0 else
    round(p_min / 60.0 * f.salario / public._ponto_divisor(f) * (100 + c.adicional) / 100.0)::int end
  from public.ponto_config c where c.id = 1;
$$;

create or replace function public._ponto_saldo_banco(p_func uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(minutos), 0)::int from public.ponto_banco where funcionario_id = p_func;
$$;

-- recalcula um dia que ainda não entrou em semana fechada
create or replace function public._ponto_recalc(p_func uuid, p_data date) returns void
language plpgsql security definer set search_path = public as $$
declare d public.ponto_dias; hoje date := public.agora_br()::date; c public.ponto_config;
  trab int := 0; ae int := 0; aa int := 0; ab int := 0; sal int := 0; st text; fechado boolean;
begin
  select * into d from public.ponto_dias where funcionario_id = p_func and data = p_data for update;
  if not found or d.semana_id is not null then return; end if;
  select * into c from public.ponto_config where id = 1;
  fechado := d.entrada is not null and d.saida is not null;
  if d.entrada is null then
    st := case when d.prev_min = 0 then 'folga' when p_data < hoje then 'falta' else 'aguardando' end;
  elsif not fechado then
    st := case when p_data < hoje then 'incompleto' when d.alm_saida is not null and d.alm_volta is null then 'almoco' else 'trabalhando' end;
    if d.alm_saida is not null then trab := public._ponto_min(d.alm_saida) - public._ponto_min(d.entrada); end if;
  else
    trab := public._ponto_min(d.saida) - public._ponto_min(d.entrada)
      - case when d.alm_saida is not null and d.alm_volta is not null then public._ponto_min(d.alm_volta) - public._ponto_min(d.alm_saida) else 0 end;
    st := 'fechado';
    -- tinha almoço previsto, passou da hora da volta e não registrou almoço: o dono confere
    if d.alm_saida is null and d.previsto->>'av' is not null and d.saida > (d.previsto->>'av')::time and not d.direto_ok then st := 'conferir'; end if;
  end if;
  if d.entrada is not null and d.previsto is not null then
    ae := greatest(0, public._ponto_min(d.entrada) - public._ponto_min((d.previsto->>'e')::time));
    if d.alm_volta is not null and d.previsto->>'as' is not null then
      aa := greatest(0, (public._ponto_min(d.alm_volta) - public._ponto_min(d.alm_saida))
        - (public._ponto_min((d.previsto->>'av')::time) - public._ponto_min((d.previsto->>'as')::time)));
    end if;
  end if;
  if fechado or st = 'falta' then
    sal := trab - d.prev_min;
    if fechado and abs(sal) <= c.tolerancia then sal := 0; end if;
  end if;
  select coalesce(sum(case tipo when 'entrada' then ae when 'almoco' then aa when 'falta' then case when st = 'falta' then d.prev_min else 0 end end), 0) into ab
    from (select distinct tipo from public.ponto_justificativas where funcionario_id = p_func and data = p_data and situacao = 'abonada') j;
  if fechado or st = 'falta' then sal := sal + ab; end if;
  update public.ponto_dias set trab_min = trab, atraso_ent = ae, atraso_alm = aa, abono_min = ab, saldo_min = sal, situacao = st
   where funcionario_id = p_func and data = p_data;
end $$;

-- define o previsto do dia (horário da pessoa ou folga)
create or replace function public._ponto_previsto(p_func uuid, p_data date) returns void
language plpgsql security definer set search_path = public as $$
declare f public.ponto_funcionarios; h jsonb; fg text;
begin
  select * into f from public.ponto_funcionarios where id = p_func;
  h := f.horario -> extract(dow from p_data)::int;
  if jsonb_typeof(h) <> 'object' then h := null; end if;
  select motivo into fg from public.ponto_folgas where (funcionario_id is null or funcionario_id = p_func) and p_data between de and ate
    order by funcionario_id nulls last limit 1;
  if fg is not null then h := null; end if;
  insert into public.ponto_dias (funcionario_id, data, previsto, folga, prev_min) values (p_func, p_data, h, fg, public._ponto_prev(h))
  on conflict (funcionario_id, data) do update set previsto = excluded.previsto, folga = excluded.folga, prev_min = excluded.prev_min
    where ponto_dias.semana_id is null;
  perform public._ponto_recalc(p_func, p_data);
end $$;

create or replace function public._ponto_dia_json(d public.ponto_dias) returns jsonb
language sql immutable as $$
  select jsonb_build_object('data', d.data, 'previsto', d.previsto, 'folga', d.folga, 'prev', d.prev_min,
    'entrada', public._ponto_hm(d.entrada), 'alm_saida', public._ponto_hm(d.alm_saida), 'alm_volta', public._ponto_hm(d.alm_volta), 'saida', public._ponto_hm(d.saida),
    'trab', d.trab_min, 'atraso_ent', d.atraso_ent, 'atraso_alm', d.atraso_alm, 'abono', d.abono_min, 'saldo', d.saldo_min,
    'situacao', d.situacao, 'corrigido', d.corrigido, 'fechada', d.semana_id is not null);
$$;

-- fecha as semanas (e meses) que já podem ser fechados, em ordem
create or replace function public._ponto_fechar(p_func uuid) returns void
language plpgsql security definer set search_path = public as $$
declare f public.ponto_funcionarios; c public.ponto_config; hoje date := public.agora_br()::date; ini date; fi date; sit text;
  tp int; tt int; ts int; banco int; abat int; ext int; val int; sid uuid; ds jsonb; m record; emp jsonb;
begin
  select * into f from public.ponto_funcionarios where id = p_func;
  select * into c from public.ponto_config where id = 1;
  emp := jsonb_build_object('empresa', c.empresa, 'limite', c.limite_atraso, 'nome', f.nome, 'cargo', f.cargo, 'cpf', '***.' || substr(f.cpf, 4, 3) || '.' || substr(f.cpf, 7, 3) || '-**');
  loop
    select public._ponto_semana(min(data)) into ini from public.ponto_dias where funcionario_id = p_func and semana_id is null;
    exit when ini is null;
    fi := ini + 6;
    exit when fi > hoje;
    if fi = hoje then                                                          -- sábado: só fecha com a saída final registrada
      select situacao into sit from public.ponto_dias where funcionario_id = p_func and data = hoje;
      exit when sit is distinct from 'fechado';
    end if;
    exit when exists (select 1 from public.ponto_dias where funcionario_id = p_func and data between ini and fi and semana_id is null
                      and situacao in ('incompleto','conferir','trabalhando','almoco','aguardando'));
    select sum(prev_min), sum(trab_min), sum(saldo_min), jsonb_agg(public._ponto_dia_json(d) - 'fechada' order by data) into tp, tt, ts, ds
      from public.ponto_dias d where funcionario_id = p_func and data between ini and fi;
    banco := public._ponto_saldo_banco(p_func);
    abat := case when ts > 0 then least(ts, greatest(-banco, 0)) else 0 end;   -- primeiro quita o que deve
    ext := case when ts > 0 then ts - abat else 0 end;
    val := public._ponto_valor(f, ext);
    sid := gen_random_uuid();
    insert into public.ponto_semanas (id, funcionario_id, inicio, fim, saldo_min, abatido_min, extra_min, valor, resumo)
    values (sid, p_func, ini, fi, ts, abat, ext, val, emp || jsonb_build_object(
      'inicio', ini, 'fim', fi, 'dias', ds, 'prev', tp, 'trab', tt, 'saldo', ts, 'banco_antes', banco, 'abatido', abat, 'extra', ext, 'valor', val,
      'adicional', c.adicional, 'salario', f.salario, 'divisor', public._ponto_divisor(f),
      'banco_depois', banco + case when ts < 0 then ts else abat end, 'fechado_em', to_char(public.agora_br(), 'YYYY-MM-DD HH24:MI')));
    if ts < 0 then
      insert into public.ponto_banco (funcionario_id, data, minutos, motivo, semana_id) values (p_func, fi, ts, 'Saldo negativo da semana ' || to_char(ini, 'DD/MM') || ' a ' || to_char(fi, 'DD/MM'), sid);
    elsif abat > 0 then
      insert into public.ponto_banco (funcionario_id, data, minutos, motivo, semana_id) values (p_func, fi, abat, 'Abatido com o saldo da semana ' || to_char(ini, 'DD/MM') || ' a ' || to_char(fi, 'DD/MM'), sid);
    end if;
    update public.ponto_dias set semana_id = sid where funcionario_id = p_func and data between ini and fi;
  end loop;
  -- mês = semanas que fecharam (sábado) dentro do mês
  for m in
    select x.mes, (x.ult - ((extract(dow from x.ult)::int + 1) % 7)) as ult_sab from (
      select distinct date_trunc('month', fim)::date as mes, (date_trunc('month', fim) + interval '1 month - 1 day')::date as ult
      from public.ponto_semanas where funcionario_id = p_func) x
    where not exists (select 1 from public.ponto_meses pm where pm.funcionario_id = p_func and pm.mes = x.mes) order by 1
  loop
    continue when m.ult_sab > hoje or exists (select 1 from public.ponto_dias where funcionario_id = p_func and semana_id is null and data <= m.ult_sab);
    insert into public.ponto_meses (funcionario_id, mes, resumo)
    select p_func, m.mes, emp || jsonb_build_object('mes', m.mes, 'fechado_em', to_char(public.agora_br(), 'YYYY-MM-DD HH24:MI'),
      'semanas', jsonb_agg(jsonb_build_object('inicio', inicio, 'fim', fim, 'prev', resumo->'prev', 'trab', resumo->'trab', 'saldo', saldo_min, 'abatido', abatido_min, 'extra', extra_min, 'valor', valor) order by inicio),
      'prev', sum((resumo->>'prev')::int), 'trab', sum((resumo->>'trab')::int), 'saldo', sum(saldo_min), 'abatido', sum(abatido_min), 'extra', sum(extra_min), 'valor', sum(valor),
      'faltas', (select count(*) from public.ponto_dias where funcionario_id = p_func and situacao = 'falta' and data between min(s.inicio) and max(s.fim)),
      'atrasos', (select count(*) from public.ponto_dias where funcionario_id = p_func and (atraso_ent >= c.limite_atraso or atraso_alm >= c.limite_atraso) and data between min(s.inicio) and max(s.fim)),
      'banco_depois', (array_agg((resumo->>'banco_depois')::int order by inicio desc))[1])
    from public.ponto_semanas s where funcionario_id = p_func and date_trunc('month', fim)::date = m.mes;
  end loop;
end $$;

-- deixa tudo em dia: cria os dias que passaram, marca faltas e fecha semanas
create or replace function public._ponto_atualiza(p_func uuid) returns void
language plpgsql security definer set search_path = public as $$
declare f public.ponto_funcionarios; hoje date := public.agora_br()::date; dia date; fim_ date; ult date;
begin
  select * into f from public.ponto_funcionarios where id = p_func for update;
  if not found then return; end if;
  select max(data) + 1 into ult from public.ponto_dias where funcionario_id = p_func;
  dia := greatest(f.conta_desde, coalesce(ult, f.conta_desde));
  fim_ := least(hoje, coalesce(f.desligado_em, hoje));
  while dia <= fim_ loop perform public._ponto_previsto(p_func, dia); dia := dia + 1; end loop;
  for dia in select data from public.ponto_dias where funcionario_id = p_func and semana_id is null and data < hoje and situacao in ('aguardando','trabalhando','almoco') loop
    perform public._ponto_recalc(p_func, dia);
  end loop;
  perform public._ponto_fechar(p_func);
end $$;

-- atrasos que exigem justificativa e ainda não têm
create or replace function public._ponto_pendencias(p_func uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('data', x.data, 'tipo', x.tipo, 'min', x.m) order by x.data, x.tipo desc), '[]') from (
    select d.data, t.tipo, t.m from public.ponto_dias d cross join public.ponto_config c
      cross join lateral (values ('entrada', d.atraso_ent), ('almoco', d.atraso_alm)) t(tipo, m)
    where d.funcionario_id = p_func and d.semana_id is null and t.m >= c.limite_atraso
      and not exists (select 1 from public.ponto_justificativas j where j.funcionario_id = p_func and j.data = d.data and j.tipo = t.tipo)) x;
$$;

create or replace function public._ponto_just_json(j public.ponto_justificativas) returns jsonb
language sql immutable as $$
  select jsonb_build_object('id', j.id, 'funcionario_id', j.funcionario_id, 'data', j.data, 'tipo', j.tipo, 'texto', j.texto, 'anexo_nome', j.anexo_nome, 'anexo_mime', j.anexo_mime,
    'situacao', j.situacao, 'criado_em', to_char(j.criado_em, 'YYYY-MM-DD HH24:MI'), 'decidido_em', to_char(j.decidido_em, 'YYYY-MM-DD HH24:MI'));
$$;
create or replace function public._ponto_semana_json(s public.ponto_semanas) returns jsonb
language sql immutable as $$ select s.resumo || jsonb_build_object('id', s.id, 'funcionario_id', s.funcionario_id, 'enviado_em', to_char(s.enviado_em, 'YYYY-MM-DD HH24:MI')) $$;
create or replace function public._ponto_mes_json(s public.ponto_meses) returns jsonb
language sql immutable as $$ select s.resumo || jsonb_build_object('id', s.id, 'funcionario_id', s.funcionario_id, 'enviado_em', to_char(s.enviado_em, 'YYYY-MM-DD HH24:MI')) $$;

-- ---------- app do funcionário ----------
create or replace function public._ponto_sessao(p_token uuid) returns public.ponto_funcionarios
language plpgsql security definer set search_path = public as $$
declare f public.ponto_funcionarios;
begin
  select x.* into f from public.ponto_sessoes s join public.ponto_funcionarios x on x.id = s.funcionario_id where s.token = p_token and s.expira > now();
  if f.id is null or f.desligado_em is not null then raise exception 'SESSAO_INVALIDA'; end if;
  return f;
end $$;

create or replace function public.ponto_login(p_cpf text, p_senha text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare f public.ponto_funcionarios; t uuid; v text := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
begin
  delete from public.ponto_tentativas where quando < now() - interval '1 day';
  if (select count(*) from public.ponto_tentativas where chave = v and quando > now() - interval '10 minutes') >= 8 then
    return json_build_object('ok', false, 'msg', 'Muitas tentativas. Aguarde 10 minutos e tente de novo.');
  end if;
  select * into f from public.ponto_funcionarios where cpf = v;
  if f.id is null or f.senha_hash <> extensions.crypt(coalesce(p_senha, ''), f.senha_hash) then
    insert into public.ponto_tentativas (chave) values (left(v, 20));
    return json_build_object('ok', false, 'msg', 'CPF ou senha incorretos.');
  end if;
  if f.desligado_em is not null then return json_build_object('ok', false, 'msg', 'Acesso desativado. Fale com o responsável.'); end if;
  delete from public.ponto_tentativas where chave = v;
  delete from public.ponto_sessoes where expira < now();
  insert into public.ponto_sessoes (funcionario_id) values (f.id) returning token into t;
  return json_build_object('ok', true, 'token', t);
end $$;

create or replace function public.ponto_sair(p_token uuid) returns void
language sql security definer set search_path = public as $$ delete from public.ponto_sessoes where token = p_token $$;

create or replace function public._ponto_func_json(p_func uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f public.ponto_funcionarios; n timestamp := public.agora_br(); ini date := public._ponto_semana(n::date); c public.ponto_config; sp int;
begin
  select * into f from public.ponto_funcionarios where id = p_func;
  select * into c from public.ponto_config where id = 1;
  select coalesce(sum(saldo_min), 0) into sp from public.ponto_dias where funcionario_id = p_func and data >= ini and situacao in ('fechado','falta','folga');
  return jsonb_build_object(
    'empresa', c.empresa, 'limite_atraso', c.limite_atraso, 'adicional', c.adicional, 'agora', to_char(n, 'YYYY-MM-DD HH24:MI:SS'),
    'func', jsonb_build_object('nome', f.nome, 'cargo', f.cargo, 'horario', f.horario, 'carga', public._ponto_carga(f.horario)),
    'hoje', (select public._ponto_dia_json(d) from public.ponto_dias d where funcionario_id = p_func and data = n::date),
    'hoje_valor', (select public._ponto_valor(f, d.saldo_min) from public.ponto_dias d where funcionario_id = p_func and data = n::date),
    'semana', jsonb_build_object('inicio', ini, 'fim', ini + 6, 'saldo', sp, 'valor', public._ponto_valor(f, greatest(0, sp + least(0, public._ponto_saldo_banco(p_func)))),
      'dias', coalesce((select jsonb_agg(public._ponto_dia_json(d) order by data) from public.ponto_dias d where funcionario_id = p_func and data between ini and ini + 6), '[]')),
    'travados', coalesce((select jsonb_agg(public._ponto_dia_json(d) order by data) from public.ponto_dias d where funcionario_id = p_func and semana_id is null and situacao in ('incompleto','conferir')), '[]'),
    'folgas', coalesce((select jsonb_agg(jsonb_build_object('de', x.de, 'ate', x.ate, 'motivo', x.motivo) order by x.de) from public.ponto_folgas x where (x.funcionario_id is null or x.funcionario_id = p_func) and x.ate >= n::date and x.de <= n::date + 90), '[]'),
    'banco', public._ponto_saldo_banco(p_func),
    'pendencias', public._ponto_pendencias(p_func),
    'faltas', coalesce((select jsonb_agg(d.data order by d.data desc) from public.ponto_dias d where funcionario_id = p_func and situacao = 'falta' and data > n::date - 45
        and not exists (select 1 from public.ponto_justificativas j where j.funcionario_id = p_func and j.data = d.data and j.tipo = 'falta')), '[]'),
    'justificativas', coalesce((select jsonb_agg(public._ponto_just_json(j) order by criado_em desc) from public.ponto_justificativas j where funcionario_id = p_func), '[]'),
    'semanas', coalesce((select jsonb_agg(public._ponto_semana_json(s) order by inicio desc) from public.ponto_semanas s where funcionario_id = p_func), '[]'),
    'meses', coalesce((select jsonb_agg(public._ponto_mes_json(s) order by mes desc) from public.ponto_meses s where funcionario_id = p_func), '[]'));
end $$;

create or replace function public.ponto_dados(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f public.ponto_funcionarios := public._ponto_sessao(p_token);
begin
  perform public._ponto_atualiza(f.id);
  return public._ponto_func_json(f.id);
end $$;

-- código do QR: muda a cada 15 segundos e vale por até 1 minuto
create or replace function public._ponto_qr(t public.ponto_tablets, p_janela bigint) returns text
language sql immutable set search_path = public, extensions as $$
  select 'JSP:' || t.id || ':' || p_janela || ':' || left(encode(extensions.hmac(p_janela::text, t.segredo, 'sha256'), 'hex'), 20);
$$;

create or replace function public.ponto_bater(p_token uuid, p_qr text, p_tipo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f public.ponto_funcionarios := public._ponto_sessao(p_token); n timestamp := public.agora_br(); hoje date := n::date; h time := date_trunc('minute', n)::time;
  tb public.ponto_tablets; j bigint; jn bigint := floor(extract(epoch from clock_timestamp()) / 15); d public.ponto_dias; ok boolean; ultima time; antes int; depois int;
begin
  if p_qr is null or p_qr !~ '^JSP:[0-9a-f-]{36}:[0-9]{6,12}:[0-9a-f]{20}$' then
    return jsonb_build_object('ok', false, 'msg', 'Este não é o QR Code do tablet da empresa.');
  end if;
  select * into tb from public.ponto_tablets where id = split_part(p_qr, ':', 2)::uuid and token is not null;
  j := split_part(p_qr, ':', 3)::bigint;
  if tb.id is null or p_qr <> public._ponto_qr(tb, j) then return jsonb_build_object('ok', false, 'msg', 'QR Code inválido.'); end if;
  if j > jn or j < jn - 3 then return jsonb_build_object('ok', false, 'msg', 'Este QR Code já venceu. Aponte para a tela do tablet de novo.'); end if;
  perform public._ponto_atualiza(f.id);
  if jsonb_array_length(public._ponto_pendencias(f.id)) > 0 then
    return jsonb_build_object('ok', false, 'erro', 'justificar', 'msg', 'Envie a justificativa do atraso antes de continuar.');
  end if;
  select * into d from public.ponto_dias where funcionario_id = f.id and data = hoje;
  if d.data is null then return jsonb_build_object('ok', false, 'msg', 'Seu ponto começa a contar em ' || to_char(f.conta_desde, 'DD/MM/YYYY') || '.'); end if;
  if d.saida is not null then return jsonb_build_object('ok', false, 'msg', 'Seu dia de hoje já foi encerrado.'); end if;
  ok := case p_tipo when 'entrada' then d.entrada is null
    when 'alm_saida' then d.entrada is not null and d.alm_saida is null
    when 'alm_volta' then d.alm_saida is not null and d.alm_volta is null
    when 'saida' then d.entrada is not null and (d.alm_saida is null or d.alm_volta is not null) else false end;
  if not ok then return jsonb_build_object('ok', false, 'erro', 'ordem', 'msg', 'Esse registro já foi feito. A tela foi atualizada.'); end if;
  ultima := coalesce(d.alm_volta, d.alm_saida, d.entrada);
  if ultima is not null and h <= ultima then return jsonb_build_object('ok', false, 'msg', 'Espere pelo menos 1 minuto entre um registro e outro.'); end if;
  insert into public.ponto_batidas (funcionario_id, data, tipo, hora, tablet_id) values (f.id, hoje, p_tipo, h, tb.id);
  update public.ponto_dias set entrada = case when p_tipo = 'entrada' then h else entrada end, alm_saida = case when p_tipo = 'alm_saida' then h else alm_saida end,
    alm_volta = case when p_tipo = 'alm_volta' then h else alm_volta end, saida = case when p_tipo = 'saida' then h else saida end
   where funcionario_id = f.id and data = hoje;
  perform public._ponto_recalc(f.id, hoje);
  select count(*) into antes from public.ponto_semanas where funcionario_id = f.id;
  if p_tipo = 'saida' and jsonb_array_length(public._ponto_pendencias(f.id)) = 0 then perform public._ponto_fechar(f.id); end if;
  select count(*) into depois from public.ponto_semanas where funcionario_id = f.id;
  return jsonb_build_object('ok', true, 'tipo', p_tipo, 'hora', to_char(h, 'HH24:MI'), 'fechou_semana', depois > antes, 'dados', public._ponto_func_json(f.id));
end $$;

create or replace function public.ponto_justificar(p_token uuid, p_data date, p_tipo text, p_texto text, p_anexo_nome text, p_anexo_mime text, p_anexo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f public.ponto_funcionarios := public._ponto_sessao(p_token); d public.ponto_dias; tx text := trim(coalesce(p_texto, '')); an text := nullif(p_anexo, '');
begin
  if length(tx) < 5 and an is null then return jsonb_build_object('ok', false, 'msg', 'Escreva o motivo ou anexe um documento.'); end if;
  if an is not null then
    if coalesce(p_anexo_mime, '') not in ('image/jpeg','image/png','image/webp','application/pdf') then return jsonb_build_object('ok', false, 'msg', 'Anexe uma foto ou um PDF.'); end if;
    if length(an) > 4300000 then return jsonb_build_object('ok', false, 'msg', 'Arquivo muito grande. O limite é 3 MB.'); end if;
    if an !~ '^[A-Za-z0-9+/=]+$' then return jsonb_build_object('ok', false, 'msg', 'Não consegui ler o arquivo. Tente de novo.'); end if;
  end if;
  select * into d from public.ponto_dias where funcionario_id = f.id and data = p_data;
  if d.data is null or not (case p_tipo when 'entrada' then d.atraso_ent > 0 when 'almoco' then d.atraso_alm > 0 when 'falta' then d.situacao = 'falta' else false end) then
    return jsonb_build_object('ok', false, 'msg', 'Não há atraso ou falta nesse dia.');
  end if;
  if (select count(*) from public.ponto_justificativas where funcionario_id = f.id and data = p_data) >= 6 then return jsonb_build_object('ok', false, 'msg', 'Limite de envios deste dia atingido.'); end if;
  insert into public.ponto_justificativas (funcionario_id, data, tipo, texto, anexo_nome, anexo_mime, anexo)
  values (f.id, p_data, p_tipo, left(tx, 2000), case when an is null then null else left(coalesce(nullif(p_anexo_nome, ''), 'anexo'), 120) end, case when an is null then null else p_anexo_mime end, an);
  perform public._ponto_atualiza(f.id);
  return jsonb_build_object('ok', true, 'dados', public._ponto_func_json(f.id));
end $$;

-- ---------- tablet ----------
create or replace function public.ponto_tablet_parear(p_codigo text) returns json
language plpgsql security definer set search_path = public as $$
declare t public.ponto_tablets; tk uuid := gen_random_uuid();
begin
  if (select count(*) from public.ponto_tentativas where chave = 'tablet' and quando > now() - interval '10 minutes') >= 15 then
    return json_build_object('ok', false, 'msg', 'Muitas tentativas. Aguarde 10 minutos.');
  end if;
  select * into t from public.ponto_tablets where codigo = regexp_replace(coalesce(p_codigo, ''), '\D', '', 'g') and codigo_expira > now();
  if t.id is null then
    insert into public.ponto_tentativas (chave) values ('tablet');
    return json_build_object('ok', false, 'msg', 'Código inválido ou vencido. Gere outro no painel, em Ajustes.');
  end if;
  update public.ponto_tablets set codigo = null, codigo_expira = null, token = tk, visto_em = now() where id = t.id;
  return json_build_object('ok', true, 'token', tk);
end $$;

create or replace function public.ponto_tablet_qr(p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
declare t public.ponto_tablets; e numeric := extract(epoch from clock_timestamp());
begin
  select * into t from public.ponto_tablets where token = p_token;
  if t.id is null then raise exception 'TABLET_REMOVIDO'; end if;
  update public.ponto_tablets set visto_em = now() where id = t.id;
  return json_build_object('qr', public._ponto_qr(t, floor(e / 15)::bigint), 'muda_em', ceil(15 - (e - floor(e / 15) * 15)), 'agora', to_char(public.agora_br(), 'YYYY-MM-DD HH24:MI:SS'),
    'empresa', (select empresa from public.ponto_config where id = 1),
    'ultimos', coalesce((select json_agg(x) from (select b.id, split_part(f.nome, ' ', 1) as nome, b.tipo, to_char(b.hora, 'HH24:MI') as hora
      from public.ponto_batidas b join public.ponto_funcionarios f on f.id = b.funcionario_id where b.data = public.agora_br()::date order by b.id desc limit 5) x), '[]'));
end $$;

-- ---------- painel do dono ----------
create or replace function public._ponto_dono() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from public.ponto_admins where user_id = auth.uid()) then raise exception 'SEM_PERMISSAO'; end if;
end $$;

-- a primeira conta que entrar neste painel vira a dona do ponto
create or replace function public.ponto_adm_entrar() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return false; end if;
  lock table public.ponto_admins in exclusive mode;
  if exists (select 1 from public.ponto_admins where user_id = auth.uid()) then return true; end if;
  if exists (select 1 from public.ponto_admins) then return false; end if;
  insert into public.ponto_admins (user_id) values (auth.uid());
  return true;
end $$;

create or replace function public.ponto_adm_dados() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; n timestamp := public.agora_br(); ini date := public._ponto_semana(n::date);
begin
  perform public._ponto_dono();
  for r in select id from public.ponto_funcionarios order by id loop perform public._ponto_atualiza(r.id); end loop;
  return jsonb_build_object(
    'agora', to_char(n, 'YYYY-MM-DD HH24:MI:SS'),
    'config', (select to_jsonb(c) - 'id' from public.ponto_config c where id = 1),
    'funcionarios', coalesce((select jsonb_agg(to_jsonb(f) - 'senha_hash' - 'criado_em' || jsonb_build_object(
        'carga', public._ponto_carga(f.horario), 'divisor_real', public._ponto_divisor(f), 'valor_hora', round(f.salario::numeric / public._ponto_divisor(f))::int, 'valor_extra', public._ponto_valor(f, 60),
        'banco', public._ponto_saldo_banco(f.id),
        'hoje', (select public._ponto_dia_json(d) from public.ponto_dias d where d.funcionario_id = f.id and d.data = n::date),
        'semana_saldo', (select coalesce(sum(saldo_min), 0) from public.ponto_dias d where d.funcionario_id = f.id and d.data >= ini and d.situacao in ('fechado','falta','folga'))
      ) order by f.nome) from public.ponto_funcionarios f), '[]'),
    'travados', coalesce((select jsonb_agg(public._ponto_dia_json(d) || jsonb_build_object('funcionario_id', d.funcionario_id) order by d.data) from public.ponto_dias d where semana_id is null and situacao in ('incompleto','conferir')), '[]'),
    'justificativas', coalesce((select jsonb_agg(public._ponto_just_json(j) order by j.criado_em desc) from public.ponto_justificativas j where j.situacao = 'pendente' or j.criado_em > n - interval '60 days'), '[]'),
    'semanas', coalesce((select jsonb_agg(public._ponto_semana_json(s) order by s.inicio desc, s.resumo->>'nome') from public.ponto_semanas s where s.fim > n::date - 100 or s.enviado_em is null), '[]'),
    'meses', coalesce((select jsonb_agg(public._ponto_mes_json(s) order by s.mes desc, s.resumo->>'nome') from public.ponto_meses s where s.mes > n::date - 400 or s.enviado_em is null), '[]'),
    'folgas', coalesce((select jsonb_agg(to_jsonb(x) order by x.de desc) from public.ponto_folgas x where x.ate > n::date - 120), '[]'),
    'tablets', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nome', t.nome, 'conectado', t.token is not null, 'codigo', case when t.codigo_expira > now() then t.codigo end,
        'visto_ha', case when t.visto_em is null then null else extract(epoch from now() - t.visto_em)::int end) order by t.criado_em) from public.ponto_tablets t), '[]'));
end $$;

create or replace function public.ponto_adm_ficha(p_func uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public._ponto_dono();
  perform public._ponto_atualiza(p_func);
  return jsonb_build_object(
    'dias', coalesce((select jsonb_agg(public._ponto_dia_json(d) order by d.data desc) from public.ponto_dias d where d.funcionario_id = p_func), '[]'),
    'batidas', coalesce((select jsonb_agg(jsonb_build_object('data', b.data, 'tipo', b.tipo, 'hora', to_char(b.hora, 'HH24:MI')) order by b.id) from public.ponto_batidas b where b.funcionario_id = p_func), '[]'),
    'semanas', coalesce((select jsonb_agg(public._ponto_semana_json(s) order by s.inicio desc) from public.ponto_semanas s where s.funcionario_id = p_func), '[]'),
    'meses', coalesce((select jsonb_agg(public._ponto_mes_json(s) order by s.mes desc) from public.ponto_meses s where s.funcionario_id = p_func), '[]'),
    'banco', coalesce((select jsonb_agg(jsonb_build_object('data', b.data, 'min', b.minutos, 'motivo', b.motivo) order by b.id desc) from public.ponto_banco b where b.funcionario_id = p_func), '[]'),
    'justificativas', coalesce((select jsonb_agg(public._ponto_just_json(j) order by j.criado_em desc) from public.ponto_justificativas j where j.funcionario_id = p_func), '[]'),
    'ajustes', coalesce((select jsonb_agg(jsonb_build_object('data', a.data, 'antes', a.antes, 'depois', a.depois, 'motivo', a.motivo, 'quando', to_char(a.criado_em, 'YYYY-MM-DD HH24:MI')) order by a.id desc) from public.ponto_ajustes a where a.funcionario_id = p_func), '[]'));
end $$;

create or replace function public.ponto_adm_salvar(p jsonb) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v uuid := nullif(p->>'id', '')::uuid; sn text := nullif(p->>'senha', ''); cp text := regexp_replace(coalesce(p->>'cpf', ''), '\D', '', 'g'); h jsonb := p->'horario'; x jsonb;
  hoje date := public.agora_br()::date; dv int := nullif(p->>'divisor', '')::int; desde date := coalesce(nullif(p->>'conta_desde', '')::date, hoje);
begin
  perform public._ponto_dono();
  if sn is not null and length(sn) < 4 then raise exception 'SENHA_CURTA'; end if;
  if exists (select 1 from public.ponto_funcionarios where cpf = cp and id is distinct from v) then raise exception 'CPF_EXISTE'; end if;
  if jsonb_typeof(h) <> 'array' or jsonb_array_length(h) <> 7 then raise exception 'HORARIO_INVALIDO'; end if;
  for x in select * from jsonb_array_elements(h) loop
    continue when jsonb_typeof(x) = 'null';
    if x->>'e' is null or x->>'s' is null or (x->>'as' is null) <> (x->>'av' is null) or (x->>'s')::time <= (x->>'e')::time
       or (x->>'as' is not null and not ((x->>'e')::time < (x->>'as')::time and (x->>'as')::time < (x->>'av')::time and (x->>'av')::time < (x->>'s')::time)) then
      raise exception 'HORARIO_INVALIDO';
    end if;
  end loop;
  if v is null then
    if sn is null then raise exception 'SENHA_OBRIGATORIA_FUNC'; end if;
    if desde < hoje then raise exception 'INICIO_PASSADO'; end if;
    insert into public.ponto_funcionarios (nome, cpf, cargo, telefone, salario, divisor, horario, senha_hash, conta_desde)
    values (trim(p->>'nome'), cp, coalesce(trim(p->>'cargo'), ''), regexp_replace(coalesce(p->>'telefone', ''), '\D', '', 'g'), (p->>'salario')::int, dv, h, extensions.crypt(sn, extensions.gen_salt('bf')), desde)
    returning id into v;
  else
    perform public._ponto_atualiza(v);                                         -- os dias que já passaram ficam com o horário antigo
    update public.ponto_funcionarios set nome = trim(p->>'nome'), cpf = cp, cargo = coalesce(trim(p->>'cargo'), ''), telefone = regexp_replace(coalesce(p->>'telefone', ''), '\D', '', 'g'),
      salario = (p->>'salario')::int, divisor = dv, horario = h, senha_hash = case when sn is null then senha_hash else extensions.crypt(sn, extensions.gen_salt('bf')) end where id = v;
    if sn is not null then delete from public.ponto_sessoes where funcionario_id = v; end if;
    if exists (select 1 from public.ponto_dias where funcionario_id = v and data = hoje and semana_id is null) then perform public._ponto_previsto(v, hoje); end if;
  end if;
  return v;
end $$;

create or replace function public.ponto_adm_ativar(p_func uuid, p_ativo boolean) returns void
language plpgsql security definer set search_path = public as $$
declare hoje date := public.agora_br()::date;
begin
  perform public._ponto_dono();
  perform public._ponto_atualiza(p_func);
  if p_ativo then
    update public.ponto_funcionarios set conta_desde = greatest(conta_desde, hoje), desligado_em = null where id = p_func and desligado_em is not null;
  else
    update public.ponto_funcionarios set desligado_em = hoje where id = p_func and desligado_em is null;
    delete from public.ponto_sessoes where funcionario_id = p_func;
    -- desligado hoje sem ter vindo: hoje não conta como falta
    update public.ponto_dias set previsto = null, prev_min = 0, folga = 'Desligamento' where funcionario_id = p_func and data = hoje and entrada is null and semana_id is null;
    perform public._ponto_recalc(p_func, hoje);
  end if;
end $$;

create or replace function public.ponto_adm_corrigir(p_func uuid, p_data date, p_entrada text, p_alm_saida text, p_alm_volta text, p_saida text, p_direto boolean, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare d public.ponto_dias; e time := nullif(p_entrada, '')::time; s1 time := nullif(p_alm_saida, '')::time; v time := nullif(p_alm_volta, '')::time; s2 time := nullif(p_saida, '')::time; n timestamp := public.agora_br();
begin
  perform public._ponto_dono();
  if length(trim(coalesce(p_motivo, ''))) < 3 then raise exception 'MOTIVO_OBRIGATORIO'; end if;
  perform public._ponto_atualiza(p_func);
  select * into d from public.ponto_dias where funcionario_id = p_func and data = p_data;
  if d.data is null then raise exception 'DIA_INEXISTENTE'; end if;
  if d.semana_id is not null then raise exception 'SEMANA_FECHADA'; end if;
  if (e is null and (s1 is not null or v is not null or s2 is not null)) or (v is not null and s1 is null) or (s2 is not null and s1 is not null and v is null)
     or (s1 is not null and s1 <= e) or (v is not null and v <= s1) or (s2 is not null and s2 <= coalesce(v, e))
     or (p_data = n::date and coalesce(s2, v, s1, e) > n::time) then raise exception 'HORAS_INVALIDAS'; end if;
  insert into public.ponto_ajustes (funcionario_id, data, antes, depois, motivo) values (p_func, p_data,
    jsonb_build_array(public._ponto_hm(d.entrada), public._ponto_hm(d.alm_saida), public._ponto_hm(d.alm_volta), public._ponto_hm(d.saida)),
    jsonb_build_array(public._ponto_hm(e), public._ponto_hm(s1), public._ponto_hm(v), public._ponto_hm(s2)), trim(p_motivo));
  update public.ponto_dias set entrada = e, alm_saida = s1, alm_volta = v, saida = s2, direto_ok = coalesce(p_direto, false), corrigido = true where funcionario_id = p_func and data = p_data;
  perform public._ponto_recalc(p_func, p_data);
  perform public._ponto_atualiza(p_func);
end $$;

create or replace function public.ponto_adm_decidir(p_id uuid, p_abonar boolean) returns void
language plpgsql security definer set search_path = public as $$
declare j public.ponto_justificativas; d public.ponto_dias; m int; ja boolean;
begin
  perform public._ponto_dono();
  select * into j from public.ponto_justificativas where id = p_id for update;
  if j.id is null then raise exception 'DIA_INEXISTENTE'; end if;
  perform 1 from public.ponto_funcionarios where id = j.funcionario_id for update;
  select * into d from public.ponto_dias where funcionario_id = j.funcionario_id and data = j.data;
  if d.semana_id is not null and j.situacao <> 'pendente' then raise exception 'SEMANA_FECHADA'; end if;
  select exists (select 1 from public.ponto_justificativas where funcionario_id = j.funcionario_id and data = j.data and tipo = j.tipo and situacao = 'abonada' and id <> j.id) into ja;
  update public.ponto_justificativas set situacao = case when p_abonar then 'abonada' else 'ciente' end, decidido_em = public.agora_br() where id = p_id;
  if d.semana_id is null then
    perform public._ponto_recalc(j.funcionario_id, j.data);
  elsif p_abonar and not ja then                                               -- semana já fechada: o resumo não muda, o tempo volta pelo banco de horas
    m := case j.tipo when 'entrada' then d.atraso_ent when 'almoco' then d.atraso_alm else d.prev_min end;
    insert into public.ponto_banco (funcionario_id, data, minutos, motivo) values (j.funcionario_id, public.agora_br()::date, m,
      'Abono de ' || case when j.tipo = 'falta' then 'falta' else 'atraso' end || ' em ' || to_char(j.data, 'DD/MM/YYYY'));
  end if;
end $$;

create or replace function public.ponto_adm_anexo(p_id uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  perform public._ponto_dono();
  return (select json_build_object('nome', anexo_nome, 'mime', anexo_mime, 'dados', anexo) from public.ponto_justificativas where id = p_id);
end $$;

create or replace function public.ponto_adm_banco(p_func uuid, p_min int, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._ponto_dono();
  if coalesce(p_min, 0) = 0 or abs(p_min) > 60000 then raise exception 'HORAS_INVALIDAS'; end if;
  if length(trim(coalesce(p_motivo, ''))) < 3 then raise exception 'MOTIVO_OBRIGATORIO'; end if;
  perform 1 from public.ponto_funcionarios where id = p_func for update;
  insert into public.ponto_banco (funcionario_id, data, minutos, motivo) values (p_func, public.agora_br()::date, p_min, 'Lançamento manual: ' || trim(p_motivo));
end $$;

create or replace function public.ponto_adm_config(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  perform public._ponto_dono();
  update public.ponto_config set adicional = (p->>'adicional')::int, limite_atraso = (p->>'limite_atraso')::int, tolerancia = (p->>'tolerancia')::int where id = 1;
  for r in select funcionario_id, data from public.ponto_dias where semana_id is null loop perform public._ponto_recalc(r.funcionario_id, r.data); end loop;
end $$;

create or replace function public._ponto_reaplica(p_func uuid, p_de date, p_ate date) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select funcionario_id, data from public.ponto_dias where semana_id is null and data between p_de and p_ate and (p_func is null or funcionario_id = p_func) loop
    perform public._ponto_previsto(r.funcionario_id, r.data);
  end loop;
end $$;

create or replace function public.ponto_adm_folga(p_func uuid, p_de date, p_ate date, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._ponto_dono();
  if p_de is null or p_ate is null or p_ate < p_de or p_ate > p_de + 400 then raise exception 'PERIODO_INVALIDO'; end if;
  if length(trim(coalesce(p_motivo, ''))) < 3 then raise exception 'MOTIVO_OBRIGATORIO'; end if;
  if exists (select 1 from public.ponto_dias where semana_id is not null and data between p_de and p_ate and (p_func is null or funcionario_id = p_func)) then raise exception 'SEMANA_FECHADA'; end if;
  insert into public.ponto_folgas (funcionario_id, de, ate, motivo) values (p_func, p_de, p_ate, trim(p_motivo));
  perform public._ponto_reaplica(p_func, p_de, p_ate);
end $$;

create or replace function public.ponto_adm_folga_tirar(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g public.ponto_folgas;
begin
  perform public._ponto_dono();
  delete from public.ponto_folgas where id = p_id returning * into g;
  if g.id is not null then perform public._ponto_reaplica(g.funcionario_id, g.de, g.ate); end if;
end $$;

create or replace function public.ponto_adm_tablet(p_nome text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare c text;
begin
  perform public._ponto_dono();
  delete from public.ponto_tablets where token is null;
  c := lpad((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 100000000)::text, 8, '0');
  insert into public.ponto_tablets (nome, codigo, codigo_expira, segredo) values (coalesce(nullif(trim(p_nome), ''), 'Tablet'), c, now() + interval '15 minutes', encode(extensions.gen_random_bytes(32), 'hex'));
  return c;
end $$;

create or replace function public.ponto_adm_tablet_tirar(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._ponto_dono();
  delete from public.ponto_tablets where id = p_id;
end $$;

create or replace function public.ponto_adm_enviado(p_tipo text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._ponto_dono();
  if p_tipo = 'mes' then update public.ponto_meses set enviado_em = public.agora_br() where id = p_id;
  else update public.ponto_semanas set enviado_em = public.agora_br() where id = p_id; end if;
end $$;

-- ---------- segurança: ninguém lê as tabelas direto; só pelas funções acima ----------
do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' and tablename like 'ponto\_%' loop
    execute format('alter table public.%I enable row level security', r.tablename);
    execute format('revoke all on public.%I from public, anon, authenticated', r.tablename);
  end loop;
  for r in select p.oid::regprocedure as f, p.proname as n from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'ponto\_%' or p.proname like '\_ponto\_%') loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.f);
    if r.n like 'ponto\_adm\_%' then execute format('grant execute on function %s to authenticated', r.f);
    elsif r.n like 'ponto\_%' then execute format('grant execute on function %s to anon, authenticated', r.f);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
