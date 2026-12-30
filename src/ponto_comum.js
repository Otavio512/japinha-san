/* ---------- partes comuns do ponto (funcionário, tablet e painel) ---------- */
Object.assign(ERROS,{CPF_EXISTE:'Já existe um funcionário com esse CPF.',HORARIO_INVALIDO:'Confira o horário: entrada, almoço e saída precisam estar em ordem.',SENHA_OBRIGATORIA_FUNC:'Defina uma senha para o funcionário.',INICIO_PASSADO:'O início da contagem não pode ser antes de hoje.',MOTIVO_OBRIGATORIO:'Escreva o motivo.',DIA_INEXISTENTE:'Esse dia não existe no ponto da pessoa.',SEMANA_FECHADA:'Essa semana já foi fechada e não muda mais. Use um lançamento no banco de horas.',HORAS_INVALIDAS:'Confira os horários: eles precisam estar em ordem e não podem ser no futuro.',PERIODO_INVALIDO:'Confira as datas do período.',TABLET_REMOVIDO:'Este tablet foi desconectado.',HISTORICO_PROTEGIDO:'O histórico é protegido e não pode ser apagado.'});
const NOMET={entrada:'Entrada',alm_saida:'Saída para o almoço',alm_volta:'Volta do almoço',saida:'Saída final'};
const hm=(m,sinal)=>{ m=Math.round(m||0); const a=Math.abs(m); return (m<0?'−':sinal&&m>0?'+':'')+Math.floor(a/60)+'h'+pad(a%60); };
const mm=t=>{ const p=String(t).split(':'); return +p[0]*60+ +p[1]; };
const fmtCpf=c=>{ c=String(c||'').replace(/\D/g,'').slice(0,11); return c.replace(/^(\d{3})(\d)/,'$1.$2').replace(/^(\d{3}\.\d{3})(\d)/,'$1.$2').replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/,'$1-$2'); };
function cpfOk(c){ c=String(c||'').replace(/\D/g,''); if(c.length!==11||/^(\d)\1+$/.test(c)) return false; for(let t=9;t<11;t++){ let s=0; for(let i=0;i<t;i++) s+=+c[i]*(t+1-i); if((s*10%11)%10!==+c[t]) return false; } return true; }
const prevDia=h=>!h?0:mm(h.s)-mm(h.e)-(h.as?mm(h.av)-mm(h.as):0);
const txHor=h=>!h?'Folga':h.as?`${h.e}–${h.as} · ${h.av}–${h.s}`:`${h.e}–${h.s}`;
const SIT={folga:{t:'Folga',c:'off'},aguardando:{t:'Não chegou',c:'idle'},trabalhando:{t:'Trabalhando',c:'ok'},almoco:{t:'No almoço',c:'warn'},fechado:{t:'Encerrado',c:'done'},falta:{t:'Falta',c:'bad'},incompleto:{t:'Falta registro',c:'bad'},conferir:{t:'Sem almoço registrado',c:'warn'}};
const JST={pendente:{t:'Em análise',c:'warn'},abonada:{t:'Abonada',c:'ok'},ciente:{t:'Vista, sem abono',c:'off'}};
const JTP={entrada:'Atraso na entrada',almoco:'Atraso na volta do almoço',falta:'Falta'};
const clsS=n=>n<0?'bad-t':n>0?'ok-t':'';
const semBR=r=>dShort(r.inicio)+' a '+dBr(r.fim);
const mesBR=m=>{ const p=m.split('-'); return cap(MESES[+p[1]-1])+' de '+p[0]; };
const tituloR=(r,tipo)=>tipo==='mes'?'Resumo de '+mesBR(r.mes).toLowerCase():'Resumo da semana '+semBR(r);
const semAcento=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'');
const nomeArq=(r,tipo)=>'ponto-'+semAcento(r.nome).toLowerCase()+'-'+(tipo==='mes'?r.mes.slice(0,7):r.fim);
const bancoTx=m=>m<0?'Deve '+hm(-m):m>0?'Tem '+hm(m)+' de crédito':'Zerado';
function obsDia(d,lim){ const o=[]; if(d.folga) o.push(d.folga); if(d.situacao==='falta') o.push('Falta'); if(d.atraso_ent>=lim) o.push('Atraso de '+hm(d.atraso_ent)+' na entrada'); if(d.atraso_alm>=lim) o.push('Atraso de '+hm(d.atraso_alm)+' no almoço'); if(d.abono) o.push('Abono de '+hm(d.abono)); if(d.corrigido) o.push('Corrigido pelo responsável'); return o.join(' · '); }

