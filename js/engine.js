/* ============================================================
   REGEL-ENGINE (Tavla, türkische Regeln)
   ============================================================ */
function distance(player, point){ return player==='white' ? point : 25 - point; }
function pointFromDistance(player, dist){ return player==='white' ? dist : 25 - dist; }
function opponentOf(player){ return player==='white' ? 'black' : 'white'; }

function createInitialState(){
  const board = Array.from({length:25}, () => ({owner:null, count:0}));
  const setup = [
    [24,'white',2],[13,'white',5],[8,'white',3],[6,'white',5],
    [1,'black',2],[12,'black',5],[17,'black',3],[19,'black',5],
  ];
  for (const [p,owner,count] of setup) board[p] = {owner,count};
  return { board, bar:{white:0,black:0}, off:{white:0,black:0}, frozen:{white:{},black:{}} };
}
function cloneState(state){
  return {
    board: state.board.map(c => ({owner:c.owner, count:c.count})),
    bar: {...state.bar},
    off: {...state.off},
    frozen: { white:{...state.frozen.white}, black:{...state.frozen.black} },
  };
}
function isAllHome(state, player){
  if (state.bar[player] > 0) return false;
  for (let p=1;p<=24;p++){
    const c = state.board[p];
    if (c.owner===player && c.count>0 && distance(player,p) > 6) return false;
  }
  return true;
}
function isFarthestChecker(state, player, point){
  const d = distance(player, point);
  for (let p=1;p<=24;p++){
    const c = state.board[p];
    if (c.owner===player && c.count>0 && distance(player,p) > d) return false;
  }
  return true;
}
function isOpenFor(state, player, point){
  const c = state.board[point];
  if (!c.owner || c.count===0) return true;
  if (c.owner===player) return true;
  return c.count===1;
}
function legalMovesForDie(state, player, die){
  const moves = [];
  if (state.bar[player] > 0){
    const entryPoint = pointFromDistance(player, 25-die);
    if (isOpenFor(state, player, entryPoint)) moves.push({from:'bar', to:entryPoint, die});
    return moves;
  }
  for (let p=1;p<=24;p++){
    const c = state.board[p];
    if (c.owner!==player || c.count===0) continue;
    if (c.count - (state.frozen[player][p]||0) <= 0) continue; /* Tavla: kein Hit-and-Run im Heimfeld */
    const dist = distance(player,p);
    const newDist = dist - die;
    if (newDist > 0){
      const dest = pointFromDistance(player, newDist);
      if (isOpenFor(state, player, dest)) moves.push({from:p, to:dest, die});
    } else if (newDist === 0){
      if (isAllHome(state, player)) moves.push({from:p, to:'off', die});
    } else {
      if (isAllHome(state, player) && isFarthestChecker(state, player, p)) moves.push({from:p, to:'off', die});
    }
  }
  /* Tavla: Abtragen ist Pflicht, wenn der Würfel es erlaubt */
  const offMoves = moves.filter(m => m.to==='off');
  if (offMoves.length) return offMoves;
  return moves;
}
function applyMove(state, player, move){
  const s = cloneState(state);
  const opp = opponentOf(player);
  if (move.from === 'bar') s.bar[player]--;
  else { s.board[move.from].count--; if (s.board[move.from].count===0) s.board[move.from].owner=null; }
  if (move.to === 'off'){ s.off[player]++; }
  else {
    const target = s.board[move.to];
    if (target.owner && target.owner !== player){
      s.bar[opp]++; target.owner=player; target.count=1;
      if (distance(player, move.to) <= 6) s.frozen[player][move.to] = (s.frozen[player][move.to]||0) + 1; /* schlagender Stein bleibt stehen */
    }
    else if (target.owner === player){ target.count++; }
    else { target.owner=player; target.count=1; }
  }
  return s;
}
function enumerateTurns(state, player, dice){
  const distinct = [...new Set(dice)];
  const results = [];
  let any = false;
  for (const die of distinct){
    const moves = legalMovesForDie(state, player, die);
    for (const move of moves){
      any = true;
      const newState = applyMove(state, player, move);
      const remaining = dice.slice();
      remaining.splice(remaining.indexOf(die),1);
      const sub = remaining.length ? enumerateTurns(newState, player, remaining) : [];
      if (sub.length === 0){
        results.push({movesSeq:[move], diceUsedCount:1, finalState:newState});
      } else {
        for (const sr of sub){
          results.push({movesSeq:[move, ...sr.movesSeq], diceUsedCount:1+sr.diceUsedCount, finalState:sr.finalState});
        }
      }
    }
  }
  if (!any) return [];
  return results;
}
function computeLegalNextMoves(state, player, diceRemaining){
  const allTurns = enumerateTurns(state, player, diceRemaining);
  const maxUsed = allTurns.length ? Math.max(...allTurns.map(t=>t.diceUsedCount)) : 0;
  const options = []; const seen = new Set();
  for (const t of allTurns){
    if (t.diceUsedCount === maxUsed){
      const m = t.movesSeq[0];
      const key = m.from+'>'+m.to+'#'+m.die;
      if (!seen.has(key)){ seen.add(key); options.push(m); }
    }
  }
  return { maxUsed, options };
}
/* Zug, den die App für den Menschen selbst ausführt, sonst null.
   Andreas 25.12.: Beim Herauswürfeln (alle Steine im Heimfeld) nie automatisch ziehen. */
