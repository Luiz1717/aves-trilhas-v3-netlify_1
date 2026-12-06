/* ═══════════════════════════════════════════════════════════
   SISTEMA DE SOM — Web Audio API
   Sons 100% offline, sem CORS, sem servidor externo
   Cada ave tem perfil acústico baseado no canto real
═══════════════════════════════════════════════════════════ */

let audioCtx      = null;
let somTocandoId  = null;   // id do card tocando
let stopSomAtual  = null;   // para parar o card
let stopSomModal  = null;   // para parar o modal
let modalTocId    = null;   // id do modal tocando
let animCardF     = null;
let animModalF    = null;

// ── HÁPTICA GLOBAL ───────────────────────────────────────────────────────────
let hapticaAtiva  = true;   // estado global da vibração háptica
let _vibTimer     = null;   // timer de vibração em andamento

function supVib() {
  return 'vibrate' in navigator;
}

function pararVib() {
  if (supVib()) navigator.vibrate(0);
  if (_vibTimer) { clearTimeout(_vibTimer); _vibTimer = null; }
}

function getACtx() {
  if (!audioCtx || audioCtx.state === 'closed') {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

/* Perfis acústicos das 5 aves brasileiras */


function durPerfil(id) {
  const p = PERFIS_SOM[id]; if (!p) return 2000;
  return (p.notas.reduce((s,n)=>s+n.d+n.p,0) * p.rep + (p.rep-1)*180);
}

function tocarSom(id, onEnd) {
  const ctx    = getACtx();
  const perfil = PERFIS_SOM[id];
  if (!perfil) { if(onEnd) onEnd(); return null; }
  let stopped = false;
  let t = ctx.currentTime + 0.04;
  const oscs = [];

  const nota = (n, cb) => {
    if (stopped) return;
    const dS = n.d/1000, pS = n.p/1000;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const out = ctx.createGain();
    osc.type = perfil.tipo;
    osc.frequency.setValueAtTime(n.f, t);
    if (perfil.vib) {
      const vo = ctx.createOscillator();
      const vg = ctx.createGain();
      vo.frequency.value = perfil.vib.r;
      vg.gain.value = perfil.vib.dep;
      vo.connect(vg); vg.connect(osc.detune);
      vo.start(t); vo.stop(t + dS + 0.02);
      oscs.push(vo);
    }
    const g = n.g || 0.55;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(g, t + 0.02);
    env.gain.setValueAtTime(g * 0.92, t + dS - 0.05);
    env.gain.linearRampToValueAtTime(0, t + dS);
    out.gain.value = 0.6;
    osc.connect(env); env.connect(out); out.connect(ctx.destination);
    osc.start(t); osc.stop(t + dS + 0.02);
    oscs.push(osc);
    t += dS + pS;
  };

  for (let r = 0; r < perfil.rep; r++) {
    if (r > 0) t += 0.18;
    perfil.notas.forEach(n => nota(n));
  }

  const total = (t - ctx.currentTime) * 1000 + 80;
  const timer = setTimeout(() => { if (!stopped && onEnd) onEnd(); }, total);

  return () => {
    stopped = true;
    clearTimeout(timer);
    oscs.forEach(o => { try { o.stop(); } catch(e) {} });
    if (onEnd) onEnd();
  };
}

/* ── Card player ── */
function toggleSomCard(id) {
  const btn = document.getElementById('cpplay-' + id);
  if (somTocandoId === id && _audCard && !_audCard.paused) {
    _audCard.pause(); setCardPaused(id); somTocandoId = null; return;
  }
  if (_audCard) { _audCard.pause(); _audCard.currentTime = 0; }
  if (stopSomAtual) { stopSomAtual(); stopSomAtual = null; }
  if (somTocandoId) setCardPaused(somTocandoId);
  if (animCardF) { cancelAnimationFrame(animCardF); animCardF = null; }
  somTocandoId = id;
  if (btn) { btn.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" width="12" height="12"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>'; btn.classList.add('tocando'); }
  const a = AVES.find(x => x.id === id);
  function iniciarSom() {
    animarCardBars(id);
    alertarSurdo(id, {
      titulo: `🎵 ${a.n} — canto`,
      sub:    `${a.bio}`,
      duracao: 4000,
    });
  }
  if (SONS_B64[id]) {
    _audCard = new Audio(SONS_B64[id]);
    _audCard.onplay  = iniciarSom;
    _audCard.onended = () => { setCardPaused(id); somTocandoId = null; };
    _audCard.onerror = () => { stopSomAtual = tocarSom(id, ()=>{ setCardPaused(id); somTocandoId=null; stopSomAtual=null; }); iniciarSom(); };
    _audCard.play().catch(() => { stopSomAtual = tocarSom(id, ()=>{ setCardPaused(id); somTocandoId=null; stopSomAtual=null; }); iniciarSom(); });
  } else {
    stopSomAtual = tocarSom(id, ()=>{ setCardPaused(id); somTocandoId=null; stopSomAtual=null; });
    iniciarSom();
  }
}
let _audCard = null;

function setCardPaused(id) {
  const btn = document.getElementById('cpplay-' + id);
  if (btn) { btn.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" width="12" height="12"><path d="M8 5v14l11-7z"/></svg>'; btn.classList.remove('tocando'); }
  if (animCardF) { cancelAnimationFrame(animCardF); animCardF = null; }
  const alts=[6,10,16,20,14,9,12,18,8,13,17,11,7,15,19];
  document.querySelectorAll(`#cpbars-${id} .cpb`).forEach((b,i)=>{
    b.style.height=alts[i%15]+'px'; b.style.background='rgba(90,144,72,.18)'; b.classList.remove('ativo');
  });
}

function animarCardBars(id) {
  const bars = document.querySelectorAll(`#cpbars-${id} .cpb`);
  if (!bars.length) return;
  const alts=[6,10,16,20,14,9,12,18,8,13,17,11,7,15,19];
  const t0 = performance.now();
  function fr(now) {
    if (somTocandoId !== id) return;
    const t=(now-t0)/1000;
    bars.forEach((b,i)=>{ b.style.height=(alts[i%15]*(0.35+0.65*Math.abs(Math.sin(t*4+i*0.5))))+'px'; b.style.background='rgba(90,144,72,.72)'; b.classList.add('ativo'); });
    animCardF = requestAnimationFrame(fr);
  }
  animCardF = requestAnimationFrame(fr);
}

/* ── Modal player ── */
function renderPlayer(aveId, containerId) {
  const a = AVES.find(x => x.id === aveId);
  const c = document.getElementById(containerId);
  if (!c || !a) return;

  const hs=[6,10,16,20,14,9,12,18,8,13,17,11,7,15,19,22,8,12,16,20,14,10,18,6,13,17,9,11,15,19,8,12,20,14,6,16,10,18,13,7];
  const bars = Array.from({length:40},(_,i)=>`<div class="sv-bar" id="svb-${aveId}-${i}" style="height:${hs[i]}px"></div>`).join('');
  const durStr = fmtTS(durPerfil(aveId)/1000);

  c.innerHTML = `
    <div class="sound-player">
      <div class="sp-header">
        <span class="sp-title">🎵 ${a.audioTipo === 'sintese' ? 'Representação sonora' : 'Canto'}</span>
        <span class="sp-credit">${a.audioTipo === 'sintese' ? 'Síntese ilustrativa · não é gravação da ave' : 'Áudio da espécie'}</span>
      </div>
      <div class="sp-spec">
        <div style="position:absolute;inset:0;display:flex;align-items:center;gap:1.5px;padding:5px 7px">${bars}</div>
      </div>
      <div class="sp-prog-wrap">
        <div class="sp-prog" id="spProg-${aveId}"></div>
      </div>
      <div class="sp-controls">
        <button class="sp-btn-play" id="spPlay-${aveId}" onclick="toggleModalAudio('${aveId}')">
          <svg id="spIco-${aveId}" viewBox="0 0 24 24" fill="currentColor" width="17" height="17"><path d="M8 5v14l11-7z"/></svg>
        </button>
        <div class="sp-time">
          <span class="sp-cur" id="spCur-${aveId}">0:00</span>
          <span>/</span>
          <span>${durStr}</span>
        </div>
      </div>
      <p style="font-size:10px;color:rgba(242,237,224,.28);margin-top:8px;line-height:1.5">
        🎼 Frequência · ritmo · timbre · vibrato baseados no canto real da espécie.
      </p>
    </div>`;
}

function toggleModalAudio(aveId) {
  const ico = document.getElementById('spIco-'+aveId);
  const btn = document.getElementById('spPlay-'+aveId);

  if (modalTocId === aveId) {
    if (stopSomModal) { stopSomModal(); stopSomModal=null; }
    setModalPaused(aveId); return;
  }
  if (stopSomModal) { stopSomModal(); stopSomModal=null; }
  if (modalTocId) setModalPaused(modalTocId);
  if (animModalF) { cancelAnimationFrame(animModalF); animModalF=null; }
  if (stopSomAtual) { stopSomAtual(); stopSomAtual=null; }
  if (somTocandoId) setCardPaused(somTocandoId); somTocandoId=null;

  modalTocId = aveId;
  if (ico) ico.innerHTML='<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>';
  btn?.classList.add('tocando');

  const dur = durPerfil(aveId);
  const t0 = performance.now();
  const prog = document.getElementById('spProg-'+aveId);
  const cur  = document.getElementById('spCur-'+aveId);

  function anim(now) {
    if (modalTocId !== aveId) return;
    const pct = Math.min(100, ((now-t0)/dur)*100);
    if (prog) prog.style.width = pct+'%';
    if (cur)  cur.textContent  = fmtTS((now-t0)/1000);
    animModalF = requestAnimationFrame(anim);
  }
  animModalF = requestAnimationFrame(anim);
  animarModalBars(aveId, t0);

  const a = AVES.find(x=>x.id===aveId);
  alertarSurdo(aveId, {
    titulo: `🎵 ${a.n}`,
    sub:    `${a.audioTipo === 'sintese' ? 'Síntese sonora ilustrativa' : 'Canto da espécie'} · ${a.bio}`,
    duracao: 5000,
  });
  if(['vu','cr','ew'].includes(a.st)) setTimeout(()=>notificarAmeaca(a),2200);

  if (SONS_B64[aveId]) {
    const _am = new Audio(SONS_B64[aveId]);
    _am.ontimeupdate = () => {
      if (!_am.duration) return;
      const pct = (_am.currentTime/_am.duration)*100;
      const pg = document.getElementById('spProg-'+aveId);
      const cr = document.getElementById('spCur-'+aveId);
      if (pg) pg.style.width = pct+'%';
      if (cr) cr.textContent = fmtTS(_am.currentTime);
    };
    _am.onended = () => { setModalPaused(aveId); modalTocId=null; };
    _am.play().catch(()=>{ stopSomModal = tocarSom(aveId,()=>{ setModalPaused(aveId); modalTocId=null; stopSomModal=null; }); });
    stopSomModal = () => { _am.pause(); _am.currentTime=0; };
  } else {
    stopSomModal = tocarSom(aveId, ()=>{ setModalPaused(aveId); modalTocId=null; stopSomModal=null; });
  }
}

function setModalPaused(aveId) {
  const ico=document.getElementById('spIco-'+aveId);
  if(ico) ico.innerHTML='<path d="M8 5v14l11-7z"/>';
  document.getElementById('spPlay-'+aveId)?.classList.remove('tocando');
  if(animModalF){cancelAnimationFrame(animModalF);animModalF=null;}
  const hs=[6,10,16,20,14,9,12,18,8,13,17,11,7,15,19,22,8,12,16,20,14,10,18,6,13,17,9,11,15,19,8,12,20,14,6,16,10,18,13,7];
  for(let i=0;i<40;i++){const b=document.getElementById(`svb-${aveId}-${i}`);if(b){b.style.height=hs[i]+'px';b.classList.remove('ativo');}}
}

function animarModalBars(aveId, t0) {
  const hs=[6,10,16,20,14,9,12,18,8,13,17,11,7,15,19,22,8,12,16,20,14,10,18,6,13,17,9,11,15,19,8,12,20,14,6,16,10,18,13,7];
  function fr(now) {
    if(modalTocId!==aveId) return;
    const t=(now-t0)/1000;
    for(let i=0;i<40;i++){const b=document.getElementById(`svb-${aveId}-${i}`);if(b){b.style.height=(hs[i]*(0.3+0.7*Math.abs(Math.sin(t*4.5+i*0.32))))+'px';b.classList.add('ativo');}}
    animModalF=requestAnimationFrame(fr);
  }
  animModalF=requestAnimationFrame(fr);
}

function fmtTS(s){if(!s||isNaN(s))return'0:00';return`${Math.floor(s/60)}:${Math.floor(s%60).toString().padStart(2,'0')}`;}

/* ══════════════════════════════════════════
   FUNÇÕES HÁPTICAS — vibrarAve, alertarSurdo,
   gerarBarras, animarBarras
══════════════════════════════════════════ */

/**
 * Executa a vibração no padrão da ave
 * @param {string} id - id da ave
 */
function vibrarAve(id) {
  if (!supVib() || !hapticaAtiva) return;
  const ave = AVES.find(a => a.id === id);
  if (!ave || !ave.haptic) return;

  // Parar vibração anterior
  pararVib();

  // Montar padrão: repetir conforme ave.haptic.rep
  let padrao = ave.haptic.padrao || [300, 100, 300];
  const rep  = ave.haptic.rep   || 1;
  let padraoCheio = [];
  for (let r = 0; r < rep; r++) {
    if (r > 0) padraoCheio.push(150); // pausa entre repetições
    padraoCheio = padraoCheio.concat(padrao);
  }

  navigator.vibrate(padraoCheio);

  // Guardar timer para poder parar
  const total = padraoCheio.reduce((s, v) => s + v, 0);
  _vibTimer = setTimeout(() => { _vibTimer = null; }, total + 100);
}

/**
 * Exibe notificação visual + háptica quando uma ave toca
 * @param {string} id - id da ave
 * @param {object} opts - { titulo, sub, duracao }
 */
function alertarSurdo(id, opts = {}) {
  const ave = AVES.find(a => a.id === id);
  if (!ave) return;

  const vibPadrao = ave.haptic ? ave.haptic.padrao : [100, 60, 100];

  notificar({
    tipo:      'ave',
    emoji:     ave.emoji || '🦜',
    titulo:    opts.titulo || `🎵 ${ave.n}`,
    sub:       opts.sub    || ave.bio || '',
    vibPadrao: vibPadrao,
    duracao:   opts.duracao || 4000,
    cor:       'verde',
  });
}

/**
 * Gera HTML das barras do espectrograma tátil para uma ave
 * @param {string} id - id da ave
 * @returns {string} HTML das barras
 */
function gerarBarras(id) {
  const ave = AVES.find(a => a.id === id);
  if (!ave || !ave.haptic) {
    // barras genéricas
    return Array.from({length: 20}, (_, i) => {
      const h = [6,10,16,20,14,9,12,18,8,13,17,11,7,15,19,22,8,12,16,10][i];
      return `<div class="hb" style="height:${h}px"></div>`;
    }).join('');
  }

  const padrao = ave.haptic.padrao;
  // Usar os pulsos do padrão para definir altura das barras
  const pulsos = padrao.filter((_, i) => i % 2 === 0); // pegar só durações (índices pares)
  const max    = Math.max(...pulsos, 1);

  return pulsos.map(v => {
    const h = Math.round(8 + (v / max) * 28);
    return `<div class="hb" style="height:${h}px"></div>`;
  }).join('');
}

/**
 * Anima as barras do espectrograma tátil enquanto vibra
 * @param {Element} container - elemento .haptic-bars
 * @param {string} id - id da ave
 */
function animarBarras(container, id) {
  if (!container) return;
  const bars = container.querySelectorAll('.hb');
  if (!bars.length) return;

  const ave = AVES.find(a => a.id === id);
  const dur = ave ? (ave.haptic.padrao.reduce((s,v)=>s+v,0) * (ave.haptic.rep||1)) : 1500;

  const t0 = performance.now();
  let raf;

  function frame(now) {
    const elapsed = now - t0;
    if (elapsed >= dur + 300) {
      // Restaurar barras ao estado original
      bars.forEach((b, i) => {
        b.style.height = '';
        b.classList.remove('ativo');
      });
      return;
    }
    const t = elapsed / 1000;
    bars.forEach((b, i) => {
      const base   = parseInt(b.style.height) || 12;
      const factor = 0.4 + 0.6 * Math.abs(Math.sin(t * 5 + i * 0.45));
      b.style.height = (base * factor + 4) + 'px';
      b.classList.add('ativo');
    });
    raf = requestAnimationFrame(frame);
  }

  raf = requestAnimationFrame(frame);
}

