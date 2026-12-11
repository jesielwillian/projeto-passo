(() => {
  const $ = s => document.querySelector(s);
  let client, session, account;
  const msg = (s, t) => { $(s).textContent = t; };
  const api = async (url, options={}) => {
    const r = await fetch(url, {...options, headers:{'Content-Type':'application/json', Authorization:`Bearer ${session.access_token}`, ...(options.headers||{})}});
    const data = await r.json().catch(()=>({}));
    if (!r.ok) throw new Error(data.error || 'Não foi possível concluir a operação.');
    return data;
  };
  const load = async () => {
    account = await api('/api/customer/me');
    $('#loginPanel').hidden = true; $('#accountApp').hidden = false;
    $('#points').textContent = account.loyalty.points.toLocaleString('pt-BR');
    const p = account.loyalty.points;
    $('#clubLevel').textContent = p >= 3000 ? 'Nível ELITE' : p >= 1000 ? 'Nível GOLD' : 'Nível START';
    $('#ordersList').innerHTML = account.orders.length ? account.orders.map(o => {
      const status = ({approved:'Pagamento aprovado',pending:'Aguardando pagamento',rejected:'Pagamento recusado',cancelled:'Cancelado',creating:'Preparando pedido'})[o.status] || o.status;
      const tracking = o.tracking_url ? `<a class="pill" href="${escapeAttr(o.tracking_url)}" target="_blank" rel="noopener">Rastrear na transportadora</a>` : `<span class="muted">Aguardando código de envio</span>`;
      return `<div class="item-row"><div><b>${escapeHtml(o.order_number || o.id.slice(0,8))}</b><div class="muted">${new Date(o.created_at).toLocaleDateString('pt-BR')} · ${status}</div><div class="muted">${(o.items||[]).map(i=>escapeHtml(i.name)).join(', ')}</div></div><div><b>${(Number(o.total_cents)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</b><br>${tracking}</div></div>`;
    }).join('') : '<p class="muted">Ainda não há pedidos vinculados a este e-mail.</p>';
    $('#addressesList').innerHTML = account.addresses.map(a=>`<div class="item-row"><div><b>${escapeHtml(a.label)}</b><div class="muted">${escapeHtml(a.address)}, ${escapeHtml(a.number)} — ${escapeHtml(a.city)}/${escapeHtml(a.state)}</div></div>${a.is_default?'<span class="pill">Principal</span>':''}</div>`).join('') || '<p class="muted">Você ainda não salvou endereços.</p>';
    $('#favoritesList').innerHTML = account.favorites.length ? `<p>${account.favorites.length} produto(s) salvo(s).</p>` : '<p class="muted">Nenhum favorito sincronizado ainda.</p>';
    $('#pointsHistory').innerHTML = account.loyalty.history.map(x=>`<div class="item-row"><span>${escapeHtml(x.description)}</span><b>${x.points>0?'+':''}${x.points} pts</b></div>`).join('') || '<p class="muted">Seus pontos aparecerão aqui após a primeira compra aprovada.</p>';
  };
  const escapeHtml = v => String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const escapeAttr = v => escapeHtml(v);
  async function init() {
    try {
      const cfg = await fetch('/api/public-config').then(r=>r.json());
      if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) throw new Error(cfg.error || 'Configuração de login indisponível.');
      client = window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);
      const {data:{session:s}} = await client.auth.getSession(); session=s;
      if (session) await load();
      client.auth.onAuthStateChange(async (_event,s) => { session=s; if(s) { try { await load(); } catch(e){ msg('#loginMessage',e.message); } } else { $('#loginPanel').hidden=false; $('#accountApp').hidden=true; } });
    } catch(e) { msg('#loginMessage',e.message); }
  }
  $('#loginForm').addEventListener('submit',async e=>{
    e.preventDefault(); msg('#loginMessage','Enviando link seguro...');
    try { const {error}=await client.auth.signInWithOtp({email:$('#email').value.trim(),options:{emailRedirectTo:location.origin+'/minha-conta.html'}}); if(error) throw error; msg('#loginMessage','Confira seu e-mail. Enviamos um link para entrar na sua conta.'); }
    catch(err){ msg('#loginMessage',err.message); }
  });
  $('#logout').addEventListener('click',()=>client.auth.signOut());
  document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{
    document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));
    ['orders','favorites','addresses','rewards'].forEach(t=>$('#tab-'+t).hidden=t!==b.dataset.tab);
  }));
  $('#addressForm').addEventListener('submit',async e=>{
    e.preventDefault(); const data=Object.fromEntries(new FormData(e.currentTarget).entries()); data.is_default=!!e.currentTarget.is_default.checked;
    try { await api('/api/customer/addresses',{method:'POST',body:JSON.stringify(data)}); e.currentTarget.reset(); await load(); alert('Endereço salvo com sucesso.'); } catch(err){alert(err.message);}
  });
  init();
})();