function autoMove(state, player, options){
  return options.length === 1 && !isAllHome(state, player) ? options[0] : null;
}
function pipCount(state, player){
  let total = state.bar[player]*25;
  for (let p=1;p<=24;p++){ const c=state.board[p]; if (c.owner===player) total += c.count*distance(player,p); }
  return total;
}
function blotRisk(state, player, point){
  const opp = opponentOf(player);
  let risk = 0;
  for (let op=1; op<=24; op++){
    const c = state.board[op];
    if (c.owner!==opp || c.count===0) continue;
    const gap = opp==='white' ? (op-point) : (point-op);
    if (gap>0 && gap<=6) risk += 2*c.count;
    else if (gap>6 && gap<=12) risk += 0.6*c.count;
  }
  if (state.bar[opp] > 0){
    for (let die=1; die<=6; die++){
      const entryPt = pointFromDistance(opp, 25-die);
      if (entryPt===point) risk += 3*state.bar[opp];
    }
  }
  return risk;
}
function evaluate(state, player){
  const opp = opponentOf(player);
  let score = 0;
  score += (pipCount(state,opp) - pipCount(state,player)) * 1.0;
  score += state.off[player]*8 - state.off[opp]*8;
  score += -state.bar[player]*12 + state.bar[opp]*12;
  let primeRun=0, bestPrime=0, madePoints=0;
  for (let p=1;p<=24;p++){
    const c = state.board[p];
    if (!c.owner || c.count===0){ primeRun=0; continue; }
    if (c.owner===player){
      if (c.count>=2){ madePoints++; primeRun++; bestPrime=Math.max(bestPrime,primeRun); }
      else { primeRun=0; score -= blotRisk(state, player, p); }
    } else { primeRun=0; }
  }
  score += madePoints*4 + bestPrime*bestPrime*3;
  const entryZone = opp==='white' ? [19,20,21,22,23,24] : [1,2,3,4,5,6];
  let closed=0;
  for (const p of entryZone) if (state.board[p].owner===player && state.board[p].count>=2) closed++;
  score += closed*closed*3 + closed*state.bar[opp]*14;
  return score;
}


/* Genauere Bewertung für „stark“: echte Trefferchancen (von 36 Würfen) statt grober Schätzung,
   Wert eines getroffenen Steins nach zurückgelegtem Weg, reines Wettrennen ohne Kontakt */
const SHOTS = [0,11,12,14,15,15,17,6,6,5,3,2,3,0,0,1,1,0,1,0,1,0,0,0,1];
function hasContact(state){
  let wBack = 0, bBack = 25;
  for (let p=1;p<=24;p++){ const c=state.board[p]; if (!c.count) continue;
    if (c.owner==='white') wBack = Math.max(wBack, p); else bBack = Math.min(bBack, p); }
  if (state.bar.white) wBack = 25; if (state.bar.black) bBack = 0;
  return wBack > bBack;
}
function evaluateStrong(state, player){
  const opp = opponentOf(player);
  if (state.off[player]===15) return 1e6;
  if (state.off[opp]===15) return -1e6;
  let score = (pipCount(state,opp) - pipCount(state,player)) * 1.0;
  score += (state.off[player] - state.off[opp]) * 6;
  if (!hasContact(state)){
    /* Wettrennen: Lücken im Heimfeld und verschwendete Steine kosten etwas */
    return score*1.5;
  }
  score += (state.bar[opp] - state.bar[player]) * 14;
  for (const [me, them, sign] of [[player, opp, 1],[opp, player, -1]]){
    let run=0, best=0, home=0;
    for (let d=1; d<=24; d++){
      const p = pointFromDistance(me, d); const c = state.board[p];
      if (c.owner===me && c.count>=2){ run++; best=Math.max(best,run); if (d<=6) home++; if (d>=18) score += sign*2; }
      else run=0;
      if (c.owner===me && c.count===1){
        let shots = 0;
        for (let q=1;q<=24;q++){ const o=state.board[q]; if (o.owner!==them || !o.count) continue;
          const gap = distance(them, q) - distance(them, p);
          if (gap>0 && gap<=24) shots = Math.max(shots, SHOTS[gap]); }
        if (state.bar[them]>0 && distance(me,p) >= 19) shots = Math.max(shots, 11);
        const lost = 25 - d; /* zurückgelegter Weg geht verloren */
        score -= sign * (shots/36) * (lost + 8);
      }
    }
    score += sign * (home*home*1.5 + best*best*2.5);
    if (state.bar[them] > 0) score += sign * home*home*2;
  }
  return score;
}

