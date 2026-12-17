import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

// The three replacements, in the brief's exact order:
//   1. /(sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g            -> [KEY]
//   2. /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g -> [EMAIL]
//   3. /\b(?:\d{4}[- ]?){3}\d{4}\b/g                -> [CARD]
// Passes 1 and 3 are those regexes (non-capturing / unrolled \d\d\d\d,
// which match exactly the same text). Pass 2 is a hand scanner that
// reproduces the email regex's leftmost-match semantics exactly; see
// emailPass below. The regex form is by far the slowest pass because
// its leading character class makes the engine try (and backtrack) at
// nearly every word character in the log, while every real match must
// contain an '@' that indexOf finds directly.
//
// The file is read and written as latin1, so each byte is one char.
// Every character any pattern can match is ASCII, and every non-ASCII
// byte (>= 0x80) is a non-word character for \b exactly as the decoded
// non-ASCII character would be, so matches are identical to working on
// the decoded UTF-8 text, while all other bytes pass through unchanged
// (no decode/encode round trip, no split multi-byte characters).

const LOCAL = new Uint8Array(256); // [A-Za-z0-9._%+-]
const DOMAIN = new Uint8Array(256); // [A-Za-z0-9.-]
const LETTER = new Uint8Array(256); // [A-Za-z]
for (let c = 48; c <= 57; c++) { LOCAL[c] = 1; DOMAIN[c] = 1; }
for (let c = 65; c <= 90; c++) { LOCAL[c] = 1; DOMAIN[c] = 1; LETTER[c] = 1; }
for (let c = 97; c <= 122; c++) { LOCAL[c] = 1; DOMAIN[c] = 1; LETTER[c] = 1; }
LOCAL[46] = 1; LOCAL[95] = 1; LOCAL[37] = 1; LOCAL[43] = 1; LOCAL[45] = 1;
DOMAIN[46] = 1; DOMAIN[45] = 1;

// Equivalent to s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL]').
// For a given '@', the regex's leftmost match using it starts at the
// beginning of the maximal run of local-part characters right before
// the '@' (bounded below by the end of the previous match, where the
// regex search resumes). Its domain part is greedy with backtracking,
// so it ends at the end of the letter run after the rightmost dot in
// the maximal domain-character run that has at least one domain
// character before it and at least two letters after it. If no such
// dot exists, that '@' yields no match and the search moves past it;
// a later '@' can still match starting inside this one's domain text,
// which the next indexOf plus backward local scan finds naturally.
function emailPass(s) {
  const n = s.length;
  let pieces = null;
  let last = 0; // copy-from offset / end of previous match
  let search = 0;
  let at;
  while ((at = s.indexOf('@', search)) !== -1) {
    let start = at;
    while (start > last && LOCAL[s.charCodeAt(start - 1)]) start--;
    if (start === at) { search = at + 1; continue; }
    let i = at + 1;
    let dot = -1;
    while (i < n) {
      const c = s.charCodeAt(i);
      if (!DOMAIN[c]) break;
      if (c === 46 && i > at + 1 && i + 2 < n &&
          LETTER[s.charCodeAt(i + 1)] && LETTER[s.charCodeAt(i + 2)]) {
        dot = i;
      }
      i++;
    }
    if (dot === -1) { search = at + 1; continue; }
    let end = dot + 1;
    while (end < n && LETTER[s.charCodeAt(end)]) end++;
    if (pieces === null) pieces = [];
    pieces.push(s.slice(last, start), '[EMAIL]');
    last = end;
    search = end;
  }
  if (pieces === null) return s;
  pieces.push(s.slice(last));
  return pieces.join('');
}

const name = readdirSync('/input')[0];
let text = readFileSync('/input/' + name, 'latin1');
text = text.replace(/(?:sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g, '[KEY]');
text = emailPass(text);
text = text.replace(/\b\d\d\d\d[- ]?\d\d\d\d[- ]?\d\d\d\d[- ]?\d\d\d\d\b/g, '[CARD]');
const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
writeFileSync('/output/' + outName, text, 'latin1');
