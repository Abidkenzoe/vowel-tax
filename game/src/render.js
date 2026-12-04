// Vowel Tax rendering (v2): the tax-office ledger, dramatized. The word being
// built is shown as big tiles in a tray, the score math is a paper receipt
// (face value, the ×2 vowel multiplier, the red −5 TAX line, streak, total),
// banked words land in a ledger with per-word breakdowns, and banking fires
// floaters (+N banked, −5 TAX). The golden vowel is unmistakable: gold tile,
// coin badge, and a red TAX stamp appears the moment it is picked.

import {
  MIN_WORD, ROUND_SECONDS, STREAK_STEP, VOWEL_MULTIPLIER, VOWEL_TAX,
  bestWord, currentWord, previewScore, verdict, vowelTile,
} from './game.js';
import { LETTER_VALUES, wordValue } from './words.js';

const $ = (sel) => document.querySelector(sel);

// The last gain object we already floated, so re-renders (clock ticks,
// keystrokes) do not replay the animation for the same banked word.
let floatedGain = null;

export function render(game) {
  const app = $('#app');
  if (game.phase === 'start') app.innerHTML = startScreen(game);
  else if (game.phase === 'play') app.innerHTML = playScreen(game);
  else app.innerHTML = endScreen(game);
  bind(game);
}

/* ---------- small pieces ---------- */

