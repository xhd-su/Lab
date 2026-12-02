/* Moteur d'échecs : règles complètes + IA minimax (alpha-bêta). */
(function (root) {
  'use strict';
  const FILES = 'abcdefgh';
  const N_OFF = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  const K_OFF = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  const B_DIR = [[-1,-1],[-1,1],[1,-1],[1,1]];
  const R_DIR = [[-1,0],[1,0],[0,-1],[0,1]];
  const VAL = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };
  const MATE = 100000, INF = 1000000;

  const opp = c => (c === 'w' ? 'b' : 'w');
  const sqName = sq => FILES[sq & 7] + (8 - (sq >> 3));
  const sqFromName = n => (8 - +n[1]) * 8 + FILES.indexOf(n[0]);

  // Plateau : tableau de 64 cases, index 0 = a8, 63 = h1. Pièces : 'wP', 'bK', ...
  function initial() {
    return fromFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  }

  function fromFEN(fen) {
    const [pos, turn, cas, ep, half, full] = fen.split(' ');
    const board = Array(64).fill(null);
    let i = 0;
    for (const ch of pos) {
      if (ch === '/') continue;
      if (/\d/.test(ch)) { i += +ch; continue; }
      board[i++] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase();
    }
    return {
      board, turn,
      castle: { wK: +cas.includes('K'), wQ: +cas.includes('Q'), bK: +cas.includes('k'), bQ: +cas.includes('q') },
      ep: !ep || ep === '-' ? -1 : sqFromName(ep),
      half: +half || 0, full: +full || 1,
    };
  }

  function kingSq(b, color) {
    const k = color + 'K';
    for (let i = 0; i < 64; i++) if (b[i] === k) return i;
    return -1;
  }

  function attacked(b, sq, by) {
    const r = sq >> 3, c = sq & 7;
    const pr = by === 'w' ? r + 1 : r - 1;
    if (pr >= 0 && pr < 8) {
      if (c > 0 && b[pr * 8 + c - 1] === by + 'P') return true;
      if (c < 7 && b[pr * 8 + c + 1] === by + 'P') return true;
    }
    for (const [dr, dc] of N_OFF) {
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === by + 'N') return true;
    }
    for (const [dr, dc] of K_OFF) {
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === by + 'K') return true;
    }
    for (const [dr, dc] of B_DIR) {
      let rr = r + dr, cc = c + dc;
      while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
        const p = b[rr * 8 + cc];
        if (p) { if (p[0] === by && (p[1] === 'B' || p[1] === 'Q')) return true; break; }
        rr += dr; cc += dc;
      }
    }
    for (const [dr, dc] of R_DIR) {
      let rr = r + dr, cc = c + dc;
      while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
        const p = b[rr * 8 + cc];
        if (p) { if (p[0] === by && (p[1] === 'R' || p[1] === 'Q')) return true; break; }
        rr += dr; cc += dc;
      }
    }
    return false;
  }

  function pseudo(s) {
    const b = s.board, turn = s.turn, them = opp(turn), moves = [];
    for (let sq = 0; sq < 64; sq++) {
      const p = b[sq];
      if (!p || p[0] !== turn) continue;
      const t = p[1], r = sq >> 3, c = sq & 7;
      if (t === 'P') {
        const d = turn === 'w' ? -1 : 1, start = turn === 'w' ? 6 : 1, last = turn === 'w' ? 0 : 7;
        const r1 = r + d;
        if (r1 < 0 || r1 > 7) continue;
        const add = (to) => {
          if ((to >> 3) === last) for (const pr of 'QRBN') moves.push({ from: sq, to, promo: pr });
          else moves.push({ from: sq, to });
        };
        if (!b[r1 * 8 + c]) {
          add(r1 * 8 + c);
          if (r === start && !b[(r + 2 * d) * 8 + c]) moves.push({ from: sq, to: (r + 2 * d) * 8 + c, flag: 'double' });
        }
        for (const dc of [-1, 1]) {
          const cc = c + dc;
          if (cc < 0 || cc > 7) continue;
          const to = r1 * 8 + cc, tp = b[to];
          if (tp && tp[0] === them) add(to);
          else if (!tp && to === s.ep) moves.push({ from: sq, to, flag: 'ep' });
        }
      } else if (t === 'N' || t === 'K') {
        for (const [dr, dc] of (t === 'N' ? N_OFF : K_OFF)) {
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
          const to = rr * 8 + cc, tp = b[to];
          if (!tp || tp[0] !== turn) moves.push({ from: sq, to });
        }
        if (t === 'K' && sq === (turn === 'w' ? 60 : 4)) {
          const row = turn === 'w' ? 56 : 0;
          if (s.castle[turn + 'K'] && !b[row + 5] && !b[row + 6] && b[row + 7] === turn + 'R' &&
              !attacked(b, row + 4, them) && !attacked(b, row + 5, them) && !attacked(b, row + 6, them))
            moves.push({ from: sq, to: row + 6, flag: 'castleK' });
          if (s.castle[turn + 'Q'] && !b[row + 3] && !b[row + 2] && !b[row + 1] && b[row] === turn + 'R' &&
              !attacked(b, row + 4, them) && !attacked(b, row + 3, them) && !attacked(b, row + 2, them))
            moves.push({ from: sq, to: row + 2, flag: 'castleQ' });
        }
      } else {
        const dirs = t === 'B' ? B_DIR : t === 'R' ? R_DIR : B_DIR.concat(R_DIR);
        for (const [dr, dc] of dirs) {
          let rr = r + dr, cc = c + dc;
          while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
            const to = rr * 8 + cc, tp = b[to];
            if (!tp) moves.push({ from: sq, to });
            else { if (tp[0] !== turn) moves.push({ from: sq, to }); break; }
            rr += dr; cc += dc;
          }
        }
      }
    }
    return moves;
  }

  function make(s, m) {
    const b = s.board.slice(), turn = s.turn, p = b[m.from], captured = b[m.to];
    b[m.to] = p; b[m.from] = null;
    if (m.promo) b[m.to] = turn + m.promo;
    if (m.flag === 'ep') b[m.to + (turn === 'w' ? 8 : -8)] = null;
    if (m.flag === 'castleK') { b[m.to - 1] = b[m.to + 1]; b[m.to + 1] = null; }
    if (m.flag === 'castleQ') { b[m.to + 1] = b[m.to - 2]; b[m.to - 2] = null; }
    const cs = Object.assign({}, s.castle);
    if (p[1] === 'K') { cs[turn + 'K'] = 0; cs[turn + 'Q'] = 0; }
    for (const sq of [m.from, m.to]) {
      if (sq === 63) cs.wK = 0; if (sq === 56) cs.wQ = 0;
      if (sq === 7) cs.bK = 0; if (sq === 0) cs.bQ = 0;
    }
    return {
      board: b, turn: opp(turn), castle: cs,
      ep: m.flag === 'double' ? (m.from + m.to) / 2 : -1,
      half: (p[1] === 'P' || captured || m.flag === 'ep') ? 0 : s.half + 1,
      full: s.full + (turn === 'b' ? 1 : 0),
    };
  }

  function inCheck(s) {
    return attacked(s.board, kingSq(s.board, s.turn), opp(s.turn));
  }

  function legal(s, capsOnly) {
    let ms = pseudo(s);
    if (capsOnly) ms = ms.filter(m => s.board[m.to] || m.flag === 'ep' || m.promo === 'Q');
    const me = s.turn, them = opp(me), out = [];
    for (const m of ms) {
      const n = make(s, m);
      if (!attacked(n.board, kingSq(n.board, me), them)) out.push(m);
    }
    return out;
  }

  function insufficient(b) {
    const minors = [];
    for (let i = 0; i < 64; i++) {
      const p = b[i];
      if (!p || p[1] === 'K') continue;
      if (p[1] === 'N' || p[1] === 'B') minors.push([p, i]); else return false;
    }
    if (minors.length <= 1) return true;
    if (minors.every(([p]) => p[1] === 'B')) {
      const col = minors.map(([, i]) => ((i >> 3) + (i & 7)) & 1);
      return col.every(x => x === col[0]);
    }
    return false;
  }

  function status(s) {
    if (!legal(s).length) return inCheck(s) ? 'checkmate' : 'stalemate';
    if (s.half >= 100) return 'fifty';
    if (insufficient(s.board)) return 'insufficient';
    return null;
  }

  function key(s) {
    return s.board.map(p => p || '-').join('') + s.turn + s.castle.wK + s.castle.wQ + s.castle.bK + s.castle.bQ + s.ep;
  }

  function san(s, m, legals) {
    const p = s.board[m.from], t = p[1];
    let out;
    if (m.flag === 'castleK') out = 'O-O';
    else if (m.flag === 'castleQ') out = 'O-O-O';
    else {
      const cap = s.board[m.to] || m.flag === 'ep';
      if (t === 'P') {
        out = (cap ? FILES[m.from & 7] + 'x' : '') + sqName(m.to) + (m.promo ? '=' + m.promo : '');
      } else {
        out = t;
        const others = legals.filter(o => o.from !== m.from && s.board[o.from] === p && o.to === m.to);
        if (others.length) {
          const sameFile = others.some(o => (o.from & 7) === (m.from & 7));
          const sameRank = others.some(o => (o.from >> 3) === (m.from >> 3));
          if (!sameFile) out += FILES[m.from & 7];
          else if (!sameRank) out += 8 - (m.from >> 3);
          else out += sqName(m.from);
        }
        out += (cap ? 'x' : '') + sqName(m.to);
      }
    }
    const n = make(s, m);
    if (inCheck(n)) out += legal(n).length ? '+' : '#';
    return out;
  }

  // ---------- IA ----------
  function evaluate(s) { // du point de vue des blancs
    const b = s.board;
    let sc = 0, nonPawn = 0;
    for (let i = 0; i < 64; i++) { const p = b[i]; if (p && p[1] !== 'P' && p[1] !== 'K') nonPawn += VAL[p[1]]; }
    const endgame = nonPawn < 1400;
    for (let i = 0; i < 64; i++) {
      const p = b[i];
      if (!p) continue;
      const w = p[0] === 'w', t = p[1], r = i >> 3, c = i & 7;
      const d = Math.abs(3.5 - c) + Math.abs(3.5 - r);
      let v = VAL[t];
      if (t === 'N' || t === 'B') v += (7 - d) * 4;
      else if (t === 'Q') v += (7 - d) * 1;
      else if (t === 'P') v += (w ? 6 - r : r - 1) * 7 + ((c === 3 || c === 4) ? (7 - d) * 2 : 0);
      else if (t === 'R') v += (w ? r === 1 : r === 6) ? 15 : 0;
      else if (t === 'K') v += endgame ? (7 - d) * 8 : ((w ? r === 7 : r === 0) ? 15 : -10 * Math.abs(r - (w ? 7 : 0)));
      sc += w ? v : -v;
    }
    return sc;
  }
  const evalRel = s => evaluate(s) * (s.turn === 'w' ? 1 : -1);

  function orderScore(s, m) {
    let sc = 0;
    const v = s.board[m.to];
    if (v) sc = 10 * VAL[v[1]] - VAL[s.board[m.from][1]];
    else if (m.flag === 'ep') sc = 900;
    if (m.promo) sc += VAL[m.promo];
    return sc;
  }
  const ordered = (s, ms) => ms.map(m => [orderScore(s, m), m]).sort((a, b) => b[0] - a[0]).map(x => x[1]);

  function qsearch(s, alpha, beta, qd) {
    const stand = evalRel(s);
    if (qd === 0 || stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    for (const m of ordered(s, legal(s, true))) {
      const v = -qsearch(make(s, m), -beta, -alpha, qd - 1);
      if (v >= beta) return v;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }

  let deadline = 0, nodes = 0;
  const TIMEOUT = { timeout: true };

  function search(s, depth, alpha, beta, ply) {
    if (deadline && (++nodes & 1023) === 0 && Date.now() > deadline) throw TIMEOUT;
    if (s.half >= 100) return 0;
    if (depth <= 0) return qsearch(s, alpha, beta, 4);
    const moves = legal(s);
    if (!moves.length) return inCheck(s) ? -MATE + ply : 0;
    let best = -INF;
    for (const m of ordered(s, moves)) {
      const v = -search(make(s, m), depth - 1, -beta, -alpha, ply + 1);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }

  const LEVELS = { 1: { depth: 1, tol: 80 }, 2: { depth: 2, tol: 10 }, 3: { depth: 3, tol: 3 } };

  // Approfondissement itératif avec limite de temps (niveau « expert »).
  function bestMoveTimed(s, maxDepth, ms) {
    const moves = legal(s);
    if (!moves.length) return null;
    let order = ordered(s, moves), result = order[0];
    deadline = Date.now() + ms; nodes = 0;
    try {
      for (let d = 1; d <= maxDepth; d++) {
        let best = -INF, bm = null;
        const scored = [];
        for (const m of order) {
          const v = -search(make(s, m), d - 1, -INF, -best, 1);
          scored.push([m, v]);
          if (v > best) { best = v; bm = m; }
        }
        result = bm;
        order = scored.sort((a, b) => b[1] - a[1]).map(x => x[0]);
        if (best > MATE - 100) break;
      }
    } catch (e) {
      if (e !== TIMEOUT) throw e;
    } finally {
      deadline = 0;
    }
    return result;
  }

  function bestMove(s, level) {
    if (level === 4) return bestMoveTimed(s, 7, 1800);
    const cfg = LEVELS[level] || LEVELS[2];
    const moves = legal(s);
    if (!moves.length) return null;
    let best = -INF;
    const scored = [];
    for (const m of ordered(s, moves)) {
      const alpha = best === -INF ? -INF : best - cfg.tol - 1;
      const v = -search(make(s, m), cfg.depth - 1, -INF, -alpha, 1);
      scored.push([m, v]);
      if (v > best) best = v;
    }
    const cands = scored.filter(x => x[1] >= best - cfg.tol);
    return cands[Math.floor(Math.random() * cands.length)][0];
  }

  function perft(s, d) {
    if (d === 0) return 1;
    const ms = legal(s);
    if (d === 1) return ms.length;
    let n = 0;
    for (const m of ms) n += perft(make(s, m), d - 1);
    return n;
  }

  root.Chess = { initial, fromFEN, legal, make, inCheck, status, key, san, bestMove, perft, sqName, opp, kingSq };
  if (typeof module !== 'undefined') module.exports = root.Chess;
})(typeof window !== 'undefined' ? window : globalThis);
