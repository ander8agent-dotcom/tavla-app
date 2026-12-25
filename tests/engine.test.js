// Regeltests für die Tavla-Engine. Ausführen mit: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');

function emptyState(){
  const s = E.createInitialState();
  for (let p=1;p<=24;p++) s.board[p] = {owner:null, count:0};
  return s;
}

test('Grundstellung: je 15 Steine, gleiche Pipzahl', () => {
  const s = E.createInitialState();
  for (const pl of ['white','black']){
    let n = 0; for (let p=1;p<=24;p++) if (s.board[p].owner===pl) n += s.board[p].count;
    assert.strictEqual(n, 15);
  }
  assert.strictEqual(E.pipCount(s,'white'), E.pipCount(s,'black'));
});

test('Stein auf der Bar muss zuerst eingesetzt werden', () => {
  const s = E.createInitialState(); s.board[24].count = 1; s.bar.white = 1;
  const moves = E.legalMovesForDie(s, 'white', 3);
  assert.ok(moves.length > 0);
  assert.ok(moves.every(m => m.from === 'bar'));
  assert.strictEqual(moves[0].to, 22);
});

test('Auf ein Feld mit 2+ gegnerischen Steinen darf man nicht ziehen', () => {
  const s = emptyState();
  s.board[10] = {owner:'white', count:1};
  s.board[7]  = {owner:'black', count:2};
  assert.deepStrictEqual(E.legalMovesForDie(s,'white',3), []);
});

test('Einzelnen Gegner schlagen schickt ihn auf die Bar', () => {
  const s = emptyState();
  s.board[10] = {owner:'white', count:1};
  s.board[7]  = {owner:'black', count:1};
  const after = E.applyMove(s, 'white', {from:10, to:7, die:3});
  assert.strictEqual(after.bar.black, 1);
  assert.deepStrictEqual(after.board[7], {owner:'white', count:1});
});

test('Hausregel: schlagender Stein im Heimfeld bleibt in diesem Zug stehen', () => {
  const s = emptyState();
  s.board[8] = {owner:'white', count:1};
  s.board[5] = {owner:'black', count:1};
  const after = E.applyMove(s, 'white', {from:8, to:5, die:3});
  const moves = E.legalMovesForDie(after, 'white', 2);
  assert.ok(!moves.some(m => m.from === 5));
});

test('Abtragen erst, wenn alle Steine im Heimfeld sind', () => {
  const s = emptyState();
  s.board[3] = {owner:'white', count:14};
  s.board[9] = {owner:'white', count:1};
  assert.ok(!E.legalMovesForDie(s,'white',3).some(m => m.to==='off'));
});

test('Hausregel: Abtragen ist Pflicht, wenn der Würfel es erlaubt', () => {
  const s = emptyState();
  s.board[3] = {owner:'white', count:10};
  s.board[6] = {owner:'white', count:5};
  const moves = E.legalMovesForDie(s,'white',3);
  assert.ok(moves.length > 0 && moves.every(m => m.to==='off'));
});

test('Höherer Würfel darf nur vom höchsten Stein abtragen', () => {
  const s = emptyState();
  s.board[2] = {owner:'white', count:14};
  s.board[4] = {owner:'white', count:1};
  const moves = E.legalMovesForDie(s,'white',6);
  assert.deepStrictEqual(moves.map(m=>m.from), [4]);
});

test('Pasch ergibt vier Züge', () => {
  const s = E.createInitialState();
  const r = E.computeLegalNextMoves(s,'white',[1,1,1,1]);
  assert.strictEqual(r.maxUsed, 4);
});

test('Es müssen so viele Würfel wie möglich gespielt werden', () => {
  const s = E.createInitialState();
  const r = E.computeLegalNextMoves(s,'white',[6,5]);
  assert.strictEqual(r.maxUsed, 2);
});

test('Jede Spielstärke wählt einen regelgerechten Zug mit allen Würfeln', () => {
  const s = E.createInitialState();
  const legal = E.enumerateTurns(s, 'black', [6,5]).map(t => JSON.stringify(t.movesSeq));
  for (const level of E.AI_LEVELS){
    const t = E.chooseAiTurn(s, 'black', [6,5], level);
    assert.ok(t, level);
    assert.strictEqual(t.diceUsedCount, 2, level);
    assert.ok(legal.includes(JSON.stringify(t.movesSeq)), level);
  }
});

test('KI gibt null zurück, wenn kein Zug möglich ist', () => {
  const s = emptyState();
  s.bar.black = 1; s.board[1] = {owner:'black', count:14};
  for (let p=1;p<=6;p++) if (p!==1) s.board[p] = {owner:'white', count:2};
  s.board[1] = {owner:'white', count:2}; s.board[20] = {owner:'black', count:14};
  for (const level of E.AI_LEVELS) assert.strictEqual(E.chooseAiTurn(s, 'black', [3,4], level), null);
});

test('Stark spielt den Siegzug, wenn er möglich ist', () => {
  const s = emptyState();
  s.off.black = 13; s.board[24] = {owner:'black', count:1}; s.board[23] = {owner:'black', count:1};
  s.board[10] = {owner:'white', count:15};
  const t = E.chooseAiTurn(s, 'black', [1,2], 'stark');
  assert.strictEqual(t.finalState.off.black, 15);
});

test('Erzwungener Zug läuft automatisch, aber nie beim Herauswürfeln', () => {
  const s = emptyState();
  s.board[2] = {owner:'white', count:14};
  s.board[10] = {owner:'white', count:1};
  const move = {from:10, to:7, die:3};
  assert.strictEqual(E.autoMove(s, 'white', [move]), move);
  assert.strictEqual(E.autoMove(s, 'white', [move, {from:10, to:8, die:2}]), null);
  s.board[10] = {owner:null, count:0}; s.board[4] = {owner:'white', count:1};
  const { options } = E.computeLegalNextMoves(s, 'white', [6]);
  assert.strictEqual(options.length, 1);
  assert.strictEqual(E.autoMove(s, 'white', options), null);
});
