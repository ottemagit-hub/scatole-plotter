/*
 * Nesting 2D su lastra di cartone (algoritmo MaxRects multi-euristica).
 *
 * Supporta più tipi di scatole con quantità distinte, margine bordo lastra,
 * distanza minima tra fustellati (gap), rotazione opzionale a 90° e calcolo
 * su più lastre.
 */
(function (root) {
  'use strict';

  const r2 = (n) => Math.round(n * 100) / 100;

  function rotatePaths90(paths, origH) {
    return paths.map((p) => ({
      ...p,
      pts: p.pts.map(([x, y]) => [r2(origH - y), r2(x)]),
    }));
  }

  function translatePaths(paths, dx, dy) {
    return paths.map((p) => ({
      ...p,
      pts: p.pts.map(([x, y]) => [r2(x + dx), r2(y + dy)]),
    }));
  }

  /* --- Singola lastra MaxRects --- */
  function createBin(binW, binH) {
    return { w: binW, h: binH, free: [{ x: 0, y: 0, w: binW, h: binH }], placed: [] };
  }

  function scoreRect(free, rw, rh, rule) {
    const dw = free.w - rw, dh = free.h - rh;
    if (dw < -1e-6 || dh < -1e-6) return null;
    const shortSide = Math.min(dw, dh), longSide = Math.max(dw, dh);
    const areaFit = free.w * free.h - rw * rh;
    if (rule === 'bssf') return [shortSide, longSide, free.y, free.x];
    if (rule === 'blsf') return [longSide, shortSide, free.y, free.x];
    if (rule === 'baf') return [areaFit, shortSide, free.y, free.x];
    return [free.y, free.x, shortSide, longSide]; // 'bl'
  }

  function betterScore(a, b) {
    for (let i = 0; i < a.length; i++) {
      if (Math.abs(a[i] - b[i]) > 1e-6) return a[i] < b[i];
    }
    return false;
  }

  function findInBin(bin, w, h, allowRotate, rule) {
    let best = null;
    const tries = allowRotate && Math.abs(w - h) > 1e-6
      ? [[w, h, false], [h, w, true]]
      : [[w, h, false]];
    for (const f of bin.free) {
      for (const [rw, rh, rot] of tries) {
        const sc = scoreRect(f, rw, rh, rule);
        if (sc && (!best || betterScore(sc, best.score))) {
          best = { x: f.x, y: f.y, w: rw, h: rh, rotated: rot, score: sc };
        }
      }
    }
    return best;
  }

  function intersects(a, b) {
    return !(b.x >= a.x + a.w - 1e-6 || b.x + b.w <= a.x + 1e-6 ||
             b.y >= a.y + a.h - 1e-6 || b.y + b.h <= a.y + 1e-6);
  }

  function contains(a, b) {
    return b.x >= a.x - 1e-6 && b.y >= a.y - 1e-6 &&
           b.x + b.w <= a.x + a.w + 1e-6 && b.y + b.h <= a.y + a.h + 1e-6;
  }

  function placeInBin(bin, rect, meta) {
    const next = [];
    for (const f of bin.free) {
      if (!intersects(f, rect)) { next.push(f); continue; }
      if (rect.x > f.x + 1e-6) next.push({ x: f.x, y: f.y, w: rect.x - f.x, h: f.h });
      if (rect.x + rect.w < f.x + f.w - 1e-6) {
        next.push({ x: rect.x + rect.w, y: f.y, w: f.x + f.w - (rect.x + rect.w), h: f.h });
      }
      if (rect.y > f.y + 1e-6) next.push({ x: f.x, y: f.y, w: f.w, h: rect.y - f.y });
      if (rect.y + rect.h < f.y + f.h - 1e-6) {
        next.push({ x: f.x, y: rect.y + rect.h, w: f.w, h: f.y + f.h - (rect.y + rect.h) });
      }
    }
    // Rimuove rettangoli liberi ridondanti contenuti in altri
    const pruned = [];
    for (let i = 0; i < next.length; i++) {
      let sub = false;
      for (let j = 0; j < next.length; j++) {
        if (i !== j && contains(next[j], next[i])) {
          if (j < i || Math.abs(next[j].w * next[j].h - next[i].w * next[i].h) > 1e-6) {
            sub = true; break;
          }
        }
      }
      if (!sub) pruned.push(next[i]);
    }
    bin.free = pruned;
    bin.placed.push({ ...meta, x: rect.x, y: rect.y, rotated: rect.rotated });
  }

  function runPass(tasks, binW, binH, allowRotate, rule, firstFit) {
    const bins = [];
    for (const t of tasks) {
      let chosenBin = null, chosenRect = null;
      for (const b of bins) {
        const cand = findInBin(b, t.rw, t.rh, allowRotate, rule);
        if (cand) {
          if (firstFit) { chosenBin = b; chosenRect = cand; break; }
          if (!chosenRect || betterScore(cand.score, chosenRect.score)) {
            chosenBin = b; chosenRect = cand;
          }
        }
      }
      if (!chosenBin) {
        chosenBin = createBin(binW, binH);
        chosenRect = findInBin(chosenBin, t.rw, t.rh, allowRotate, rule);
        if (!chosenRect) return null;
        bins.push(chosenBin);
      }
      placeInBin(chosenBin, chosenRect, t);
    }
    return bins;
  }

  /**
   * items: [{ id, name, label, blank, qty }]
   * opts: { sheetW, sheetH, margin, gap, allowRotate }
   */
  function pack(items, opts) {
    const sheetW = opts.sheetW, sheetH = opts.sheetH;
    const margin = Math.max(0, opts.margin ?? 10);
    const gap = Math.max(0, opts.gap ?? 8);
    const allowRotate = opts.allowRotate !== false;
    const usableW = sheetW - 2 * margin;
    const usableH = sheetH - 2 * margin;
    if (usableW <= 0 || usableH <= 0) {
      throw new Error('Dimensioni della lastra troppo piccole rispetto al margine.');
    }

    const binW = usableW + gap;
    const binH = usableH + gap;
    const rawTasks = [];
    const oversized = [];

    for (const it of items) {
      const q = Math.max(0, Math.floor(it.qty || 0));
      if (!q) continue;
      const w = it.blank.width, h = it.blank.height;
      const fitsNormal = w <= usableW + 1e-6 && h <= usableH + 1e-6;
      const fitsRot = allowRotate && h <= usableW + 1e-6 && w <= usableH + 1e-6;
      if (!fitsNormal && !fitsRot) {
        oversized.push({ name: it.name, width: w, height: h, qty: q });
        continue;
      }
      for (let k = 0; k < q; k++) {
        rawTasks.push({
          id: it.id,
          name: it.name,
          copyIndex: k + 1,
          blank: it.blank,
          origW: w,
          origH: h,
          rw: w + gap,
          rh: h + gap,
        });
      }
    }

    if (!rawTasks.length) {
      return {
        sheetW, sheetH, margin, gap, sheets: [], oversized,
        totalPlaced: 0, totalAreaUsed: 0, efficiency: 0,
      };
    }

    const sorters = [
      (a, b) => (b.origW * b.origH) - (a.origW * a.origH),
      (a, b) => Math.max(b.origW, b.origH) - Math.max(a.origW, a.origH) || (b.origW * b.origH) - (a.origW * a.origH),
      (a, b) => (b.origW + b.origH) - (a.origW + a.origH),
      (a, b) => b.origH - a.origH || b.origW - a.origW,
      (a, b) => b.origW - a.origW || b.origH - a.origH,
    ];
    const rules = ['bssf', 'baf', 'bl', 'blsf'];

    let bestBins = null;
    let bestKey = null;

    for (const cmp of sorters) {
      const sorted = [...rawTasks].sort(cmp);
      for (const rule of rules) {
        for (const ff of [true, false]) {
          const bins = runPass(sorted, binW, binH, allowRotate, rule, ff);
          if (!bins) continue;
          const last = bins[bins.length - 1];
          let maxX = 0, maxY = 0;
          for (const p of last.placed) {
            const pw = p.rotated ? p.origH : p.origW;
            const ph = p.rotated ? p.origW : p.origH;
            if (p.x + pw > maxX) maxX = p.x + pw;
            if (p.y + ph > maxY) maxY = p.y + ph;
          }
          const key = [bins.length, maxX * maxY, maxY, maxX];
          if (!bestKey || betterScore(key, bestKey)) {
            bestKey = key;
            bestBins = bins;
          }
        }
      }
    }

    const sheetArea = sheetW * sheetH;
    let totalAreaUsed = 0;
    const sheets = bestBins.map((b, idx) => {
      let paths = [];
      let area = 0;
      const placements = b.placed.map((p) => {
        const w = p.rotated ? p.origH : p.origW;
        const h = p.rotated ? p.origW : p.origH;
        const dx = r2(margin + p.x);
        const dy = r2(margin + p.y);
        const basePaths = p.rotated ? rotatePaths90(p.blank.paths, p.origH) : p.blank.paths;
        paths = paths.concat(translatePaths(basePaths, dx, dy));
        area += p.origW * p.origH;
        return {
          id: p.id, name: p.name, copyIndex: p.copyIndex,
          x: dx, y: dy, w: r2(w), h: r2(h), rotated: p.rotated,
        };
      });
      totalAreaUsed += area;
      return {
        index: idx + 1,
        paths,
        placements,
        areaUsed: area,
        efficiency: r2((area / sheetArea) * 100),
      };
    });

    const totalPlaced = sheets.reduce((s, sh) => s + sh.placements.length, 0);
    const efficiency = sheets.length ? r2((totalAreaUsed / (sheets.length * sheetArea)) * 100) : 0;

    return {
      sheetW, sheetH, margin, gap,
      sheets, oversized, totalPlaced, totalAreaUsed, efficiency,
    };
  }

  /** Calcola quante copie di un singolo fustellato entrano al massimo in 1 lastra. */
  function maxOnOneSheet(blank, opts) {
    const margin = Math.max(0, opts.margin ?? 10);
    const gap = Math.max(0, opts.gap ?? 8);
    const allowRotate = opts.allowRotate !== false;
    const uW = opts.sheetW - 2 * margin;
    const uH = opts.sheetH - 2 * margin;
    const w = blank.width, h = blank.height;
    if (uW <= 0 || uH <= 0) return 0;

    const gridCount = (W, H, a, b) => (a <= W + 1e-6 && b <= H + 1e-6)
      ? Math.floor((W + gap + 1e-6) / (a + gap)) * Math.floor((H + gap + 1e-6) / (b + gap))
      : 0;

    let best = gridCount(uW, uH, w, h);
    if (allowRotate) {
      best = Math.max(best, gridCount(uW, uH, h, w));
      // Combinazioni miste 0° + 90° (es. colonne a 0° + fascia residua ruotata a 90°)
      const maxCols = Math.floor((uW + gap + 1e-6) / (w + gap));
      const rows0 = Math.floor((uH + gap + 1e-6) / (h + gap));
      if (rows0 > 0) {
        for (let c = 1; c <= maxCols; c++) {
          const remW = uW - c * (w + gap);
          best = Math.max(best, c * rows0 + gridCount(remW, uH, h, w));
        }
      }
      const cols0 = maxCols;
      if (cols0 > 0) {
        for (let r = 1; r <= rows0; r++) {
          const remH = uH - r * (h + gap);
          best = Math.max(best, cols0 * r + gridCount(uW, remH, h, w));
        }
      }
    }
    return best;
  }

  const api = { pack, maxOnOneSheet };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Nesting = api;
})(typeof window !== 'undefined' ? window : globalThis);
