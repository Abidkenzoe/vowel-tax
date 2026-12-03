// Vowel Tax rendering: builds the three screens (start, play, end) as DOM and
// re-renders from game state. Tiles are chunky and readable at a glance: the
// vowel is gold, picked tiles lift, spent tiles dim, and the score math for
// the word being built is always on screen.

import {
  MIN_WORD, ROUND_SECONDS, STREAK_STEP, VOWEL_MULTIPLIER, VOWEL_TAX,
  bestWord, currentWord, previewScore, verdict, vowelTile,
} from './game.js';
import { LETTER_VALUES } from './words.js';

const $ = (sel) => document.querySelector(sel);

export function render(game) {
  const app = $('#app');
  if (game.phase === 'start') app.innerHTML = startScreen(game);
  else if (game.phase === 'play') app.innerHTML = playScreen(game);
  else app.innerHTML = endScreen(game);
  bind(game);
}

function tileHtml(tile, index, game) {
  const picked = game.current.includes(index);
  const order = picked ? game.current.indexOf(index) + 1 : '';
  const classes = ['tile'];
  if (tile.vowel) classes.push('tile-vowel');
  if (picked) classes.push('tile-picked');
  if (tile.used) classes.push('tile-used');
  return `<button class="${classes.join(' ')}" data-tile="${index}" ${tile.used ? 'disabled' : ''}>
    <span class="tile-letter">${tile.letter}</span>
    <span class="tile-value">${LETTER_VALUES[tile.letter]}</span>
    ${order ? `<span class="tile-order">${order}</span>` : ''}
    ${tile.vowel ? '<span class="tile-tag">VOWEL</span>' : ''}
  </button>`;
}

function rackHtml(game) {
  return `<div class="rack">${game.rack.map((t, i) => tileHtml(t, i, game)).join('')}</div>`;
}

function scoreMathHtml(game) {
  const preview = previewScore(game);
  if (!preview) {
    return '<div class="math math-idle">Pick tiles or type letters to build a word.</div>';
  }
  const streakPart = preview.streakBonus > 0 ? ` + streak ${preview.streakBonus}` : '';
  const math = preview.taxed
    ? `${preview.face} × ${VOWEL_MULTIPLIER} − ${VOWEL_TAX} tax${streakPart} = <b>${preview.total}</b>`
    : `${preview.face} face value, no tax${streakPart} = <b>${preview.total}</b>`;
  const state = preview.tooShort
    ? `<span class="math-warn">needs ${MIN_WORD}+ letters</span>`
    : preview.valid
      ? '<span class="math-ok">in the word list — BANK it</span>'
      : '<span class="math-bad">not in the word list</span>';
  return `<div class="math ${preview.taxed ? 'math-taxed' : 'math-free'}">${math} · ${state}</div>`;
}

function bankedHtml(game) {
  if (game.banked.length === 0) return '<div class="banked-empty">No words banked yet.</div>';
  const items = [...game.banked].reverse().slice(0, 8).map((entry) => `
    <li class="${entry.taxed ? 'banked-taxed' : 'banked-free'}">
      <span class="banked-word">${entry.word}</span>
      <span class="banked-points">+${entry.points}${entry.taxed ? ' (taxed)' : ''}</span>
    </li>`).join('');
  return `<ul class="banked">${items}</ul>`;
}

function hudHtml(game) {
  const seconds = Math.ceil(game.secondsLeft);
  const low = game.secondsLeft <= 15 ? ' hud-low' : '';
  return `<div class="hud">
    <div class="hud-box"><span class="hud-label">SCORE</span><span class="hud-num">${game.score}</span></div>
    <div class="hud-box hud-tax"><span class="hud-label">TAX PAID</span><span class="hud-num">${game.taxPaid}</span></div>
    <div class="hud-box"><span class="hud-label">STREAK</span><span class="hud-num">×${game.streak}</span></div>
    <div class="hud-box${low}"><span class="hud-label">TIME</span><span class="hud-num">${seconds}s</span></div>
  </div>`;
}