const ICON = {
  coin: '<svg viewBox="0 0 24 24" class="ic"><circle cx="12" cy="12" r="9" fill="currentColor" opacity=".25"/><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><text x="12" y="16" text-anchor="middle" font-size="11" font-weight="900" fill="currentColor">5</text></svg>',
  flame: '<svg viewBox="0 0 24 24" class="ic"><path d="M12 2c1 4-3 5-3 8a3 3 0 0 0 6 0c0-1-.5-2-1-3 2 1 4 3.5 4 6a6 6 0 1 1-12 0c0-5 5-7 6-11z" fill="currentColor"/></svg>',
  clock: '<svg viewBox="0 0 24 24" class="ic"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3.5 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  stamp: '<svg viewBox="0 0 24 24" class="ic"><path d="M9 3h6l1 5H8zM6 10h12v3H6zM4 15h16v3H4zM4 20h16v2H4z" fill="currentColor"/></svg>',
  check: '<svg viewBox="0 0 24 24" class="ic"><path d="M4 12.5 9.5 18 20 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>',
};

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
    ${tile.vowel ? `<span class="tile-coin">${ICON.coin}</span><span class="tile-tag">VOWEL</span>` : ''}
  </button>`;
}

function rackHtml(game) {
  return `<div class="rack">${game.rack.map((t, i) => tileHtml(t, i, game)).join('')}</div>`;
}

// The word being built, as big tiles in a tray. The vowel letter is gold;
// empty slots stay dashed so the word's length reads at a glance.
function trayHtml(game) {
  const word = currentWord(game);
  const vowelPicked = game.current.some((i) => game.rack[i].vowel);
  const tiles = game.current.map((i) => {
    const tile = game.rack[i];
    return `<span class="tray-tile${tile.vowel ? ' tray-vowel' : ''}">${tile.letter}<small>${LETTER_VALUES[tile.letter]}</small></span>`;
  }).join('');
  const slots = Math.max(0, 7 - game.current.length);
  const empties = Array.from({ length: slots }, () => '<span class="tray-tile tray-empty">·</span>').join('');
  return `<div class="tray" aria-live="polite">
    <div class="tray-tiles">${tiles}${empties}</div>
    ${vowelPicked ? `<div class="tax-stamp">TAX −${VOWEL_TAX}</div>` : ''}
    ${word ? '' : '<div class="tray-hint">click tiles or type — build a word</div>'}
  </div>`;
}

// The score math as a paper receipt: every line the taxman sees.
function receiptHtml(game) {
  const preview = previewScore(game);
  if (!preview) {
    return `<div class="receipt receipt-idle">
      <div class="receipt-head">RECEIPT</div>
      <div class="receipt-line"><span>word value</span><b>—</b></div>
      <div class="receipt-line"><span>vowel tax</span><b>−${VOWEL_TAX} if spent</b></div>
      <div class="receipt-total"><span>TOTAL</span><b>0</b></div>
    </div>`;
  }
  const state = preview.tooShort
    ? `<span class="math-warn">needs ${MIN_WORD}+ letters</span>`
    : preview.valid
      ? `<span class="math-ok">${ICON.check} in the word list — BANK it</span>`
      : '<span class="math-bad">not in the word list</span>';
  const lines = [`<div class="receipt-line"><span>${preview.word} · letter values</span><b>${preview.face}</b></div>`];
  if (preview.taxed) {
    lines.push(`<div class="receipt-line"><span>vowel multiplier</span><b>×${VOWEL_MULTIPLIER} = ${preview.face * VOWEL_MULTIPLIER}</b></div>`);
    lines.push(`<div class="receipt-line receipt-tax"><span>TAX</span><b>−${VOWEL_TAX}</b></div>`);
  } else {
    lines.push('<div class="receipt-line receipt-free"><span>no vowel — NO TAX</span><b>0</b></div>');
  }
  if (preview.streakBonus > 0) {
    lines.push(`<div class="receipt-line"><span>streak ×${game.streak}</span><b>+${preview.streakBonus}</b></div>`);
  }
  return `<div class="receipt ${preview.taxed ? 'receipt-taxed' : 'receipt-free'}">
    <div class="receipt-head">RECEIPT · ${preview.taxed ? 'TAXED' : 'TAX-FREE'}</div>
    ${lines.join('')}
    <div class="receipt-total"><span>TOTAL</span><b>${preview.total}</b></div>
    <div class="receipt-state">${state}</div>
  </div>`;
}

// Per-word breakdown for a banked entry: face, multiplier, tax, streak, net.
function entryMath(entry) {
  const face = wordValue(entry.word);
  const net = entry.taxed ? Math.max(0, face * VOWEL_MULTIPLIER - VOWEL_TAX) : face;
  return { face, streak: entry.points - net };
}

function ledgerHtml(game, limit = 8) {
  if (game.banked.length === 0) {
    return `<div class="ledger-empty">No words banked yet.<br>
      <span>Example: <b>CAT</b> = 5 ×2 −5 tax = <b>5</b> · <b>MYTH</b> = 17, no tax.</span></div>`;
  }
  const rows = [...game.banked].reverse().slice(0, limit).map((entry, i) => {
    const m = entryMath(entry);
    const math = entry.taxed
      ? `${m.face} ×2 −5${m.streak ? ` +${m.streak}` : ''}`
      : `${m.face} free${m.streak ? ` +${m.streak}` : ''}`;
    return `<li class="${entry.taxed ? 'led-taxed' : 'led-free'}${i === 0 ? ' led-new' : ''}">
      <span class="led-word">${entry.word}</span>
      <span class="led-math">${math}</span>
      <span class="led-points">+${entry.points}</span>
    </li>`;
  }).join('');
  return `<ul class="ledger">${rows}</ul>`;
}

function hudHtml(game) {
  const seconds = Math.ceil(game.secondsLeft);
  const low = game.secondsLeft <= 15 ? ' hud-low' : '';
  const pct = Math.max(0, Math.min(100, (game.secondsLeft / ROUND_SECONDS) * 100));
  return `<div class="hud">
    <div class="hud-box hud-score"><span class="hud-label">SCORE</span><span class="hud-num">${game.score}</span></div>
    <div class="hud-box hud-tax"><span class="hud-label">${ICON.stamp} TAX PAID</span><span class="hud-num">${game.taxPaid}</span></div>
    <div class="hud-box hud-streak"><span class="hud-label">${ICON.flame} STREAK</span><span class="hud-num">×${game.streak}</span></div>
    <div class="hud-box${low}"><span class="hud-label">${ICON.clock} TIME</span><span class="hud-num">${seconds}s</span></div>
  </div>
  <div class="timebar${low}"><div class="timebar-fill" style="width:${pct}%"></div></div>`;
}

function floaterHtml(game) {
  const gain = game.lastGain;
  // Staged screenshots skip floaters: they are transient juice, and a
  // screenshot should never depend on animation timing.
  if (!gain || gain === floatedGain || game.staged) return '';
  floatedGain = gain;
  return `<div class="floaters">
    <span class="floater floater-gain">+${gain.points} BANKED</span>
    ${gain.taxed ? `<span class="floater floater-tax">−${VOWEL_TAX} TAX</span>` : '<span class="floater floater-free">NO TAX</span>'}
  </div>`;
}

function rulesMiniHtml() {
  return `<div class="rules-mini">
    <h3>THE TAX CODE</h3>
    <p><b>8 consonants + 1 golden vowel.</b> Bank ${MIN_WORD}+ letter words in ${ROUND_SECONDS}s.</p>
    <p>No vowel → face value, <b class="ok">no tax</b> (FLY · CRY · MYTH).</p>
    <p>Vowel spent → <b>×${VOWEL_MULTIPLIER} − ${VOWEL_TAX} tax</b>. CAT = 5×2−5 = 5.</p>
    <p>Refill the vowel: discard 2 consonants. Streak: +${STREAK_STEP}/step.</p>
  </div>`;
}

/* ---------- screens ---------- */

function playScreen(game) {
  const vowel = vowelTile(game);
  const vowelGone = !vowel || vowel.used;
  return `<section class="screen screen-play">
    <header class="topbar">
      <h1 class="logo">VOWEL <span>TAX</span></h1>
      <p class="tagline">One vowel. Every use is taxed.</p>
      ${hudHtml(game)}
    </header>
    <div class="play-grid">
      <div class="play-main">
        ${trayHtml(game)}
        ${floaterHtml(game)}
        ${receiptHtml(game)}
        ${rackHtml(game)}
        <div class="controls">
          <button class="btn btn-bank" data-action="bank">BANK WORD ⏎</button>
          <button class="btn" data-action="clear">CLEAR</button>
          <button class="btn btn-refill" data-action="refill" ${vowelGone ? '' : 'disabled'}>REFILL VOWEL (−2 consonants)</button>
        </div>
        <p class="message message-${game.messageKind}">${game.message || 'Click tiles or type. Enter banks, Backspace undoes.'}</p>
      </div>
      <aside class="play-rail">
        <div class="ledger-wrap"><h2>LEDGER · banked words</h2>${ledgerHtml(game)}</div>
        ${rulesMiniHtml()}
      </aside>
    </div>
  </section>`;
}

function startScreen(game) {
  return `<section class="screen screen-start">
    <header class="hero">
      <h1 class="logo logo-big">VOWEL <span>TAX</span></h1>
      <p class="tagline">One vowel. Every use is taxed.</p>
    </header>
    <div class="start-grid">
      <div class="howto">
        <h2>How to play</h2>
        <p>Your rack holds <b>8 consonants</b> and <b>one golden vowel</b>. Build words of
        ${MIN_WORD}+ letters by clicking tiles or typing, then BANK them before the
        ${ROUND_SECONDS}-second clock runs out.</p>
        <ul class="rules">
          <li><b>No vowel in the word?</b> It scores its letter values. No tax. FLY, CRY and MYTH are tax-free — Y counts as a consonant.</li>
          <li><b>Use the vowel?</b> The word scores <b>double</b> its letter values, <b>minus ${VOWEL_TAX} tax</b>.</li>
          <li><b>Vowel spent?</b> Refill it by discarding 2 consonant tiles.</li>
          <li><b>Streak:</b> each banked word in a row adds +${STREAK_STEP} per streak step. A rejected word breaks the streak.</li>
        </ul>
        <p class="howto-tip">Spend the vowel on long, valuable words. Let the consonants carry the cheap ones.</p>
        <p class="controls-note">Controls: click tiles or type letters · Enter = bank · Backspace = undo · Esc = clear</p>
      </div>
      <div class="start-side">
        <div class="receipt receipt-taxed">
          <div class="receipt-head">SAMPLE RECEIPT</div>
          <div class="receipt-line"><span>CAT · letter values</span><b>5</b></div>
          <div class="receipt-line"><span>vowel multiplier</span><b>×${VOWEL_MULTIPLIER} = 10</b></div>
          <div class="receipt-line receipt-tax"><span>TAX</span><b>−${VOWEL_TAX}</b></div>
          <div class="receipt-total"><span>TOTAL</span><b>5</b></div>
          <div class="receipt-state"><span class="math-ok">MYTH = 17 · no vowel, no tax</span></div>
        </div>
        ${rackHtml(game)}
      </div>
    </div>
    <button class="btn btn-start" data-action="start">START — ${ROUND_SECONDS} SECONDS</button>
  </section>`;
}

function endScreen(game) {
  const best = bestWord(game);
  const longest = game.banked.reduce((a, b) => (b.word.length > (a?.word.length ?? 0) ? b : a), null);
  // Gross = everything earned before tax (streak bonuses included), so
  // NET = gross − tax paid, exactly as the receipt reads.
  const gross = game.score + game.taxPaid;
  const rows = [...game.banked].reverse().map((entry) => {
    const m = entryMath(entry);
    const math = entry.taxed
      ? `${m.face} ×2 −5${m.streak ? ` +${m.streak}` : ''}`
      : `${m.face} free${m.streak ? ` +${m.streak}` : ''}`;
    return `<li class="${entry.taxed ? 'led-taxed' : 'led-free'}${best && entry.word === best.word && entry.points === best.points ? ' led-best' : ''}">
      <span class="led-word">${entry.word}${best && entry.word === best.word && entry.points === best.points ? ' ★' : ''}</span>
      <span class="led-math">${math}</span>
      <span class="led-points">+${entry.points}</span>
    </li>`;
  }).join('');
  return `<section class="screen screen-end">
    <header class="hero">
      <h1 class="logo logo-big">TIME'S <span>UP</span></h1>
      <p class="tagline">${verdict(game)}</p>
    </header>
    <div class="end-grid">
      <div class="scorecard">
        <div class="score-row score-net"><span>NET SCORE</span><b>${game.score}</b></div>
        <div class="score-row"><span>Gross earned</span><b>${gross}</b></div>
        <div class="score-row score-tax"><span>TAX PAID</span><b>−${game.taxPaid}</b></div>
        <div class="score-row"><span>Words banked</span><b>${game.banked.length}</b></div>
        <div class="score-row"><span>Best word</span><b>${best ? `${best.word} (+${best.points})` : '—'}</b></div>
        <div class="score-row"><span>Longest word</span><b>${longest ? longest.word : '—'}</b></div>
        <div class="score-row"><span>Best streak</span><b>×${game.bestStreak}</b></div>
        ${game.taxPaid > 0 ? `<div class="paid-stamp">TAX PAID ${game.taxPaid}</div>` : '<div class="paid-stamp paid-stamp-free">NO TAX OWED</div>'}
      </div>
      <div class="ledger-wrap end-ledger"><h2>YOUR RECEIPTS</h2>
        ${game.banked.length ? `<ul class="ledger">${rows}</ul>` : '<div class="ledger-empty">No words banked.</div>'}
      </div>
    </div>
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
