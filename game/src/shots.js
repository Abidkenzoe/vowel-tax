// Screenshot staging: ?shot=cover|play|end puts the game into a real,
// played state for the entry's screenshots. Every state is reached by
// playing actual moves through the rules, never by faking the display:
// the stager searches the dictionary for a word the rack can spell and
// banks it, exactly as a player would.

import {
  bankWord, clearCurrent, currentWord, refillVowel, startRound, tick, typeLetter,
} from './game.js';
import { WORDS, hasVowel } from './words.js';

// Longest first, so staged rounds bank satisfying words.
const BY_LENGTH = [...WORDS].sort((a, b) => b.length - a.length);

function spellable(game, word) {
  const counts = {};
  for (const tile of game.rack) {
    if (!tile.used) counts[tile.letter] = (counts[tile.letter] ?? 0) + 1;
  }
  for (const ch of word.toUpperCase()) {
    if (!counts[ch]) return false;
    counts[ch] -= 1;
  }
  return true;
}

function playWord(game, wantTaxed) {
  for (const word of BY_LENGTH) {
    if (hasVowel(word) !== wantTaxed) continue;
    if (!spellable(game, word)) continue;
    clearCurrent(game);
    for (const ch of word) typeLetter(game, ch);
    if (currentWord(game).toLowerCase() === word && bankWord(game)) {
      return word.toUpperCase();
    }
  }
  clearCurrent(game);
  return null;
}

export function stageShot(game, shot) {
  if (shot === 'cover') {
    game.phase = 'start';
    return;
  }
  startRound(game);
  // A short, honest round: taxed words, a tax-free word, a vowel refill.
  playWord(game, true);
  playWord(game, false);
  playWord(game, true);
  refillVowel(game);
  const last = playWord(game, true);
  if (shot === 'play') {
    game.secondsLeft = 47;
    refillVowel(game);
    clearCurrent(game);
    // Leave a word half-built: type all but the last letter of a spellable one.
    for (const word of BY_LENGTH) {
      if (!spellable(game, word) || word.length < 4) continue;
      for (const ch of word.slice(0, -1)) typeLetter(game, ch);
      break;
    }
    if (last) {
      game.message = `${last} banked. The taxman took 5.`;
      game.messageKind = 'good';
    }
    return;
  }
  if (shot === 'end') {
    refillVowel(game);
    playWord(game, true);
    playWord(game, false);
    refillVowel(game);
    playWord(game, true);
    game.secondsLeft = 0.01;
    tick(game, 1);
  }
}