function textoResumo(r,tipo){
  const L=['*'+r.empresa.toUpperCase()+'*','*'+tituloR(r,tipo)+'*',r.nome,''];
  if(tipo==='mes') r.semanas.forEach(s=>L.push(dShort(s.inicio)+' a '+dShort(s.fim)+': '+hm(s.trab)+' ('+(s.saldo?hm(s.saldo,1):'0h00')+')'));
  else r.dias.forEach(d=>L.push(DOW[pKey(d.data).getDay()]+' '+dShort(d.data)+': '+(d.entrada?d.entrada+' às '+d.saida+' = '+hm(d.trab)+' ('+(d.saldo?hm(d.saldo,1):'0h00')+')':d.situacao==='falta'?'falta ('+hm(d.saldo,1)+')':(d.folga||'folga').toLowerCase())));
  L.push('','Previsto: '+hm(r.prev),'Trabalhado: '+hm(r.trab),'*Saldo: '+(r.saldo?hm(r.saldo,1):'0h00')+'*');
  if(r.abatido) L.push('Abatido do banco de horas: '+hm(r.abatido));
  if(r.extra) L.push('*Hora extra a receber: '+hm(r.extra)+' = '+brl(r.valor)+'*');
  L.push('Banco de horas: '+bancoTx(r.banco_depois).toLowerCase()); return L.join('\n');
}
/* desenha o comprovante (serve para a foto e para o PDF) */
async function desenha(r,tipo){
  try{ await Promise.all(['700 40px "Barlow Condensed"','400 28px "IBM Plex Sans"','600 28px "IBM Plex Sans"'].map(f=>document.fonts.load(f))); }catch(e){}
  const W=1080,M=56,LIM=r.limite||30, D="'Barlow Condensed','Arial Narrow',sans-serif", B="'IBM Plex Sans',Arial,sans-serif";
  const linhas=tipo==='mes'?r.semanas:r.dias;
  const nota=x=>x.folga?'':obsDia(x,LIM).replace(/^Falta( · )?/,''), alt=x=>tipo!=='mes'&&nota(x)?94:64;
  const extras=[]; if(r.abatido) extras.push(['Usado para quitar o banco de horas','−'+hm(r.abatido)]); if(tipo==='mes'){ extras.push(['Faltas',String(r.faltas)]); extras.push(['Atrasos de '+LIM+' min ou mais',String(r.atrasos)]); }
  const H=190+170+56+linhas.reduce((a,x)=>a+alt(x),0)+40+3*52+extras.length*52+30+200+110;
  const cv=document.createElement('canvas'); cv.width=W; cv.height=H; const g=cv.getContext('2d');
  const T=(s,x,y,f,c,al)=>{ g.font=f; g.fillStyle=c||'#141414'; g.textAlign=al||'left'; g.fillText(s,x,y); };
  const corta=(s,f,max)=>{ g.font=f; if(g.measureText(s).width<=max) return s; while(s.length>1&&g.measureText(s+'…').width>max) s=s.slice(0,-1); return s+'…'; };
  g.fillStyle='#fff'; g.fillRect(0,0,W,H); g.fillStyle='#141414'; g.fillRect(0,0,W,184); g.fillStyle='#c8102e'; g.fillRect(0,184,W,8);
  g.beginPath(); g.arc(M+50,92,50,0,7); g.fill(); T('JS',M+50,111,'700 54px '+D,'#fff','center');
  T(r.empresa.toUpperCase(),M+126,86,'700 58px '+D,'#fff'); T(tituloR(r,tipo),M+126,134,'400 30px '+B,'#dcdcdc');
  let y=256; T(corta(r.nome,'700 52px '+D,W-2*M),M,y,'700 52px '+D); y+=42; T([r.cargo,'CPF '+r.cpf].filter(Boolean).join('  ·  '),M,y,'400 27px '+B,'#5f5f5f'); y+=62;
  const cols=tipo==='mes'?[['Semana',M,'left'],['Previsto',520,'right'],['Trabalhou',700,'right'],['Saldo',850,'right'],['Hora extra',W-M,'right']]:[['Dia',M,'left'],['Entrada',300,'center'],['Almoço',490,'center'],['Saída',664,'center'],['Trabalhou',860,'right'],['Saldo',W-M,'right']];
  cols.forEach(c=>T(c[0].toUpperCase(),c[1],y,'600 21px '+B,'#5f5f5f',c[2])); y+=18; g.fillStyle='#141414'; g.fillRect(M,y,W-2*M,3);
  const corS=n=>n<0?'#b3261e':n>0?'#1f7a45':'#5f5f5f', sal=n=>n?hm(n,1):'0h00', F='400 28px '+B, FB='600 28px '+B;
  linhas.forEach(x=>{ const h=alt(x), by=y+42;
    if(tipo==='mes'){ T(dShort(x.inicio)+' a '+dShort(x.fim),M,by,FB); T(hm(x.prev),520,by,F,'','right'); T(hm(x.trab),700,by,F,'','right'); T(sal(x.saldo),850,by,FB,corS(x.saldo),'right'); T(x.valor?brl(x.valor):'—',W-M,by,F,'','right'); }
    else { T(DOW[pKey(x.data).getDay()]+' '+dShort(x.data),M,by,FB); const ob=nota(x);
      if(x.entrada){ T(x.entrada,300,by,F,'','center'); T(x.alm_saida?x.alm_saida+'–'+x.alm_volta:'—',490,by,F,'','center'); T(x.saida,664,by,F,'','center'); T(hm(x.trab),860,by,F,'','right'); }
      else T(x.situacao==='falta'?'Falta':corta(x.folga||'Folga',F,480),300-45,by,F,x.situacao==='falta'?'#b3261e':'#5f5f5f');
      if(x.entrada||x.saldo) T(sal(x.saldo),W-M,by,FB,corS(x.saldo),'right');
      if(ob) T(corta(ob,'400 23px '+B,W-2*M),M,by+32,'400 23px '+B,'#5f5f5f'); }
    y+=h; g.fillStyle='#dadada'; g.fillRect(M,y,W-2*M,1); });
  y+=40; const kv=(a,b,f,c)=>{ T(a,M,y+34,'400 29px '+B,'#141414'); T(b,W-M,y+34,f||'600 29px '+B,c||'#141414','right'); y+=52; };
  kv('Horas previstas',hm(r.prev)); kv('Horas trabalhadas',hm(r.trab)); kv('Saldo '+(tipo==='mes'?'do mês':'da semana'),sal(r.saldo),'600 32px '+B,corS(r.saldo)); extras.forEach(e=>kv(e[0],e[1]));
  y+=20; const pos=r.extra>0, deve=r.banco_depois<0; g.fillStyle=pos?'#e2f2e8':deve?'#fbe4e1':'#f2f2f2'; g.fillRect(M,y,W-2*M,180); const cx=pos?'#1f7a45':deve?'#b3261e':'#141414'; g.fillStyle=cx; g.fillRect(M,y,10,180);
  if(pos){ T('Hora extra a receber ('+hm(r.extra)+')',M+38,y+52,'400 29px '+B,cx); T(brl(r.valor),M+38,y+118,'700 68px '+D,cx); T('Banco de horas: '+bancoTx(r.banco_depois).toLowerCase(),M+38,y+158,'400 25px '+B,'#141414'); }
  else { T('Banco de horas',M+38,y+58,'400 29px '+B,cx); T(bancoTx(r.banco_depois),M+38,y+132,'700 68px '+D,cx); }
  y+=180+58; T('Fechado em '+carBr(r.fechado_em)+(r.id?'  ·  código '+r.id.slice(0,8).toUpperCase():''),M,y,'400 23px '+B,'#5f5f5f');
  return cv;
}
const b64=u=>u.slice(u.indexOf(',')+1);
const b64Bytes=s=>{ const b=atob(s), a=new Uint8Array(b.length); for(let i=0;i<b.length;i++) a[i]=b.charCodeAt(i); return a; };
/* PDF de uma página A4 com o comprovante */
function pdfDe(cv){
  const jpg=atob(b64(cv.toDataURL('image/jpeg',.93))), PW=595.28, PH=841.89, k=Math.min((PW-48)/cv.width,(PH-48)/cv.height), w=cv.width*k, h=cv.height*k;
  const cont=`q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${((PW-w)/2).toFixed(2)} ${(PH-24-h).toFixed(2)} cm /Im0 Do Q`;
  const ob=['<</Type/Catalog/Pages 2 0 R>>','<</Type/Pages/Kids[3 0 R]/Count 1>>',`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PW} ${PH}]/Resources<</XObject<</Im0 4 0 R>>>>/Contents 5 0 R>>`,
    `<</Type/XObject/Subtype/Image/Width ${cv.width}/Height ${cv.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n${jpg}\nendstream`,`<</Length ${cont.length}>>\nstream\n${cont}\nendstream`];
  let s='%PDF-1.4\n'; const pos=[]; ob.forEach((o,i)=>{ pos.push(s.length); s+=(i+1)+' 0 obj\n'+o+'\nendobj\n'; });
  const x=s.length; s+='xref\n0 6\n0000000000 65535 f \n'+pos.map(p=>String(p).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
  return btoa(s);
}
const NAT=()=>{ const c=window.Capacitor; return c&&c.isNativePlatform&&c.isNativePlatform()?c:null; };
async function compartilha(dados,nome,mime,texto){
  const c=NAT();
  if(c){ const w=await c.nativePromise('Filesystem','writeFile',{path:nome,data:dados,directory:'CACHE'}); try{ await c.nativePromise('Share','share',{title:nome,files:[w.uri],dialogTitle:'Enviar para'}); }catch(e){ if(!/cancel/i.test(String(e&&e.message))) throw e; } return; }
  const f=new File([b64Bytes(dados)],nome,{type:mime});
  if(navigator.canShare&&navigator.canShare({files:[f]})){ try{ await navigator.share({files:[f],title:nome}); }catch(e){ if(e.name!=='AbortError') throw e; } return; }
  if(texto) window.open('https://wa.me/?text='+encodeURIComponent(texto),'_blank','noopener'); else baixaWeb(dados,nome,mime);
}
function baixaWeb(dados,nome,mime){ const u=URL.createObjectURL(new Blob([b64Bytes(dados)],{type:mime})), a=document.createElement('a'); a.href=u; a.download=nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(u),30000); }
async function baixa(dados,nome,mime){
  const c=NAT(); if(!c){ baixaWeb(dados,nome,mime); toast('Arquivo baixado: '+nome); return; }
  const foto=/^image/.test(mime);
  try{ await c.nativePromise('Filesystem','writeFile',{path:(foto?'Pictures/Japinha San/':'Download/')+nome,data:dados,directory:'EXTERNAL_STORAGE',recursive:true}); toast(foto?'Foto salva na galeria, pasta Japinha San.':'PDF salvo na pasta Download.'); }
  catch(e){ await compartilha(dados,nome,mime); }                                /* se o celular não deixar salvar direto, abre as opções de salvar */
}
async function acaoResumo(ac,r,tipo){
  const cv=await desenha(r,tipo), n=nomeArq(r,tipo);
  if(ac==='foto') return baixa(b64(cv.toDataURL('image/png')),n+'.png','image/png');
  if(ac==='pdf') return baixa(pdfDe(cv),n+'.pdf','application/pdf');
  return compartilha(b64(cv.toDataURL('image/png')),n+'.png','image/png',textoResumo(r,tipo));
}
async function mostraResumo(el,r,tipo){ const cv=await desenha(r,tipo); if(!document.body.contains(el)) return; el.innerHTML=`<img class="resumo-img" src="${cv.toDataURL('image/png')}" alt="${esc(textoResumo(r,tipo).replace(/\*/g,''))}">`; }