/* ============================================================
   SPIELSTÄRKEN DER KI
   leicht: oft zufällige, sonst nur ordentliche Züge
   mittel: meist der beste Zug nach der Stellungsbewertung, ab und zu ein schwächerer
   stark:  genauere Bewertung (echte Trefferchancen), schaut zusätzlich auf alle
           21 möglichen Antwort-Würfe des Gegners und nimmt den besten Durchschnitt
   ============================================================ */
const AI_LEVELS = ['leicht','mittel','stark'];

function stateKey(s){
  let k = s.bar.white+','+s.bar.black+','+s.off.white+','+s.off.black+'|';
  for (let p=1;p<=24;p++){ const c=s.board[p]; k += c.count ? (c.owner==='white'?'w':'b')+c.count+',' : '0,'; }
  return k;
}
function bestTurnsByEvaluation(turns, player, evalFn){
  evalFn = evalFn || evaluate;
  const seen = new Map();
  for (const t of turns){
    const key = stateKey(t.finalState);
    if (!seen.has(key)) seen.set(key, {turn:t, score:evalFn(t.finalState, player)});
  }
  return [...seen.values()].sort((a,b)=>b.score-a.score);
}
function freshTurnState(s){ const c = cloneState(s); c.frozen = {white:{},black:{}}; return c; }
function expectedAfterReply(state, player, evalFn){
  if (state.off[player] === 15) return 1e6;
  const opp = opponentOf(player);
  let total = 0, weight = 0;
  for (let a=1;a<=6;a++) for (let b=a;b<=6;b++){
    const w = a===b ? 1 : 2;
    const dice = a===b ? [a,a,a,a] : [a,b];
    const turns = enumerateTurns(freshTurnState(state), opp, dice);
    let value;
    if (!turns.length){ value = -evalFn(state, opp); }
    else {
      const maxUsed = Math.max(...turns.map(t=>t.diceUsedCount));
      let bestOppScore = -Infinity;
      for (const t of turns){
        if (t.diceUsedCount !== maxUsed) continue;
        const sc = t.finalState.off[opp]===15 ? 1e6 : evalFn(t.finalState, opp);
        if (sc > bestOppScore) bestOppScore = sc;
      }
      value = -bestOppScore; /* aus Sicht des Gegners bewertet, daher negiert */
    }
    total += w*value; weight += w;
  }
  return total/weight;
}
function chooseAiTurn(state, player, dice, level, rng){
  rng = rng || Math.random;
  const turns = enumerateTurns(state, player, dice);
  if (!turns.length) return null;
  const maxUsed = Math.max(...turns.map(t=>t.diceUsedCount));
  const ranked = bestTurnsByEvaluation(turns.filter(t=>t.diceUsedCount===maxUsed), player);
  if (level === 'leicht'){
    if (rng() < 0.4) return ranked[Math.floor(rng()*ranked.length)].turn;
    const top = Math.max(1, Math.ceil(ranked.length*0.4));
    return ranked[Math.floor(rng()*top)].turn;
  }
  if (level === 'stark'){
    const rankedS = bestTurnsByEvaluation(turns.filter(t=>t.diceUsedCount===maxUsed), player, evaluateStrong);
    const finishing = ranked.find(r => r.turn.finalState.off[player] === 15);
    if (finishing) return finishing.turn;
    const shortlist = rankedS.slice(0, 8);
    let best = shortlist[0], bestVal = -Infinity;
    for (const r of shortlist){
      const v = expectedAfterReply(r.turn.finalState, player, evaluateStrong);
      if (v > bestVal){ bestVal = v; best = r; }
    }
    return best.turn;
  }
  /* mittel: meist der beste Zug, manchmal der zweit- oder drittbeste */
  const r = rng();
  if (r < 0.15 && ranked.length > 2) return ranked[2].turn;
  if (r < 0.35 && ranked.length > 1) return ranked[1].turn;
  return ranked[0].turn;
}

/* Für Tests unter Node */
if (typeof module !== 'undefined') module.exports = { createInitialState, cloneState, legalMovesForDie, applyMove, enumerateTurns, computeLegalNextMoves, autoMove, pipCount, evaluate, isAllHome, distance, pointFromDistance, opponentOf, chooseAiTurn, AI_LEVELS, evaluateStrong };
