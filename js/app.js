/* ============================================================
   SPIEL-ZUSTAND & UI
   ============================================================ */
let state = createInitialState();
let turn = 'white';
let diceRemaining = [];
let lastRolled = [0,0];
let currentOptions = [];
let selectedFrom = null;
let gameOver = false;
let scores = {white:0, black:0};
try { const s = JSON.parse(localStorage.getItem('tavla.scores')||'null'); if (s && typeof s.white==='number' && typeof s.black==='number') scores = s; } catch(e){}
function saveScores(){ try { localStorage.setItem('tavla.scores', JSON.stringify(scores)); } catch(e){} }
let undoStack = [];

/* Spielstärke des Computers (leicht / mittel / stark), bleibt gespeichert */
let aiLevel = 'stark';
try { const l = localStorage.getItem('tavla.level'); if (AI_LEVELS.includes(l)) aiLevel = l; } catch(e){}
function renderLevel(){
  document.querySelectorAll('#levelSelect button').forEach(b => {
    const on = b.dataset.level === aiLevel;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
  });
}
document.querySelectorAll('#levelSelect button').forEach(b => b.addEventListener('click', () => {
  aiLevel = b.dataset.level;
  try { localStorage.setItem('tavla.level', aiLevel); } catch(e){}
  renderLevel();
  log('Spielstärke: ' + b.textContent);
}));
renderLevel();

const TOP_LEFT = [13,14,15,16,17,18];
const TOP_RIGHT = [19,20,21,22,23,24];
const BOTTOM_LEFT = [12,11,10,9,8,7];
const BOTTOM_RIGHT = [6,5,4,3,2,1];

const boardSurface = document.getElementById('boardSurface');

function buildBoardDom(){
  function place(list, row, colOffset){
    list.forEach((p, i) => {
      const col = i + colOffset;
      const div = document.createElement('div');
      div.className = 'point ' + (row===1 ? 'row-top':'row-bottom') + ' ' + (p%2===0 ? 'pt-dark':'pt-light');
      div.style.setProperty('--r', row);
      div.style.setProperty('--c', col);
      div.style.setProperty('--pc', row===1 ? 2 : 1);
      div.id = 'point-' + p;
      div.innerHTML = '<div class="tri"></div><span class="pt-label">'+p+'</span><div class="checker-stack" id="stack-'+p+'"></div>';
      div.addEventListener('click', () => handlePointClick(p));
      boardSurface.appendChild(div);
    });
  }
  place(TOP_LEFT, 1, 2);
  place(TOP_RIGHT, 1, 9);
  place(BOTTOM_LEFT, 2, 2);
  place(BOTTOM_RIGHT, 2, 9);
  /* Andreas 04.12.: Ablagefächer links und rechts wie beim echten Kasten */
  for (const side of ['left','right']){
    const t = document.createElement('div');
    t.className = 'tray tray-' + side;
    t.innerHTML = side==='right' ? '<div class="tray-half" id="trayOffBlack"></div><div class="tray-half" id="trayOffWhite"></div>' : '<div class="tray-half"></div><div class="tray-half"></div>';
    boardSurface.appendChild(t);
  }
  document.getElementById('trayOffWhite').addEventListener('click', () => {
    if (selectedFrom==null) return;
    const opt = currentOptions.find(o=>o.from===selectedFrom && o.to==='off');
    if (opt) applyHumanMove(opt);
  });
}
buildBoardDom();

function makeCheckerEl(color, count, idx, visibleMax){
  const el = document.createElement('div');
  el.className = 'checker ' + color;
  if (idx === visibleMax-1 && count > visibleMax) el.textContent = '+' + (count - visibleMax + 1);
  return el;
}

function renderPoint(p){
  const cell = state.board[p];
  const stack = document.getElementById('stack-' + p);
  stack.innerHTML = '';
  if (cell.owner && cell.count > 0){
    const visibleMax = 5;
    const n = Math.min(cell.count, visibleMax);
    for (let i=0;i<n;i++) stack.appendChild(makeCheckerEl(cell.owner, cell.count, i, visibleMax));
  }
  const div = document.getElementById('point-' + p);
  div.classList.remove('selectable','selected','target');
  if (!gameOver && turn==='white' && currentOptions.length){
    const froms = new Set(currentOptions.map(o=>o.from));
    if (froms.has(p)) div.classList.add('selectable');
    if (selectedFrom===p) div.classList.add('selected');
    if (selectedFrom!=null && currentOptions.some(o=>o.from===selectedFrom && o.to===p)) div.classList.add('target');
  }
}
function renderBoard(){ for (let p=1;p<=24;p++) renderPoint(p); renderBar(); renderOff(); }

