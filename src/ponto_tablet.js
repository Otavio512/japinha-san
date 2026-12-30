/* =========================== TABLET DA EMPRESA =========================== */
const sb=semConfig()?null:window.supabase.createClient(CFG.url,CFG.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
let tk=''; try{ tk=localStorage.getItem('ponto-tablet')||''; }catch(e){}
let Q=null, em=0, dif=0, ultimo=null, aviso='', avT=null;
const guardaTk=v=>{ tk=v; try{ v?localStorage.setItem('ponto-tablet',v):localStorage.removeItem('ponto-tablet'); }catch(e){} };
function svgQR(s){ const q=window.qrcode(0,'M'); q.addData(s); q.make(); const n=q.getModuleCount(); let p=''; for(let r=0;r<n;r++) for(let c=0;c<n;c++) if(q.isDark(r,c)) p+=`M${c+4} ${r+4}h1v1h-1z`; return `<svg viewBox="0 0 ${n+8} ${n+8}" role="img" aria-label="QR Code do ponto" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${p}" fill="#000"/></svg>`; }
function render(){
  const app=$('#app'); document.body.classList.toggle('tab',!!tk);
  if(!tk){ app.innerHTML=`<div class="auth"><section class="card auth-card"><div class="brand-big">${LOGO}<div><b>JAPINHA <em>SAN</em></b><span>Tablet do ponto</span></div></div>${aviso?`<div class="note">${esc(aviso)}</div>`:''}
    <p class="muted">No seu painel do ponto, abra <b>Ajustes</b>, toque em <b>Conectar tablet</b> e digite aqui o código de 8 números.</p>
    <form id="parF" novalidate><label class="field">Código<input name="c" inputmode="numeric" maxlength="9" autocomplete="off" style="font-size:28px;text-align:center;letter-spacing:.12em"></label><p class="form-err" role="alert"></p><button class="btn-big" type="submit">Conectar</button></form></section></div>`; return; }
  app.innerHTML=`<div class="tb"><section class="tb-clock"><div class="brand-big">${LOGO}<div><b>JAPINHA <em>SAN</em></b><span>Ponto</span></div></div><div><div class="k-time" id="rel">--:--</div><div class="k-date" id="dat"></div></div><div id="ult"></div></section>
    <section class="tb-qr"><h1 id="tbT">Aponte a câmera do seu aplicativo</h1><div id="qr"></div><p id="st" class="muted">Conectando…</p></section></div>`;
}
async function busca(){
  if(!tk) return;
  try{ const r=await sb.rpc('ponto_tablet_qr',{p_token:tk}); if(r.error) throw r.error; const nova=!Q||Q.qr!==r.data.qr; Q=r.data; em=Date.now(); dif=new Date(Q.agora.replace(' ','T')).getTime()-em; if(nova) $('#qr').innerHTML=svgQR(Q.qr);
    const u=Q.ultimos; $('#ult').innerHTML=u.length?`<ul class="ult">${u.map(x=>`<li><b>${x.hora}</b> ${esc(x.nome)} · ${NOMET[x.tipo].toLowerCase()}</li>`).join('')}</ul>`:'<p class="k-foot">Nenhum registro hoje ainda.</p>';
    if(u.length&&ultimo!==null&&u[0].id>ultimo){ const t=$('#tbT'); t.textContent='✓ '+u[0].nome+', '+NOMET[u[0].tipo].toLowerCase()+' às '+u[0].hora; t.className='ok-t'; clearTimeout(avT); avT=setTimeout(()=>{ const z=$('#tbT'); if(z){ z.textContent='Aponte a câmera do seu aplicativo'; z.className=''; } },7000); }
    ultimo=u.length?u[0].id:0;
  }catch(e){ if(/TABLET_REMOVIDO/.test(e.message||'')){ guardaTk(''); Q=null; aviso='Este tablet foi desconectado. Conecte de novo com um código.'; render(); return; } }
}
function tique(){ if(!tk||!$('#rel')) return; const v=Q&&Date.now()-em<40000; if(Q){ const a=new Date(Date.now()+dif); $('#rel').textContent=pad(a.getHours())+':'+pad(a.getMinutes()); $('#dat').textContent=cap(DOWL[a.getDay()])+', '+a.getDate()+' de '+MESES[a.getMonth()]; }
  $('#st').textContent=v?'O código muda sozinho a cada 15 segundos.':Q?'Sem internet. O ponto volta assim que a conexão voltar.':'Conectando…'; if(Q&&!v&&$('#qr').innerHTML){ $('#qr').innerHTML=''; Q.qr=''; } }
document.addEventListener('submit',async ev=>{ if(ev.target.id!=='parF') return; ev.preventDefault(); const f=ev.target, er=f.querySelector('.form-err'); er.textContent=''; try{ const r=await sb.rpc('ponto_tablet_parear',{p_codigo:f.c.value}); if(r.error) throw r.error; if(!r.data.ok) er.textContent=r.data.msg; else { guardaTk(r.data.token); aviso=''; render(); busca(); acorda(); } }catch(e){ er.textContent=msgErro(e); } });
/* deixa a tela ligada */
async function acorda(){ try{ if(navigator.wakeLock&&!document.hidden) await navigator.wakeLock.request('screen'); }catch(e){} }
document.addEventListener('visibilitychange',()=>{ if(!document.hidden){ acorda(); busca(); } });
if(semConfig()) $('#app').innerHTML='<div class="loading"><p>Sistema ainda não configurado.</p></div>'; else { render(); busca(); acorda(); setInterval(busca,5000); setInterval(tique,1000); }
