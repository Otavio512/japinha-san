/* =========================== PAINEL DO DONO =========================== */
const sb=semConfig()?null:window.supabase.createClient(CFG.url,CFG.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,storageKey:'japinha-ponto'}});
const DOMINIO_ADM='japinhasan.app', APPF=(CFG.site||'')+'ponto/abrir/';
let S=null, F=null, estado='inicio', erro='', usuario=null;
const ui={v:'hoje',ficha:'',ft:'dias',res:null,rt:'semanas',rf:'todos',jv:'pendente',cm:'',cp:null,cs:[]};
const AV=[['hoje','Hoje'],['calendario','Calendário'],['pessoas','Funcionários'],['resumos','Resumos'],['justificativas','Justificativas'],['ajustes','Ajustes']];
async function rpc(fn,a){ const r=await sb.rpc(fn,a||{}); if(r.error) throw r.error; return r.data; }
const pes=id=>S.funcionarios.find(f=>f.id===id)||{nome:'—'};
const ativos=()=>S.funcionarios.filter(f=>!f.desligado_em);
const hojeS=()=>S.agora.slice(0,10);
async function carrega(){ S=await rpc('ponto_adm_dados'); if(ui.ficha) F=await rpc('ponto_adm_ficha',{p_func:ui.ficha}); }
async function iniciar(){ if(semConfig()){ estado='semconfig'; render(); return; } const {data}=await sb.auth.getSession(); if(!data.session){ estado='login'; render(); return; } usuario=data.session.user; entrar(); }
async function entrar(){ estado='carregando'; render(); try{ if(!await rpc('ponto_adm_entrar')){ await sb.auth.signOut({scope:'local'}); estado='login'; erro='Esta conta não tem acesso ao painel do ponto.'; render(); return; } await carrega(); estado='ok'; erro=''; }catch(e){ estado='erro'; erro=/ponto_adm_entrar|schema cache|does not exist/i.test(e.message||'')?'O banco ainda não tem a parte do ponto. Rode o arquivo japinha-san-ponto.sql no Supabase e tente de novo.':msgErro(e); } rota(); }
function rota(){ const p=location.hash.slice(1).split('/'); ui.v=AV.some(a=>a[0]===p[0])?p[0]:'hoje'; const f=p[0]==='pessoas'&&p[1]||''; ui.res=null; if(f!==ui.ficha){ ui.ficha=f; F=null; ui.ft='dias'; } render(); if(f&&!F&&S) atualiza(); }
async function atualiza(msg){ try{ await carrega(); }catch(e){ toast(msgErro(e)); } render(); if(msg) toast(msg); }
const bd=n=>n?`<span class="badge-n">${n}</span>`:'';
function render(){
  const ok=estado==='ok'; $('#whoBox').hidden=!ok; $('#whoName').textContent=ok&&usuario?usuario.email.replace('@'+DOMINIO_ADM,''):'';
  const sn=$('#subnav'); sn.hidden=!ok; if(ok){ const pj=S.justificativas.filter(j=>j.situacao==='pendente').length, pr=S.semanas.concat(S.meses).filter(x=>!x.enviado_em).length; sn.innerHTML=AV.map(v=>`<a href="#${v[0]}" class="${v[0]===ui.v?'on':''}">${v[1]}${v[0]==='justificativas'?bd(pj):v[0]==='resumos'?bd(pr):v[0]==='hoje'?bd(S.travados.length):''}</a>`).join(''); }
  const app=$('#app');
  if(estado==='semconfig') app.innerHTML='<div class="loading"><p>Sistema ainda não configurado.</p></div>';
  else if(estado==='login') app.innerHTML=`<div class="auth"><section class="card auth-card"><div class="brand-big">${LOGO}<div><b>JAPINHA <em>SAN</em></b><span>Painel do ponto</span></div></div>${erro?`<div class="note">${esc(erro)}</div>`:''}<form id="loginF" novalidate><label class="field">Usuário<input name="u" autocomplete="username" autocapitalize="none" spellcheck="false"></label><label class="field">Senha<input name="p" type="password" autocomplete="current-password"></label><p class="form-err" role="alert"></p><button class="btn-big" type="submit">Entrar</button></form></section></div>`;
  else if(estado==='erro') app.innerHTML=`<div class="loading"><p class="bad-t">${esc(erro)}</p><button class="btn" type="button" data-act="denovo">Tentar de novo</button></div>`;
  else if(!ok) app.innerHTML='<div class="loading"><p>Carregando…</p></div>';
  else app.innerHTML=ui.res?vRes():ui.v==='pessoas'&&ui.ficha?vFicha():({hoje:vHoje,calendario:vCal,pessoas:vPessoas,resumos:vResumos,justificativas:vJust,ajustes:vAjustes})[ui.v]();
  labelTables(app); document.querySelectorAll('[data-res]').forEach(el=>{ const x=achaR(el.dataset.res,el.dataset.id); if(x) mostraResumo(el,x,el.dataset.res); });
}
const achaR=(t,id)=>{ const k=t==='mes'?'meses':'semanas'; return S[k].concat(F?F[k]:[]).find(x=>x.id===id); };
const horas=d=>[d.entrada,d.alm_saida,d.alm_volta,d.saida].filter(Boolean).join(' · ')||'—';
const sal=n=>`<b class="${clsS(n)}">${n?hm(n,1):'0h00'}</b>`;
/* ----- hoje ----- */
function vHoje(){
  const L=ativos(), n=k=>L.filter(f=>f.hoje&&k.indexOf(f.hoje.situacao)>=0).length, ag=mm(S.agora.slice(11,16));
  const st=f=>{ const d=f.hoje; if(!d) return '<span class="pill idle">Começa em '+dShort(f.conta_desde)+'</span>'; const at=d.situacao==='aguardando'&&d.previsto&&ag>mm(d.previsto.e); return `<span class="pill ${at?'bad':SIT[d.situacao].c}">${at?'Atrasado '+hm(ag-mm(d.previsto.e)):SIT[d.situacao].t}</span>`; };
  if(!S.funcionarios.length) return `<h1>Primeiros passos</h1><ol class="steps"><li><div><b>Cadastre os funcionários</b><small>CPF, senha, salário e horário de cada um.</small></div><button class="btn primary" type="button" data-act="novo">Cadastrar</button></li>
    <li class="${S.tablets.some(t=>t.conectado)?'done':''}"><div><b>Conecte o tablet da empresa</b><small>É ele que mostra o QR Code.</small></div><a class="btn" href="#ajustes">Abrir ajustes</a></li><li><div><b>Mande o acesso para cada pessoa</b><small>O botão fica na ficha do funcionário.</small></div></li></ol>`;
  return `<div class="page-head"><div><h1>${cap(DOWL[pKey(hojeS()).getDay()])}, ${dShort(hojeS())}</h1><p>Atualizado às ${S.agora.slice(11,16)}</p></div><button class="btn" type="button" data-act="atualizar">Atualizar</button></div>
  ${S.tablets.some(t=>t.conectado)?'':'<div class="warnbox">Nenhum tablet conectado. Sem ele não há QR Code para registrar o ponto. <a href="#ajustes">Conectar tablet</a></div>'}
  <div class="tiles"><div class="tile"><b>${n(['trabalhando'])}</b><span>Trabalhando</span></div><div class="tile"><b>${n(['almoco'])}</b><span>No almoço</span></div><div class="tile"><b>${n(['aguardando'])}</b><span>Não chegaram</span></div><div class="tile"><b>${n(['fechado','conferir'])}</b><span>Encerraram</span></div></div>
  ${S.travados.length?`<section class="card"><h2>Dias para conferir</h2><p class="muted" style="margin:0">A semana da pessoa só fecha depois que você resolver.</p><ul class="lista">${S.travados.map(d=>`<li class="linha"><div><b>${esc(pes(d.funcionario_id).nome)} · ${dDow(d.data)}</b><small>${d.situacao==='incompleto'?'Faltou registrar a saída':'Encerrou sem registrar almoço'} (${horas(d)})</small></div><button class="btn small primary" type="button" data-act="corrigir" data-f="${d.funcionario_id}" data-d="${d.data}">Resolver</button></li>`).join('')}</ul></section>`:''}
  <section class="card"><h2>Equipe agora</h2><div class="tw"><table><thead><tr><th>Funcionário</th><th>Situação</th><th>Horário previsto</th><th>Registros</th><th class="num">Saldo do dia</th><th class="num">Saldo da semana</th><th></th></tr></thead><tbody>
  ${L.map(f=>`<tr><td><a href="#pessoas/${f.id}">${esc(f.nome)}</a></td><td>${st(f)}</td><td>${f.hoje?esc(f.hoje.folga||txHor(f.hoje.previsto)):'—'}</td><td>${f.hoje?horas(f.hoje):'—'}</td><td class="num">${f.hoje&&f.hoje.saida?sal(f.hoje.saldo):'—'}</td><td class="num">${sal(f.semana_saldo)}</td><td>${f.hoje&&f.hoje.situacao==='aguardando'?`<button class="btn small" type="button" data-act="folga-hoje" data-f="${f.id}">Dar folga hoje</button>`:''}</td></tr>`).join('')}</tbody></table></div></section>`;
}
/* ----- calendário de folgas ----- */
const folgaDe=(k,f)=>S.folgas.filter(g=>g.de<=k&&g.ate>=k&&(f===undefined||!g.funcionario_id||g.funcionario_id===f));
const semFechada=(k,f)=>S.semanas.some(x=>x.inicio<=k&&x.fim>=k&&(!f||x.funcionario_id===f));
const mudaMes=(m,n)=>{ const d=new Date(+m.slice(0,4),+m.slice(5,7)-1+n,1); return d.getFullYear()+'-'+pad(d.getMonth()+1); };
function vCal(){
  const L=ativos(), hj=hojeS(); if(ui.cp===null||(ui.cp&&!L.some(f=>f.id===ui.cp))) ui.cp=L.length===1?L[0].id:''; if(!ui.cm) ui.cm=hj.slice(0,7);
  const f=ui.cp?pes(ui.cp):null, y=+ui.cm.slice(0,4), m=+ui.cm.slice(5,7)-1, n=new Date(y,m+1,0).getDate(), vaz=new Date(y,m,1).getDay(), fim=ui.cm+'-'+pad(n); let c='';
  for(let i=0;i<vaz;i++) c+='<span></span>';
  for(let d=1;d<=n;d++){ const k=ui.cm+'-'+pad(d), dw=pKey(k).getDay(), g=f?folgaDe(k,f.id):folgaDe(k), geral=g.some(x=>!x.funcionario_id), fixa=f?!f.horario[dw]:L.length>0&&L.every(x=>!x.horario[dw]), tr=semFechada(k,ui.cp);
    const t=f?(g.length?g[0].motivo:fixa?'folga':''):(geral?g.find(x=>!x.funcionario_id).motivo:g.length?(g.length===1?pes(g[0].funcionario_id).nome.split(' ')[0]:g.length+' pessoas'):fixa?'folga':'');
    c+=`<button type="button" class="cd ${f&&g.length||geral?'fg':g.length?'pt':fixa?'fx':''} ${k===hj?'hj':''} ${tr?'tr':''}" data-act="cal-dia" data-d="${k}" aria-pressed="${ui.cs.indexOf(k)>=0}" aria-label="${dDow(k)}${t?', '+esc(t):''}${tr?', semana fechada':''}"><b>${d}</b><small>${esc(t)}</small></button>`; }
  const sel=ui.cs.length, tem=ui.cs.filter(k=>S.folgas.some(g=>g.de<=k&&g.ate>=k&&(g.funcionario_id||'')===ui.cp)).length, doMes=S.folgas.filter(g=>g.ate>=ui.cm+'-01'&&g.de<=fim&&(!f||!g.funcionario_id||g.funcionario_id===f.id)).sort((a,b)=>a.de<b.de?-1:1);
  return `<h1>Calendário de folgas</h1><label class="field">Folgas de<select id="cp"><option value="">Todos os funcionários</option>${L.map(x=>`<option value="${x.id}" ${x.id===ui.cp?'selected':''}>${esc(x.nome)}</option>`).join('')}</select></label>
  <section class="card"><div class="cal-top"><button class="btn" type="button" data-act="cal-mes" data-n="-1" aria-label="Mês anterior" ${ui.cm<=mudaMes(hj.slice(0,7),-1)?'disabled':''}>‹</button><h2>${mesBR(ui.cm)}</h2><button class="btn" type="button" data-act="cal-mes" data-n="1" aria-label="Próximo mês" ${ui.cm>=mudaMes(hj.slice(0,7),12)?'disabled':''}>›</button></div>
    <div class="cal">${DOW.map(d=>`<span class="ch">${d}</span>`).join('')}${c}</div>
    <div class="leg"><span><i class="fg"></i>Folga marcada</span>${f?'':'<span><i class="pt"></i>Folga de alguém</span>'}<span><i class="fx"></i>Folga fixa da semana</span></div>
    ${sel?`<div class="actions"><button class="btn primary" type="button" data-act="cal-marca">Marcar folga (${sel} ${sel===1?'dia':'dias'})</button>${tem?`<button class="btn" type="button" data-act="cal-tira">Tirar folga</button>`:''}<button class="btn" type="button" data-act="cal-limpa">Limpar seleção</button></div>`:`<p class="muted" style="margin:0">Toque nos dias que ${f?esc(f.nome.split(' ')[0])+' tem':'todos têm'} folga. Pode escolher vários.</p>`}</section>
  <section class="card"><div class="card-head"><h2>Marcadas em ${MESES[m]}</h2><button class="btn" type="button" data-act="folga">Férias ou período</button></div>${doMes.length?`<ul class="lista">${doMes.map(g=>`<li class="linha"><div><b>${g.de===g.ate?dDow(g.de):dShort(g.de)+' a '+dShort(g.ate)} · ${esc(g.motivo)}</b><small>${g.funcionario_id?esc(pes(g.funcionario_id).nome):'Todos'}</small></div><button class="btn small" type="button" data-act="folga-tirar" data-id="${g.id}">Tirar</button></li>`).join('')}</ul>`:'<p class="empty">Nenhuma folga marcada neste mês.</p>'}
    <p class="muted" style="margin:0;font-size:13px">Dia de folga não conta atraso nem falta. Se a pessoa trabalhar, o tempo vira saldo positivo. Para uma folga fixa toda semana, deixe o dia vazio no horário da pessoa, em Funcionários.</p></section>`;
}
const MOTIVOS=['Folga','Feriado','Férias','Atestado','Outro'];
const campoMotivo=`<label class="field">Motivo<select name="ms">${MOTIVOS.map(x=>`<option>${x}</option>`).join('')}</select></label><label class="field">Detalhe (opcional)<input name="md" maxlength="60" placeholder="Ex.: Ano-Novo"></label>`;
const leMotivo=fd=>{ const a=fd.get('ms'), b=fd.get('md').trim(); return b?(a==='Outro'||a==='Folga'||a==='Feriado'?b:a+': '+b):a; };
function dlgMarca(fid,dias){
  const q=fid?pes(fid).nome.split(' ')[0]:'todos os funcionários', novos=dias.slice().sort().filter(k=>!S.folgas.some(g=>g.de<=k&&g.ate>=k&&(!g.funcionario_id||g.funcionario_id===fid)));
  if(!novos.length){ toast('Esses dias já estão marcados como folga.'); return; }
  openDlg('Folga para '+q,`<p style="margin:0"><b>${novos.map(dDow).join(', ')}</b></p>${campoMotivo}`,{ok:'Marcar folga',noFocus:true,onOk:async fd=>{ const mo=leMotivo(fd); if(mo.length<3) return 'Escreva um motivo com pelo menos 3 letras.'; let feitos=0;
    try{ for(const k of novos){ await rpc('ponto_adm_folga',{p_func:fid||null,p_de:k,p_ate:k,p_motivo:mo}); feitos++; ui.cs=ui.cs.filter(x=>x!==k); } }catch(e){ await atualiza(); return (feitos?feitos+' de '+novos.length+' marcadas. ':'')+msgErro(e); }
    ui.cs=[]; await atualiza(novos.length===1?'Folga marcada.':'Folgas marcadas.'); return ''; }});
}
function tiraSel(){
  const ids=[], per=[]; ui.cs.forEach(k=>S.folgas.filter(g=>g.de<=k&&g.ate>=k&&(g.funcionario_id||'')===ui.cp).forEach(g=>{ if(ids.indexOf(g.id)<0){ ids.push(g.id); if(g.de!==g.ate) per.push(g); } }));
  confirma('Tirar a folga?',(per.length?'Atenção: '+per.map(g=>esc(g.motivo)+' de '+dShort(g.de)+' a '+dShort(g.ate)).join(' e ')+' sai inteiro, não só o dia escolhido. ':'')+'Esses dias voltam a contar o horário normal.','Tirar folga',async()=>{ for(const id of ids) await rpc('ponto_adm_folga_tirar',{p_id:id}); ui.cs=[]; await atualiza('Folga retirada.'); });
}
/* ----- funcionários ----- */
function vPessoas(){
  const L=S.funcionarios.slice().sort((a,b)=>!!a.desligado_em-!!b.desligado_em);
  return `<div class="page-head"><div><h1>Funcionários</h1></div><button class="btn primary" type="button" data-act="novo">Novo funcionário</button></div>
  <section class="card">${L.length?`<div class="tw"><table><thead><tr><th>Nome</th><th>Função</th><th class="num">Carga semanal</th><th class="num">Salário</th><th class="num">Hora extra</th><th class="num">Banco de horas</th><th></th></tr></thead><tbody>
  ${L.map(f=>`<tr class="${f.desligado_em?'dim':''}"><td><a href="#pessoas/${f.id}">${esc(f.nome)}</a>${f.desligado_em?' (desligado)':''}</td><td>${esc(f.cargo)||'—'}</td><td class="num">${hm(f.carga)}</td><td class="num">${brl(f.salario)}</td><td class="num">${brl(f.valor_extra)}/h</td><td class="num"><span class="${clsS(f.banco)}">${bancoTx(f.banco)}</span></td><td><a class="btn small" href="#pessoas/${f.id}">Abrir</a></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">Nenhum funcionário cadastrado ainda.</p>'}</section>`;
}
function vFicha(){
  const f=pes(ui.ficha); if(!f.id) return '<p class="empty">Funcionário não encontrado.</p>';
  const T=[['dias','Dias'],['resumos','Resumos'],['banco','Banco de horas'],['just','Justificativas'],['ajustes','Correções']], id=f.id;
  return `<a class="btn" href="#pessoas" style="align-self:flex-start">Voltar</a><div class="page-head"><div><h1>${esc(f.nome)}</h1><p>${[f.cargo,'CPF '+fmtCpf(f.cpf)].filter(Boolean).map(esc).join(' · ')}</p></div></div>
  <section class="card"><div class="kv"><div><span>Salário</span>${brl(f.salario)}</div><div><span>Carga semanal</span>${hm(f.carga)}</div><div><span>Hora normal</span>${brl(f.valor_hora)}</div><div><span>Hora extra (+${S.config.adicional}%)</span>${brl(f.valor_extra)}</div><div><span>Banco de horas</span><b class="${clsS(f.banco)}">${bancoTx(f.banco)}</b></div><div><span>WhatsApp</span>${esc(f.telefone)||'Sem número'}</div></div>
    <div class="actions"><button class="btn primary" type="button" data-act="editar" data-f="${id}">Editar cadastro e horário</button>${f.desligado_em?`<button class="btn" type="button" data-act="ativar" data-f="${id}">Reativar</button>`:`<button class="btn" type="button" data-act="acesso" data-f="${id}">Enviar acesso no WhatsApp</button><button class="btn danger" type="button" data-act="desligar" data-f="${id}">Desligar</button>`}</div></section>
  <div class="toggle rol">${T.map(t=>`<button type="button" class="${ui.ft===t[0]?'on':''}" data-act="ft" data-t="${t[0]}">${t[1]}</button>`).join('')}</div>
  <section class="card">${!F?'<p class="empty">Carregando…</p>':({dias:fDias,resumos:fRes,banco:fBanco,just:()=>tabJust(F.justificativas,true),ajustes:fAj})[ui.ft](f)}</section>`;
}
function fDias(f){ return F.dias.length?`<div class="tw"><table><thead><tr><th>Dia</th><th>Situação</th><th>Registros</th><th class="num">Previsto</th><th class="num">Trabalhou</th><th class="num">Saldo</th><th>Observação</th><th></th></tr></thead><tbody>${F.dias.map(d=>`<tr><td>${dDow(d.data)}/${d.data.slice(2,4)}</td><td><span class="pill ${SIT[d.situacao].c}">${SIT[d.situacao].t}</span></td><td>${horas(d)}</td><td class="num">${hm(d.prev)}</td><td class="num">${hm(d.trab)}</td><td class="num">${sal(d.saldo)}</td><td>${esc(obsDia(d,S.config.limite_atraso))}</td><td>${d.fechada?'':`<button class="link" type="button" data-act="corrigir" data-f="${f.id}" data-d="${d.data}">Corrigir</button>`}</td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">O ponto desta pessoa ainda não começou.</p>'; }
function fRes(){ return F.semanas.length?listaR(F.meses,'mes')+listaR(F.semanas,'semana'):'<p class="empty">O primeiro resumo aparece no sábado, depois da saída final.</p>'; }
function fBanco(f){ return `<div class="card-head"><strong class="big-n ${clsS(f.banco)}">${bancoTx(f.banco)}</strong><button class="btn" type="button" data-act="banco" data-f="${f.id}">Lançar no banco</button></div>${F.banco.length?`<ul class="lista">${F.banco.map(b=>`<li class="linha"><div><b>${dBr(b.data)}</b><small>${esc(b.motivo)}</small></div>${sal(b.min)}</li>`).join('')}</ul>`:'<p class="empty">Nenhum movimento ainda.</p>'}`; }
function fAj(){ const h=a=>a.map(x=>x||'—').join(' · '); return F.ajustes.length?`<ul class="lista">${F.ajustes.map(a=>`<li class="linha"><div><b>${dDow(a.data)}</b><small>Antes: ${h(a.antes)}<br>Depois: ${h(a.depois)}<br>Motivo: ${esc(a.motivo)} · ${carBr(a.quando)}</small></div></li>`).join('')}</ul>`:'<p class="empty">Nenhum registro foi corrigido.</p>'; }
function dlgFunc(f){
  const n=!f; f=f||{horario:[null].concat([1,2,3,4,5].map(()=>({e:'08:00',as:'12:00',av:'13:00',s:'17:00'})),[{e:'08:00',as:null,av:null,s:'12:00'}]),conta_desde:hojeS()};
  const ti=(i,k,x)=>`<input type="time" data-h="${k}" data-i="${i}" value="${x&&x[k]||''}" aria-label="${DOW[i]} ${({e:'entrada',as:'saída para o almoço',av:'volta do almoço',s:'saída'})[k]}">`;
  openDlg(n?'Novo funcionário':'Editar '+f.nome.split(' ')[0],`<label class="field">Nome completo<input name="nome" value="${esc(f.nome||'')}" autocomplete="off"></label>
   <div class="row2"><label class="field">CPF (é o login)<input name="cpf" inputmode="numeric" maxlength="14" value="${esc(fmtCpf(f.cpf))}" autocomplete="off"></label><label class="field">${n?'Senha':'Nova senha (vazio mantém a atual)'}<input name="senha" autocomplete="off" autocapitalize="none"></label></div>
   <div class="row2"><label class="field">Função<input name="cargo" value="${esc(f.cargo||'')}"></label><label class="field">WhatsApp com DDD<input name="telefone" inputmode="tel" value="${esc(f.telefone||'')}"></label></div>
   <div class="row2"><label class="field">Salário por mês (R$)<input name="salario" inputmode="decimal" value="${moneyIn(f.salario)}"></label><label class="field">Horas por mês (vazio calcula sozinho)<input name="divisor" inputmode="numeric" value="${f.divisor||''}"></label></div>
   ${n?`<label class="field">Começa a contar em<input type="date" name="conta_desde" min="${hojeS()}" value="${f.conta_desde}"></label>`:''}
   <h3>Horário da semana</h3><p class="muted" style="margin:0;font-size:13px">Deixe a entrada e a saída vazias nos dias de folga. Sem almoço, deixe o almoço vazio.</p>
   <div class="hgrid">${[1,2,3,4,5,6,0].map(i=>`<fieldset><legend>${cap(DOWL[i])}</legend><label>Entrada${ti(i,'e',f.horario[i])}</label><label>Almoço${ti(i,'as',f.horario[i])}</label><label>Volta${ti(i,'av',f.horario[i])}</label><label>Saída${ti(i,'s',f.horario[i])}</label></fieldset>${i===1?'<button class="btn small" type="button" data-act="copia-seg">Copiar segunda para terça a sexta</button>':''}`).join('')}</div>
   <div class="note" id="cargaN"></div>${n?'':'<p class="muted" style="margin:0;font-size:13px">O novo horário vale de hoje em diante. Os dias que já passaram ficam como estavam.</p>'}`,{size:'wide',noFocus:!n,ok:n?'Cadastrar':'Salvar',onOk:async fd=>{
    const nome=fd.get('nome').trim(), cpf=fd.get('cpf').replace(/\D/g,''), sl=parseMoney(fd.get('salario')), dv=fd.get('divisor').trim(), tel=fd.get('telefone').replace(/\D/g,'');
    if(nome.length<2) return 'Digite o nome.'; if(!cpfOk(cpf)) return 'Confira o CPF.'; if(n&&fd.get('senha').length<4) return 'A senha precisa ter pelo menos 4 caracteres.'; if(!sl) return 'Digite o salário.'; if(tel&&(tel.length<10||tel.length>13)) return 'Confira o WhatsApp, com DDD.'; if(dv&&!(+dv>=1&&+dv<=400)) return 'Horas por mês deve ser um número de 1 a 400.';
    const h=leHor(); if(typeof h==='string') return h; if(!h.some(Boolean)) return 'Preencha o horário de pelo menos um dia.';
    const id=await rpc('ponto_adm_salvar',{p:{id:f.id||'',nome:nome,cpf:cpf,senha:fd.get('senha'),cargo:fd.get('cargo'),telefone:tel,salario:sl,divisor:dv,conta_desde:fd.get('conta_desde')||'',horario:h}});
    const sn=fd.get('senha'); await atualiza(n?'':'Cadastro salvo.'); if(sn) setTimeout(()=>dlgAcesso(id,sn),30); return ''; }}); contaCarga();
}
function leHor(){ const h=[null,null,null,null,null,null,null]; for(let i=0;i<7;i++){ const v=k=>document.querySelector(`[data-h="${k}"][data-i="${i}"]`).value||null, x={e:v('e'),as:v('as'),av:v('av'),s:v('s')}; if(!x.e&&!x.s&&!x.as&&!x.av) continue; const D1=cap(DOWL[i]);
  if(!x.e||!x.s) return D1+': preencha a entrada e a saída.'; if(!x.as!==!x.av) return D1+': preencha a saída e a volta do almoço.'; const q=[x.e,x.as,x.av,x.s].filter(Boolean); for(let j=1;j<q.length;j++) if(q[j]<=q[j-1]) return D1+': os horários precisam estar em ordem.'; h[i]=x; } return h; }
function contaCarga(){ const el=$('#cargaN'); if(!el) return; const h=leHor(); if(typeof h==='string'){ el.textContent=h; return; } const c=h.reduce((a,x)=>a+prevDia(x),0), f=$('#dlgF'), sl=parseMoney(f.salario.value), dv=+f.divisor.value||Math.round(c*5/60)||220; el.innerHTML=`Carga semanal: <b>${hm(c)}</b>${sl?`. Hora normal <b>${brl(sl/dv)}</b>, hora extra <b>${brl(sl/dv*(100+S.config.adicional)/100)}</b> (conta com ${dv} horas por mês)`:''}`; }
function dlgAcesso(id,senha){ const f=pes(id); const t=`Olá, ${f.nome.split(' ')[0]}! Este é o seu acesso ao ponto da ${S.config.empresa}.\n\nToque no link para abrir o aplicativo Meu Ponto (na primeira vez, ele mostra como instalar):\n${APPF}\n\nCPF: ${fmtCpf(f.cpf)}\n${senha?'Senha: '+senha:'Senha: a que você recebeu do responsável'}\n\nPara registrar, entre com seu CPF e aponte a câmera para o QR Code do tablet. São quatro registros: chegada, saída para o almoço, volta e saída final.`;
  openDlg('Acesso de '+f.nome.split(' ')[0],`<p style="white-space:pre-wrap;margin:0">${esc(t)}</p>${senha?'':'<p class="muted" style="margin:0;font-size:13px">A senha não fica visível depois de salva. Se a pessoa esqueceu, crie uma nova em Editar cadastro.</p>'}<div class="actions">${f.telefone?`<a class="btn primary" target="_blank" rel="noopener" href="${esc(waLink(f.telefone,t))}">Enviar no WhatsApp</a>`:''}<button class="btn" type="button" data-act="copiar" data-x="${esc(t)}">Copiar</button></div>`); }
function dlgCorrigir(fid,data){
  const f=pes(fid), d=(F&&ui.ficha===fid?F.dias:[]).concat(S.travados.filter(x=>x.funcionario_id===fid)).find(x=>x.data===data); if(!d) return; const c=(k,r)=>`<label class="field">${r}<input type="time" name="${k}" value="${d[k]||''}"></label>`;
  openDlg(f.nome.split(' ')[0]+' · '+dDow(data),`<p style="margin:0">Previsto: <b>${esc(d.folga||txHor(d.previsto))}</b></p><div class="row2 keep">${c('entrada','Entrada')}${c('alm_saida','Saída almoço')}${c('alm_volta','Volta almoço')}${c('saida','Saída final')}</div>
   <label class="check"><input type="checkbox" name="direto"> Trabalhou direto, sem almoço</label><label class="field">Motivo da correção<input name="motivo" placeholder="Ex.: esqueceu de registrar a saída"></label><p class="muted" style="margin:0;font-size:13px">O registro original continua guardado, e a correção fica no histórico com o motivo.</p>`,{ok:'Salvar correção',noFocus:true,onOk:async fd=>{
    const v=k=>fd.get(k)||''; if(!v('entrada')||!v('saida')){ if(data<hojeS()&&v('entrada')) return 'Preencha a entrada e a saída final.'; } if(v('motivo').trim().length<3) return 'Escreva o motivo.';
    if(d.previsto&&d.previsto.as&&v('saida')>d.previsto.av&&!v('alm_saida')&&!fd.get('direto')) return 'Preencha o almoço ou marque que trabalhou direto.';
    await rpc('ponto_adm_corrigir',{p_func:fid,p_data:data,p_entrada:v('entrada'),p_alm_saida:v('alm_saida'),p_alm_volta:v('alm_volta'),p_saida:v('saida'),p_direto:!!fd.get('direto'),p_motivo:v('motivo')}); await atualiza('Correção salva.'); return ''; }});
}
function dlgBanco(fid){ openDlg('Lançar no banco de horas',`<label class="field">O que fazer<select name="s"><option value="1">Somar horas (quita o que deve)</option><option value="-1">Tirar horas (aumenta o que deve)</option></select></label><div class="row2 keep"><label class="field">Horas<input name="h" inputmode="numeric"></label><label class="field">Minutos<input name="m" inputmode="numeric"></label></div><label class="field">Motivo<input name="mo" placeholder="Ex.: compensou no feriado"></label>`,{ok:'Lançar',onOk:async fd=>{ const t=parseInt0(fd.get('h'))*60+parseInt0(fd.get('m')); if(!t) return 'Digite as horas ou os minutos.'; if(fd.get('mo').trim().length<3) return 'Escreva o motivo.'; await rpc('ponto_adm_banco',{p_func:fid,p_min:t*+fd.get('s'),p_motivo:fd.get('mo')}); await atualiza('Lançado no banco de horas.'); return ''; }}); }
/* ----- resumos ----- */
function listaR(L,t){ return `<h2>${t==='mes'?'Meses':'Semanas'}</h2>${L.length?`<ul class="lista">${L.map(r=>`<li><button type="button" data-act="abre-res" data-t="${t}" data-id="${r.id}"><span><b>${esc(r.nome)}</b><small>${t==='mes'?mesBR(r.mes):semBR(r)} · ${r.enviado_em?'enviado':'falta enviar'}</small></span><span class="r">${sal(r.saldo)}<small>${r.valor?brl(r.valor):r.saldo<0?'banco de horas':''}</small></span></button></li>`).join('')}</ul>`:'<p class="empty">Nenhum ainda.</p>'}`; }
function vResumos(){
  const t=ui.rt==='meses'?'mes':'semana', L=S[ui.rt].filter(r=>ui.rf==='todos'||(ui.rf==='enviar'?!r.enviado_em:r.funcionario_id===ui.rf)), tot=L.reduce((a,r)=>a+r.valor,0);
  return `<h1>Resumos</h1><div class="toggle"><button type="button" class="${t==='semana'?'on':''}" data-act="rt" data-t="semanas">Semanas</button><button type="button" class="${t==='mes'?'on':''}" data-act="rt" data-t="meses">Meses</button></div>
  <section class="card"><label class="field">Mostrar<select id="rf">${[['todos','Todos'],['enviar','Só os que falta enviar']].concat(S.funcionarios.map(f=>[f.id,f.nome])).map(o=>`<option value="${o[0]}" ${o[0]===ui.rf?'selected':''}>${esc(o[1])}</option>`).join('')}</select></label>
  ${listaR(L,t)}${L.length?`<div class="sumline"><span>Horas extras desta lista</span><span>${brl(tot)}</span></div>`:'<p class="muted" style="margin:0">O resumo da semana fecha no sábado, na saída final de cada pessoa. O do mês fecha com o último sábado.</p>'}</section>`;
}
function vRes(){ const r=achaR(ui.res.t,ui.res.id); if(!r) return ''; const f=pes(r.funcionario_id), b=(a,x,c)=>`<button class="btn ${c||''}" type="button" data-act="r-${a}" data-t="${ui.res.t}" data-id="${r.id}">${x}</button>`;
  return `<button class="btn" type="button" data-act="volta-res" style="align-self:flex-start">Voltar</button><p class="muted" style="margin:0">${r.enviado_em?'Enviado em '+carBr(r.enviado_em):'Ainda não enviado'}${f.telefone?'':'. Cadastre o WhatsApp da pessoa para enviar.'}</p>
  <div class="actions">${f.telefone?`<a class="btn primary" target="_blank" rel="noopener" data-act="zap" data-t="${ui.res.t}" data-id="${r.id}" href="${esc(waLink(f.telefone,textoResumo(r,ui.res.t)))}">Enviar no WhatsApp de ${esc(f.nome.split(' ')[0])}</a>`:''}${b('zap','Enviar a foto')}${b('foto','Baixar foto')}${b('pdf','Baixar PDF')}</div><div data-res="${ui.res.t}" data-id="${r.id}"></div>`; }
/* ----- justificativas ----- */
function tabJust(L,sf){ return L.length?`<ul class="dias">${L.map(j=>`<li><div><b>${sf?'':esc(pes(j.funcionario_id).nome)+' · '}${dDow(j.data)}</b><span class="pill ${JST[j.situacao].c}">${j.situacao==='pendente'?'Para decidir':JST[j.situacao].t}</span></div><div><span><b>${JTP[j.tipo]}</b><br>${esc(j.texto)||'Sem texto'}<br><small class="muted">Enviada em ${carBr(j.criado_em)}</small></span></div>
  <div class="actions">${j.anexo_mime?`<button class="btn small" type="button" data-act="anexo" data-id="${j.id}">Ver anexo</button>`:''}${j.situacao==='pendente'?`<button class="btn small primary" type="button" data-act="decidir" data-id="${j.id}" data-v="1">Abonar</button><button class="btn small" type="button" data-act="decidir" data-id="${j.id}" data-v="">Só dar ciência</button>`:''}</div></li>`).join('')}</ul>`:'<p class="empty">Nada por aqui.</p>'; }
function vJust(){ return `<h1>Justificativas</h1><p class="muted" style="margin:0"><b>Abonar</b> devolve o tempo do atraso ou da falta. <b>Só dar ciência</b> registra que você viu, e o tempo continua descontado.</p><div class="toggle"><button type="button" class="${ui.jv==='pendente'?'on':''}" data-act="jv" data-t="pendente">Para decidir</button><button type="button" class="${ui.jv==='pendente'?'':'on'}" data-act="jv" data-t="todas">Decididas</button></div><section class="card">${tabJust(S.justificativas.filter(j=>(j.situacao==='pendente')===(ui.jv==='pendente')))}</section>`; }
async function verAnexo(id){ const a=await rpc('ponto_adm_anexo',{p_id:id}); if(/^image/.test(a.mime)) openDlg(a.nome,`<img class="resumo-img" src="data:${esc(a.mime)};base64,${a.dados}" alt="Anexo enviado"><div class="actions"><button class="btn" type="button" id="bxA">Baixar</button></div>`,{size:'wide'}); else openDlg('Documento em PDF',`<p style="margin:0">${esc(a.nome)}</p><div class="actions"><button class="btn primary" type="button" id="bxA">Baixar para abrir</button></div>`);
  $('#bxA').onclick=()=>baixa(a.dados,'atestado-'+id.slice(0,8)+({'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'}[a.mime]||'.pdf'),a.mime).catch(e=>toast(msgErro(e))); }
/* ----- ajustes ----- */
function vAjustes(){
  const c=S.config, vis=t=>!t.conectado?(t.codigo?'Aguardando o código '+t.codigo.replace(/(\d{4})/,'$1 '):'Código vencido'):t.visto_ha<90?'Conectado agora':'Sem sinal há '+(t.visto_ha<3600?Math.round(t.visto_ha/60)+' min':hm(t.visto_ha/60));
  return `<h1>Ajustes</h1><div class="cfg"><section class="card"><div class="card-head"><h2>Tablet do QR Code</h2><button class="btn primary" type="button" data-act="tablet">Conectar tablet</button></div>${S.tablets.length?`<ul class="lista">${S.tablets.map(t=>`<li class="linha"><div><b>${esc(t.nome)}</b><small>${vis(t)}</small></div><button class="btn small danger" type="button" data-act="tab-tirar" data-id="${t.id}">Desconectar</button></li>`).join('')}</ul>`:'<p class="empty">Nenhum tablet conectado.</p>'}</section>
  <section class="card"><h2>Regras das contas</h2><form id="cfgF" novalidate><label class="field">Adicional da hora extra (%)<input name="adicional" inputmode="numeric" value="${c.adicional}"></label><label class="field">Atraso que exige justificativa (minutos)<input name="limite_atraso" inputmode="numeric" value="${c.limite_atraso}"></label><label class="field">Tolerância por dia (minutos)<input name="tolerancia" inputmode="numeric" value="${c.tolerancia}"></label><p class="muted" style="margin:0;font-size:13px">Diferença do dia até a tolerância conta como zero. Com 0, conta minuto a minuto. As semanas fechadas não mudam.</p><p class="form-err" role="alert"></p><button class="btn primary" type="submit">Salvar regras</button></form></section>
  <section class="card"><h2>Feriados, folgas e férias</h2><p class="muted" style="margin:0">Agora ficam no calendário.</p><a class="btn" href="#calendario">Abrir calendário</a></section></div>`;
}
function dlgFolga(){ openDlg('Férias ou período de folga',`<label class="field">Para quem<select name="f"><option value="">Todos</option>${ativos().map(f=>`<option value="${f.id}" ${f.id===ui.cp?'selected':''}>${esc(f.nome)}</option>`).join('')}</select></label><div class="row2 keep"><label class="field">De<input type="date" name="de" value="${hojeS()}"></label><label class="field">Até<input type="date" name="ate" value="${hojeS()}"></label></div>${campoMotivo}`,{ok:'Marcar período',noFocus:true,onOk:async fd=>{ const mo=leMotivo(fd); if(mo.length<3) return 'Escreva um motivo com pelo menos 3 letras.'; await rpc('ponto_adm_folga',{p_func:fd.get('f')||null,p_de:fd.get('de')||null,p_ate:fd.get('ate')||null,p_motivo:mo}); await atualiza('Período marcado.'); return ''; }}); }
const confirma=(t,x,ok,fn)=>openDlg(t,`<p style="margin:0">${x}</p>`,{ok:ok,onOk:async()=>{ await fn(); return ''; }});
document.addEventListener('submit',async ev=>{
  const f=ev.target; if(f.id!=='loginF'&&f.id!=='cfgF') return; ev.preventDefault(); const er=f.querySelector('.form-err'), bt=f.querySelector('[type=submit]'); er.textContent=''; bt.disabled=true;
  try{ if(f.id==='loginF'){ let u=f.u.value.trim().toLowerCase(); if(!u||!f.p.value) er.textContent='Digite o usuário e a senha.'; else { if(u.indexOf('@')<0) u+='@'+DOMINIO_ADM; const r=await sb.auth.signInWithPassword({email:u,password:f.p.value}); if(r.error) er.textContent=/invalid/i.test(r.error.message)?'Usuário ou senha incorretos.':msgErro(r.error); else { usuario=r.data.user; erro=''; await entrar(); } } }
    else { const v={}; for(const [k,a,b] of [['adicional',0,300],['limite_atraso',1,240],['tolerancia',0,60]]){ const t=f[k].value.trim(); if(!/^\d+$/.test(t)||+t<a||+t>b){ er.textContent=({adicional:'O adicional',limite_atraso:'O atraso',tolerancia:'A tolerância'})[k]+` deve ser um número de ${a} a ${b}.`; bt.disabled=false; return; } v[k]=+t; } await rpc('ponto_adm_config',{p:v}); await atualiza('Regras salvas.'); }
  }catch(e){ er.textContent=msgErro(e); } bt.disabled=false;
});
document.addEventListener('input',ev=>{ const t=ev.target; if(t.name==='cpf') t.value=fmtCpf(t.value); if(t.closest('#dlgF')) contaCarga(); });
document.addEventListener('change',ev=>{ if(ev.target.id==='rf'){ ui.rf=ev.target.value; render(); } if(ev.target.id==='cp'){ ui.cp=ev.target.value; ui.cs=[]; render(); } });
document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-act]'); if(!b) return; const a=b.dataset.act, t=b.dataset.t, id=b.dataset.id, f=b.dataset.f;
  try{
    if(a==='sair'){ await sb.auth.signOut({scope:'local'}); S=null; F=null; estado='login'; render(); }
    else if(a==='denovo') entrar(); else if(a==='atualizar') await atualiza();
    else if(a==='novo') dlgFunc(); else if(a==='editar') dlgFunc(pes(f)); else if(a==='acesso') dlgAcesso(f);
    else if(a==='copia-seg'){ for(const k of ['e','as','av','s']) for(const i of [2,3,4,5]) document.querySelector(`[data-h="${k}"][data-i="${i}"]`).value=document.querySelector(`[data-h="${k}"][data-i="1"]`).value; contaCarga(); }
    else if(a==='corrigir') dlgCorrigir(f,b.dataset.d); else if(a==='banco') dlgBanco(f); else if(a==='copiar') copyText(b.dataset.x,b);
    else if(a==='desligar') confirma('Desligar '+pes(f).nome.split(' ')[0]+'?','A pessoa perde o acesso e para de contar horas. Todo o histórico continua guardado.','Desligar',async()=>{ await rpc('ponto_adm_ativar',{p_func:f,p_ativo:false}); await atualiza('Funcionário desligado.'); });
    else if(a==='ativar'){ await rpc('ponto_adm_ativar',{p_func:f,p_ativo:true}); await atualiza('Reativado. Volta a contar a partir de hoje.'); }
    else if(a==='ft'){ ui.ft=t; render(); } else if(a==='rt'){ ui.rt=t; render(); } else if(a==='jv'){ ui.jv=t; render(); }
    else if(a==='abre-res'){ ui.res={t:t,id:id}; render(); window.scrollTo(0,0); } else if(a==='volta-res'){ ui.res=null; render(); }
    else if(a==='zap'){ rpc('ponto_adm_enviado',{p_tipo:t,p_id:id}).then(()=>atualiza('Marcado como enviado.'),e=>toast(msgErro(e))); }
    else if(/^r-/.test(a)){ b.disabled=true; await acaoResumo(a.slice(2),achaR(t,id),t); b.disabled=false; }
    else if(a==='decidir'){ await rpc('ponto_adm_decidir',{p_id:id,p_abonar:!!b.dataset.v}); await atualiza(b.dataset.v?'Abonada.':'Ciência registrada.'); }
    else if(a==='anexo') await verAnexo(id);
    else if(a==='folga-hoje') dlgMarca(f,[hojeS()]);
    else if(a==='cal-dia'){ const k=b.dataset.d, i=ui.cs.indexOf(k); if(i<0&&semFechada(k,ui.cp)){ toast('Essa semana já foi fechada e não muda mais.'); return; } if(i<0) ui.cs.push(k); else ui.cs.splice(i,1); render(); const x=document.querySelector(`[data-d="${k}"].cd`); if(x) x.focus({preventScroll:true}); }
    else if(a==='cal-mes'){ ui.cm=mudaMes(ui.cm,+b.dataset.n); ui.cs=[]; render(); } else if(a==='cal-limpa'){ ui.cs=[]; render(); }
    else if(a==='cal-marca') dlgMarca(ui.cp,ui.cs); else if(a==='cal-tira') tiraSel();
    else if(a==='folga') dlgFolga(); else if(a==='folga-tirar') confirma('Tirar esta folga?','Os dias que ainda não fecharam voltam a contar o horário normal.','Tirar',async()=>{ await rpc('ponto_adm_folga_tirar',{p_id:id}); await atualiza('Folga retirada.'); });
    else if(a==='tablet'){ const c=await rpc('ponto_adm_tablet',{p_nome:'Tablet da empresa'}); aoFecharDlg=()=>atualiza(); openDlg('Conectar tablet',`<p style="margin:0">No tablet, abra o aplicativo <b>Ponto Tablet</b> e digite este código. Ele vale por 15 minutos e só uma vez.</p><p class="codigo">${c.slice(0,4)} ${c.slice(4)}</p>`); }
    else if(a==='tab-tirar') confirma('Desconectar o tablet?','O QR Code dele para de funcionar na hora.','Desconectar',async()=>{ await rpc('ponto_adm_tablet_tirar',{p_id:id}); await atualiza('Tablet desconectado.'); });
  }catch(e){ b.disabled=false; toast(msgErro(e)); }
});
window.addEventListener('hashchange',()=>{ if(estado==='ok') rota(); });
const quieto=()=>estado==='ok'&&!document.hidden&&$('#dlg').hidden&&!ui.res;
setInterval(()=>{ if(quieto()&&ui.v==='hoje') carrega().then(()=>{ if(quieto()&&ui.v==='hoje') render(); },()=>{}); },30000);
document.addEventListener('visibilitychange',()=>{ if(quieto()&&ui.v!=='ajustes') atualiza(); });
iniciar();