function renderBar(){
  const bw = document.getElementById('barWhite');
  const bb = document.getElementById('barBlack');
  bw.innerHTML=''; bb.innerHTML='';
  for (let i=0;i<state.bar.white;i++){ const d=document.createElement('div'); d.className='checker white'; d.style.margin='2px 0'; bw.appendChild(d); }
  for (let i=0;i<state.bar.black;i++){ const d=document.createElement('div'); d.className='checker black'; d.style.margin='2px 0'; bb.appendChild(d); }
  const barWhiteTarget = !gameOver && turn==='white' && currentOptions.some(o=>o.from==='bar');
  document.getElementById('bar').style.outline = barWhiteTarget ? '2px solid var(--ctrl-orange)' : 'none';
}
function renderOff(){
  for (const [color,id] of [['white','trayOffWhite'],['black','trayOffBlack']]){
    const t = document.getElementById(id); if (!t) continue; t.innerHTML='';
    for (let i=0;i<state.off[color];i++){ const d=document.createElement('div'); d.className='tray-chip '+color; t.appendChild(d); }
  }
  const trayTarget = !gameOver && turn==='white' && selectedFrom!=null && currentOptions.some(o=>o.from===selectedFrom && o.to==='off');
  const tw = document.getElementById('trayOffWhite'); if (tw) tw.classList.toggle('target', trayTarget);
  const ws = document.getElementById('offWhiteStack'); ws.innerHTML='';
  for (let i=0;i<state.off.white;i++){ const d=document.createElement('div'); d.className='off-checker white'; ws.appendChild(d); }
  const bs = document.getElementById('offBlackStack'); bs.innerHTML='';
  for (let i=0;i<state.off.black;i++){ const d=document.createElement('div'); d.className='off-checker black'; bs.appendChild(d); }
  const offTarget = !gameOver && turn==='white' && selectedFrom!=null && currentOptions.some(o=>o.from===selectedFrom && o.to==='off');
  document.getElementById('offWhiteTray').classList.toggle('target', offTarget);
}
document.getElementById('offWhiteTray').addEventListener('click', () => {
  if (selectedFrom==null) return;
  const opt = currentOptions.find(o=>o.from===selectedFrom && o.to==='off');
  if (opt) applyHumanMove(opt);
});

const dotMap = {1:[5],2:[1,9],3:[1,5,9],4:[1,3,7,9],5:[1,3,5,7,9],6:[1,3,4,6,7,9]};
function renderDie(elId, value){
  const el = document.getElementById(elId);
  el.innerHTML = '';
  el.className = 'die' + (value>0 ? ' show v'+value : '');
  for (let i=1;i<=9;i++){
    const dot = document.createElement('i');
    if (value>0 && dotMap[value].includes(i)) dot.classList.add('on');
    el.appendChild(dot);
  }
}
function renderDice(){
  renderDie('die1', lastRolled[0]);
  renderDie('die2', lastRolled[1]);
  document.getElementById('doubleTag').textContent = (lastRolled[0] && lastRolled[0]===lastRolled[1]) ? 'Doppel – 4 Züge!' : '';
}
function renderScore(){
  document.getElementById('scoreWhite').textContent = scores.white;
  document.getElementById('scoreBlack').textContent = scores.black;
}
function log(msg){
  const l = document.getElementById('log');
  const d = document.createElement('div');
  d.textContent = msg;
  l.insertBefore(d, l.firstChild);
}
function setStatus(msg){ document.getElementById('status').textContent = msg; }
function renderAll(){ renderBoard(); renderDice(); renderScore(); updateUndoBtn(); }

/* ---------------- Mensch (Weiß) ---------------- */
document.getElementById('rollBtn').addEventListener('click', () => {
  if (gameOver || turn!=='white' || diceRemaining.length>0) return;
  const d1 = 1+Math.floor(Math.random()*6);
  const d2 = 1+Math.floor(Math.random()*6);
  lastRolled = [d1,d2];
  state.frozen = {white:{},black:{}};
  diceRemaining = d1===d2 ? [d1,d1,d1,d1] : [d1,d2];
  log('Du würfelst ' + d1 + '-' + d2 + (d1===d2 ? ' (Doppel!)' : '') + (d1===6 && d2===6 ? ' – Hodri Meydan!' : ''));
  document.getElementById('rollBtn').disabled = true;
  renderDice();
  evaluateHumanOptions();
});

