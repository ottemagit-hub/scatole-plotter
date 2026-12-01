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

  let mode = 'single'; // 'single' | 'nest'
  let current = null;
  let currentNest = null;
  let activeSheet = 1;

  const num = (id) => parseFloat($(id).value);
  const fmt = (n) => (Math.round(n * 10) / 10).toLocaleString('it-IT');
  const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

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
    return `${fmt(p.L)}×${fmt(p.P)}×${fmt(p.H)} mm`;
  }

  /* --- Archivio scatole salvate --- */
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

  function updateNestBadge() {
    const tot = load().reduce((s, it) => s + Math.max(0, Math.floor(it.nestQty || 0)), 0);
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
    const saved = load();
    $('btnAddCurrentToNest').style.display = saved.length === 0 ? '' : 'none';

    const selected = [];
    const thicknesses = new Set();
    const buildErrors = [];

    for (const it of saved) {
      const q = Math.max(0, Math.floor(it.nestQty || 0));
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
        `<span>Seleziona almeno <b>1 pz</b> nelle Scatole salvate a destra per calcolare il nesting.</span>`;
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
      // Se ci sono scatole salvate ma tutte a 0 pz, imposta 1 pz al primo ingresso
      const items = load();
      if (items.length && items.every((it) => !(it.nestQty > 0))) {
        const updated = items.map((it) => ({ ...it, nestQty: 1 }));
        save(updated);
        renderList();
      }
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
    save(load().map((it) => ({ ...it, nestQty: Math.max(1, Math.floor(it.nestQty || 0)) || 1 })));
    // Se erano già >=1 imposta tutte a 1
    save(load().map((it) => ({ ...it, nestQty: 1 })));
    renderList(); update();
  };
  $('btnClearQty').onclick = () => {
    save(load().map((it) => ({ ...it, nestQty: 0 })));
    renderList(); update();
  };
  $('btnAddCurrentToNest').onclick = () => {
    try {
      const p = params();
      Geometry.build(p);
      const it = { ...snapshotFromForm(p.dimMode), id: newId(), nestQty: 1 };
      save([it, ...load()]);
      renderList(); update();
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
    const dims = p.type === '0901' ? `${p.L}x${p.P}` : `${p.L}x${p.P}x${p.H}`;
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

  /* --- gestione lista salvata --- */
  let activeId = null;
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const ensureIds = (l) => l.map((it) => (it.id ? it : { ...it, id: newId() }));
  const snapshotFromForm = (dimMode) => {
    const it = { dimMode, innerMeet: $('innerMeet').checked };
    FIELDS.forEach((f) => { it[f] = $(f).value; });
    return it;
  };
  const labelOf = (it) => {
    const dims = it.type === '0901' ? `${it.L}×${it.P}` : `${it.L}×${it.P}×${it.H}`;
    const grid = it.type === '0933' ? ` (${it.cellsL || 3}×${it.cellsP || 2})` : '';
    const ext = it.dimMode === 'outer' && it.type !== '0901' && it.type !== '0933' ? ' (est.)' : '';
    return `${TYPE_NAMES[it.type] || it.type} ${dims}${grid} – ${it.t} mm${ext}`;
  };

  function setItemQty(id, qty) {
    const q = Math.max(0, Math.min(500, Math.floor(qty || 0)));
    save(load().map((x) => (x.id === id ? { ...x, nestQty: q } : x)));
    renderList();
    update();
  }

  function openItem(it) {
    FIELDS.forEach((f) => { if (it[f] !== undefined) $(f).value = it[f]; });
    if (it.innerMeet !== undefined) $('innerMeet').checked = !!it.innerMeet;
    document.querySelector(`input[name=dimMode][value=${it.dimMode || 'inner'}]`).checked = true;
    activeId = it.id;
    $('t').dispatchEvent(new Event('input'));
    if (mode === 'nest') setMode('single');
    else { update(); renderList(); }
  }

  function renderList() {
    const items = ensureIds(load());
    $('empty').style.display = items.length ? 'none' : '';
    $('count').textContent = items.length ? `(${items.length})` : '';
    const active = items.find((it) => it.id === activeId);
    $('btnUpdate').style.display = active ? '' : 'none';
    if (active) $('btnUpdate').textContent = '✏️ Aggiorna «' + (active.name || 'Senza nome') + '»';
    $('btnSave').textContent = active ? '💾 Salva come nuova' : '💾 Salva nella lista';
    $('list').innerHTML = '';

    items.forEach((it) => {
      const q = Math.max(0, Math.floor(it.nestQty || 0));
      const li = document.createElement('li');
      if (mode === 'single' && it.id === activeId) li.className = 'active';
      else if (mode === 'nest' && q > 0) li.className = 'nested';

      let blankNote = '';
      try {
        const b = Geometry.build(itemToParams(it));
        blankNote = ` · steso ${fmt(b.width)}×${fmt(b.height)}`;
      } catch (e) {}

      li.innerHTML =
        '<b></b><div class="meta"></div>' +
        '<div class="btns"><button data-a="open">Apri</button><button data-a="pdf">PDF</button><button data-a="dxf">DXF</button><button data-a="dup">Duplica</button><button data-a="del">Elimina</button></div>' +
        '<div class="qty-row"><span>Lastra:</span>' +
        '<button type="button" data-q="-1">−</button>' +
        '<input type="number" min="0" max="500" step="1" aria-label="Quantità nesting">' +
        '<button type="button" data-q="+1">＋</button><span>pz</span>' +
        '<button type="button" class="fill-btn" data-q="fill" title="Calcola quanti pezzi di questa scatola entrano in 1 lastra">Max 1 lastra</button></div>';

      li.querySelector('b').textContent = it.name || 'Senza nome';
      li.querySelector('.meta').textContent = labelOf(it) + blankNote;

      const qInput = li.querySelector('input[type=number]');
      qInput.value = q;
      qInput.onchange = () => setItemQty(it.id, parseInt(qInput.value, 10));

      li.querySelectorAll('button[data-q]').forEach((qb) => {
        qb.onclick = () => {
          const act = qb.dataset.q;
          if (act === '-1') setItemQty(it.id, q - 1);
          else if (act === '+1') {
            setItemQty(it.id, q + 1);
          } else if (act === 'fill') {
            try {
              const b = Geometry.build(itemToParams(it));
              const maxN = Nesting.maxOnOneSheet(b, sheetOpts());
              if (maxN <= 0) {
                if (mode !== 'nest') setMode('nest');
                $('error').textContent = `«${it.name || 'Senza nome'}» (${fmt(b.width)}×${fmt(b.height)} mm) non entra nella lastra impostata.`;
                return;
              }
              save(load().map((x) => ({ ...x, nestQty: x.id === it.id ? maxN : 0 })));
              renderList();
              if (mode !== 'nest') setMode('nest');
              else update();
            } catch (e) {
              $('error').textContent = e.message;
            }
          }
        };
      });

      li.querySelectorAll('.btns button').forEach((b) => {
        b.onclick = () => {
          const act = b.dataset.a;
          if (act === 'open') openItem(it);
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
          } else if (act === 'dup') {
            const l = ensureIds(load()); const i = l.findIndex((x) => x.id === it.id);
            l.splice(i + 1, 0, { ...it, id: newId(), name: (it.name || 'Senza nome') + ' (copia)' });
            save(l); renderList(); update();
          } else if (act === 'del') {
            if (it.id === activeId) activeId = null;
            save(ensureIds(load()).filter((x) => x.id !== it.id)); renderList(); update();
          }
        };
      });
      $('list').appendChild(li);
    });
  }

  $('btnSave').onclick = () => {
    if (!current) return;
    const it = { ...snapshotFromForm(current.params.dimMode), id: newId(), nestQty: 1 };
    save([it, ...load()]); activeId = it.id; renderList(); updateNestBadge();
  };
  $('btnUpdate').onclick = () => {
    if (!current || !activeId) return;
    save(load().map((x) => (x.id === activeId ? { ...snapshotFromForm(current.params.dimMode), id: activeId, nestQty: x.nestQty ?? 1 } : x)));
    renderList(); update();
  };
  $('btnNew').onclick = () => { activeId = null; $('name').value = ''; $('name').focus(); if (mode === 'nest') setMode('single'); renderList(); };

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
      save(ensureIds(imported).concat(load())); renderList(); update();
    }).catch(() => { $('error').textContent = 'File della lista non valido.'; });
    ev.target.value = '';
  };

  document.querySelectorAll('input, select').forEach((el) => {
    if (el !== tPreset && el !== sheetPreset && el.id !== 'fileImport' && el.id !== 'exportScope') {
      el.addEventListener('input', update);
    }
  });
  $('storeNote').style.display = persistent ? 'none' : '';
  renderList();
  update();
})();
