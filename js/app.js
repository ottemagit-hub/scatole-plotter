(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PRESETS = [
    ['1', '1 mm – cartoncino / micro F'], ['1.5', '1,5 mm – onda E'], ['2', '2 mm'],
    ['3', '3 mm – onda B'], ['4', '4 mm – onda C'], ['5', '5 mm'], ['6', '6 mm'],
    ['7', '7 mm – doppia onda BC'], ['8', '8 mm – EB'], ['10', '10 mm'],
  ];
  const TYPE_NAMES = {
    '0201': 'FEFCO 0201',
    '0202': 'FEFCO 0202',
    '0203': 'FEFCO 0203 (FOL)',
    '0204': 'FEFCO 0204',
    hsc: 'FEFCO 0200 (aperta)',
    '0211': 'FEFCO 0211 (astuccio)',
    '0215': 'FEFCO 0215 (coda rondine)',
    '0427': 'FEFCO 0427 (a libro)',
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
    '0401': 'Cartella a croce avvolgente per libri, cornici o lastre: piega prima i lati corti e poi quelli lunghi.',
    tray: 'Vassoio aperto: base L×P + 4 pareti alte H, le linguette si incollano all\'interno degli angoli.',
    hinge: 'Un solo pezzo: il coperchio è attaccato alla parete posteriore, il risvolto copre la parete frontale.',
    lid: null,
    sleeve: 'Fascia chiusa a 4 pannelli (L, P, L, P) con aletta di incollaggio; H = altezza verticale del manicotto.',
    '0711': 'Scatola a fondo automatico (crash-lock): incolla i due triangoli a 45° sulle alette corte adiacenti.',
    '0901': 'Falda piana interna: inserisci lunghezza L e larghezza P interne della scatola (il gioco riduce il bordo).',
    '0933': 'Divisori a pettine incrociati: genera tutti i pezzi già pronti da tagliare e incastrare nella scatola.',
  };
  const STORE = 'scatole-plotter-v1';

  const tPreset = $('tPreset');
  PRESETS.forEach(([v, l]) => tPreset.add(new Option(l, v)));
  tPreset.add(new Option('Personalizzato', 'custom'));

  let current = null;

  const num = (id) => parseFloat($(id).value);
  const fmt = (n) => (Math.round(n * 10) / 10).toLocaleString('it-IT');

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
      innerMeet: $('innerMeet').checked,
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

    if (result.meta && result.params) {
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
    const w = result.width + 2 * padL, h = result.height + padT + padB;
    const d = (p) => 'M' + p.pts.map(([x, y]) => `${x + padL} ${y + padT}`).join(' L') + (p.closed ? ' Z' : '');
    const draw = (layer, attrs) => result.paths.filter((p) => p.layer === layer)
      .map((p) => `<path d="${d(p)}" ${attrs}/>`).join('');
    return `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linejoin="round">
      ${draw('crease', 'stroke="#13e" stroke-width="1.2" vector-effect="non-scaling-stroke"')}
      ${draw('cut', 'stroke="#e11" stroke-width="1.6" vector-effect="non-scaling-stroke"')}
      ${dimOverlay(result, padL, padT, fs)}</svg>`;
  }

  function dimsText(p) {
    if (p.type === '0901') return `${fmt(p.L)}×${fmt(p.P)} mm`;
    if (p.type === '0933') return `${fmt(p.L)}×${fmt(p.P)}×${fmt(p.H)} mm (${p.cellsL}×${p.cellsP})`;
    return `${fmt(p.L)}×${fmt(p.P)}×${fmt(p.H)} mm`;
  }

  function update() {
    const p = params();
    const err = validate(p);
    $('error').textContent = err;

    const canInnerMeet = p.type === '0201' || p.type === 'hsc';
    const hasGlue = ['0201', '0202', '0203', '0204', 'hsc', 'sleeve', '0211', '0215', '0711'].includes(p.type);
    const hasSlot = ['0201', '0202', '0203', '0204', 'hsc', '0211', '0215', '0711'].includes(p.type);
    const hasLidH = ['lid', 'hinge', '0211', '0215'].includes(p.type);
    const hasClear = ['lid', '0901', '0933'].includes(p.type);
    const hasTab = ['tray', 'lid', 'hinge'].includes(p.type);
    const preferLgeP = ['0202', '0203', '0211', '0215', '0711'].includes(p.type) || (canInnerMeet && !p.innerMeet);

    $('innerMeetWrap').style.display = canInnerMeet ? '' : 'none';
    $('wrapH').style.visibility = p.type === '0901' ? 'hidden' : 'visible';
    $('dimModeRow').style.display = p.type === '0901' || p.type === '0933' ? 'none' : '';
    $('gridOpts').style.display = p.type === '0933' ? '' : 'none';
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
      $('swapText').textContent = `Hai inserito Larghezza P (${fmt(p.P)} mm) maggiore di Lunghezza L (${fmt(p.L)} mm): nello standard FEFCO il lato lungo della base va in L così le alette esterne sono alte solo ${fmt(p.L / 2)} mm invece di ${fmt(p.P / 2)} mm.`;
    } else {
      $('swapBanner').style.display = 'none';
    }

    $('dimHint').textContent = p.type === 'lid'
      ? (p.dimMode === 'inner'
        ? 'Misure interne del fondo (L×P×H). Il coperchio viene calcolato per chiudersi sopra il fondo.'
        : 'Lunghezza L e larghezza P esterne del coperchio chiuso; H = altezza interna del fondo.')
      : HINTS[p.type];

    if (err) { current = null; return; }
    try {
      current = { ...Geometry.build(p), params: p };
      const area = (current.width * current.height) / 1e6;
      let extra = `<span>Interno (L×P×H): <b>${fmt(current.inner.L)}×${fmt(current.inner.P)}×${fmt(current.inner.H)} mm</b></span>`;
      if (current.meta && current.meta.flapL > 0) {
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
      current = null; $('error').textContent = e.message;
    }
  }

  $('btnSwapLP').onclick = () => {
    const tmp = $('L').value;
    $('L').value = $('P').value;
    $('P').value = tmp;
    update();
  };

  function fileBase() {
    const p = current.params;
    const n = ($('name').value.trim() || 'scatola').replace(/[^\w\-]+/g, '_');
    const dims = p.type === '0901' ? `${p.L}x${p.P}` : `${p.L}x${p.P}x${p.H}`;
    return `${n}_${p.type}_${dims}_${p.t}mm`;
  }

  /* --- Scelta cartella di salvataggio (File System Access API + fallback) --- */
  const canSavePicker = typeof window.showSaveFilePicker === 'function';
  const canDirPicker = typeof window.showDirectoryPicker === 'function';
  let targetDir = null;

  const FS_DB = 'scatole-plotter-fs';
  function idbOp(mode, fn) {
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(FS_DB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore('kv');
        req.onerror = () => resolve(null);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('kv', mode);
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
    // 1) Se l'utente ha impostato una cartella fissa (es. cartella plotter Elitron)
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
    // 2) Finestra nativa «Salva con nome…» per scegliere qualsiasi cartella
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
    // 3) Fallback download classico del browser
    fallbackDownload(bytes, name, mime);
  }

  $('btnPdf').onclick = () => {
    if (!current) return;
    const p = current.params;
    const label = $('label').checked
      ? `${$('name').value || 'Scatola'} - ${TYPE_NAMES[p.type]} LxPxH ${dimsText(p)} - cartone ${p.t} mm` : null;
    download(Export.toPDF(current, { margin: 10, label, title: fileBase() }), fileBase() + '.pdf', 'application/pdf', 'Documento PDF', '.pdf');
  };
  $('btnDxf').onclick = () => {
    if (!current) return;
    download(Export.toDXF(current, { cutLayer: $('cutLayer').value.trim() || 'TAGLIO', creaseLayer: $('creaseLayer').value.trim() || 'CORDONATURA' }),
      fileBase() + '.dxf', 'application/dxf', 'Disegno CAD DXF', '.dxf');
  };

  /* --- preset spessore --- */
  tPreset.onchange = () => { if (tPreset.value !== 'custom') { $('t').value = tPreset.value; update(); } };
  $('t').addEventListener('input', () => {
    const m = PRESETS.find(([v]) => parseFloat(v) === num('t'));
    tPreset.value = m ? m[0] : 'custom';
  });
  tPreset.value = '3';

  /* --- lista salvata --- */
  const FIELDS = ['name', 'type', 'L', 'P', 'H', 't', 'glue', 'slot', 'lidHeight', 'clearance', 'tab', 'overlap', 'cellsL', 'cellsP', 'cutLayer', 'creaseLayer'];
  let mem = [];
  let persistent = true;
  try { localStorage.setItem(STORE + '-test', '1'); localStorage.removeItem(STORE + '-test'); } catch (e) { persistent = false; }
  const load = () => {
    if (persistent) { try { const v = JSON.parse(localStorage.getItem(STORE)); return Array.isArray(v) ? v : []; } catch (e) { persistent = false; } }
    return mem;
  };
  const save = (l) => {
    mem = l;
    if (persistent) { try { localStorage.setItem(STORE, JSON.stringify(l)); } catch (e) { persistent = false; } }
    $('storeNote').style.display = persistent ? 'none' : '';
  };

  let activeId = null;
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const ensureIds = (l) => l.map((it) => (it.id ? it : { ...it, id: newId() }));
  const snapshot = () => {
    const it = { dimMode: current.params.dimMode, innerMeet: $('innerMeet').checked };
    FIELDS.forEach((f) => { it[f] = $(f).value; });
    return it;
  };
  const labelOf = (it) => {
    const dims = it.type === '0901' ? `${it.L}×${it.P}` : `${it.L}×${it.P}×${it.H}`;
    const grid = it.type === '0933' ? ` (${it.cellsL || 3}×${it.cellsP || 2})` : '';
    const ext = it.dimMode === 'outer' && it.type !== '0901' && it.type !== '0933' ? ' (est.)' : '';
    return `${TYPE_NAMES[it.type] || it.type} ${dims}${grid} – ${it.t} mm${ext}`;
  };

  function openItem(it) {
    FIELDS.forEach((f) => { if (it[f] !== undefined) $(f).value = it[f]; });
    if (it.innerMeet !== undefined) $('innerMeet').checked = !!it.innerMeet;
    document.querySelector(`input[name=dimMode][value=${it.dimMode || 'inner'}]`).checked = true;
    activeId = it.id;
    $('t').dispatchEvent(new Event('input'));
    update(); renderList();
  }

  function renderList() {
    const items = load();
    $('empty').style.display = items.length ? 'none' : '';
    $('count').textContent = items.length ? `(${items.length})` : '';
    const active = items.find((it) => it.id === activeId);
    $('btnUpdate').style.display = active ? '' : 'none';
    if (active) $('btnUpdate').textContent = '✏️ Aggiorna «' + (active.name || 'Senza nome') + '»';
    $('btnSave').textContent = active ? '💾 Salva come nuova' : '💾 Salva nella lista';
    $('list').innerHTML = '';
    items.forEach((it) => {
      const li = document.createElement('li');
      if (it.id === activeId) li.className = 'active';
      li.innerHTML = '<b></b><div class="meta"></div><div class="btns"><button data-a="open">Apri</button><button data-a="pdf">PDF</button><button data-a="dxf">DXF</button><button data-a="dup">Duplica</button><button data-a="del">Elimina</button></div>';
      li.querySelector('b').textContent = it.name || 'Senza nome';
      li.querySelector('.meta').textContent = labelOf(it);
      li.querySelectorAll('button').forEach((b) => {
        b.onclick = () => {
          const act = b.dataset.a;
          if (act === 'open') openItem(it);
          else if (act === 'pdf') { openItem(it); $('btnPdf').click(); }
          else if (act === 'dxf') { openItem(it); $('btnDxf').click(); }
          else if (act === 'dup') {
            const l = load(); const i = l.findIndex((x) => x.id === it.id);
            l.splice(i + 1, 0, { ...it, id: newId(), name: (it.name || 'Senza nome') + ' (copia)' });
            save(l); renderList();
          } else if (act === 'del') {
            if (it.id === activeId) activeId = null;
            save(load().filter((x) => x.id !== it.id)); renderList();
          }
        };
      });
      $('list').appendChild(li);
    });
  }
  $('btnSave').onclick = () => {
    if (!current) return;
    const it = { ...snapshot(), id: newId() };
    save([it, ...load()]); activeId = it.id; renderList();
  };
  $('btnUpdate').onclick = () => {
    if (!current || !activeId) return;
    save(load().map((x) => (x.id === activeId ? { ...snapshot(), id: activeId } : x))); renderList();
  };
  $('btnNew').onclick = () => { activeId = null; $('name').value = ''; $('name').focus(); renderList(); };

  $('btnExport').onclick = () => {
    const l = load();
    if (!l.length) return;
    download(JSON.stringify(l, null, 2), 'scatole_salvate.json', 'application/json', 'Archivio JSON', '.json');
  };
  $('fileImport').onchange = (ev) => {
    const file = ev.target.files[0];
    if (!file) return;
    file.text().then((txt) => {
      const imported = JSON.parse(txt);
      if (!Array.isArray(imported)) throw new Error();
      save(ensureIds(imported).concat(load())); renderList();
    }).catch(() => { $('error').textContent = 'File della lista non valido.'; });
    ev.target.value = '';
  };

  document.querySelectorAll('input, select').forEach((el) => {
    if (el !== tPreset) el.addEventListener('input', update);
  });
  $('storeNote').style.display = persistent ? 'none' : '';
  renderList();
  update();
})();