function evaluateHumanOptions(){
  if (diceRemaining.length === 0){ endHumanTurn(); return; }
  const { maxUsed, options } = computeLegalNextMoves(state, 'white', diceRemaining);
  if (maxUsed === 0){
    log('Keine Zugmöglichkeit – restliche Würfel verfallen.');
    diceRemaining = [];
    currentOptions = [];
    renderAll();
    setTimeout(endHumanTurn, 700);
    return;
  }
  currentOptions = options;
  const froms = [...new Set(options.map(o=>o.from))];
  selectedFrom = froms.length === 1 ? froms[0] : null;
  const forced = autoMove(state, 'white', options);
  if (forced){
    setStatus('Erzwungener Zug …');
    renderAll();
    setTimeout(() => applyHumanMove(forced), 450);
    return;
  }
  promptForMove();
  renderAll();
}
function promptForMove(){
  setStatus(selectedFrom==null ? 'Wähle einen Stein zum Ziehen.'
    : homeTapMove(selectedFrom) ? 'Tippe auf den markierten Stein.' : 'Wähle das Ziel für deinen Stein.');
}
/* Herauswürfeln: Hat der gewählte Stein nur ein Ziel, genügt ein Tipp auf ihn selbst. */
function homeTapMove(p){
  if (!isAllHome(state, 'white')) return null;
  const moves = currentOptions.filter(o=>o.from===p);
  return moves.length && moves.every(m=>m.to===moves[0].to) ? moves[0] : null;
}
function handlePointClick(p){
  if (gameOver || turn!=='white' || currentOptions.length===0) return;
  if (selectedFrom != null){
    const opt = currentOptions.find(o=>o.from===selectedFrom && o.to===p);
    if (opt){ applyHumanMove(opt); return; }
    const tap = p===selectedFrom && homeTapMove(p);
    if (tap){ applyHumanMove(tap); return; }
  }
  const isValidFrom = currentOptions.some(o=>o.from===p);
  if (isValidFrom){ selectedFrom = p; promptForMove(); renderAll(); }
}
function applyHumanMove(move){
  undoStack.push({ state: cloneState(state), diceRemaining: diceRemaining.slice() });
  state = applyMove(state, 'white', move);
  const idx = diceRemaining.indexOf(move.die);
  if (idx>-1) diceRemaining.splice(idx,1);
  const fromTxt = move.from==='bar' ? 'Bar' : move.from;
  const toTxt = move.to==='off' ? 'raus' : move.to;
  log('Du: ' + fromTxt + '/' + toTxt + ' (Würfel ' + move.die + ')');
  selectedFrom = null;
  if (checkWin()) return;
  evaluateHumanOptions();
}
function undoLastMove(){
  if (gameOver || turn!=='white' || undoStack.length===0) return;
  const snap = undoStack.pop();
  state = snap.state;
  diceRemaining = snap.diceRemaining;
  selectedFrom = null;
  const l = document.getElementById('log');
  if (l.firstChild) l.removeChild(l.firstChild);
  log('Zug zurückgenommen.');
  evaluateHumanOptions();
}
function updateUndoBtn(){
  document.getElementById('undoBtn').disabled = gameOver || turn!=='white' || undoStack.length===0;
}
function endHumanTurn(){
  if (checkWin()) return;
  currentOptions = [];
  selectedFrom = null;
  diceRemaining = [];
  turn = 'black';
  renderAll();
  setStatus('Der Computer denkt nach …');
  setTimeout(aiPlayTurn, 800);
}

/* ---------------- Computer (Schwarz) ---------------- */
function aiPlayTurn(){
  if (gameOver) return;
  const d1 = 1+Math.floor(Math.random()*6);
  const d2 = 1+Math.floor(Math.random()*6);
  lastRolled = [d1,d2];
  state.frozen = {white:{},black:{}};
  const dice = d1===d2 ? [d1,d1,d1,d1] : [d1,d2];
  log('Computer würfelt ' + d1 + '-' + d2 + (d1===d2 ? ' (Doppel!)' : '') + (d1===6 && d2===6 ? ' – Hodri Meydan!' : ''));
  renderDice();
  setStatus('Der Computer denkt nach …');
  setTimeout(() => {
    if (gameOver) return;
    const best = chooseAiTurn(state, 'black', dice, aiLevel);
    if (!best){
      log('Computer kann nicht ziehen.');
      setTimeout(startHumanTurn, 600);
      return;
    }
    setStatus('Der Computer zieht …');
    animateAiSequence(best.movesSeq, 0);
  }, 30);
}
function animateAiSequence(seq, i){
  if (i >= seq.length){
    if (!checkWin()) setTimeout(startHumanTurn, 500);
    return;
  }
  const move = seq[i];
  state = applyMove(state, 'black', move);
  const fromTxt = move.from==='bar' ? 'Bar' : move.from;
  const toTxt = move.to==='off' ? 'raus' : move.to;
  log('Computer: ' + fromTxt + '/' + toTxt + ' (Würfel ' + move.die + ')');
  renderAll();
  if (checkWin()) return;
  setTimeout(() => animateAiSequence(seq, i+1), 550);
}
function startHumanTurn(){
  if (gameOver) return;
  turn = 'white';
  diceRemaining = [];
  currentOptions = [];
  selectedFrom = null;
  lastRolled = [0,0];
  undoStack = [];
  document.getElementById('rollBtn').disabled = false;
  setStatus('Dein Zug — tippe auf die Würfel!');
  renderAll();
}

