/* =========================== APP DO FUNCIONÁRIO =========================== */
const sb=semConfig()?null:window.supabase.createClient(CFG.url,CFG.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const guarda=(k,v)=>{ try{ v?localStorage.setItem(k,v):localStorage.removeItem(k); }catch(e){} }, pega=k=>{ try{ return localStorage.getItem(k)||''; }catch(e){ return ''; } };
let token=pega('ponto-token'), D=null, erroCarga='', dif=0;
const ui={v:'inicio',aviso:'',rec:null,res:null,anexo:null};
async function rpc(fn,args){ const r=await sb.rpc(fn,args||{}); if(r.error){ if(/SESSAO_INVALIDA/.test(r.error.message||'')){ sair('Sua sessão terminou. Entre de novo.'); throw new Error('SESSAO'); } throw r.error; } return r.data; }
function recebe(d){ D=d; dif=new Date(d.agora.replace(' ','T')).getTime()-Date.now(); }
async function carrega(){ erroCarga=''; try{ recebe(await rpc('ponto_dados',{p_token:token})); }catch(e){ if(e.message!=='SESSAO') erroCarga=msgErro(e); } }
function sair(msg){ if(token) sb.rpc('ponto_sair',{p_token:token}).then(()=>{},()=>{}); token=''; D=null; ui.rec=null; ui.res=null; ui.v='inicio'; guarda('ponto-token',''); ui.aviso=msg||''; if(location.hash) history.replaceState(null,'',location.pathname); render(); }
const ABAS=[['inicio','Início'],['semana','Semana'],['resumos','Resumos'],['justificativas','Justificativas']];
async function rota(){ const h=location.hash.slice(1); ui.v=ABAS.some(a=>a[0]===h)?h:'inicio'; ui.res=null; if(token&&!ui.rec){ render(); await carrega(); } render(); }
function render(){
  const ok=!!token&&!!D; $('#whoBox').hidden=!ok; $('#whoName').textContent=ok?D.func.nome.split(' ')[0]:'';
  const trava=ok&&(ui.rec||D.pendencias.length), sn=$('#subnav'); sn.hidden=!ok||!!trava;
  if(ok) sn.innerHTML=ABAS.map(v=>`<a href="#${v[0]}" class="${v[0]===ui.v?'on':''}">${v[1]}</a>`).join('');
  const app=$('#app');
  if(semConfig()) app.innerHTML='<div class="loading"><p>Sistema ainda não configurado.</p></div>';
  else if(!token) app.innerHTML=vLogin();
  else if(!D) app.innerHTML=`<div class="loading">${erroCarga?`<p class="bad-t">${esc(erroCarga)}</p><button class="btn" type="button" data-act="recarregar">Tentar de novo</button>`:'<p>Carregando…</p>'}</div>`;
  else if(D.pendencias.length) app.innerHTML=vPendente(D.pendencias[0]);
  else if(ui.rec) app.innerHTML=vRecibo();
  else app.innerHTML=(erroCarga?`<div class="warnbox">${esc(erroCarga)}</div>`:'')+(ui.res?vResumo():({inicio:vInicio,semana:vSemana,resumos:vResumos,justificativas:vJust})[ui.v]());
  labelTables(app); document.querySelectorAll('[data-res]').forEach(el=>{ const x=acha(el.dataset.res,el.dataset.id); if(x) mostraResumo(el,x,el.dataset.res); }); tique();
}
const acha=(t,id)=>(t==='mes'?D.meses:D.semanas).find(x=>x.id===id);
function vLogin(){ return `<div class="auth"><section class="card auth-card"><div class="brand-big">${LOGO}<div><b>JAPINHA <em>SAN</em></b><span>Ponto do funcionário</span></div></div>
  ${ui.aviso?`<div class="note">${esc(ui.aviso)}</div>`:''}<form id="loginF" novalidate>
  <label class="field">CPF<input name="cpf" inputmode="numeric" autocomplete="username" maxlength="14" value="${esc(fmtCpf(pega('ponto-cpf')))}"></label>
  <label class="field">Senha<input name="p" type="password" autocomplete="current-password"></label><p class="form-err" role="alert"></p><button class="btn-big" type="submit">Entrar</button></form>
  <p class="muted" style="font-size:13px">Esqueceu a senha? Peça uma nova ao responsável.</p></section></div>`; }
function proximos(h){ if(!h) return []; if(!h.entrada) return ['entrada']; if(h.saida) return []; if(!h.alm_saida) return h.previsto&&h.previsto.as?['alm_saida','saida']:['saida','alm_saida']; if(!h.alm_volta) return ['alm_volta']; return ['saida']; }
const ACAO={entrada:'Registrar entrada',alm_saida:'Sair para o almoço',alm_volta:'Voltar do almoço',saida:'Encerrar o dia'};
function marcas(h){ const L=['entrada','alm_saida','alm_volta','saida'].filter(k=>h&&h[k]); return L.length?`<ul class="daymarks">${L.map(k=>`<li><b>${h[k]}</b>${NOMET[k]}</li>`).join('')}</ul>`:''; }
function vInicio(){
  const h=D.hoje, px=proximos(h), s=h?h.situacao:'folga';
  const tit=!h?'Seu ponto ainda não começou':h.saida?'Dia encerrado':s==='trabalhando'?'Trabalhando':s==='almoco'?'No almoço':s==='folga'?'Hoje é sua folga':'Pronto para começar';
  return `<section class="pcard ${s}"><span class="muted-k">${cap(DOWL[pKey(D.agora).getDay()])}, ${dBr(D.agora)}</span><h1>${tit}</h1>
    ${h&&h.entrada?`<div class="cron" id="cron">${hm(h.trab)}</div>`:''}${h&&!h.entrada&&h.previsto?`<p>Seu horário hoje: <b>${txHor(h.previsto)}</b></p>`:''}${h&&h.folga?`<p>${esc(h.folga)}</p>`:''}
    ${marcas(h)}
    ${px[0]?`<button class="btn-big" type="button" data-act="ler" data-t="${px[0]}">${ACAO[px[0]]}</button><p class="muted-k">Aponte a câmera para o QR Code do tablet da empresa.</p>`:''}
    ${px[1]?`<button class="link-k" type="button" data-act="${px[1]==='saida'?'ler-fim':'ler'}" data-t="${px[1]}">${px[1]==='saida'?'Encerrar o dia agora, sem almoço':ACAO[px[1]]}</button>`:''}</section>
  ${h&&h.saida?cardDia(h,D.hoje_valor):''}
  ${D.travados.length?`<div class="warnbox">${D.travados.map(d=>`${dDow(d.data)}: ${d.situacao==='incompleto'?'faltou um registro':'sem almoço registrado'}.`).join(' ')} Fale com o responsável para corrigir; a semana só fecha depois disso.</div>`:''}
  <section class="card"><div class="card-head"><h2>Sua carga horária</h2><strong class="big-n">${hm(D.func.carga)}<small> por semana</small></strong></div>
    <ul class="hor">${[1,2,3,4,5,6,0].map(i=>{ const x=D.func.horario[i]; return `<li class="${pKey(D.agora).getDay()===i?'hj':''} ${x?'':'off'}"><b>${DOW[i]}</b><span>${txHor(x)}</span><span>${x?hm(prevDia(x)):''}</span></li>`; }).join('')}</ul></section>
  ${(D.folgas||[]).length?`<section class="card"><h2>Próximas folgas</h2><ul class="lista">${D.folgas.map(g=>`<li class="linha"><b>${g.de===g.ate?dDow(g.de):dShort(g.de)+' a '+dShort(g.ate)}</b><span>${esc(g.motivo)}</span></li>`).join('')}</ul></section>`:''}
  <section class="card"><div class="card-head"><h2>Banco de horas</h2><strong class="big-n ${clsS(D.banco)}">${bancoTx(D.banco)}</strong></div></section>`;
}
function cardDia(h,valor){
  const n=h.saldo; return `<section class="card"><h2>Resumo de hoje</h2><div class="saldo ${n>0?'pos':n<0?'neg':''}"><span>${n>0?'Saldo positivo':n<0?'Saldo negativo':'Horário cumprido'}</span><b>${n?hm(n,1):'0h00'}</b>
    <small>${n>0?'Hora extra de hoje: '+brl(valor):n<0?'Essas horas vão para o saldo da semana e, se ela fechar negativa, para o banco de horas.':'Nada a mais e nada a menos.'}</small></div>
    <div class="kv"><div><span>Previsto</span>${hm(h.prev)}</div><div><span>Trabalhado</span>${hm(h.trab)}</div></div>${n>0?'<p class="muted" style="margin:0;font-size:13px">O valor final sai no sábado, somando a semana toda e abatendo o que houver no banco de horas.</p>':''}</section>`;
}
function vRecibo(){
  const r=ui.rec, h=D.hoje, fim=r.tipo==='alm_saida'||r.tipo==='saida', sem=r.fechou_semana&&D.semanas[0];
  return `<section class="receipt"><div class="ok-line"><span aria-hidden="true">✓</span>${NOMET[r.tipo]} às ${r.hora}</div>
    <p style="margin:0">${r.tipo==='entrada'?'Seu horário de trabalho começou a contar.':r.tipo==='alm_volta'?'A contagem voltou. Bom trabalho!':r.tipo==='alm_saida'?'A contagem parou. Quando voltar, entre de novo e leia o QR Code.':'Contagem encerrada. Bom descanso!'}</p>${marcas(h)}</section>
    ${r.tipo==='saida'?cardDia(h,D.hoje_valor):''}
    ${sem?`<section class="card"><h2>Resumo da semana</h2><div data-res="semana" data-id="${sem.id}"></div>${botoesR('semana',sem.id)}</section>`:''}
    ${r.tipo==='saida'&&!sem&&pKey(D.agora).getDay()===6?'<div class="warnbox">A semana ainda não fechou porque há um dia para o responsável conferir.</div>':''}
    <button class="btn-big" type="button" data-act="${fim?'sair':'fecha-rec'}">${fim?'Sair do aplicativo':'Ver minha tela'}</button>${fim?'<button class="btn-big alt" type="button" data-act="fecha-rec">Continuar vendo</button>':''}`;
}
const botoesR=(t,id)=>`<div class="actions"><button class="btn" type="button" data-act="r-foto" data-t="${t}" data-id="${id}">Baixar foto</button><button class="btn" type="button" data-act="r-pdf" data-t="${t}" data-id="${id}">Baixar PDF</button><button class="btn primary" type="button" data-act="r-zap" data-t="${t}" data-id="${id}">Enviar no WhatsApp</button></div>`;
const folgaF=k=>{ const g=(D.folgas||[]).find(x=>x.de<=k&&x.ate>=k); return g?g.motivo:''; };
function vSemana(){
  const s=D.semana, map={}, fe=D.semanas.find(x=>x.inicio===s.inicio); s.dias.forEach(d=>{ map[d.data]=d; }); const hj=D.agora.slice(0,10);
  return `<div class="page-head"><div><h1>Semana ${dShort(s.inicio)} a ${dShort(s.fim)}</h1><p>${fe?'Semana fechada. O resumo está em Resumos.':'Parcial. O resumo fecha no sábado, na saída final.'}</p></div></div>
  <div class="tiles"><div class="tile"><b class="${clsS(s.saldo)}">${s.saldo?hm(s.saldo,1):'0h00'}</b><span>${fe?'Saldo da semana':'Saldo até agora'}</span></div><div class="tile"><b>${brl(fe?fe.valor:s.valor)}</b><span>${fe?'Hora extra a receber':'Hora extra até agora'}</span></div></div>
  <ul class="dias">${[0,1,2,3,4,5,6].map(i=>{ const k=addDays(s.inicio,i), d=map[k]; if(!d) return `<li class="off"><div><b>${dDow(k)}</b><span>${k>hj?esc(folgaF(k)||txHor(D.func.horario[i])):'—'}</span></div></li>`;
    const ob=obsDia(d,D.limite_atraso); return `<li><div><b>${dDow(k)}</b><span class="pill ${SIT[d.situacao].c}">${SIT[d.situacao].t}</span></div>${d.entrada?`<div><span>${[d.entrada,d.alm_saida,d.alm_volta,d.saida].filter(Boolean).join(' · ')}</span><span>${hm(d.trab)}</span></div>`:''}${['fechado','falta','conferir'].indexOf(d.situacao)>=0?`<div><span>${esc(ob)}</span><b class="${clsS(d.saldo)}">${d.saldo?hm(d.saldo,1):'0h00'}</b></div>`:''}</li>`; }).join('')}</ul>`;
}
function vResumos(){
  const item=(t,r)=>`<li><button type="button" data-act="abre-res" data-t="${t}" data-id="${r.id}"><span><b>${t==='mes'?mesBR(r.mes):semBR(r)}</b><small>${hm(r.trab)} trabalhadas de ${hm(r.prev)}</small></span><span class="r"><b class="${clsS(r.saldo)}">${r.saldo?hm(r.saldo,1):'0h00'}</b><small>${r.valor?brl(r.valor):r.saldo<0?'banco de horas':''}</small></span></button></li>`;
  return `<h1>Resumos</h1><section class="card"><h2>Meses</h2>${D.meses.length?`<ul class="lista">${D.meses.map(r=>item('mes',r)).join('')}</ul>`:'<p class="empty">O primeiro resumo do mês aparece depois do último sábado do mês.</p>'}</section>
  <section class="card"><h2>Semanas</h2>${D.semanas.length?`<ul class="lista">${D.semanas.map(r=>item('semana',r)).join('')}</ul>`:'<p class="empty">O primeiro resumo aparece no sábado, depois da saída final.</p>'}</section>`;
}
function vResumo(){ return `<button class="btn" type="button" data-act="volta-res" style="align-self:flex-start">Voltar</button><div data-res="${ui.res.t}" data-id="${ui.res.id}"></div>${botoesR(ui.res.t,ui.res.id)}`; }
function vJust(){
  return `<h1>Justificativas</h1>${D.faltas.length?`<section class="card"><h2>Faltas sem justificativa</h2><ul class="lista">${D.faltas.map(k=>`<li class="linha"><b>${dDow(k)}</b><button class="btn small" type="button" data-act="just-falta" data-d="${k}">Justificar</button></li>`).join('')}</ul></section>`:''}
  <section class="card"><h2>Enviadas</h2>${D.justificativas.length?`<ul class="dias">${D.justificativas.map(j=>`<li><div><b>${dDow(j.data)} · ${JTP[j.tipo]}</b></div><div><span>${esc(j.texto)||'Só documento'}${j.anexo_nome?'<br>Anexo: '+esc(j.anexo_nome):''}</span><span class="pill ${JST[j.situacao].c}">${JST[j.situacao].t}</span></div>${j.situacao!=='abonada'?`<div><button class="link" type="button" data-act="just-mais" data-d="${j.data}" data-t="${j.tipo}">Enviar mais um documento</button></div>`:''}</li>`).join('')}</ul>`:'<p class="empty">Nenhuma justificativa enviada.</p>'}</section>`;
}
const camposJ=`<label class="field">O que aconteceu?<textarea name="tx" placeholder="Ex.: ônibus quebrou, consulta médica…"></textarea></label>
  <label class="btn anexo">Anexar foto ou PDF (atestado)<input type="file" name="arq" accept="image/*,application/pdf" hidden></label><p class="muted" id="anexoN" style="margin:0;font-size:13px">Preencha o motivo, anexe um documento ou os dois.</p>`;
function vPendente(p){ return `<section class="card"><span class="pill bad" style="align-self:flex-start">Justificativa obrigatória</span><h1>${JTP[p.tipo]}: ${hm(p.min)}</h1><p style="margin:0">${dDow(p.data)}. Seu registro já foi salvo e a hora está contando. Para continuar usando o ponto, explique o atraso.</p>
  <form id="justF" data-d="${p.data}" data-t="${p.tipo}" novalidate>${camposJ}<p class="form-err" role="alert"></p><button class="btn-big" type="submit">Enviar justificativa</button></form></section>`; }
function dlgJust(d,t){ ui.anexo=null; openDlg(JTP[t]+' · '+dDow(d),camposJ,{ok:'Enviar',noFocus:true,onOk:f=>enviaJust(d,t,f.get('tx'))}); }
async function enviaJust(d,t,tx){
  if(String(tx||'').trim().length<5&&!ui.anexo) return 'Escreva o motivo ou anexe um documento.';
  const a=ui.anexo||{}; const r=await rpc('ponto_justificar',{p_token:token,p_data:d,p_tipo:t,p_texto:tx||'',p_anexo_nome:a.nome||null,p_anexo_mime:a.mime||null,p_anexo:a.dados||null});
  if(!r.ok) return r.msg; ui.anexo=null; recebe(r.dados); toast('Justificativa enviada.'); render(); return '';
}
/* foto grande é reduzida antes de enviar */
function lerArquivo(f){ return new Promise((ok,no)=>{ const rd=new FileReader(); rd.onerror=()=>no(new Error('Não consegui ler o arquivo.')); rd.onload=()=>{
  if(f.type==='application/pdf'){ if(f.size>3*1024*1024) return no(new Error('O PDF passa de 3 MB. Envie uma foto do documento.')); return ok({nome:f.name,mime:f.type,dados:b64(rd.result)}); }
  const im=new Image(); im.onerror=()=>no(new Error('Anexe uma foto ou um PDF.')); im.onload=()=>{ const k=Math.min(1,1600/Math.max(im.width,im.height)), c=document.createElement('canvas'); c.width=Math.round(im.width*k); c.height=Math.round(im.height*k); const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(im,0,0,c.width,c.height); ok({nome:f.name.replace(/\.\w+$/,'')+'.jpg',mime:'image/jpeg',dados:b64(c.toDataURL('image/jpeg',.82))}); }; im.src=rd.result; }; rd.readAsDataURL(f); }); }
/* ----- leitor do QR Code ----- */
let cam=null;
function fechaCam(){ if(!cam) return; cam.on=false; if(cam.st) cam.st.getTracks().forEach(t=>t.stop()); cam.el.remove(); cam=null; }
async function abreCam(tipo){
  fechaCam(); const el=document.createElement('div'); el.className='cam'; el.innerHTML=`<video playsinline muted></video><div class="mira" aria-hidden="true"></div><div class="cam-top"><b>${ACAO[tipo]}</b><p id="camMsg" role="status">Aponte para o QR Code do tablet</p></div><button class="btn-big" type="button" data-act="fecha-cam">Cancelar</button>`; document.body.appendChild(el);
  const eu=cam={el:el,on:true,st:null}, msg=(t,r)=>{ const m=el.querySelector('#camMsg'); m.textContent=t; m.className=r?'ruim':''; };
  try{ if(!navigator.mediaDevices) throw new Error('sem'); const st=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false}); if(!eu.on){ st.getTracks().forEach(t=>t.stop()); return; } eu.st=st; }
  catch(e){ msg(/NotAllowed|Permission/i.test(e.name+e.message)?'A câmera está bloqueada. Libere a câmera para este aplicativo nas configurações do celular e tente de novo.':'Não consegui abrir a câmera deste aparelho.',true); return; }
  const v=el.querySelector('video'); v.srcObject=eu.st; try{ await v.play(); }catch(e){}
  const c=document.createElement('canvas'), g=c.getContext('2d',{willReadFrequently:true}); let pausa=0;
  const passo=async()=>{ if(!eu.on) return;
    if(v.readyState>=2&&Date.now()>pausa){ const k=Math.min(1,720/Math.max(v.videoWidth,v.videoHeight)); c.width=v.videoWidth*k|0; c.height=v.videoHeight*k|0; g.drawImage(v,0,0,c.width,c.height);
      const q=window.jsQR(g.getImageData(0,0,c.width,c.height).data,c.width,c.height,{inversionAttempts:'dontInvert'});
      if(q&&q.data){ msg('Registrando…'); try{ const r=await rpc('ponto_bater',{p_token:token,p_qr:q.data,p_tipo:tipo}); if(!eu.on) return;
          if(r.ok){ fechaCam(); if(navigator.vibrate) navigator.vibrate(120); ui.rec=r; recebe(r.dados); render(); window.scrollTo(0,0); return; }
          if(r.erro){ fechaCam(); toast(r.msg); await carrega(); render(); return; } msg(r.msg,true); }catch(e){ if(e.message==='SESSAO'){ fechaCam(); return; } msg(msgErro(e),true); } pausa=Date.now()+1800; } }
    setTimeout(passo,120); }; passo();
}
/* ----- cronômetro ----- */
function tique(){ const el=$('#cron'); if(!el||!D||!D.hoje) return; const h=D.hoje, a=new Date(Date.now()+dif), s=a.getHours()*3600+a.getMinutes()*60+a.getSeconds(); let t=h.trab*60; if(h.situacao==='trabalhando') t=(h.alm_volta?h.trab*60+s-mm(h.alm_volta)*60:s-mm(h.entrada)*60); t=Math.max(0,t); el.textContent=pad(Math.floor(t/3600))+':'+pad(Math.floor(t/60)%60)+':'+pad(t%60); }
setInterval(tique,1000);
document.addEventListener('submit',async ev=>{
  const f=ev.target; if(f.id!=='loginF'&&f.id!=='justF') return; ev.preventDefault(); const er=f.querySelector('.form-err'), bt=f.querySelector('[type=submit]'); er.textContent=''; bt.disabled=true;
  try{ if(f.id==='justF'){ const e=await enviaJust(f.dataset.d,f.dataset.t,f.tx.value); if(e) er.textContent=e; }
    else { const cpf=f.cpf.value.replace(/\D/g,''); if(!cpfOk(cpf)) er.textContent='Confira o CPF.'; else if(!f.p.value) er.textContent='Digite a senha.';
      else { const r=await rpc('ponto_login',{p_cpf:cpf,p_senha:f.p.value}); if(!r.ok) er.textContent=r.msg; else { token=r.token; guarda('ponto-token',token); guarda('ponto-cpf',cpf); ui.aviso=''; ui.v='inicio'; render(); await carrega(); render(); } } }
  }catch(e){ if(e.message!=='SESSAO') er.textContent=msgErro(e); } bt.disabled=false;
});
document.addEventListener('input',ev=>{ if(ev.target.name==='cpf'&&ev.target.form&&ev.target.form.id==='loginF') ev.target.value=fmtCpf(ev.target.value); });
document.addEventListener('change',async ev=>{ if(ev.target.name!=='arq') return; const f=ev.target.files[0], n=$('#anexoN'); if(!f) return; n.textContent='Lendo o arquivo…'; try{ ui.anexo=await lerArquivo(f); n.textContent='Anexado: '+f.name; }catch(e){ ui.anexo=null; n.textContent=e.message; } });
document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-act]'); if(!b) return; const a=b.dataset.act, t=b.dataset.t;
  if(a==='sair') sair(); else if(a==='recarregar'){ render(); await carrega(); render(); }
  else if(a==='ler') abreCam(t); else if(a==='fecha-cam') fechaCam();
  else if(a==='ler-fim') openDlg('Encerrar o dia agora?','<p style="margin:0">Você ainda não registrou o almoço. Depois de encerrar, não dá para registrar mais nada hoje.</p>',{ok:'Encerrar o dia',onOk:()=>{ setTimeout(()=>abreCam('saida'),50); return ''; }});
  else if(a==='fecha-rec'){ ui.rec=null; render(); }
  else if(a==='abre-res'){ ui.res={t:t,id:b.dataset.id}; render(); window.scrollTo(0,0); } else if(a==='volta-res'){ ui.res=null; render(); }
  else if(a==='just-falta') dlgJust(b.dataset.d,'falta'); else if(a==='just-mais') dlgJust(b.dataset.d,t);
  else if(/^r-/.test(a)){ b.disabled=true; try{ await acaoResumo(a.slice(2),acha(t,b.dataset.id),t); }catch(e){ toast('Não consegui salvar o arquivo. Tente de novo.'); } b.disabled=false; }
});
window.addEventListener('hashchange',rota);
document.addEventListener('visibilitychange',async()=>{ if(!document.hidden&&token&&!ui.rec&&!cam&&$('#dlg').hidden&&!ui.res&&!(D&&D.pendencias.length)){ await carrega(); render(); } });
rota();
