(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const GH_REPO = 'ottemagit-hub/scatole-plotter';
  const GH_FILE = 'catalogo.json';
  const GH_BRANCH = 'main';

  const PRESETS = [
    ['1', '1 mm – cartoncino / micro F'], ['1.5', '1,5 mm – onda E'],
    ['1.8', '1,8 mm – micronda avana (onda E)'], ['2', '2 mm'],
    ['3', '3 mm – onda B'], ['4', '4 mm – onda C'], ['5', '5 mm'], ['6', '6 mm'],
    ['7', '7 mm – doppia onda BC'], ['8', '8 mm – EB'], ['10', '10 mm'],
  ];
  const BOOK_PRESETS = {
    A4: { L: 303, P: 216, H: 30, hMin: 5, hStep: 5, buffer: 15, tapeBand: 25, t: 1.8 },
    A5: { L: 216, P: 154, H: 30, hMin: 5, hStep: 5, buffer: 15, tapeBand: 25, t: 1.8 },
    A6: { L: 154, P: 111, H: 30, hMin: 5, hStep: 5, buffer: 10, tapeBand: 20, t: 1.8 },
    Q210: { L: 216, P: 216, H: 30, hMin: 5, hStep: 5, buffer: 15, tapeBand: 25, t: 1.8 },
    Q150: { L: 156, P: 156, H: 30, hMin: 5, hStep: 5, buffer: 12, tapeBand: 20, t: 1.8 },
  };
  const TYPE_NAMES = {
    '0201': 'FEFCO 0201',
    '0202': 'FEFCO 0202',
    '0203': 'FEFCO 0203 (FOL)',
    '0204': 'FEFCO 0204',
    hsc: 'FEFCO 0200 (aperta)',
    '0211': 'FEFCO 0211 (astuccio)',
    '0215': 'FEFCO 0215 (coda rondine)',
    '0427': 'FEFCO 0427 (a libro)',
    '0473': 'FEFCO 0473 (Twist-Wrap)',
    '0401': 'FEFCO 0401 (a croce)',
    tray: 'FEFCO 0458 (vassoio)',
    hinge: 'FEFCO 0422 (incernierato)',
    lid: 'FEFCO 0330 (fondo+cop.)',
    sleeve: 'FEFCO 0501 (manicotto)',
    '0711': 'FEFCO 0711 (fondo aut.)',
    '0901': 'FEFCO 0901 (falda)',
    '0933': 'FEFCO 0933 (alveare)',
  };
  const HINTS = {
    '0201': 'Alette sui lati L = P/2; con la spunta sopra attiva anche le alette sui lati P arrivano a metà di L (L/2).',
    '0202': 'Le alette esterne sui lati L si sovrappongono al centro (regola «Sovrapposizione» nei parametri avanzati).',
    '0203': 'Alette sui lati lunghi L a tutta larghezza P (sovrapposte), alette sui lati corti P a metà.',
    '0204': 'Sia le alette esterne (P/2) sia quelle interne (L/2) arrivano a incontrarsi al centro senza fessure.',
    hsc: 'Mezza scatola americana: alette solo sopra, il fondo resta aperto.',
    '0211': 'Astuccio incollato sul fianco con coperchio e fondo a linguetta infilabile e invito per il pollice.',
    '0215': 'Astuccio con coperchio a linguetta sopra e fondo a coda di rondine (1-2-3 senza colla sul fondo).',
    '0427': 'Scatola a libro automontante senza colla: doppie pareti laterali con piedini a incastro e coperchio con orecchie.',
    '0473': 'Confezione modulare a croce per libri con snodo a 45° tratteggiato, bordi paracolpi e chiusura a biadesivo. Inserisci il lato lungo in L, il lato corto in P e lo spessore dorso massimo in H.',
    '0401': 'Cartella a croce avvolgente per libri, cornici o lastre: piega prima i lati corti e poi quelli lunghi.',
    tray: 'Vassoio aperto: base L×P + 4 pareti alte H, le linguette si incollano all\'interno degli angoli.',
    hinge: 'Un solo pezzo: il coperchio è attaccato alla parete posteriore, il risvolto copre la parete frontale.',
    lid: null,
    sleeve: 'Fascia chiusa a 4 pannelli (L, P, L, P) con aletta di incollaggio; H = altezza verticale del manicotto.',
    '0711': 'Scatola a fondo automatico (crash-lock): incolla i due triangoli a 45° sulle alette corte adiacenti.',
    '0901': 'Falda piana interna: inserisci lunghezza L e larghezza P interne della scatola (il gioco riduce il bordo).',
    '0933': 'Divisori a pettine incrociati: genera tutti i pezzi già pronti da tagliare e incastrare nella scatola.',
  };

  const STORE_LOCAL = 'scatole-plotter-v1';
  const STORE_CACHE = 'scatole-catalogo-cache-v1';
  const STORE_QTY = 'scatole-nest-qty-v1';
  const STORE_TOKEN = 'scatole-gh-token-v1';

  const tPreset = $('tPreset');
  PRESETS.forEach(([v, l]) => tPreset.add(new Option(l, v)));
  tPreset.add(new Option('Personalizzato', 'custom'));

  let mode = 'single'; // 'single' | 'nest'
  let current = null;
  let currentNest = null;
  let activeSheet = 1;
  let activeRef = null; // { id, scope: 'online' | 'local' }

  const num = (id) => parseFloat($(id).value);
  const fmt = (n) => (Math.round(n * 10) / 10).toLocaleString('it-IT');
  const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const ensureIds = (l) => (Array.isArray(l) ? l : []).map((it) => (it.id ? it : { ...it, id: newId() }));

  function toBase64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function fromBase64Utf8(b64) {
    const bin = atob(b64.replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }

  /* --- Storage sicuro (anche in viste protette) --- */
  let persistent = true;
  try { localStorage.setItem(STORE_LOCAL + '-test', '1'); localStorage.removeItem(STORE_LOCAL + '-test'); } catch (e) { persistent = false; }
  const memStore = {};
  function lsGet(k) {
    if (persistent) { try { return localStorage.getItem(k); } catch (e) { persistent = false; } }
    return memStore[k] ?? null;
  }
  function lsSet(k, v) {
    memStore[k] = v;
    if (persistent) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { persistent = false; } }
    $('storeNote').style.display = persistent ? 'none' : '';
  }

  /* --- Stato catalogo online, bozze locali e quantità nesting --- */
  let onlineItems = [];
  let catalogSha = null;
  let syncing = false;

  // Carica eventuale cache locale del catalogo all'avvio immediato
  try {
    const cached = JSON.parse(lsGet(STORE_CACHE) || '[]');
    if (Array.isArray(cached)) onlineItems = ensureIds(cached);
  } catch (e) {}

  function loadLocal() {
    try { const v = JSON.parse(lsGet(STORE_LOCAL)); return ensureIds(Array.isArray(v) ? v : []); } catch (e) { return []; }
  }
  function saveLocal(l) {
    lsSet(STORE_LOCAL, JSON.stringify(l));
  }

  function loadQtyMap() {
    try { return JSON.parse(lsGet(STORE_QTY)) || {}; } catch (e) { return {}; }
  }
  function saveQtyMap(m) {
    lsSet(STORE_QTY, JSON.stringify(m));
  }
  function getQty(it) {
    const m = loadQtyMap();
    if (m[it.id] !== undefined) return Math.max(0, Math.floor(m[it.id] || 0));
    return Math.max(0, Math.floor(it.nestQty || 0));
  }
  function setQty(id, qty) {
    const m = loadQtyMap();
    m[id] = Math.max(0, Math.min(500, Math.floor(qty || 0)));
    saveQtyMap(m);
    renderLists();
    update();
  }

  function allItems() {
    return [
      ...onlineItems.map((x) => ({ ...x, _scope: 'online' })),
      ...loadLocal().map((x) => ({ ...x, _scope: 'local' })),
    ];
  }

  /* --- Token Gestore e sincronizzazione GitHub --- */
  let ghToken = lsGet(STORE_TOKEN) || '';
  const isOwner = () => !!ghToken;

  function setAdminMsg(txt, isErr) {
    const el = $('adminMsg');
    if (!txt) { el.style.display = 'none'; el.textContent = ''; return; }
    el.style.display = '';
    el.style.color = isErr ? '#c0392b' : '#1f5f39';
    el.textContent = txt;
  }

  function renderAdminUI() {
    const unlocked = isOwner();
    $('adminLocked').style.display = unlocked ? 'none' : '';
    $('adminUnlocked').style.display = unlocked ? '' : 'none';
    $('btnSaveOnline').style.display = unlocked ? '' : 'none';
    $('btnSave').textContent = unlocked ? '💾 Salva solo su questo PC' : '💾 Salva bozza su questo PC';
  }

  async function fetchCatalog(manual) {
    if (manual) $('catStatus').textContent = 'Aggiornamento catalogo online…';
    const headers = { Accept: 'application/vnd.github+json' };
    if (ghToken) headers.Authorization = `Bearer ${ghToken}`;
    try {
      const r = await fetch(`https://api.github.com/repos/${GH_REPO}/contents/${GH_FILE}?ref=${GH_BRANCH}&_=${Date.now()}`, {
        headers, cache: 'no-store',
      });
      if (r.ok) {
        const data = await r.json();
        catalogSha = data.sha;
        const parsed = JSON.parse(fromBase64Utf8(data.content || ''));
        if (Array.isArray(parsed)) {
          onlineItems = ensureIds(parsed);
          lsSet(STORE_CACHE, JSON.stringify(onlineItems));
          $('catStatus').textContent = onlineItems.length
            ? `Catalogo condiviso sincronizzato (${onlineItems.length} ${onlineItems.length === 1 ? 'scatola' : 'scatole'}).`
            : 'Catalogo condiviso attivo (ancora vuoto).';
          renderLists();
          update();
          return;
        }
      }
    } catch (e) {}

    // Fallback: lettura file statico ./catalogo.json (GitHub Pages)
    try {
      const r2 = await fetch(`./catalogo.json?_=${Date.now()}`, { cache: 'no-store' });
      if (r2.ok) {
        const parsed = await r2.json();
        if (Array.isArray(parsed)) {
          onlineItems = ensureIds(parsed);
          lsSet(STORE_CACHE, JSON.stringify(onlineItems));
          $('catStatus').textContent = onlineItems.length
            ? `Catalogo condiviso (${onlineItems.length} ${onlineItems.length === 1 ? 'scatola' : 'scatole'}).`
            : 'Catalogo condiviso attivo (ancora vuoto).';
          renderLists();
          update();
          return;
        }
      }
    } catch (e) {}

    $('catStatus').textContent = onlineItems.length
      ? `Catalogo in cache (${onlineItems.length}).`
      : 'Catalogo online non raggiungibile da questa vista.';
    renderLists();
    update();
  }

  const FIELDS = ['name', 'type', 'L', 'P', 'H', 't', 'glue', 'slot', 'lidHeight', 'clearance', 'tab', 'overlap', 'cellsL', 'cellsP', 'hMin', 'hStep', 'buffer', 'tapeBand', 'cutLayer', 'creaseLayer'];
  function cleanForCatalog(it) {
    const out = { id: it.id || newId(), dimMode: it.dimMode || 'inner', innerMeet: it.innerMeet !== undefined ? !!it.innerMeet : true };
    FIELDS.forEach((f) => { if (it[f] !== undefined) out[f] = it[f]; });
    if (it.type === '0473' || it.diagDash !== undefined) out.diagDash = it.diagDash !== undefined ? !!it.diagDash : true;
    if (it.type === '0473' || it.tearStrip !== undefined) out.tearStrip = !!it.tearStrip;
    return out;
  }

  async function pushCatalog(nextList, commitMessage) {
    if (!ghToken || syncing) return false;
    syncing = true;
    setAdminMsg('Salvataggio nel catalogo online in corso…', false);
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${ghToken}`,
      'Content-Type': 'application/json',
    };
    try {
      // Recupera sempre l'ultimo SHA per evitare conflitti
      const cur = await fetch(`https://api.github.com/repos/${GH_REPO}/contents/${GH_FILE}?ref=${GH_BRANCH}&_=${Date.now()}`, {
        headers, cache: 'no-store',
      });
      if (cur.ok) {
        const cj = await cur.json();
        catalogSha = cj.sha;
      }
      const cleaned = nextList.map(cleanForCatalog);
      const body = {
        message: commitMessage || 'Aggiorna catalogo scatole',
        content: toBase64Utf8(JSON.stringify(cleaned, null, 2) + '\n'),
        branch: GH_BRANCH,
      };
      if (catalogSha) body.sha = catalogSha;
      const put = await fetch(`https://api.github.com/repos/${GH_REPO}/contents/${GH_FILE}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(body),
      });
      if (!put.ok) {
        const errData = await put.json().catch(() => ({}));
        throw new Error(errData.message || `Errore GitHub (${put.status})`);
      }
      const putData = await put.json();
      catalogSha = putData.content && putData.content.sha ? putData.content.sha : catalogSha;
      onlineItems = cleaned;
      lsSet(STORE_CACHE, JSON.stringify(onlineItems));
      $('catStatus').textContent = `Catalogo condiviso aggiornato (${onlineItems.length} ${onlineItems.length === 1 ? 'scatola' : 'scatole'}).`;
      setAdminMsg('✅ Pubblicato online! Visibile subito a tutti gli utenti.', false);
      syncing = false;
      renderLists();
      update();
      return true;
    } catch (e) {
      syncing = false;
      const raw = e && e.message ? e.message : String(e);
      const msg = raw.includes('Resource not accessible by personal access token')
        ? 'Al token manca il permesso di scrittura: su GitHub imposta «Only select repositories → scatole-plotter» e sotto Repository permissions → «Contents: Read and write» (oppure crea un token classico con «public_repo»).'
        : raw;
      setAdminMsg('Errore pubblicazione: ' + msg, true);
      return false;
    }
  }

  $('btnShowAdmin').onclick = () => {
    const f = $('adminForm');
    f.style.display = f.style.display === 'none' ? '' : 'none';
    if (f.style.display !== 'none') $('ghTokenInput').focus();
  };
  $('btnAdminCancel').onclick = () => {
    $('adminForm').style.display = 'none';
    setAdminMsg('', false);
  };
  $('btnAdminLogin').onclick = async () => {
    const tok = $('ghTokenInput').value.trim();
    if (!tok) { setAdminMsg('Inserisci il token GitHub.', true); return; }
    setAdminMsg('Verifica permessi in corso…', false);
    try {
      const r = await fetch(`https://api.github.com/repos/${GH_REPO}`, {
        headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${tok}` },
      });
      if (!r.ok) throw new Error('Token non valido o senza accesso al repository.');
      const repo = await r.json();
      if (repo.permissions && !repo.permissions.push) {
        throw new Error('Il token non ha il permesso di scrittura (Contents: Read and write).');
      }
      ghToken = tok;
      lsSet(STORE_TOKEN, tok);
      $('ghTokenInput').value = '';
      $('adminForm').style.display = 'none';
      setAdminMsg('✅ Modalità gestore attiva su questo browser.', false);
      renderAdminUI();
      renderLists();
      fetchCatalog(false);
    } catch (e) {
      setAdminMsg(e.message, true);
    }
  };
  $('btnAdminLogout').onclick = () => {
    ghToken = '';
    lsSet(STORE_TOKEN, null);
    if (activeRef && activeRef.scope === 'online') activeRef = null;
    setAdminMsg('', false);
    renderAdminUI();
    renderLists();
  };
  $('btnRefreshCat').onclick = () => fetchCatalog(true);

  /* --- Parametri e geometria --- */
  function params() {
    const t = num('t');
    const slotRaw = $('slot').value.trim();
    return {
      type: $('type').value,
      dimMode: document.querySelector('input[name=dimMode]:checked').value,
      L: num('L'), P: num('P'), H: num('H'), t,
      glue: num('glue'), slot: slotRaw === '' ? 2 * t : parseFloat(slotRaw),
      tab: num('tab'), clearance: num('clearance'), lidHeight: num('lidHeight'),
      overlap: num('overlap'), cellsL: Math.round(num('cellsL')), cellsP: Math.round(num('cellsP')),
      hMin: num('hMin'), hStep: num('hStep'), buffer: num('buffer'), tapeBand: num('tapeBand'),
      diagDash: $('diagDash').checked, tearStrip: $('tearStrip').checked,
      innerMeet: $('innerMeet').checked,
    };
  }

  function itemToParams(it) {
    const t = parseFloat(it.t) || 3;
    const slotStr = (it.slot ?? '').toString().trim();
    return {
      type: it.type || '0201',
      dimMode: it.dimMode || 'inner',
      L: parseFloat(it.L) || 300,
      P: parseFloat(it.P) || 150,
      H: parseFloat(it.H) || 200,
      t,
      glue: parseFloat(it.glue ?? 30),
      slot: slotStr === '' ? 2 * t : parseFloat(slotStr),
      tab: parseFloat(it.tab ?? 25),
      clearance: parseFloat(it.clearance ?? 0.5),
      lidHeight: parseFloat(it.lidHeight ?? 30),
      overlap: parseFloat(it.overlap ?? 30),
      cellsL: Math.round(parseFloat(it.cellsL ?? 3)),
      cellsP: Math.round(parseFloat(it.cellsP ?? 2)),
      hMin: parseFloat(it.hMin ?? 5),
      hStep: parseFloat(it.hStep ?? 5),
      buffer: parseFloat(it.buffer ?? 15),
      tapeBand: parseFloat(it.tapeBand ?? 25),
      diagDash: it.diagDash !== undefined ? !!it.diagDash : true,
      tearStrip: !!it.tearStrip,
      innerMeet: it.innerMeet !== undefined ? !!it.innerMeet : true,
    };
  }

  function sheetOpts() {
    return {
      sheetW: num('sheetW'),
      sheetH: num('sheetH'),
      margin: num('sheetMargin'),
      gap: num('sheetGap'),
      allowRotate: $('allowRotate').checked,
    };
  }

  function validate(p) {
    const reqPos = p.type === '0901' ? ['L', 'P', 't'] : ['L', 'P', 'H', 't'];
    for (const k of ['L', 'P', 't', 'glue', 'slot', 'tab', 'clearance', 'lidHeight', 'overlap'])
      if (!isFinite(p[k]) || p[k] < 0) return 'Controlla i valori inseriti.';
    if (p.type !== '0901' && (!isFinite(p.H) || p.H <= 0)) return 'L\'altezza H deve essere maggiore di zero.';
    for (const k of reqPos) if (p[k] <= 0) return 'Lunghezza L, larghezza P e spessore devono essere maggiori di zero.';
    if (p.type === '0933' && (!isFinite(p.cellsL) || !isFinite(p.cellsP) || p.cellsL < 2 || p.cellsP < 2)) {
      return 'Inserisci almeno 2 celle per lato.';
    }
    if (p.type === '0473') {
      if (!isFinite(p.hMin) || p.hMin <= 0 || p.hMin > p.H) {
        return 'Il dorso minimo deve essere positivo e non superiore al dorso massimo H.';
      }
      if (!isFinite(p.hStep) || p.hStep < 0) return 'Il passo delle cordonature non può essere negativo.';
      if (!isFinite(p.buffer) || p.buffer < 0) return 'Il bordo paracolpi non può essere negativo.';
      if (!isFinite(p.tapeBand) || p.tapeBand < 10) return 'La fascia biadesivo deve essere almeno 10 mm.';
    }
    return '';
  }

  function dimOverlay(result, padL, padT, fs) {
    if (!$('showDims').checked) return '';
    const W = result.width;
    const sw = Math.max(0.8, fs * 0.08);
    let out = `<g stroke="#6b6257" fill="#4a433b" font-size="${fs}" font-family="system-ui,sans-serif" text-anchor="middle">`;
    const yTop = fs * 1.35;
    out += `<line x1="${padL}" y1="${yTop}" x2="${padL + W}" y2="${yTop}" stroke-width="${sw}"/>`;
    out += `<line x1="${padL}" y1="${yTop - fs * 0.25}" x2="${padL}" y2="${yTop + fs * 0.25}" stroke-width="${sw}"/>`;
    out += `<line x1="${padL + W}" y1="${yTop - fs * 0.25}" x2="${padL + W}" y2="${yTop + fs * 0.25}" stroke-width="${sw}"/>`;
    out += `<text x="${padL + W / 2}" y="${fs * 1.02}" stroke="none">${fmt(W)} mm</text>`;

    if (result.meta && result.meta.twist) {
      const tw = result.meta.twist;
      const yO = padT + tw.yOff;
      const fsIn = fs * 0.85;
      // Quota verticale altezza totale a destra
      const xR = padL + W + fs * 0.9;
      out += `<line x1="${xR}" y1="${padT}" x2="${xR}" y2="${padT + result.height}" stroke-width="${sw}"/>`;
      out += `<line x1="${xR - fs * 0.25}" y1="${padT}" x2="${xR + fs * 0.25}" y2="${padT}" stroke-width="${sw}"/>`;
      out += `<line x1="${xR - fs * 0.25}" y1="${padT + result.height}" x2="${xR + fs * 0.25}" y2="${padT + result.height}" stroke-width="${sw}"/>`;
      out += `<text transform="translate(${xR + fs * 0.95} ${padT + result.height / 2}) rotate(90)" stroke="none">${fmt(result.height)} mm</text>`;

      // Fascia biadesivo non esportata in alto sulla colonna destra
      out += `<rect x="${padL + tw.S}" y="${yO}" width="${tw.W_outer}" height="${tw.tapeBand}" fill="#d9a05b" fill-opacity="0.22" stroke="#b8742a" stroke-dasharray="4 3" stroke-width="${sw}"/>`;
      out += `<g stroke="none" font-size="${fsIn}">`;
      if (tw.W_outer > fsIn * 6) {
        out += `<text x="${padL + tw.S + tw.W_outer / 2}" y="${yO + tw.tapeBand / 2 + fsIn * 0.34}" fill="#8a5418" font-weight="600">BIADESIVO (${fmt(tw.tapeBand)} mm)</text>`;
      }
      out += `<g fill="#5e554b">`;
      if (tw.S > fsIn * 6 && tw.y_A - tw.y_R0 > fsIn * 1.5) {
        out += `<text x="${padL + tw.S / 2}" y="${yO + (tw.y_R0 + tw.y_A) / 2 + fsIn * 0.34}">FASCIA INTERNA</text>`;
      }
      if (tw.h > fsIn * 3) {
        out += `<text x="${padL + tw.S - tw.h * 0.42}" y="${yO + tw.y_A + tw.h * 0.98}" font-size="${fsIn * 0.9}">SNODO 45°</text>`;
      }
      if (tw.W_outer > fsIn * 8 && tw.y_outer_bot - tw.y_outer_top > fsIn * 3.5) {
        const yMid = yO + (tw.y_outer_top + tw.y_outer_bot) / 2;
        out += `<text x="${padL + tw.S + tw.W_outer / 2}" y="${yMid - fs * 0.35}" font-weight="600">BASE LIBRO (${fmt(result.inner.L)}×${fmt(result.inner.P)})</text>`;
        out += `<text x="${padL + tw.S + tw.W_outer / 2}" y="${yMid + fs * 0.95}" font-size="${fsIn * 0.92}">ONDA CONSIGLIATA ↕</text>`;
      }
      out += `</g></g>`;
    } else if (result.meta && result.params) {
      const p = result.params, inn = result.inner, t = p.t;
      const a = inn.L + t, b = inn.P + t, G = p.glue;
      const T = Math.max(result.meta.flapL, result.meta.flapP - t / 2, 0);
      const yMid = padT + T + result.meta.bodyH / 2;
      const fsIn = fs * 0.85;
      out += `<g stroke="none" fill="#5e554b" font-size="${fsIn}">`;
      if (a > fsIn * 5) out += `<text x="${padL + G + a / 2}" y="${yMid}">L: ${fmt(inn.L)} · H: ${fmt(inn.H)}</text>`;
      if (b > fsIn * 3.2) out += `<text x="${padL + G + a + b / 2}" y="${yMid}">P: ${fmt(inn.P)}</text>`;
      if (result.meta.flapL >= fsIn * 1.1 && a > fsIn * 4.5) {
        out += `<text x="${padL + G + a / 2}" y="${padT + T - result.meta.flapL / 2 + fsIn * 0.35}">aletta ${fmt(result.meta.flapL)} mm</text>`;
      }
      if (result.meta.flapP >= fsIn * 1.1 && b > fsIn * 2.4) {
        const lblP = b > fsIn * 5 ? `aletta ${fmt(result.meta.flapP)} mm` : `${fmt(result.meta.flapP)}`;
        out += `<text x="${padL + G + a + b / 2}" y="${padT + T + t / 2 - result.meta.flapP / 2 + fsIn * 0.35}">${lblP}</text>`;
      }
      out += `</g>`;
    }
    out += `</g>`;
    return out;
  }

  function svg(result) {
    const showD = $('showDims').checked;
    const fs = Math.max(10, Math.min(20, Math.max(result.width, result.height) * 0.02));
    const padL = showD ? 16 : 10, padT = showD ? Math.round(fs * 2.0) : 10, padB = 12;
    const padR = showD && result.meta && result.meta.twist ? Math.round(fs * 2.4) : padL;
    const w = result.width + padL + padR, h = result.height + padT + padB;
    const d = (p) => 'M' + p.pts.map(([x, y]) => `${x + padL} ${y + padT}`).join(' L') + (p.closed ? ' Z' : '');
    const draw = (layer, attrs) => result.paths.filter((p) => p.layer === layer)
      .map((p) => `<path d="${d(p)}" ${attrs}/>`).join('');
    return `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linejoin="round">
      ${draw('crease', 'stroke="#13e" stroke-width="1.2" vector-effect="non-scaling-stroke"')}
      ${draw('cut', 'stroke="#e11" stroke-width="1.6" vector-effect="non-scaling-stroke"')}
      ${dimOverlay(result, padL, padT, fs)}</svg>`;
  }

  function svgNest(nest, sheetIdx) {
    const sh = nest.sheets.find((s) => s.index === sheetIdx) || nest.sheets[0];
    const showD = $('showDims').checked;
    const W = nest.sheetW, H = nest.sheetH, m = nest.margin;
    const fs = Math.max(14, Math.min(38, Math.max(W, H) * 0.017));
    const padL = showD ? Math.round(fs * 1.2) : 14;
    const padT = showD ? Math.round(fs * 2.1) : 14;
    const padB = 16;
    const vw = W + 2 * padL, vh = H + padT + padB;

    let body = `<rect x="${padL}" y="${padT}" width="${W}" height="${H}" fill="#fdfaf3" stroke="#555" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
    if (m > 0 && W > 2 * m && H > 2 * m) {
      body += `<rect x="${padL + m}" y="${padT + m}" width="${W - 2 * m}" height="${H - 2 * m}" fill="none" stroke="#bbb" stroke-dasharray="6 4" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
    }
    if (sh) {
      const d = (p) => 'M' + p.pts.map(([x, y]) => `${x + padL} ${y + padT}`).join(' L') + (p.closed ? ' Z' : '');
      body += sh.paths.filter((p) => p.layer === 'crease')
        .map((p) => `<path d="${d(p)}" stroke="#13e" stroke-width="1.15" vector-effect="non-scaling-stroke"/>`).join('');
      body += sh.paths.filter((p) => p.layer === 'cut')
        .map((p) => `<path d="${d(p)}" stroke="#e11" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`).join('');
      if (showD) {
        const fsLbl = fs * 0.85;
        body += `<g font-size="${fsLbl}" font-family="system-ui,sans-serif" fill="#3a332b" text-anchor="middle" stroke="none">`;
        for (const pl of sh.placements) {
          if (pl.w < fsLbl * 3 || pl.h < fsLbl * 1.4) continue;
          const cx = padL + pl.x + pl.w / 2;
          const cy = padT + pl.y + pl.h / 2 + fsLbl * 0.32;
          const tag = `${escHtml(pl.name)} #${pl.copyIndex}${pl.rotated ? ' (90°)' : ''}`;
          body += `<text x="${cx}" y="${cy}">${tag}</text>`;
        }
        body += `</g>`;
      }
    }
    if (showD) {
      const yTop = fs * 1.3;
      const sw = Math.max(1, fs * 0.07);
      body += `<g stroke="#6b6257" fill="#4a433b" font-size="${fs}" font-family="system-ui,sans-serif" text-anchor="middle">`;
      body += `<line x1="${padL}" y1="${yTop}" x2="${padL + W}" y2="${yTop}" stroke-width="${sw}"/>`;
      body += `<text x="${padL + W / 2}" y="${fs * 0.98}" stroke="none">Lastra ${fmt(W)} × ${fmt(H)} mm</text>`;
      body += `</g>`;
    }
    return `<svg viewBox="0 0 ${vw} ${vh}" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linejoin="round">${body}</svg>`;
  }

  function dimsText(p) {
    if (p.type === '0901') return `${fmt(p.L)}×${fmt(p.P)} mm`;
    if (p.type === '0933') return `${fmt(p.L)}×${fmt(p.P)}×${fmt(p.H)} mm (${p.cellsL}×${p.cellsP})`;
    if (p.type === '0473') return `${fmt(p.L)}×${fmt(p.P)}×${fmt(p.hMin)}–${fmt(p.H)} mm`;
    return `${fmt(p.L)}×${fmt(p.P)}×${fmt(p.H)} mm`;
  }

  function updateNestBadge() {
    const tot = allItems().reduce((s, it) => s + getQty(it), 0);
    $('nestBadge').textContent = tot > 0 ? `${tot} pz` : '';
  }

  function updateSingle() {
    const p = params();
    const err = validate(p);
    $('error').textContent = err;
    $('sheetTabs').style.display = 'none';

    const canInnerMeet = p.type === '0201' || p.type === 'hsc';
    const hasGlue = ['0201', '0202', '0203', '0204', 'hsc', 'sleeve', '0211', '0215', '0711'].includes(p.type);
    const hasSlot = ['0201', '0202', '0203', '0204', 'hsc', '0211', '0215', '0711'].includes(p.type);
    const hasLidH = ['lid', 'hinge', '0211', '0215'].includes(p.type);
    const hasClear = ['lid', '0901', '0933'].includes(p.type);
    const hasTab = ['tray', 'lid', 'hinge'].includes(p.type);
    const preferLgeP = ['0202', '0203', '0211', '0215', '0711', '0473'].includes(p.type) || (canInnerMeet && !p.innerMeet);

    $('innerMeetWrap').style.display = canInnerMeet ? '' : 'none';
    $('wrapH').style.visibility = p.type === '0901' ? 'hidden' : 'visible';
    $('labelH').textContent = p.type === '0473' ? 'Dorso max H (mm)' : 'Altezza H (mm)';
    $('dimModeRow').style.display = p.type === '0901' || p.type === '0933' ? 'none' : '';
    $('gridOpts').style.display = p.type === '0933' ? '' : 'none';
    $('twistOpts').style.display = p.type === '0473' ? '' : 'none';
    $('slotOpts').style.display = hasGlue || hasSlot ? '' : 'none';
    $('wrapGlue').style.display = hasGlue ? '' : 'none';
    $('wrapSlot').style.display = hasSlot ? '' : 'none';
    $('overlapOpt').style.display = p.type === '0202' ? '' : 'none';
    $('lidOpts').style.display = hasLidH || hasClear ? '' : 'none';
    $('wrapLidH').style.display = hasLidH ? '' : 'none';
    $('wrapClear').style.display = hasClear ? '' : 'none';
    $('tabOpt').style.display = hasTab ? '' : 'none';

    if (!err && preferLgeP && p.P > p.L) {
      $('swapBanner').style.display = '';
      $('swapText').textContent = p.type === '0473'
        ? `Hai inserito Larghezza P (${fmt(p.P)} mm) maggiore di Lunghezza L (${fmt(p.L)} mm): per la Twist-Wrap il lato lungo del libro va in L e il lato corto in P.`
        : `Hai inserito Larghezza P (${fmt(p.P)} mm) maggiore di Lunghezza L (${fmt(p.L)} mm): nello standard FEFCO il lato lungo della base va in L così le alette esterne sono alte solo ${fmt(p.L / 2)} mm invece di ${fmt(p.P / 2)} mm.`;
    } else {
      $('swapBanner').style.display = 'none';
    }

    $('dimHint').textContent = p.type === 'lid'
      ? (p.dimMode === 'inner'
        ? 'Misure interne del fondo (L×P×H). Il coperchio viene calcolato per chiudersi sopra il fondo.'
        : 'Lunghezza L e larghezza P esterne del coperchio chiuso; H = altezza interna del fondo.')
      : HINTS[p.type];

    const showCanvasError = (msg) => {
      current = null;
      $('info').innerHTML = '';
      $('canvas').innerHTML = `<div class="warn-box" style="margin:24px auto;max-width:480px"><b>Anteprima non disponibile</b><span>${escHtml(msg)}</span></div>`;
    };

    if (err) { showCanvasError(err); return; }
    try {
      current = { ...Geometry.build(p), params: p };
      const area = (current.width * current.height) / 1e6;
      let extra = `<span>Interno (L×P×H): <b>${fmt(current.inner.L)}×${fmt(current.inner.P)}×${fmt(current.inner.H)} mm</b></span>`;
      if (current.meta && current.meta.twist) {
        const tw = current.meta.twist;
        const hRng = tw.Hs.length > 1 ? `${fmt(tw.Hs[0])}–${fmt(tw.Hs[tw.Hs.length - 1])}` : fmt(tw.Hs[0]);
        extra = `<span>Interno libro: <b>${fmt(current.inner.L)}×${fmt(current.inner.P)} mm</b></span>` +
          `<span>Dorso: <b>${hRng} mm</b> (${tw.Hs.length} ${tw.Hs.length === 1 ? 'livello' : 'livelli'})</span>` +
          `<span>Paracolpi: <b>${fmt(tw.buf)} mm/lato</b></span>` +
          `<span>Sormonto biadesivo: <b>${fmt(tw.ovMin)}–${fmt(tw.ovMax)} mm</b></span>`;
      } else if (current.meta && current.meta.flapL > 0) {
        extra += `<span>Aletta su L: <b>${fmt(current.meta.flapL)} mm</b> · su P: <b>${fmt(current.meta.flapP)} mm</b></span>`;
      }
      if (p.type === '0901') {
        extra = `<span>Falda tagliata: <b>${fmt(current.width)}×${fmt(current.height)} mm</b></span>`;
      } else if (p.type === '0933') {
        const cellW = (current.inner.L - 2 * p.clearance - (p.cellsL - 1) * p.t) / p.cellsL;
        const cellD = (current.inner.P - 2 * p.clearance - (p.cellsP - 1) * p.t) / p.cellsP;
        const pcs = (p.cellsL - 1) + (p.cellsP - 1);
        extra = `<span>Cella utile: <b>~${fmt(cellW)}×${fmt(cellD)} mm</b> (${pcs} divisori)</span>`;
      }
      $('info').innerHTML = `<span>Foglio necessario: <b>${fmt(current.width)} × ${fmt(current.height)} mm</b></span>` +
        `<span>Superficie: <b>${area.toLocaleString('it-IT', { maximumFractionDigits: 3 })} m²</b></span>` + extra;
      $('canvas').innerHTML = svg(current);
    } catch (e) {
      $('error').textContent = e.message;
      showCanvasError(e.message);
    }
  }

  function updateNest() {
    const so = sheetOpts();
    $('error').textContent = '';
    $('nestWarn').style.display = 'none';
    $('slotOpts').style.display = 'none';
    $('overlapOpt').style.display = 'none';
    $('lidOpts').style.display = 'none';
    $('tabOpt').style.display = 'none';
    if (!isFinite(so.sheetW) || !isFinite(so.sheetH) || so.sheetW <= 0 || so.sheetH <= 0 ||
        !isFinite(so.margin) || so.margin < 0 || !isFinite(so.gap) || so.gap < 0) {
      $('error').textContent = 'Controlla le misure della lastra, margine e distanza.';
      currentNest = null;
      return;
    }
    const items = allItems();
    $('btnAddCurrentToNest').style.display = items.length === 0 ? '' : 'none';

    const selected = [];
    const thicknesses = new Set();
    const buildErrors = [];

    for (const it of items) {
      const q = getQty(it);
      if (!q) continue;
      try {
        const p = itemToParams(it);
        const blank = Geometry.build(p);
        selected.push({ id: it.id, name: it.name || 'Senza nome', blank, qty: q });
        thicknesses.add(p.t);
      } catch (e) {
        buildErrors.push(`${it.name || 'Senza nome'}: ${e.message}`);
      }
    }

    if (thicknesses.size > 1) {
      $('nestWarn').style.display = '';
      $('nestWarn').textContent = `Attenzione: stai combinando scatole con spessori diversi (${[...thicknesses].map(fmt).join(' mm, ')} mm) sulla stessa lastra.`;
    }

    try {
      currentNest = Nesting.pack(selected, so);
    } catch (e) {
      currentNest = null;
      $('error').textContent = e.message;
      return;
    }

    const errs = [...buildErrors];
    if (currentNest.oversized.length) {
      for (const o of currentNest.oversized) {
        errs.push(`«${o.name}» (${fmt(o.width)}×${fmt(o.height)} mm) non entra nella lastra utile ${fmt(so.sheetW - 2 * so.margin)}×${fmt(so.sheetH - 2 * so.margin)} mm.`);
      }
    }
    $('error').textContent = errs.join(' ');

    const nSheets = currentNest.sheets.length;
    if (activeSheet > nSheets) activeSheet = Math.max(1, nSheets);
    $('exportScopeWrap').style.display = nSheets > 1 ? '' : 'none';

    if (nSheets > 1) {
      $('sheetTabs').style.display = '';
      $('sheetTabs').innerHTML = '';
      for (const sh of currentNest.sheets) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = sh.index === activeSheet ? 'active' : '';
        b.textContent = `Lastra ${sh.index} (${sh.placements.length} pz · ${fmt(sh.efficiency)}%)`;
        b.onclick = () => { activeSheet = sh.index; updateNest(); };
        $('sheetTabs').appendChild(b);
      }
    } else {
      $('sheetTabs').style.display = 'none';
    }

    if (!nSheets) {
      $('info').innerHTML = `<span>Lastra: <b>${fmt(so.sheetW)} × ${fmt(so.sheetH)} mm</b></span>` +
        `<span>Seleziona almeno <b>1 pz</b> nel Catalogo scatole a destra per calcolare il nesting.</span>`;
    } else {
      const waste = Math.max(0, 100 - currentNest.efficiency);
      $('info').innerHTML =
        `<span>Lastre usate: <b>${nSheets}</b> (${fmt(so.sheetW)}×${fmt(so.sheetH)} mm)</span>` +
        `<span>Pezzi piazzati: <b>${currentNest.totalPlaced}</b></span>` +
        `<span>Resa media: <b>${fmt(currentNest.efficiency)}%</b> · Sfrido: <b>${fmt(waste)}%</b></span>`;
    }
    $('canvas').innerHTML = svgNest(currentNest, activeSheet);
  }

  function update() {
    updateNestBadge();
    if (mode === 'nest') updateNest();
    else updateSingle();
  }

  function setMode(nextMode) {
    mode = nextMode;
    $('tabSingle').classList.toggle('active', mode === 'single');
    $('tabNest').classList.toggle('active', mode === 'nest');
    $('singleControls').style.display = mode === 'single' ? '' : 'none';
    $('nestControls').style.display = mode === 'nest' ? '' : 'none';
    $('saveRow').style.display = mode === 'single' ? '' : 'none';
    $('sheetLegend').style.display = mode === 'nest' ? '' : 'none';
    $('btnPdf').textContent = mode === 'nest' ? '⬇ Salva PDF Lastra' : '⬇ Salva PDF';
    $('btnDxf').textContent = mode === 'nest' ? '⬇ Salva DXF Lastra' : '⬇ Salva DXF';

    if (mode === 'nest') {
      const items = allItems();
      if (items.length && items.every((it) => getQty(it) === 0)) {
        const m = loadQtyMap();
        items.forEach((it) => { m[it.id] = 1; });
        saveQtyMap(m);
      }
      renderLists();
    } else {
      renderLists();
    }
    update();
  }

  $('tabSingle').onclick = () => setMode('single');
  $('tabNest').onclick = () => setMode('nest');

  $('btnSwapLP').onclick = () => {
    const tmp = $('L').value;
    $('L').value = $('P').value;
    $('P').value = tmp;
    update();
  };

  /* --- Preset formati libro per Twist-Wrap (FEFCO 0473) --- */
  const bookPreset = $('bookPreset');
  const applyBookPreset = (key) => {
    const bp = BOOK_PRESETS[key];
    if (!bp) return;
    bookPreset.value = key;
    $('L').value = bp.L;
    $('P').value = bp.P;
    $('H').value = bp.H;
    $('hMin').value = bp.hMin;
    $('hStep').value = bp.hStep;
    $('buffer').value = bp.buffer;
    $('tapeBand').value = bp.tapeBand;
    $('t').value = bp.t;
    $('t').dispatchEvent(new Event('input'));
    document.querySelector('input[name=dimMode][value=inner]').checked = true;
  };
  const syncBookPreset = () => {
    if ($('type').value !== '0473') return;
    const L = num('L'), P = num('P');
    const found = Object.entries(BOOK_PRESETS).find(([, bp]) => bp.L === L && bp.P === P);
    bookPreset.value = found ? found[0] : 'custom';
  };
  bookPreset.onchange = () => {
    if (!BOOK_PRESETS[bookPreset.value]) return;
    applyBookPreset(bookPreset.value);
    update();
  };
  $('type').addEventListener('change', () => {
    if ($('type').value === '0473') {
      const p = params();
      let ok = !validate(p);
      if (ok) {
        try { Geometry.build(p); } catch (e) { ok = false; }
      }
      if (!ok || (p.H > 60 && bookPreset.value === 'custom')) {
        applyBookPreset('A4');
      } else {
        syncBookPreset();
      }
    }
    update();
  });
  $('L').addEventListener('input', syncBookPreset);
  $('P').addEventListener('input', syncBookPreset);

  /* --- Controlli lastra --- */
  const sheetPreset = $('sheetPreset');
  sheetPreset.onchange = () => {
    if (sheetPreset.value !== 'custom') {
      const [w, h] = sheetPreset.value.split('x');
      $('sheetW').value = w;
      $('sheetH').value = h;
      update();
    }
  };
  const syncSheetPreset = () => {
    const key = `${num('sheetW')}x${num('sheetH')}`;
    const found = [...sheetPreset.options].some((o) => o.value === key);
    sheetPreset.value = found ? key : 'custom';
  };
  $('sheetW').addEventListener('input', syncSheetPreset);
  $('sheetH').addEventListener('input', syncSheetPreset);

  $('btnSwapSheet').onclick = () => {
    const tmp = $('sheetW').value;
    $('sheetW').value = $('sheetH').value;
    $('sheetH').value = tmp;
    syncSheetPreset();
    update();
  };
  $('btnAllOne').onclick = () => {
    const m = loadQtyMap();
    allItems().forEach((it) => { m[it.id] = 1; });
    saveQtyMap(m);
    renderLists(); update();
  };
  $('btnClearQty').onclick = () => {
    const m = loadQtyMap();
    allItems().forEach((it) => { m[it.id] = 0; });
    saveQtyMap(m);
    renderLists(); update();
  };
  $('btnAddCurrentToNest').onclick = () => {
    try {
      const p = params();
      Geometry.build(p);
      const it = { ...snapshotFromForm(p.dimMode), id: newId() };
      saveLocal([it, ...loadLocal()]);
      setQty(it.id, 1);
    } catch (e) {
      $('error').textContent = e.message;
    }
  };

  function fileBase() {
    if (mode === 'nest' && currentNest) {
      const only = currentNest.sheets.length > 1 && $('exportScope').value === 'current' ? `_pag${activeSheet}` : '';
      return `nesting_${currentNest.sheetW}x${currentNest.sheetH}_${currentNest.totalPlaced}pz${only}`;
    }
    const p = current.params;
    const n = ($('name').value.trim() || 'scatola').replace(/[^\w\-]+/g, '_');
    const dims = p.type === '0901' ? `${p.L}x${p.P}` : p.type === '0473' ? `${p.L}x${p.P}x${p.hMin}-${p.H}` : `${p.L}x${p.P}x${p.H}`;
    return `${n}_${p.type}_${dims}_${p.t}mm`;
  }

  /* --- Scelta cartella di salvataggio (File System Access API + fallback) --- */
  const canSavePicker = typeof window.showSaveFilePicker === 'function';
  const canDirPicker = typeof window.showDirectoryPicker === 'function';
  let targetDir = null;

  const FS_DB = 'scatole-plotter-fs';
  function idbOp(modeDb, fn) {
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(FS_DB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore('kv');
        req.onerror = () => resolve(null);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('kv', modeDb);
          const st = tx.objectStore('kv');
          fn(st, resolve);
        };
      } catch (e) { resolve(null); }
    });
  }
  const saveDirHandle = (h) => idbOp('readwrite', (st, res) => {
    const r = h ? st.put(h, 'outDir') : st.delete('outDir');
    r.onsuccess = () => res(true); r.onerror = () => res(false);
  });
  const loadDirHandle = () => idbOp('readonly', (st, res) => {
    const r = st.get('outDir');
    r.onsuccess = () => res(r.result || null); r.onerror = () => res(null);
  });

  function renderDirUI() {
    if (!canSavePicker && !canDirPicker) {
      $('btnPickDir').style.display = 'none';
      $('askWhereWrap').style.display = 'none';
      $('dirStatus').textContent = '📁 Cartella gestita dal browser';
      $('fsHint').style.display = '';
      $('fsHint').textContent = 'Usa Chrome o Edge per scegliere la cartella direttamente dall\'app, oppure attiva «Chiedi sempre dove salvare i file» nelle impostazioni del browser.';
      return;
    }
    $('btnPickDir').style.display = canDirPicker ? '' : 'none';
    if (targetDir) {
      $('dirStatus').textContent = '📁 Cartella: «' + targetDir.name + '»';
      $('dirStatus').title = targetDir.name;
      $('btnClearDir').style.display = '';
      $('askWhereWrap').style.display = 'none';
    } else {
      $('dirStatus').textContent = '📁 Nessuna cartella fissa';
      $('dirStatus').title = '';
      $('btnClearDir').style.display = 'none';
      $('askWhereWrap').style.display = canSavePicker ? '' : 'none';
    }
  }

  $('btnPickDir').onclick = async () => {
    if (!canDirPicker) return;
    try {
      targetDir = await window.showDirectoryPicker({ mode: 'readwrite' });
      await saveDirHandle(targetDir);
      renderDirUI();
    } catch (e) {
      if (e && e.name !== 'AbortError') {
        $('fsHint').style.display = '';
        $('fsHint').textContent = 'In questa vista protetta la scelta cartella è bloccata: apri il sito web o dist/scatole-plotter.html.';
      }
    }
  };
  $('btnClearDir').onclick = async () => {
    targetDir = null;
    await saveDirHandle(null);
    renderDirUI();
  };
  loadDirHandle().then((h) => { if (h) { targetDir = h; renderDirUI(); } });
  renderDirUI();

  const blobUrls = [];
  function showSavedNotice(msg) {
    const area = $('dlArea');
    area.innerHTML = '';
    const p = document.createElement('p');
    p.className = 'ok';
    p.textContent = msg;
    area.appendChild(p);
  }

  function fallbackDownload(bytes, name, mime) {
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    blobUrls.push(url);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    const area = $('dlArea');
    area.innerHTML = '';
    const p = document.createElement('p');
    p.textContent = 'File pronto: ';
    const link = document.createElement('a');
    link.href = url; link.download = name; link.target = '_blank'; link.rel = 'noopener';
    link.textContent = '⬇ ' + name;
    p.appendChild(link);
    const note = document.createElement('span');
    note.textContent = ' – puoi anche fare clic destro sul link → «Salva link con nome…» per scegliere la cartella.';
    p.appendChild(note);
    area.appendChild(p);
  }

  async function download(bytes, name, mime, extDesc, ext) {
    if (targetDir) {
      try {
        let perm = await targetDir.queryPermission({ mode: 'readwrite' });
        if (perm !== 'granted') perm = await targetDir.requestPermission({ mode: 'readwrite' });
        if (perm === 'granted') {
          const fh = await targetDir.getFileHandle(name, { create: true });
          const w = await fh.createWritable();
          await w.write(bytes);
          await w.close();
          showSavedNotice(`✅ Salvato nella cartella «${targetDir.name}»: ${name}`);
          return;
        }
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    if (canSavePicker && $('askWhere').checked) {
      try {
        const fh = await window.showSaveFilePicker({
          suggestedName: name,
          types: ext ? [{ description: extDesc || name, accept: { [mime]: [ext] } }] : undefined,
        });
        const w = await fh.createWritable();
        await w.write(bytes);
        await w.close();
        showSavedNotice(`✅ Salvato: ${fh.name}`);
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    fallbackDownload(bytes, name, mime);
  }

  $('btnPdf').onclick = () => {
    if (mode === 'nest') {
      if (!currentNest || !currentNest.sheets.length) {
        $('error').textContent = 'Nessun pezzo piazzato sulla lastra da esportare.';
        return;
      }
      const onlySheet = currentNest.sheets.length > 1 && $('exportScope').value === 'current' ? activeSheet : null;
      const bytes = Export.sheetsToPDF(currentNest, { label: $('label').checked, title: fileBase(), onlySheet });
      download(bytes, fileBase() + '.pdf', 'application/pdf', 'Documento PDF', '.pdf');
      return;
    }
    if (!current) return;
    const p = current.params;
    const label = $('label').checked
      ? `${$('name').value || 'Scatola'} - ${TYPE_NAMES[p.type]} LxPxH ${dimsText(p)} - cartone ${p.t} mm` : null;
    download(Export.toPDF(current, { margin: 10, label, title: fileBase() }), fileBase() + '.pdf', 'application/pdf', 'Documento PDF', '.pdf');
  };

  $('btnDxf').onclick = () => {
    const cutL = $('cutLayer').value.trim() || 'TAGLIO';
    const creaseL = $('creaseLayer').value.trim() || 'CORDONATURA';
    if (mode === 'nest') {
      if (!currentNest || !currentNest.sheets.length) {
        $('error').textContent = 'Nessun pezzo piazzato sulla lastra da esportare.';
        return;
      }
      const onlySheet = currentNest.sheets.length > 1 && $('exportScope').value === 'current' ? activeSheet : null;
      const bytes = Export.sheetsToDXF(currentNest, { cutLayer: cutL, creaseLayer: creaseL, onlySheet });
      download(bytes, fileBase() + '.dxf', 'application/dxf', 'Disegno CAD DXF', '.dxf');
      return;
    }
    if (!current) return;
    download(Export.toDXF(current, { cutLayer: cutL, creaseLayer: creaseL }),
      fileBase() + '.dxf', 'application/dxf', 'Disegno CAD DXF', '.dxf');
  };

  /* --- preset spessore --- */
  tPreset.onchange = () => { if (tPreset.value !== 'custom') { $('t').value = tPreset.value; update(); } };
  $('t').addEventListener('input', () => {
    const m = PRESETS.find(([v]) => parseFloat(v) === num('t'));
    tPreset.value = m ? m[0] : 'custom';
  });
  tPreset.value = '3';

  /* --- Render catalogo online + bozze locali --- */
  const snapshotFromForm = (dimMode) => {
    const it = {
      dimMode,
      innerMeet: $('innerMeet').checked,
      diagDash: $('diagDash').checked,
      tearStrip: $('tearStrip').checked,
    };
    FIELDS.forEach((f) => { it[f] = $(f).value; });
    return it;
  };
  const labelOf = (it) => {
    const dims = it.type === '0901' ? `${it.L}×${it.P}`
      : it.type === '0473' ? `${it.L}×${it.P}×${it.hMin ?? 5}–${it.H}`
        : `${it.L}×${it.P}×${it.H}`;
    const grid = it.type === '0933' ? ` (${it.cellsL || 3}×${it.cellsP || 2})` : '';
    const ext = it.dimMode === 'outer' && it.type !== '0901' && it.type !== '0933' ? ' (est.)' : '';
    return `${TYPE_NAMES[it.type] || it.type} ${dims}${grid} – ${it.t} mm${ext}`;
  };

  function openItem(it, scope) {
    FIELDS.forEach((f) => { if (it[f] !== undefined) $(f).value = it[f]; });
    if (it.innerMeet !== undefined) $('innerMeet').checked = !!it.innerMeet;
    $('diagDash').checked = it.diagDash !== undefined ? !!it.diagDash : true;
    $('tearStrip').checked = !!it.tearStrip;
    document.querySelector(`input[name=dimMode][value=${it.dimMode || 'inner'}]`).checked = true;
    activeRef = { id: it.id, scope };
    $('t').dispatchEvent(new Event('input'));
    syncBookPreset();
    if (mode === 'nest') setMode('single');
    else { update(); renderLists(); }
  }

  function renderBoxCard(it, scope) {
    const canEdit = scope === 'local' || isOwner();
    const q = getQty(it);
    const li = document.createElement('li');
    const isAct = activeRef && activeRef.id === it.id && activeRef.scope === scope;
    if (mode === 'single' && isAct) li.className = 'active';
    else if (mode === 'nest' && q > 0) li.className = 'nested';

    let blankNote = '';
    try {
      const b = Geometry.build(itemToParams(it));
      blankNote = ` · steso ${fmt(b.width)}×${fmt(b.height)}`;
    } catch (e) {}

    const editBtns = canEdit
      ? '<button data-a="dup">Duplica</button><button data-a="del">Elimina</button>'
      : '';
    const promoteBtn = scope === 'local' && isOwner()
      ? '<button data-a="pub" class="online-btn" title="Pubblica nel catalogo online">🌐 Pubblica</button>'
      : '';

    li.innerHTML =
      '<b></b><div class="meta"></div>' +
      `<div class="btns"><button data-a="open">Apri</button><button data-a="pdf">PDF</button><button data-a="dxf">DXF</button>${promoteBtn}${editBtns}</div>` +
      '<div class="qty-row"><span>Lastra:</span>' +
      '<button type="button" data-q="-1">−</button>' +
      '<input type="number" min="0" max="500" step="1" aria-label="Quantità nesting">' +
      '<button type="button" data-q="+1">＋</button><span>pz</span>' +
      '<button type="button" class="fill-btn" data-q="fill" title="Calcola quanti pezzi di questa scatola entrano in 1 lastra">Max 1 lastra</button></div>';

    li.querySelector('b').textContent = it.name || 'Senza nome';
    li.querySelector('.meta').textContent = labelOf(it) + blankNote;

    const qInput = li.querySelector('input[type=number]');
    qInput.value = q;
    qInput.onchange = () => setQty(it.id, parseInt(qInput.value, 10));

    li.querySelectorAll('button[data-q]').forEach((qb) => {
      qb.onclick = () => {
        const act = qb.dataset.q;
        if (act === '-1') setQty(it.id, q - 1);
        else if (act === '+1') setQty(it.id, q + 1);
        else if (act === 'fill') {
          try {
            const b = Geometry.build(itemToParams(it));
            const maxN = Nesting.maxOnOneSheet(b, sheetOpts());
            if (maxN <= 0) {
              if (mode !== 'nest') setMode('nest');
              $('error').textContent = `«${it.name || 'Senza nome'}» (${fmt(b.width)}×${fmt(b.height)} mm) non entra nella lastra impostata.`;
              return;
            }
            const m = {};
            allItems().forEach((x) => { m[x.id] = x.id === it.id ? maxN : 0; });
            saveQtyMap(m);
            renderLists();
            if (mode !== 'nest') setMode('nest');
            else update();
          } catch (e) {
            $('error').textContent = e.message;
          }
        }
      };
    });

    li.querySelectorAll('.btns button').forEach((b) => {
      b.onclick = async () => {
        const act = b.dataset.a;
        if (act === 'open') openItem(it, scope);
        else if (act === 'pdf') {
          try {
            const p = itemToParams(it);
            const res = { ...Geometry.build(p), params: p };
            const base = `${(it.name || 'scatola').replace(/[^\w\-]+/g, '_')}_${p.type}_${p.L}x${p.P}x${p.H}_${p.t}mm`;
            const lbl = $('label').checked ? `${it.name || 'Scatola'} - ${TYPE_NAMES[p.type]} LxPxH ${dimsText(p)} - cartone ${p.t} mm` : null;
            download(Export.toPDF(res, { margin: 10, label: lbl, title: base }), base + '.pdf', 'application/pdf', 'Documento PDF', '.pdf');
          } catch (e) { $('error').textContent = e.message; }
        } else if (act === 'dxf') {
          try {
            const p = itemToParams(it);
            const res = Geometry.build(p);
            const base = `${(it.name || 'scatola').replace(/[^\w\-]+/g, '_')}_${p.type}_${p.L}x${p.P}x${p.H}_${p.t}mm`;
            download(Export.toDXF(res, { cutLayer: $('cutLayer').value.trim() || 'TAGLIO', creaseLayer: $('creaseLayer').value.trim() || 'CORDONATURA' }),
              base + '.dxf', 'application/dxf', 'Disegno CAD DXF', '.dxf');
          } catch (e) { $('error').textContent = e.message; }
        } else if (act === 'pub' && scope === 'local' && isOwner()) {
          const ok = await pushCatalog([it, ...onlineItems.filter((x) => x.id !== it.id)], `Pubblica scatola ${it.name || 'Senza nome'}`);
          if (ok) {
            saveLocal(loadLocal().filter((x) => x.id !== it.id));
            renderLists(); update();
          }
        } else if (act === 'dup' && canEdit) {
          const copy = { ...it, id: newId(), name: (it.name || 'Senza nome') + ' (copia)' };
          if (scope === 'online') {
            await pushCatalog([...onlineItems, copy], `Duplica scatola ${it.name || 'Senza nome'}`);
          } else {
            const l = loadLocal(); const i = l.findIndex((x) => x.id === it.id);
            l.splice(i + 1, 0, copy); saveLocal(l); renderLists(); update();
          }
        } else if (act === 'del' && canEdit) {
          if (isAct) activeRef = null;
          if (scope === 'online') {
            await pushCatalog(onlineItems.filter((x) => x.id !== it.id), `Rimuove scatola ${it.name || 'Senza nome'}`);
          } else {
            saveLocal(loadLocal().filter((x) => x.id !== it.id)); renderLists(); update();
          }
        }
      };
    });
    return li;
  }

  function renderLists() {
    const locals = loadLocal();
    $('countOnline').textContent = onlineItems.length ? `(${onlineItems.length})` : '';
    $('emptyOnline').style.display = onlineItems.length ? 'none' : '';
    $('listOnline').innerHTML = '';
    onlineItems.forEach((it) => $('listOnline').appendChild(renderBoxCard(it, 'online')));

    $('localSection').style.display = locals.length ? '' : 'none';
    $('countLocal').textContent = locals.length ? `(${locals.length})` : '';
    $('btnMigrateOnline').style.display = locals.length && isOwner() ? '' : 'none';
    $('listLocal').innerHTML = '';
    locals.forEach((it) => $('listLocal').appendChild(renderBoxCard(it, 'local')));

    // Pulsante Aggiorna attivo solo se l'elemento aperto è modificabile (locale oppure online con Gestore attivo)
    let activeObj = null;
    if (activeRef) {
      if (activeRef.scope === 'online' && isOwner()) {
        activeObj = onlineItems.find((x) => x.id === activeRef.id);
      } else if (activeRef.scope === 'local') {
        activeObj = locals.find((x) => x.id === activeRef.id);
      }
    }
    $('btnUpdate').style.display = activeObj ? '' : 'none';
    if (activeObj) {
      const where = activeRef.scope === 'online' ? 'nel catalogo online' : 'su questo PC';
      $('btnUpdate').textContent = `✏️ Aggiorna «${activeObj.name || 'Senza nome'}» (${where})`;
    }
  }

  $('btnSaveOnline').onclick = async () => {
    if (!current || !isOwner()) return;
    const it = { ...snapshotFromForm(current.params.dimMode), id: newId() };
    const m = loadQtyMap(); m[it.id] = 1; saveQtyMap(m);
    const ok = await pushCatalog([it, ...onlineItems], `Aggiunge scatola ${it.name || 'Senza nome'}`);
    if (ok) { activeRef = { id: it.id, scope: 'online' }; renderLists(); }
  };

  $('btnSave').onclick = () => {
    if (!current) return;
    const it = { ...snapshotFromForm(current.params.dimMode), id: newId() };
    const m = loadQtyMap(); m[it.id] = 1; saveQtyMap(m);
    saveLocal([it, ...loadLocal()]);
    activeRef = { id: it.id, scope: 'local' };
    renderLists(); updateNestBadge();
  };

  $('btnUpdate').onclick = async () => {
    if (!current || !activeRef) return;
    if (activeRef.scope === 'online' && isOwner()) {
      const next = onlineItems.map((x) => (x.id === activeRef.id ? { ...snapshotFromForm(current.params.dimMode), id: activeRef.id } : x));
      await pushCatalog(next, `Aggiorna scatola ${$('name').value || 'Senza nome'}`);
    } else if (activeRef.scope === 'local') {
      saveLocal(loadLocal().map((x) => (x.id === activeRef.id ? { ...snapshotFromForm(current.params.dimMode), id: activeRef.id } : x)));
      renderLists(); update();
    }
  };

  $('btnMigrateOnline').onclick = async () => {
    if (!isOwner()) return;
    const locals = loadLocal();
    if (!locals.length) return;
    const existingIds = new Set(onlineItems.map((x) => x.id));
    const merged = [...locals.filter((x) => !existingIds.has(x.id)), ...onlineItems];
    const ok = await pushCatalog(merged, `Pubblica ${locals.length} scatole locali nel catalogo online`);
    if (ok) { saveLocal([]); renderLists(); update(); }
  };

  $('btnNew').onclick = () => { activeRef = null; $('name').value = ''; $('name').focus(); if (mode === 'nest') setMode('single'); renderLists(); };

  $('btnExport').onclick = () => {
    const all = [...onlineItems, ...loadLocal()].map(cleanForCatalog);
    if (!all.length) return;
    download(JSON.stringify(all, null, 2), 'scatole_salvate.json', 'application/json', 'Archivio JSON', '.json');
  };
  $('fileImport').onchange = async (ev) => {
    const file = ev.target.files[0];
    if (!file) return;
    try {
      const txt = await file.text();
      const imported = JSON.parse(txt);
      if (!Array.isArray(imported)) throw new Error();
      const items = ensureIds(imported);
      if (isOwner()) {
        await pushCatalog([...items, ...onlineItems], `Importa ${items.length} scatole nel catalogo`);
      } else {
        saveLocal([...items, ...loadLocal()]);
        renderLists(); update();
      }
    } catch (e) {
      $('error').textContent = 'File della lista non valido.';
    }
    ev.target.value = '';
  };

  document.querySelectorAll('input, select').forEach((el) => {
    if (el !== tPreset && el !== sheetPreset && el !== bookPreset && el.id !== 'type' && el.id !== 'fileImport' && el.id !== 'exportScope' && el.id !== 'ghTokenInput') {
      el.addEventListener('input', update);
    }
  });

  $('storeNote').style.display = persistent ? 'none' : '';
  renderAdminUI();
  renderLists();
  update();
  fetchCatalog(false);
})();
