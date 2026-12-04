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
