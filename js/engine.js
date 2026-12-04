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


/* Für Tests unter Node */
if (typeof module !== 'undefined') module.exports = { createInitialState, cloneState, legalMovesForDie, applyMove, enumerateTurns, computeLegalNextMoves, pipCount, evaluate, isAllHome, distance, pointFromDistance, opponentOf };
