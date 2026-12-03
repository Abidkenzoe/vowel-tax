// Vowel Tax boot: wires the game state to the page, the keyboard and the
// clock. The ?seed= parameter makes deals reproducible; ?shot= stages a
// screen for screenshots (see shots.js); ?test=1 plays a scripted round and
// reports the result in the page title for headless playtests.

import {
  backspace, bankWord, clearCurrent, newGame, refillVowel, startRound,
  tick, toggleTile, typeLetter,
} from './game.js';
import { render } from './render.js';
import { WORDS, hasVowel } from './words.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? Math.floor(Math.random() * 1e9));
const game = newGame(seed);

function refresh() {
  render(game);
}

window.__vt = {
  toggle(index) {
    toggleTile(game, index);
    refresh();
  },
  action(name) {
    if (name === 'start') startRound(game);
    else if (name === 'restart') location.search = `?seed=${Math.floor(Math.random() * 1e9)}`;
    else if (name === 'bank') bankWord(game);
    else if (name === 'clear') clearCurrent(game);
    else if (name === 'refill') refillVowel(game);
    refresh();
  },
};

document.addEventListener('keydown', (event) => {
  if (game.phase === 'start' && (event.key === 'Enter' || event.key === ' ')) {
    startRound(game);
    refresh();
    return;
  }
  if (game.phase !== 'play') return;
  if (event.key === 'Enter') bankWord(game);
  else if (event.key === 'Backspace') backspace(game);
  else if (event.key === 'Escape') clearCurrent(game);
  else if (/^[a-zA-Z]$/.test(event.key)) typeLetter(game, event.key);
  else return;
  event.preventDefault();
  refresh();
});

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (game.phase === 'play') {
    const before = Math.ceil(game.secondsLeft);
    tick(game, dt);
    if (Math.ceil(game.secondsLeft) !== before || game.phase === 'end') refresh();
  }
  requestAnimationFrame(loop);
}

const shot = params.get('shot');
if (shot) stageShot(game, shot);
refresh();
requestAnimationFrame(loop);

if (params.get('test') === '1') {
  // Scripted full-loop playtest: start, bank a vowel word and a tax-free
  // word (searched from the dictionary against the rack), refill the vowel,
  // bank again, then run the clock out.
  startRound(game);
  const byLength = [...WORDS].sort((a, b) => b.length - a.length);
  const playWord = (wantTaxed) => {
    for (const word of byLength) {
      if (hasVowel(word) !== wantTaxed) continue;
      const counts = {};
      for (const tile of game.rack) if (!tile.used) counts[tile.letter] = (counts[tile.letter] ?? 0) + 1;
      let fits = true;
      for (const ch of word.toUpperCase()) {
        if (!counts[ch]) { fits = false; break; }
        counts[ch] -= 1;
      }
      if (!fits) continue;
      clearCurrent(game);
      for (const ch of word) typeLetter(game, ch);
      if (game.current.length === word.length && bankWord(game)) return word.toUpperCase();
    }
    clearCurrent(game);
    return null;
  };
  const taxed = playWord(true);
  const free = playWord(false);
  const refilled = refillVowel(game);
  const taxed2 = playWord(true);
  game.secondsLeft = 0.01;
  tick(game, 1);
  document.title = `VT-TEST taxed=${taxed} free=${free} refill=${refilled} taxed2=${taxed2} ended=${game.phase === 'end'} score=${game.score} tax=${game.taxPaid} banked=${game.banked.length}`;
  refresh();
}
