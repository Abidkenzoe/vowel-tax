// Vowel Tax rules and state. One vowel on the rack, and every word that
// spends it pays tax: a vowel word scores double its letter value minus 5.
// A word with no vowel at all scores face value and pays nothing. Y is a
// consonant here, so FLY, CRY and MYTH are tax-free.

import { CONSONANT_POOL, VOWEL_POOL, VOWELS, hasVowel, isWord, wordValue } from './words.js';
import { makeRng, pickFrom } from './rng.js';

export const ROUND_SECONDS = 90;
export const VOWEL_TAX = 5;
export const VOWEL_MULTIPLIER = 2;
export const STREAK_STEP = 2;
export const MIN_WORD = 3;
export const RACK_CONSONANTS = 8;

export function newGame(seed) {
  const rng = makeRng(seed);
  const game = {
    rng,
    phase: 'start', // start | play | end
    rack: [], // tiles: { letter, vowel, used }
    current: [], // rack indexes picked for the word being built
    banked: [], // { word, points, taxed }
    score: 0,
    taxPaid: 0,
    streak: 0,
    bestStreak: 0,
    secondsLeft: ROUND_SECONDS,
    message: '',
    messageKind: 'info',
    lastGain: null, // { word, points, taxed } for the floating score
    refillFlash: 0,
  };
  dealRack(game);
  return game;
}

function dealConsonant(game) {
  return { letter: pickFrom(game.rng, CONSONANT_POOL), vowel: false, used: false };
}

function dealVowel(game) {
  return { letter: pickFrom(game.rng, VOWEL_POOL), vowel: true, used: false };
}

export function dealRack(game) {
  game.rack = [];
  for (let i = 0; i < RACK_CONSONANTS; i++) game.rack.push(dealConsonant(game));
  game.rack.push(dealVowel(game));
  game.current = [];
}

export function vowelTile(game) {
  return game.rack.find((t) => t.vowel) ?? null;
}

export function currentWord(game) {
  return game.current.map((i) => game.rack[i].letter).join('');
}

export function toggleTile(game, index) {
  if (game.phase !== 'play') return;
  const tile = game.rack[index];
  if (!tile || tile.used) return;
  const at = game.current.indexOf(index);
  if (at >= 0) game.current.splice(at, 1);
  else game.current.push(index);
  game.message = '';
}

export function typeLetter(game, letter) {
  if (game.phase !== 'play') return;
  const want = letter.toUpperCase();
  for (let i = 0; i < game.rack.length; i++) {
    const tile = game.rack[i];
    if (!tile.used && tile.letter === want && !game.current.includes(i)) {
      game.current.push(i);
      game.message = '';
      return;
    }
  }
}

export function backspace(game) {
  game.current.pop();
}

export function clearCurrent(game) {
  game.current = [];
}

// The score math for the word being built, shown live while the player types.
export function previewScore(game) {
  const word = currentWord(game);
  if (word.length === 0) return null;
  const face = wordValue(word);
  const taxed = hasVowel(word);
  const base = taxed ? Math.max(0, face * VOWEL_MULTIPLIER - VOWEL_TAX) : face;
  const streakBonus = game.streak * STREAK_STEP;
  return {
    word,
    face,
    taxed,
    base,
    streakBonus,
    total: base + streakBonus,
    valid: word.length >= MIN_WORD && isWord(word),
    tooShort: word.length < MIN_WORD,
  };
}

export function bankWord(game) {
  if (game.phase !== 'play') return false;
  const preview = previewScore(game);
  if (!preview || preview.tooShort) {
    setMessage(game, `Words need at least ${MIN_WORD} letters.`, 'bad');
    return false;
  }
  if (!preview.valid) {
    game.streak = 0;
    setMessage(game, `${preview.word} is not in the word list. Streak lost.`, 'bad');
    return false;
  }
  const points = preview.total;
  game.score += points;
  if (preview.taxed) game.taxPaid += VOWEL_TAX;
  game.banked.push({ word: preview.word, points, taxed: preview.taxed });
  game.lastGain = { word: preview.word, points, taxed: preview.taxed };
  game.streak += 1;
  game.bestStreak = Math.max(game.bestStreak, game.streak);
  for (const i of game.current) game.rack[i].used = true;
  game.current = [];
  refillConsonants(game);
  setMessage(
    game,
    preview.taxed
      ? `${preview.word} banked for ${points}. The taxman took ${VOWEL_TAX}.`
      : `${preview.word} banked for ${points}. No vowel, no tax.`,
    'good',
  );
  return true;
}

function refillConsonants(game) {
  for (let i = 0; i < game.rack.length; i++) {
    const tile = game.rack[i];
    if (tile.used && !tile.vowel) game.rack[i] = dealConsonant(game);
  }
}

// The vowel is gone once spent. Refilling it costs two consonant tiles:
// they are discarded and replaced, and a fresh vowel joins the rack.
export function refillVowel(game) {
  if (game.phase !== 'play') return false;
  const vowel = vowelTile(game);
  if (vowel && !vowel.used) {
    setMessage(game, 'Your vowel is still on the rack. Spend it first.', 'bad');
    return false;
  }
  const consonantIndexes = game.rack
    .map((t, i) => (t.vowel ? -1 : i))
    .filter((i) => i >= 0 && !game.current.includes(i));
  if (consonantIndexes.length < 2) return false;
  const drop = new Set();
  while (drop.size < 2) {
    drop.add(consonantIndexes[Math.floor(game.rng() * consonantIndexes.length)]);
  }
  for (const i of drop) game.rack[i] = dealConsonant(game);
  const vowelIndex = game.rack.findIndex((t) => t.vowel);
  if (vowelIndex >= 0) game.rack[vowelIndex] = dealVowel(game);
  else game.rack.push(dealVowel(game));
  game.refillFlash += 1;
  setMessage(game, 'New vowel dealt. Two consonants were the fee.', 'info');
  return true;
}

export function tick(game, dtSeconds) {
  if (game.phase !== 'play') return;
  game.secondsLeft = Math.max(0, game.secondsLeft - dtSeconds);
  if (game.secondsLeft <= 0) game.phase = 'end';
}

export function startRound(game) {
  game.phase = 'play';
  game.secondsLeft = ROUND_SECONDS;
}

export function bestWord(game) {
  let best = null;
  for (const entry of game.banked) {
    if (!best || entry.points > best.points) best = entry;
  }
  return best;
}

export function verdict(game) {
  if (game.banked.length === 0) return 'The taxman never even met you.';
  if (game.taxPaid === 0) return 'Not one vowel spent. The taxman starves.';
  if (game.taxPaid <= 15) return 'A careful spender. The taxman grumbles.';
  if (game.taxPaid <= 35) return 'You paid your share and then some.';
  return 'The taxman sends his thanks. And a receipt.';
}

function setMessage(game, text, kind) {
  game.message = text;
  game.messageKind = kind;
}

export { VOWELS };
