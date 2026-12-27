/*
 * Generazione della geometria di taglio (mm, asse Y verso il basso).
 *
 * Convenzione FEFCO standard per tutte le scatole:
 *  - L = Lunghezza base (1° lato apertura, di norma il lato lungo)
 *  - P = Larghezza / Profondità base (2° lato apertura, di norma il lato corto)
 *  - H = Altezza verticale della scatola (tra fondo e coperchio)
 *
 * Ogni "path" è { layer: 'cut' | 'crease', pts: [[x,y],...], closed: bool }.
 * Le dimensioni di input vengono convertite in dimensioni interne prima di
 * costruire il fustellato; lo spessore `t` compensa cordonature e spessori piega.
 */
(function (root) {
  'use strict';

  const r2 = (n) => Math.round(n * 100) / 100;

  function bounds(paths) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of paths) for (const [x, y] of p.pts) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
  }

  function translate(paths, dx, dy) {
    return paths.map((p) => ({ ...p, pts: p.pts.map(([x, y]) => [r2(x + dx), r2(y + dy)]) }));
  }

  function normalize(paths) {
    const b = bounds(paths);
    return translate(paths, -b.minX, -b.minY);
  }

  function simplify(pts) {
    const out = [];
    for (const p of pts) {
      const q = out[out.length - 1];
      if (q && Math.abs(q[0] - p[0]) < 1e-6 && Math.abs(q[1] - p[1]) < 1e-6) continue;
      out.push(p);
    }
    if (out.length > 1) {
      const a = out[0], b = out[out.length - 1];
      if (Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6) out.pop();
    }
    const res = [];
    for (let i = 0; i < out.length; i++) {
      const a = out[(i + out.length - 1) % out.length], b = out[i], c = out[(i + 1) % out.length];
      const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (Math.abs(cross) > 1e-6) res.push([r2(b[0]), r2(b[1])]);
    }
    return res;
  }

  function arcPts(cx, cy, r, a0, a1, steps) {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const a = a0 + ((a1 - a0) * i) / steps;
      pts.push([r2(cx + r * Math.cos(a)), r2(cy + r * Math.sin(a))]);
    }
    return pts;
  }

  /* ---------- Serie 02xx a fessura (0201, 0202, 0203, 0204, 0200/hsc, 0501/sleeve) ---------- */
  function slotted(inner, t, opt, variant) {
    const { L, P, H } = inner;
    const G = opt.glue;                       // aletta di incollaggio
    const s = opt.slot;                       // larghezza dei tagli tra alette
    // Pannelli: L+t, P+t, L+t, P+t/2 (il 4° pannello ha il bordo destro tagliato sul giunto colla)
    const a = L + t, b = P + t, bEnd = P + t / 2;
    const bottoms = variant === 'sleeve' ? 0 : variant === 'hsc' ? 1 : 2;
    const Hb = H + bottoms * t;               // altezza corpo sui pannelli esterni L

    // Alette sui pannelli L (piegano lungo P) e sui pannelli P (piegano lungo L)
    const halfP = r2(P / 2);
    const halfL = r2(L / 2);
    const halfInner = opt.innerMeet ? halfL : r2(Math.min(P / 2, L / 2));
    const fullP = P;
    const pso = r2(Math.min(fullP, (P + Math.min(opt.overlap, P)) / 2));
    const k = Math.min(8, G / 2);             // smusso aletta incollaggio

    // Altezze alette misurate dalla rispettiva cordonatura per pannello [L, P, L, P]
    const fl = {
      '0201': { top: [halfP, halfInner, halfP, halfInner], bot: [halfP, halfInner, halfP, halfInner] },
      '0202': { top: [pso, r2(Math.min(P / 2, L / 2)), pso, r2(Math.min(P / 2, L / 2))], bot: [pso, r2(Math.min(P / 2, L / 2)), pso, r2(Math.min(P / 2, L / 2))] },
      '0203': { top: [fullP, r2(Math.min(P / 2, L / 2)), fullP, r2(Math.min(P / 2, L / 2))], bot: [fullP, r2(Math.min(P / 2, L / 2)), fullP, r2(Math.min(P / 2, L / 2))] },
      '0204': { top: [halfP, halfL, halfP, halfL], bot: [halfP, halfL, halfP, halfL] },
      'hsc': { top: [halfP, halfInner, halfP, halfInner], bot: [0, 0, 0, 0] },
      'sleeve': { top: [0, 0, 0, 0], bot: [0, 0, 0, 0] },
    }[variant];

    // Sfalsamento cordonature (t/2) sui pannelli interni P così le alette esterne L chiudono in piano
    const stepTop = variant === 'sleeve' ? [0, 0, 0, 0] : [0, t / 2, 0, t / 2];
    const stepBot = bottoms === 2 ? [0, t / 2, 0, t / 2] : [0, 0, 0, 0];

    const T = Math.max(...fl.top.map((h, i) => h - stepTop[i]), 0);
    const yTopCr = [0, 1, 2, 3].map((i) => r2(T + stepTop[i]));
    const Yb = r2(T + Hb);
    const yBotCr = [0, 1, 2, 3].map((i) => r2(Yb - stepBot[i]));

    const e = [G, G + a, G + a + b, G + 2 * a + b, G + 2 * a + b + bEnd];
    const xa = (i) => e[i] + (i > 0 ? s / 2 : 0);
    const xb = (i) => e[i + 1] - (i < 3 ? s / 2 : 0);

    const pts = [];
    // Lato superiore: i tagli tra le alette arrivano alla cordonatura più interna (max yTopCr adiacenti)
    pts.push([G, yTopCr[0]]);
    for (let i = 0; i < 4; i++) {
      if (fl.top[i] > 0) {
        pts.push([xa(i), yTopCr[i] - fl.top[i]], [xb(i), yTopCr[i] - fl.top[i]]);
      }
      if (i < 3) {
        const ySlot = Math.max(yTopCr[i], yTopCr[i + 1]);
        pts.push([xb(i), ySlot], [xa(i + 1), ySlot]);
      } else {
        pts.push([xb(3), yTopCr[3]]);
      }
    }

    pts.push([e[4], yBotCr[3]]);

    // Lato inferiore (da destra a sinistra)
    for (let i = 3; i >= 0; i--) {
      if (fl.bot[i] > 0) {
        pts.push([xb(i), yBotCr[i] + fl.bot[i]], [xa(i), yBotCr[i] + fl.bot[i]]);
      }
      if (i > 0) {
        const ySlot = Math.min(yBotCr[i], yBotCr[i - 1]);
        pts.push([xa(i), ySlot], [xb(i - 1), ySlot]);
      } else {
        pts.push([xa(0), yBotCr[0]]);
      }
    }

    // Aletta di incollaggio con angoli smussati
    pts.push([G, yBotCr[0]], [k, yBotCr[0]], [0, yBotCr[0] - k], [0, yTopCr[0] + k], [k, yTopCr[0]]);

    const paths = [{ layer: 'cut', pts: simplify(pts), closed: true }];
    const cr = (x1, y1, x2, y2) => paths.push({ layer: 'crease', pts: [[r2(x1), r2(y1)], [r2(x2), r2(y2)]], closed: false });

    // Cordonature verticali del corpo (tra i fondi delle fessure)
    cr(e[0], yTopCr[0], e[0], yBotCr[0]);
    for (let i = 1; i <= 3; i++) {
      cr(e[i], Math.max(yTopCr[i - 1], yTopCr[i]), e[i], Math.min(yBotCr[i - 1], yBotCr[i]));
    }
    // Cordonature orizzontali alla base delle alette
    for (let i = 0; i < 4; i++) {
      if (fl.top[i] > 0) cr(xa(i), yTopCr[i], xb(i), yTopCr[i]);
      if (fl.bot[i] > 0) cr(xa(i), yBotCr[i], xb(i), yBotCr[i]);
    }
    return normalize(paths);
  }

  /* ---------- FEFCO 0211 e 0215 (astuccio con linguetta a incastro / coda di rondine) ---------- */
  function boxTuck(inner, t, opt, snapBottom) {
    const { L, P, H } = inner;
    const G = opt.glue;
    const s = Math.max(opt.slot, t);
    const a = L + t, b = P + t, bEnd = P + t / 2;
    const Hb = H + 2 * t;
    const Dlid = P;                           // la linguetta entra dietro la parete frontale
    const Htuck = Math.max(12, Math.min(opt.lidHeight, Hb - 6));
    const Ddust = Math.max(8, Math.min(r2(0.58 * P), Dlid - t, r2(L / 2 - t)));
    const ins = Math.max(t, 1.5);
    const rTuck = Math.min(12, Htuck * 0.45, a * 0.2);
    const rThumb = Math.min(10, a * 0.12, Hb * 0.18);
    const k = Math.min(8, G / 2);

    const e = [G, G + a, G + a + b, G + 2 * a + b, G + 2 * a + b + bEnd];
    const Yt = Dlid + Htuck, Yb = Yt + Hb;
    const paths = [];
    const cr = (x1, y1, x2, y2) => paths.push({ layer: 'crease', pts: [[r2(x1), r2(y1)], [r2(x2), r2(y2)]], closed: false });

    const tuckPanel = (x1, x2, y0, dir) => {
      const yLid = y0 + dir * Dlid;
      const yTip = yLid + dir * Htuck;
      cr(x1, y0, x2, y0);
      cr(x1 + ins, yLid, x2 - ins, yLid);
      if (dir < 0) {
        return [
          [x1, y0], [x1, yLid], [x1 + ins, yLid],
          ...arcPts(x1 + ins + rTuck, yTip + rTuck, rTuck, Math.PI, 1.5 * Math.PI, 5),
          ...arcPts(x2 - ins - rTuck, yTip + rTuck, rTuck, 1.5 * Math.PI, 2 * Math.PI, 5),
          [x2 - ins, yLid], [x2, yLid], [x2, y0],
        ];
      }
      return [
        [x2, y0], [x2, yLid], [x2 - ins, yLid],
        ...arcPts(x2 - ins - rTuck, yTip - rTuck, rTuck, 0, 0.5 * Math.PI, 5),
        ...arcPts(x1 + ins + rTuck, yTip - rTuck, rTuck, 0.5 * Math.PI, Math.PI, 5),
        [x1 + ins, yLid], [x1, yLid], [x1, y0],
      ];
    };

    const dustFlap = (x1, x2, y0, dir, notchLeft) => {
      const ch = Math.min(10, (x2 - x1) * 0.22, Ddust * 0.4);
      const step = Math.min(Htuck * 0.45, Ddust * 0.35);
      cr(x1, y0, x2, y0);
      if (dir < 0) {
        return notchLeft
          ? [[x1, y0], [x1 + ch * 0.5, y0 - step], [x1 + ch, y0 - Ddust], [x2 - ch, y0 - Ddust], [x2, y0 - Ddust + ch], [x2, y0]]
          : [[x1, y0], [x1, y0 - Ddust + ch], [x1 + ch, y0 - Ddust], [x2 - ch, y0 - Ddust], [x2 - ch * 0.5, y0 - step], [x2, y0]];
      }
      return notchLeft
        ? [[x2, y0], [x2, y0 + Ddust - ch], [x2 - ch, y0 + Ddust], [x1 + ch, y0 + Ddust], [x1 + ch * 0.5, y0 + step], [x1, y0]]
        : [[x2, y0], [x2 - ch * 0.5, y0 + step], [x2 - ch, y0 + Ddust], [x1 + ch, y0 + Ddust], [x1, y0 + Ddust - ch], [x1, y0]];
    };

    const thumbEdge = (x1, x2, y0, dir) => {
      const xm = (x1 + x2) / 2;
      if (dir < 0) return [[x1, y0], ...arcPts(xm, y0, rThumb, Math.PI, 0, 8), [x2, y0]];
      return [[x2, y0], ...arcPts(xm, y0, rThumb, 0, -Math.PI, 8), [x1, y0]];
    };

    const pts = [];
    pts.push(...tuckPanel(e[0], e[1] - s / 2, Yt, -1));
    pts.push(...dustFlap(e[1] + s / 2, e[2] - s / 2, Yt, -1, false));
    pts.push(...thumbEdge(e[2] + s / 2, e[3] - s / 2, Yt, -1));
    pts.push(...dustFlap(e[3] + s / 2, e[4], Yt, -1, true));

    pts.push([e[4], Yb]);

    if (!snapBottom) {
      pts.push(...dustFlap(e[3] + s / 2, e[4], Yb, 1, false));
      pts.push(...tuckPanel(e[2] + s / 2, e[3] - s / 2, Yb, 1));
      pts.push(...dustFlap(e[1] + s / 2, e[2] - s / 2, Yb, 1, true));
      pts.push(...thumbEdge(e[0], e[1] - s / 2, Yb, 1));
    } else {
      const hHalf = P / 2;
      const hSide = Math.max(8, Math.min(hHalf, r2(L / 2 - t)));
      const ext = Math.max(10, Math.min(22, P * 0.2));
      const Dmain = Math.min(P, hHalf + ext);
      const wNeck = Math.max(14, Math.min(a - 24, a * 0.36));
      const ear = Math.min(7, (a - wNeck) * 0.25);
      const ch = Math.min(8, b * 0.18, hSide * 0.4);

      {
        const x1 = e[3] + s / 2, x2 = e[4];
        cr(x1, Yb, x2, Yb);
        pts.push([x2, Yb], [x2 - ch, Yb + hSide], [x1 + ch, Yb + hSide], [x1, Yb + hSide * 0.55], [x1, Yb]);
      }
      {
        const x1 = e[2] + s / 2, x2 = e[3] - s / 2, xm = (x1 + x2) / 2;
        const wSlot = wNeck + 2;
        cr(x1, Yb, x2, Yb);
        pts.push(
          [x2, Yb], [x2 - ins, Yb + Dmain - 4], [x2 - ins - 4, Yb + Dmain],
          [xm + wSlot / 2 + 3, Yb + Dmain], [xm + wSlot / 2, Yb + hHalf - t],
          [xm - wSlot / 2, Yb + hHalf - t], [xm - wSlot / 2 - 3, Yb + Dmain],
          [x1 + ins + 4, Yb + Dmain], [x1 + ins, Yb + Dmain - 4], [x1, Yb]
        );
      }
      {
        const x1 = e[1] + s / 2, x2 = e[2] - s / 2;
        cr(x1, Yb, x2, Yb);
        pts.push([x2, Yb], [x2, Yb + hSide * 0.55], [x2 - ch, Yb + hSide], [x1 + ch, Yb + hSide], [x1, Yb]);
      }
      {
        const x1 = e[0], x2 = e[1] - s / 2, xm = (x1 + x2) / 2;
        const ySh = Yb + hHalf - t, yNeck = Yb + hHalf + t;
        cr(x1, Yb, x2, Yb);
        pts.push(
          [x2, Yb], [x2 - ins, ySh], [xm + wNeck / 2, ySh], [xm + wNeck / 2, yNeck],
          [xm + wNeck / 2 + ear, yNeck + 2], [xm + wNeck / 2 + ear - 3, Yb + Dmain],
          [xm - wNeck / 2 - ear + 3, Yb + Dmain], [xm - wNeck / 2 - ear, yNeck + 2],
          [xm - wNeck / 2, yNeck], [xm - wNeck / 2, ySh], [x1 + ins, ySh], [x1, Yb]
        );
      }
    }

    pts.push([G, Yb], [k, Yb], [0, Yb - k], [0, Yt + k], [k, Yt], [G, Yt]);

    paths.unshift({ layer: 'cut', pts: simplify(pts), closed: true });
    for (const x of [e[0], e[1], e[2], e[3]]) cr(x, Yt, x, Yb);
    return normalize(paths);
  }

  /* ---------- FEFCO 0711 (scatola a fondo automatico / crash-lock) ---------- */
  function box0711(inner, t, opt) {
    const { L, P, H } = inner;
    if (L < 0.55 * P) throw new Error('Per FEFCO 0711 la lunghezza base (L) deve essere almeno il 55% della profondità base (P).');
    const G = opt.glue;
    const s = Math.max(opt.slot, t);
    const a = L + t, b = P + t, bEnd = P + t / 2;
    const Hb = H + 2 * t;
    const topOuter = r2(P / 2);
    const topInner = r2(Math.min(P / 2, L / 2));
    const stepTop = [0, t / 2, 0, t / 2];
    const T = Math.max(topOuter, topInner - t / 2);
    const yTopCr = [0, 1, 2, 3].map((i) => r2(T + stepTop[i]));
    const flTop = [topOuter, topInner, topOuter, topInner];

    const Fs = r2(Math.min(P / 2, L / 2));
    const Fb = Math.min(r2(0.64 * P), r2(a * 0.68));
    const d45 = Math.min(r2(Fs * 0.85), r2(a * 0.36));
    const hook = Math.min(9, a * 0.05);
    const k = Math.min(8, G / 2);

    const e = [G, G + a, G + a + b, G + 2 * a + b, G + 2 * a + b + bEnd];
    const Yb = r2(T + Hb);
    const xa = (i) => e[i] + (i > 0 ? s / 2 : 0);
    const xb = (i) => e[i + 1] - (i < 3 ? s / 2 : 0);

    const paths = [];
    const cr = (x1, y1, x2, y2) => paths.push({ layer: 'crease', pts: [[r2(x1), r2(y1)], [r2(x2), r2(y2)]], closed: false });

    const pts = [[G, yTopCr[0]]];
    for (let i = 0; i < 4; i++) {
      pts.push([xa(i), yTopCr[i] - flTop[i]], [xb(i), yTopCr[i] - flTop[i]]);
      cr(xa(i), yTopCr[i], xb(i), yTopCr[i]);
      if (i < 3) {
        const ySlot = Math.max(yTopCr[i], yTopCr[i + 1]);
        pts.push([xb(i), ySlot], [xa(i + 1), ySlot]);
      } else {
        pts.push([xb(3), yTopCr[3]]);
      }
    }
    pts.push([e[4], Yb]);

    const shortBottom = (x1, x2) => {
      const bevel = Math.min(14, (x2 - x1) * 0.2);
      cr(x1, Yb, x2, Yb);
      return [[x2, Yb], [x2 - bevel, Yb + Fs], [x1, Yb + Fs], [x1, Yb]];
    };

    const longBottom = (x1, x2) => {
      const xm = (x1 + x2) / 2;
      cr(x1, Yb, x2, Yb);
      cr(x2, Yb, x2 - d45, Yb + d45);
      return [
        [x2, Yb], [x2 - 2, Yb + d45], [x2 - d45, Yb + d45],
        [xm - 2, Yb + P / 2 - 2], [xm + hook, Yb + Fb],
        [x1 + 3, Yb + Fb], [x1, Yb],
      ];
    };

    pts.push(...shortBottom(xa(3), xb(3)));
    pts.push(...longBottom(xa(2), xb(2)));
    pts.push(...shortBottom(xa(1), xb(1)));
    pts.push(...longBottom(xa(0), xb(0)));

    pts.push([G, Yb], [k, Yb], [0, Yb - k], [0, yTopCr[0] + k], [k, yTopCr[0]]);

    paths.unshift({ layer: 'cut', pts: simplify(pts), closed: true });
    cr(e[0], yTopCr[0], e[0], Yb);
    for (let i = 1; i <= 3; i++) cr(e[i], Math.max(yTopCr[i - 1], yTopCr[i]), e[i], Yb);
    return normalize(paths);
  }

  /* ---------- FEFCO 0401 (cartella a croce avvolgente) ---------- */
  function box0401(inner, t) {
    const { L, P, H } = inner;
    const BL = L + t, BP = P + t;
    const W1 = H + t;                         // pareti interne (sinistra/destra)
    const W2 = H + 2 * t;                     // pareti esterne (sopra/sotto, avvolgono quelle interne)
    const Fx = r2(L / 2);                     // falde sin/dx che si incontrano al centro
    const Fy = r2(P / 2);                     // falde sup/inf che si incontrano al centro senza sormonto
    const ins = t;
    const k = Math.min(6, Fx * 0.25, Fy * 0.25);

    const pts = [
      [0, 0], [0, -W2], [k, -W2 - Fy], [BL - k, -W2 - Fy], [BL, -W2], [BL, 0],
      [BL, ins], [BL + W1, ins], [BL + W1 + Fx, ins + k], [BL + W1 + Fx, BP - ins - k], [BL + W1, BP - ins], [BL, BP - ins],
      [BL, BP], [BL, BP + W2], [BL - k, BP + W2 + Fy], [k, BP + W2 + Fy], [0, BP + W2], [0, BP],
      [0, BP - ins], [-W1, BP - ins], [-W1 - Fx, BP - ins - k], [-W1 - Fx, ins + k], [-W1, ins], [0, ins],
    ];
    const paths = [{ layer: 'cut', pts: simplify(pts), closed: true }];
    const cr = (x1, y1, x2, y2) => paths.push({ layer: 'crease', pts: [[r2(x1), r2(y1)], [r2(x2), r2(y2)]], closed: false });
    cr(0, 0, BL, 0); cr(0, BP, BL, BP);
    cr(0, -W2, BL, -W2); cr(0, BP + W2, BL, BP + W2);
    cr(0, ins, 0, BP - ins); cr(BL, ins, BL, BP - ins);
    cr(-W1, ins, -W1, BP - ins); cr(BL + W1, ins, BL + W1, BP - ins);
    return normalize(paths);
  }

  /* ---------- FEFCO 0427 (scatola a libro / e-commerce automontante senza colla) ---------- */
  function box0427(inner, t) {
    const { L, P, H } = inner;
    if (H < 3 * t) throw new Error('Altezza troppo bassa rispetto allo spessore per la doppia parete FEFCO 0427.');
    const BL = L + 4 * t;                     // fondo tra le pareti esterne (2t per doppia parete su ogni lato)
    const BP = P + 2 * t;
    const Hside = H + t;                      // pareti laterali esterne e parete anteriore
    const Hback = H + 2 * t;                  // parete posteriore (compensa il ponte superiore del fianco)
    const wRoll = 2 * t + 0.5;                // ponte superiore doppia parete
    const Hin = Math.max(H - t, 6);           // parete interna ripiegata
    const hFoot = t + 1.5;                    // sporgenza piedini di bloccaggio
    const sw = t + 0.5;                       // larghezza fessure sul fondo
    const gLock = 2 * t + 1.5;                // tasca anteriore per le orecchie del coperchio
    const g = Math.max(t, 1.5);               // scarico alette angolari
    const Lear = Math.max(8, Math.min(Hside, (BP - gLock) / 2 - g - 2));
    const LP = P + t;                         // profondità coperchio (il risvolto scende dietro la parete anteriore)
    const Htuck = Math.max(H - t, 8);         // risvolto frontale coperchio
    const gWing = Math.max(2 * t, 2);         // intaglio tra coperchio e orecchie di chiusura
    const Wwing = Math.max(10, Math.min(P * 0.42, 45));
    const k = Math.min(5, Lear * 0.3, Wwing * 0.3);

    const usableP = BP - gLock - t;
    const tabLen = usableP >= 110 ? Math.min(26, usableP * 0.22) : Math.min(34, usableP * 0.45);
    const slots = usableP >= 110
      ? [[t + usableP * 0.22 - tabLen / 2, t + usableP * 0.22 + tabLen / 2],
         [t + usableP * 0.78 - tabLen / 2, t + usableP * 0.78 + tabLen / 2]]
      : [[t + (usableP - tabLen) / 2, t + (usableP + tabLen) / 2]];

    const paths = [];
    const cr = (x1, y1, x2, y2) => paths.push({ layer: 'crease', pts: [[r2(x1), r2(y1)], [r2(x2), r2(y2)]], closed: false });

    const splitCrease = (x) => {
      let yCur = 0;
      for (const [ya, yb] of slots) {
        if (ya > yCur) cr(x, yCur, x, ya);
        yCur = yb;
      }
      if (yCur < BP) cr(x, yCur, x, BP);
    };
    splitCrease(0);
    splitCrease(BL);

    for (const [ya, yb] of slots) {
      paths.push({ layer: 'cut', pts: [[0, r2(ya)], [r2(sw), r2(ya)], [r2(sw), r2(yb)], [0, r2(yb)]], closed: true });
      paths.push({ layer: 'cut', pts: [[r2(BL - sw), r2(ya)], [r2(BL), r2(ya)], [r2(BL), r2(yb)], [r2(BL - sw), r2(yb)]], closed: true });
    }

    const yLid = -Hback - LP;
    const yTip = yLid - Htuck;
    const ixL = 2 * t, ixR = BL - 2 * t;

    const pts = [];
    pts.push(
      [0, -Hback], [0, yLid], [ixL, yLid],
      [ixL, yLid - gWing], [ixL - Wwing + k, yLid - gWing], [ixL - Wwing, yLid - gWing - k],
      [ixL - Wwing, yTip + k], [ixL - Wwing + k, yTip], [ixL, yTip],
      [ixR, yTip],
      [ixR + Wwing - k, yTip], [ixR + Wwing, yTip + k],
      [ixR + Wwing, yLid - gWing - k], [ixR + Wwing - k, yLid - gWing], [ixR, yLid - gWing],
      [ixR, yLid], [BL, yLid], [BL, -Hback]
    );
    pts.push([BL + Lear - k, -Hback], [BL + Lear, -Hback + k], [BL + Lear, -g - k], [BL + Lear - k, -g], [BL, -g], [BL, 0]);

    const xR1 = BL + Hside, xR2 = xR1 + wRoll, xR3 = xR2 + Hin;
    pts.push([xR2, 0], [xR2, t], [xR3, t]);
    for (const [ya, yb] of slots) {
      pts.push([xR3, ya + 0.5], [xR3 + hFoot, ya + 1], [xR3 + hFoot, yb - 1], [xR3, yb - 0.5]);
    }
    pts.push([xR3, BP - gLock], [xR2, BP - gLock], [xR2, BP], [BL, BP]);

    pts.push(
      [BL, BP + g], [BL + Lear - k, BP + g], [BL + Lear, BP + g + k], [BL + Lear, BP + Hside - k], [BL + Lear - k, BP + Hside],
      [BL, BP + Hside], [0, BP + Hside],
      [-Lear + k, BP + Hside], [-Lear, BP + Hside - k], [-Lear, BP + g + k], [-Lear + k, BP + g], [0, BP + g], [0, BP]
    );

    const xL1 = -Hside, xL2 = xL1 - wRoll, xL3 = xL2 - Hin;
    pts.push([xL2, BP], [xL2, BP - gLock], [xL3, BP - gLock]);
    for (const [ya, yb] of [...slots].reverse()) {
      pts.push([xL3, yb - 0.5], [xL3 - hFoot, yb - 1], [xL3 - hFoot, ya + 1], [xL3, ya + 0.5]);
    }
    pts.push([xL3, t], [xL2, t], [xL2, 0], [0, 0]);

    pts.push([0, -g], [-Lear + k, -g], [-Lear, -g - k], [-Lear, -Hback + k], [-Lear + k, -Hback]);

    paths.unshift({ layer: 'cut', pts: simplify(pts), closed: true });

    cr(0, 0, BL, 0);
    cr(0, BP, BL, BP);
    cr(0, -Hback, BL, -Hback);
    cr(ixL, yLid, ixR, yLid);
    cr(ixL, yTip, ixL, yLid - gWing);
    cr(ixR, yTip, ixR, yLid - gWing);
    for (const x of [0, BL]) { cr(x, -Hback, x, -g); cr(x, BP + g, x, BP + Hside); }
    cr(xR1, 0, xR1, BP); cr(xR2, t, xR2, BP - gLock);
    cr(xL1, 0, xL1, BP); cr(xL2, t, xL2, BP - gLock);

    return normalize(paths);
  }

  /* ---------- Vassoio (0458 fondo o coperchio, 0422 con coperchio incernierato) ---------- */
  function tray(inner, t, opt, hinged) {
    const { L, P, H } = inner;
    const BL = L + 2 * t, BP = P + 2 * t;
    const Hh = H + t / 2;
    const Tw = Math.min(Hh, opt.tab);
    const k = Math.min(6, Tw / 2);
    const g = Math.max(t, 1);

    const pts = [
      [0, -Hh], [BL, -Hh],
      [BL + Tw - k, -Hh], [BL + Tw, -Hh + k], [BL + Tw, -g - k], [BL + Tw - k, -g], [BL, -g],
      [BL, 0], [BL + Hh, 0], [BL + Hh, BP], [BL, BP],
      [BL, BP + g], [BL + Tw - k, BP + g], [BL + Tw, BP + g + k], [BL + Tw, BP + Hh - k], [BL + Tw - k, BP + Hh],
      [BL, BP + Hh], [0, BP + Hh],
      [-Tw + k, BP + Hh], [-Tw, BP + Hh - k], [-Tw, BP + g + k], [-Tw + k, BP + g], [0, BP + g],
      [0, BP], [-Hh, BP], [-Hh, 0], [0, 0],
      [0, -g], [-Tw + k, -g], [-Tw, -g - k], [-Tw, -Hh + k], [-Tw + k, -Hh],
    ];
    const paths = [{ layer: 'cut', pts, closed: true }];
    const cr = (x1, y1, x2, y2) => paths.push({ layer: 'crease', pts: [[x1, y1], [x2, y2]], closed: false });
    if (hinged) {
      const LP = BP + t;                          // coperchio esterno alla parete anteriore
      const Hl = Math.min(opt.lidHeight, Hh);
      const c = Math.min(5, Hl / 2), ins = Math.max(t, 1);
      const y1 = -Hh - LP, y2 = y1 - Hl;
      pts.splice(1, 0,
        [0, y1], [ins, y1], [ins, y2 + c], [ins + c, y2],
        [BL - ins - c, y2], [BL - ins, y2 + c], [BL - ins, y1], [BL, y1]);
      cr(0, -Hh, BL, -Hh);
      cr(ins, y1, BL - ins, y1);
    }
    cr(0, 0, BL, 0); cr(0, BP, BL, BP); cr(0, 0, 0, BP); cr(BL, 0, BL, BP);
    for (const x of [0, BL]) { cr(x, -Hh, x, -g); cr(x, BP + g, x, BP + Hh); }
    return normalize(paths);
  }

  /* ---------- FEFCO 0330: Scatola fondo + coperchio separato ---------- */
  function boxLid(inner, t, opt) {
    const c = opt.clearance;
    const base = tray(inner, t, opt);
    const lidInner = { L: inner.L + 2 * t + 2 * c, P: inner.P + 2 * t + 2 * c, H: opt.lidHeight };
    const lid = tray(lidInner, t, opt);
    const bb = bounds(base);
    const all = base.concat(translate(lid, bb.w + 15, 0));
    return normalize(all);
  }

  /* ---------- FEFCO 0901: Falda piana di separazione ---------- */
  function pad0901(inner, opt) {
    const c = opt.clearance;
    const W = Math.max(10, inner.L - 2 * c);
    const D = Math.max(10, inner.P - 2 * c);
    const k = Math.min(3, W * 0.05, D * 0.05);
    const pts = k > 0.5
      ? [[k, 0], [W - k, 0], [W, k], [W, D - k], [W - k, D], [k, D], [0, D - k], [0, k]]
      : [[0, 0], [W, 0], [W, D], [0, D]];
    return normalize([{ layer: 'cut', pts: simplify(pts), closed: true }]);
  }

  /* ---------- FEFCO 0933: Divisori ad alveare a incastro ---------- */
  function grid0933(inner, t, opt) {
    const c = opt.clearance;
    const nL = Math.max(2, Math.min(20, Math.round(opt.cellsL || 3)));
    const nP = Math.max(2, Math.min(20, Math.round(opt.cellsP || 2)));
    const WL = inner.L - 2 * c;
    const WP = inner.P - 2 * c;
    const Hd = inner.H - c;
    const sw = t + 0.3;
    const sd = Hd / 2 + 0.5;
    if (WL / nL <= sw + 4 || WP / nP <= sw + 4) {
      throw new Error('Troppe celle rispetto alle dimensioni e allo spessore.');
    }
    if (Hd < 12) throw new Error('Altezza troppo bassa per realizzare i divisori.');

    const strip = (W, nCells, x0, y0) => {
      const lead = Math.min(1.5, sw * 0.4);
      const pts = [[x0, y0]];
      for (let i = 1; i < nCells; i++) {
        const xc = x0 + (W * i) / nCells;
        pts.push(
          [xc - sw / 2 - lead, y0],
          [xc - sw / 2, y0 + lead],
          [xc - sw / 2, y0 + sd],
          [xc + sw / 2, y0 + sd],
          [xc + sw / 2, y0 + lead],
          [xc + sw / 2 + lead, y0]
        );
      }
      pts.push([x0 + W, y0], [x0 + W, y0 + Hd], [x0, y0 + Hd]);
      return { layer: 'cut', pts: simplify(pts), closed: true };
    };

    const paths = [];
    const gap = 8;
    for (let j = 0; j < nP - 1; j++) paths.push(strip(WL, nL, 0, j * (Hd + gap)));
    const xCol2 = WL + 12;
    for (let i = 0; i < nL - 1; i++) paths.push(strip(WP, nP, xCol2, i * (Hd + gap)));
    return normalize(paths);
  }

  /* ---------- FEFCO 0473: Twist-Wrap modulare per libri (snodo 45°, biadesivo) ---------- */
  function twistLayout(inner, t, opt) {
    const L_in = r2(inner.L + t);
    const W_base = r2(inner.P + t);
    const clr = Math.max(3.5, r2(2.2 * t));
    const S = r2(W_base - 2 * clr);
    if (S < 40) throw new Error('Larghezza P troppo piccola per la Twist-Wrap.');

    const bufReq = Math.max(0, opt.buffer ?? 15);
    const buf = Math.min(bufReq, Math.max(0, r2(S / 2 - 20)));
    const W_outer = r2(L_in + 2 * buf);
    const h = r2(S / 2);
    const d = Math.max(buf, Math.min(12, r2(S * 0.1)));
    const tapeBand = Math.max(10, opt.tapeBand ?? 25);

    const hMax = r2(inner.H);
    const hMinRaw = Math.max(1, opt.hMin ?? 5);
    const hMin = Math.min(hMinRaw, hMax);
    const hStep = Math.max(0, opt.hStep ?? 5);

    let Hs = [];
    if (hStep > 0 && hMin < hMax - 1e-6) {
      let v = hMin;
      while (v < hMax - 1e-6) {
        Hs.push(r2(v));
        v += hStep;
      }
      Hs.push(hMax);
      if (Hs.length >= 2 && Hs[Hs.length - 1] - Hs[Hs.length - 2] < 2.5) {
        Hs.splice(Hs.length - 2, 1);
      }
    } else {
      Hs = [hMax];
    }

    const H_bot_add = r2(3 * t + 0.6);
    const H_top_add = r2(H_bot_add + t);
    const H_in = (v) => r2(v + t);
    const H_bot = (v) => r2(v + H_bot_add);
    const H_top = (v) => r2(v + H_top_add);

    const H_in_min = H_in(Hs[0]), H_in_max = H_in(Hs[Hs.length - 1]);
    const H_bot_min = H_bot(Hs[0]), H_bot_max = H_bot(Hs[Hs.length - 1]);
    const H_top_min = H_top(Hs[0]), H_top_max = H_top(Hs[Hs.length - 1]);

    const marginOpp = 6;
    const F_top_max = r2(W_base - marginOpp + H_top_min);
    const F_bot_max = r2(W_base - marginOpp + H_bot_min);
    const ov_max_cap = r2((F_top_max - H_top_max) + (F_bot_max - H_bot_max) - W_base);
    if (ov_max_cap < 15) {
      throw new Error('Escursione del dorso troppo ampia rispetto alla larghezza P: riduci H max, aumenta H min oppure aumenta P.');
    }

    const ov_target = Math.min(Math.max(45, tapeBand + 25), ov_max_cap);
    const minRwCov = Math.min(45, Math.max(25, r2(0.22 * L_in)));
    const F_top_for_rw = L_in + buf + clr - W_base + H_in_max + minRwCov;
    const needSum = W_base + ov_target + H_top_max + H_bot_max;

    let F_top = r2(Math.min(F_top_max, Math.max(needSum * 0.58, F_top_for_rw)));
    let F_bot = r2(Math.min(F_bot_max, Math.max(needSum - F_top, W_base * 0.45 + H_bot_max)));
    if ((F_top - H_top_max) + (F_bot - H_bot_max) < W_base + ov_target) {
      F_top = r2(Math.min(F_top_max, needSum - F_bot));
    }

    const H_right = r2(F_top + W_base + F_bot);
    const y_outer_top = F_top;
    const y_outer_bot = r2(F_top + W_base);
    const y_A = r2(y_outer_top + clr);
    const y_bot = r2(y_A + S);
    const y_C = r2(y_bot - d);
    const y_L0 = r2(y_bot - buf);
    const y_R0 = r2(y_bot - (W_outer - buf));

    if (y_R0 >= y_A - 2) {
      throw new Error('Per la Twist-Wrap (FEFCO 0473) inserisci il lato lungo del libro in Lunghezza L e il lato corto in Larghezza P (usa «Scambia L e P»).');
    }

    const maxWingSum = r2(L_in - 12 + 2 * H_in_min);
    const minWingEach = r2(H_in_max + minRwCov);
    const rawRW = r2(y_R0);
    const rawLW = r2(H_right - y_L0);
    let RW = Math.max(rawRW, minWingEach);
    let LW = Math.max(rawLW, minWingEach);

    if (RW + LW > maxWingSum) {
      let excess = RW + LW - maxWingSum;
      if (LW > RW) {
        const trimL = Math.min(excess, LW - RW);
        LW -= trimL;
        excess -= trimL;
      } else if (RW > LW) {
        const trimR = Math.min(excess, RW - LW);
        RW -= trimR;
        excess -= trimR;
      }
      if (excess > 0) {
        LW -= excess / 2;
        RW -= excess / 2;
      }
    }

    RW = r2(RW);
    LW = r2(LW);
    if (RW <= H_in_max + 10 || LW <= H_in_max + 10) {
      throw new Error('Lunghezza L troppo corta rispetto al dorso massimo H per le alette interne della Twist-Wrap.');
    }

    let y_left_top = r2(y_R0 - RW);
    let y_left_bot = r2(y_L0 + LW);
    if (Math.abs(y_left_top) < 0.05) y_left_top = 0;
    if (Math.abs(y_left_bot - H_right) < 0.05) y_left_bot = H_right;

    const yOff = r2(-Math.min(0, y_left_top));
    const ovMin = r2((F_top - H_top_max) + (F_bot - H_bot_max) - W_base);
    const ovMax = r2((F_top - H_top_min) + (F_bot - H_bot_min) - W_base);
    const isRect = y_left_top === 0 && y_left_bot === H_right;

    return {
      L_in, W_base, clr, S, buf, W_outer, h, d, tapeBand,
      Hs, H_bot_add, H_top_add, H_in_max, H_bot_max, H_top_max,
      F_top, F_bot, H_right,
      y_outer_top, y_outer_bot, y_A, y_bot, y_C, y_L0, y_R0,
      RW, LW, y_left_top, y_left_bot, yOff,
      ovMin, ovMax, isRect,
      diagDash: opt.diagDash !== false,
      tearStrip: !!opt.tearStrip,
    };
  }

  function box0473(inner, t, opt) {
    const g = twistLayout(inner, t, opt);
    const {
      S, W_outer, h, d, Hs, H_bot_add, H_top_add, H_top_max,
      H_right, y_outer_top, y_outer_bot, y_A, y_C, y_L0, y_R0,
      y_left_top, y_left_bot, tapeBand, diagDash, tearStrip,
    } = g;

    const paths = [];
    const cr = (x1, y1, x2, y2) => paths.push({
      layer: 'crease',
      pts: [[r2(x1), r2(y1)], [r2(x2), r2(y2)]],
      closed: false,
    });
    const cut = (pts, closed = false) => paths.push({
      layer: 'cut',
      pts: pts.map(([x, y]) => [r2(x), r2(y)]),
      closed,
    });

    // 1. Cordonature (blu continuo)
    cr(S, y_A, S, y_C);
    cr(S - h, y_A + h, S - d, y_C);

    // Aletta interna destra (colonna sinistra, in alto)
    cr(0, y_R0, S, y_R0);
    for (const v of Hs) {
      const y = r2(y_R0 - (v + t));
      cr(0, y, S, y);
    }

    // Aletta interna sinistra (colonna sinistra, in basso)
    const xL0End = Math.abs(y_L0 - y_C) < 0.05 ? S - d : S;
    cr(0, y_L0, xL0End, y_L0);
    for (const v of Hs) {
      const y = r2(y_L0 + (v + t));
      cr(0, y, S, y);
    }

    // Lembo esterno superiore (colonna destra, in alto)
    cr(S, y_outer_top, S + W_outer, y_outer_top);
    for (const v of Hs) {
      const y = r2(y_outer_top - (v + H_top_add));
      cr(S, y, S + W_outer, y);
    }

    // Lembo esterno inferiore (colonna destra, in basso)
    cr(S, y_outer_bot, S + W_outer, y_outer_bot);
    for (const v of Hs) {
      const y = r2(y_outer_bot + (v + H_bot_add));
      cr(S, y, S + W_outer, y);
    }

    // 2. Tagli interni (prima del perimetro per mantenere la tenuta del vuoto)
    const yCut1Start = Math.max(0, y_left_top);
    cut([[S, yCut1Start], [S, y_A], [S - h, y_A + h]], false);

    const yCut2Start = Math.min(H_right, y_left_bot);
    cut([[S, yCut2Start], [S, y_C], [S - d, y_C]], false);

    // Tratteggio taglio-cordone sulla piega diagonale a 45°
    if (diagDash) {
      const bx = S - h, by = y_A + h;
      const diagLen = Math.hypot(h - d, y_C - by);
      const dashLen = 5, gapLen = 7, pitch = 12;
      const endMargin = Math.min(10, diagLen * 0.22);
      const avail = diagLen - 2 * endMargin;
      const nDash = Math.floor((avail + gapLen) / pitch);
      if (nDash >= 1) {
        const span = nDash * dashLen + (nDash - 1) * gapLen;
        const s0 = (diagLen - span) / 2;
        const u = Math.SQRT1_2;
        for (let k = 0; k < nDash; k++) {
          const sa = s0 + k * pitch;
          const sb = sa + dashLen;
          cut([[bx + sa * u, by + sa * u], [bx + sb * u, by + sb * u]], false);
        }
      }
    }

    // Perforazione strappo facilitato opzionale sotto la fascia biadesivo
    if (tearStrip) {
      const yTear1 = r2(tapeBand + 3);
      const yTear2 = r2(tapeBand + 13);
      if (yTear2 < y_outer_top - H_top_max - 8) {
        const xStart = S + 8, xEnd = S + W_outer - 8;
        const dash = 6, gap = 4, step = dash + gap;
        for (const yt of [yTear1, yTear2]) {
          for (let x = xStart; x < xEnd - 0.5; x += step) {
            const x2 = Math.min(x + dash, xEnd);
            cut([[x, yt], [x2, yt]], false);
          }
          cut([[xEnd, yt], [S + W_outer, yt]], false);
        }
      }
    }

    // 3. Perimetro esterno (ultimo taglio)
    const perim = [
      [0, y_left_top], [S, y_left_top], [S, 0], [S + W_outer, 0],
      [S + W_outer, H_right], [S, H_right], [S, y_left_bot], [0, y_left_bot],
    ];
    paths.push({ layer: 'cut', pts: simplify(perim), closed: true });

    return normalize(paths);
  }

  /* ---------- Metadati di riepilogo quote per l'interfaccia ---------- */
  function summaryMeta(type, inner, t, opt) {
    if (['0201', '0202', '0203', '0204', 'hsc'].includes(type)) {
      const halfP = r2(P_half(type, inner, opt));
      const useFullInner = type === '0204' || ((type === '0201' || type === 'hsc') && opt.innerMeet);
      const halfIn = useFullInner ? r2(inner.L / 2) : r2(Math.min(inner.P / 2, inner.L / 2));
      return { flapL: halfP, flapP: halfIn, bodyH: r2(inner.H + (type === 'hsc' ? t : 2 * t)) };
    }
    if (type === '0473') {
      return { twist: twistLayout(inner, t, opt) };
    }
    return null;
  }
  function P_half(type, inner, opt) {
    if (type === '0203') return inner.P;
    if (type === '0202') return Math.min(inner.P, (inner.P + Math.min(opt.overlap, inner.P)) / 2);
    return inner.P / 2;
  }

  /* ---------- API ---------- */
  function build(params) {
    const t = params.t;
    const opt = {
      glue: params.glue, slot: params.slot, tab: params.tab,
      clearance: params.clearance, lidHeight: params.lidHeight,
      overlap: params.overlap ?? 30, cellsL: params.cellsL ?? 3, cellsP: params.cellsP ?? 2,
      innerMeet: !!params.innerMeet,
      hMin: params.hMin ?? 5,
      hStep: params.hStep ?? 5,
      buffer: params.buffer ?? 15,
      tapeBand: params.tapeBand ?? 25,
      diagDash: params.diagDash !== false,
      tearStrip: !!params.tearStrip,
    };
    const type = params.type;
    let inner = { L: params.L, P: params.P, H: params.H };
    if (params.dimMode === 'outer') {
      if (type === 'lid') {
        inner = { L: params.L - 4 * t - 2 * opt.clearance, P: params.P - 4 * t - 2 * opt.clearance, H: params.H };
      } else if (type === 'tray' || type === 'hinge') {
        inner = { L: params.L - 2 * t, P: params.P - 2 * t, H: params.H - (type === 'hinge' ? 2 * t : t) };
      } else if (type === '0401') {
        inner = { L: params.L - 2 * t, P: params.P - 2 * t, H: params.H - 3 * t };
      } else if (type === '0427') {
        inner = { L: params.L - 4 * t, P: params.P - 2 * t, H: params.H - 3 * t };
      } else if (type === '0473') {
        inner = { L: params.L - t - 2 * opt.buffer, P: params.P - 2 * t, H: params.H - (4 * t + 0.6) };
      } else if (type === '0901' || type === '0933') {
        inner = { L: params.L, P: params.P, H: params.H };
      } else {
        // 0201..0204, 0211, 0215, 0711 hanno 2 spessori per lato in pianta e 4 spessori alette in altezza (2 per hsc, 0 per sleeve)
        const hLayers = type === 'sleeve' ? 0 : type === 'hsc' ? 2 : 4;
        inner = { L: params.L - 2 * t, P: params.P - 2 * t, H: params.H - hLayers * t };
      }
    }
    if (inner.L <= 0 || inner.P <= 0 || (type !== '0901' && inner.H <= 0)) {
      throw new Error('Dimensioni troppo piccole rispetto allo spessore.');
    }

    let paths;
    if (type === 'lid') paths = boxLid(inner, t, opt);
    else if (type === 'tray') paths = tray(inner, t, opt, false);
    else if (type === 'hinge') paths = tray(inner, t, opt, true);
    else if (type === '0211') paths = boxTuck(inner, t, opt, false);
    else if (type === '0215') paths = boxTuck(inner, t, opt, true);
    else if (type === '0711') paths = box0711(inner, t, opt);
    else if (type === '0401') paths = box0401(inner, t);
    else if (type === '0427') paths = box0427(inner, t);
    else if (type === '0473') paths = box0473(inner, t, opt);
    else if (type === '0901') paths = pad0901(inner, opt);
    else if (type === '0933') paths = grid0933(inner, t, opt);
    else paths = slotted(inner, t, opt, type);

    const b = bounds(paths);
    return { paths, width: r2(b.w), height: r2(b.h), inner, meta: summaryMeta(type, inner, t, opt) };
  }

  const api = { build, bounds, translate, normalize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Geometry = api;
})(typeof window !== 'undefined' ? window : globalThis);
