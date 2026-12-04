// Screenshot staging (v2): ?shot=cover|play|end|rules puts the game into a
// real, played state for the entry's screenshots. Every state is reached by
// playing actual moves through the rules, never by faking the display: the
// stager searches the dictionary for a word the rack can spell and banks it,
// exactly as a player would. The cover is a mid-action moment (a taxed word
// fully built, receipt showing, not yet banked), the play shot is a deeper
// round under time pressure, and the rules shot is the start screen.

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

// Bank a word of the wanted kind; if the rack cannot spell one (a spent
// vowel blocks taxed words), refill and retry, then fall back to either kind
// so the staged round stays deep.
function bank(game, wantTaxed) {
  let word = playWord(game, wantTaxed);
  if (!word && wantTaxed) {
    refillVowel(game);
    word = playWord(game, true);
  }
  if (!word) word = playWord(game, !wantTaxed);
  return word;
}

// Leave a complete, valid word typed in the tray (not banked) so the receipt
// shows its full score math — the moment just before the player hits BANK.
function typeWord(game, wantTaxed, minLength = 5) {
  for (const word of BY_LENGTH) {
    if (word.length < minLength) continue;
    if (hasVowel(word) !== wantTaxed) continue;
    if (!spellable(game, word)) continue;
    clearCurrent(game);
    for (const ch of word) typeLetter(game, ch);
    if (currentWord(game).toLowerCase() === word) return word.toUpperCase();
  }
  clearCurrent(game);
  return null;
}

function typeAny(game) {
  return typeWord(game, true, 5) ?? typeWord(game, true, 3) ?? typeWord(game, false, 3);
}

export function stageShot(game, shot) {
  game.staged = true;
  if (shot === 'rules') {
    game.phase = 'start';
    return;
  }
  startRound(game);
  if (shot === 'cover') {
    // A round in full swing: three words banked, vowel refilled, and a long
    // taxed word built and waiting on the BANK button.
    bank(game, true);
    bank(game, false);
    bank(game, true);
    refillVowel(game);
    typeAny(game);
    game.secondsLeft = 64;
    return;
  }
  if (shot === 'play') {
    // Deep round: seven words banked back to back (streak alive), clock low,
    // one more taxed word built and ready to bank.
    bank(game, true);
    bank(game, false);
    bank(game, true);
    bank(game, false);
    bank(game, true);
    bank(game, false);
    bank(game, true);
    refillVowel(game);
    typeAny(game);
    game.secondsLeft = 23;
    return;
  }
  if (shot === 'end') {
    bank(game, true);
    bank(game, false);
    bank(game, true);
    bank(game, false);
    bank(game, true);
    bank(game, false);
    bank(game, true);
    bank(game, false);
    game.secondsLeft = 0.01;
    tick(game, 1);
  }
}