function playScreen(game) {
  const vowel = vowelTile(game);
  const vowelGone = !vowel || vowel.used;
  const word = currentWord(game);
  return `<section class="screen screen-play">
    <header class="topbar">
      <h1 class="logo">VOWEL <span>TAX</span></h1>
      <p class="tagline">One vowel. Every use is taxed.</p>
    </header>
    ${hudHtml(game)}
    <div class="current-word" aria-live="polite">${word ? word.split('').join(' ') : '<span class="current-empty">_ _ _</span>'}</div>
    ${scoreMathHtml(game)}
    ${rackHtml(game)}
    <div class="controls">
      <button class="btn btn-bank" data-action="bank">BANK WORD ⏎</button>
      <button class="btn" data-action="clear">CLEAR</button>
      <button class="btn btn-refill" data-action="refill" ${vowelGone ? '' : 'disabled'}>REFILL VOWEL (−2 consonants)</button>
    </div>
    <p class="message message-${game.messageKind}">${game.message || 'Click tiles or type. Enter banks, Backspace undoes.'}</p>
    <div class="banked-wrap"><h2>Banked words</h2>${bankedHtml(game)}</div>
  </section>`;
}

function startScreen(game) {
  return `<section class="screen screen-start">
    <header class="hero">
      <h1 class="logo logo-big">VOWEL <span>TAX</span></h1>
      <p class="tagline">One vowel. Every use is taxed.</p>
    </header>
    <div class="howto">
      <h2>How to play</h2>
      <p>Your rack holds <b>8 consonants</b> and <b>one golden vowel</b>. Build words of
      ${MIN_WORD}+ letters by clicking tiles or typing, then BANK them before the
      ${ROUND_SECONDS}-second clock runs out.</p>
      <ul class="rules">
        <li><b>No vowel in the word?</b> It scores its letter values. No tax. FLY, CRY and MYTH are tax-free — Y counts as a consonant.</li>
        <li><b>Use the vowel?</b> The word scores <b>double</b> its letter values, <b>minus ${VOWEL_TAX} tax</b>. CAT = (3+1+1) × ${VOWEL_MULTIPLIER} − ${VOWEL_TAX} = 5.</li>
        <li><b>Vowel spent?</b> Refill it by discarding 2 consonant tiles.</li>
        <li><b>Streak:</b> each banked word in a row adds +${STREAK_STEP} per streak step. A rejected word breaks the streak.</li>
      </ul>
      <p class="howto-tip">Spend the vowel on long, valuable words. Let the consonants carry the cheap ones.</p>
    </div>
    ${rackHtml(game)}
    <button class="btn btn-start" data-action="start">START — ${ROUND_SECONDS} SECONDS</button>
    <p class="controls-note">Controls: click tiles or type letters · Enter = bank · Backspace = undo · Esc = clear</p>
  </section>`;
}

function endScreen(game) {
  const best = bestWord(game);
  const longest = game.banked.reduce((a, b) => (b.word.length > (a?.word.length ?? 0) ? b : a), null);
  return `<section class="screen screen-end">
    <header class="hero">
      <h1 class="logo logo-big">TIME'S <span>UP</span></h1>
      <p class="tagline">${verdict(game)}</p>
    </header>
    <div class="scorecard">
      <div class="score-row score-net"><span>NET SCORE</span><b>${game.score}</b></div>
      <div class="score-row"><span>Words banked</span><b>${game.banked.length}</b></div>
      <div class="score-row score-tax"><span>TAX PAID</span><b>${game.taxPaid}</b></div>
      <div class="score-row"><span>Best word</span><b>${best ? `${best.word} (+${best.points})` : '—'}</b></div>
      <div class="score-row"><span>Longest word</span><b>${longest ? longest.word : '—'}</b></div>
      <div class="score-row"><span>Best streak</span><b>×${game.bestStreak}</b></div>
    </div>
    <div class="banked-wrap"><h2>Your words</h2>${bankedHtml(game)}</div>
    <button class="btn btn-start" data-action="restart">PLAY AGAIN</button>
  </section>`;
}

function bind(game) {
  document.querySelectorAll('[data-tile]').forEach((el) => {
    el.addEventListener('click', () => window.__vt.toggle(Number(el.dataset.tile)));
  });
  document.querySelectorAll('[data-action]').forEach((el) => {
    el.addEventListener('click', () => window.__vt.action(el.dataset.action));
  });
}
