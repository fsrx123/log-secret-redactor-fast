# Fastest Log Secret Redactor: Mask PII & Keys

Entry for the make.fun bounty by @fusu888. `main.ts` (Node 22, standard
library only) reads the only file in `/input/<id>.in`, sanitizes it, and
writes `/output/<id>.out`, applying the brief's three replacements in
the exact order: API keys to `[KEY]`, then email addresses to
`[EMAIL]`, then 16-digit card sequences to `[CARD]`. Every other byte
is left exactly as it was.

[![make.fun bounty](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![rank](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/fsrx123/log-secret-redactor-fast/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![reward](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/fsrx123/log-secret-redactor-fast/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)

## Usage

Run as `node main.ts` with the log placed at `/input/<id>.in`; the
sanitized log appears at `/output/<id>.out`. Standard input and output
are not used.

## Approach

Profiling the three regex passes on the 1.8 MB practice log showed the
email pass dominating everything else (about 70 ms of about 75 ms
total): its leading character class makes the regex engine try, and
backtrack, at nearly every word character in the log. The key and card
passes cost only a few milliseconds each because the engine can search
for their literal/digit starts.

So the entry keeps the key and card passes as regexes (non-capturing
group; `\d\d\d\d` unrolled, which measured faster than `\d{4}` and
matches exactly the same text) and replaces the email regex with a
small hand scanner anchored on `@`, which `indexOf` finds directly:

- For each `@`, the match the regex would take starts at the beginning
  of the maximal run of local-part characters (`[A-Za-z0-9._%+-]`)
  immediately before it, bounded below by the end of the previous
  match, where the regex search resumes.
- The greedy domain part with backtracking ends at the end of the
  letter run after the rightmost dot in the maximal
  domain-character (`[A-Za-z0-9.-]`) run that has at least one domain
  character before it and at least two letters after it.
- If no such dot exists, that `@` produces no match and the search
  moves past it; a later `@` can still match starting inside this
  one's domain text, which the next `indexOf` plus the backward
  local-part scan finds naturally.

Character classes are 256-entry lookup tables, and output is built
from slices joined once.

The file is read and written as latin1, so each byte is one character.
Every character any pattern can match is ASCII, and every non-ASCII
byte is a non-word character for `\b` exactly as the decoded
non-ASCII character would be, so the matches are identical to working
on the decoded UTF-8 text. All other bytes — CR LF endings, a missing
final newline, multi-byte characters anywhere — pass through
unchanged, with no decode/encode round trip.

## Correctness notes

- Order is preserved exactly, so interactions behave as specified: a
  key inside an email is masked first and the remainder is no longer
  an email; a card glued to the end of an email becomes a card once
  the email is `[EMAIL]` (the `]` creates the word boundary).
- Keys may start inside a word, are case-sensitive in the prefix, and
  take 12 or more key characters, greedily.
- Emails keep the regex's greedy/backtracking reading: a digit after
  the final letter run stays outside the match, a second `@` can
  start a new match inside the first one's domain text, and
  `a@.com`-style text with no domain character before the final dot
  is not an email.
- Cards are any 16 digits in four groups of four with empty, `-`, or
  single-space gaps, bounded by JavaScript word boundaries on both
  sides; five groups mask only the first four, and a card can start
  at the second group of a longer spaced sequence.
- Verified byte-for-byte against all four public examples (brief,
  edges, blank lines, and the 1.8 MB practice log), against the naive
  three-`replace` reference on hand-written edge cases covering the
  interactions above, and by fuzzing: 200,000 random strings for the
  email scanner against the email regex, and 100,000 random strings
  (including non-ASCII and emoji) for the full latin1 pipeline
  against the UTF-8 reference — no mismatches.

## Benchmark

In-process timing on the 1,821,294-byte practice log (best / mean of
50 runs, same machine; excludes Node startup and file I/O, which are
identical for both):

| version | best | mean |
| --- | ---: | ---: |
| naive three regex `replace` passes on UTF-8 text | 75.7 ms | 81.6 ms |
| naive three regex `replace` passes on latin1 text | 71.2 ms | 73.5 ms |
| this entry (latin1, `@`-anchored email scanner) | 7.9 ms | 8.8 ms |

That is roughly a 9x reduction in the sanitizing work versus the
reference formulation, with byte-identical output. End-to-end runs on
the practice log and on a doubled (3.6 MB) synthetic log also
produced byte-identical output to the naive version.