/* ---------------- Sieg / Gammon / Backgammon ---------------- */
function checkWin(){
  let winner = null;
  if (state.off.white === 15) winner = 'white';
  else if (state.off.black === 15) winner = 'black';
  if (!winner) return false;
  const loser = opponentOf(winner);
  lastWinner = winner;
  let points = 1;
  let label = '';
  if (state.off[loser] === 0){ points = 2; label = ' (Mars, 2 Punkte)'; } /* kein Backgammon in Tavla */
  scores[winner] += points;
  saveScores();
  gameOver = true;
  renderAll();
  renderScore();
  log((winner==='white' ? 'Du gewinnst' : 'Computer gewinnt') + label + '!');
  document.getElementById('winTitle').textContent = winner==='white' ? 'Du hast gewonnen!' : 'Der Computer gewinnt';
  document.getElementById('winText').textContent = (winner==='white' ? 'Du spielst' : 'Der Computer spielt') + ' alle 15 Steine raus' + label + '.';
  document.getElementById('winOverlay').classList.add('show');
  return true;
}
let lastWinner = null;
function newGame(winnerStarts){
  state = createInitialState();
  diceRemaining = [];
  lastRolled = [0,0];
  currentOptions = [];
  selectedFrom = null;
  gameOver = false;
  undoStack = [];
  document.getElementById('winOverlay').classList.remove('show');
  document.getElementById('log').innerHTML = '';
  let starter;
  if (winnerStarts && lastWinner){
    starter = lastWinner;
    log('Der Sieger der letzten Partie beginnt.');
  } else {
    let a, b;
    do { a = 1+Math.floor(Math.random()*6); b = 1+Math.floor(Math.random()*6); } while (a===b);
    starter = a>b ? 'white' : 'black';
    log('Eröffnungswurf: Du ' + a + ' – Computer ' + b + (starter==='white' ? ' → du beginnst.' : ' → Computer beginnt.'));
  }
  if (starter === 'white'){
    turn = 'white';
    document.getElementById('rollBtn').disabled = false;
    renderAll();
    setStatus('Du beginnst – tippe auf die Würfel!');
  } else {
    turn = 'black';
    document.getElementById('rollBtn').disabled = true;
    renderAll();
    setStatus('Der Computer beginnt …');
    setTimeout(aiPlayTurn, 1000);
  }
}
document.getElementById('undoBtn').addEventListener('click', undoLastMove);
document.getElementById('newGameBtn').addEventListener('click', () => newGame(false));
document.getElementById('winNewGame').addEventListener('click', () => newGame(true));
document.getElementById('resetScore').addEventListener('click', () => { scores={white:0,black:0}; saveScores(); renderScore(); });

newGame(false);

/* Andreas 03.12.: Tippen auf die Würfel würfelt */
(function(){
  const area = document.getElementById('diceArea');
  const btn = document.getElementById('rollBtn');
  area.setAttribute('role','button');
  area.setAttribute('aria-label','Würfeln');
  function sync(){ const ready = !btn.disabled && !gameOver && turn==='white' && diceRemaining.length===0; area.classList.toggle('ready', ready); area.tabIndex = ready ? 0 : -1; }
  new MutationObserver(sync).observe(btn, {attributes:true, attributeFilter:['disabled']});
  function roll(){ if (!area.classList.contains('ready')) return; btn.click(); area.classList.remove('rolling'); void area.offsetWidth; area.classList.add('rolling'); sync(); }
  area.addEventListener('click', roll);
  area.addEventListener('keydown', e => { if (e.key==='Enter' || e.key===' '){ e.preventDefault(); roll(); } });
  const origRender = renderAll; renderAll = function(){ origRender(); sync(); };
  sync();
})();
/* Offline-Fähigkeit (PWA) */
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
