/** Latin is commonly combined with these East Asian scripts, which look nothing like it. */
const latinCompanions =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}]/gu;
/** Belong to no particular alphabet: spaces, digits, punctuation and accents. */
const shared = /[\p{Script=Common}\p{Script=Inherited}]/gu;
const latin = /\p{Script=Latin}/gu;

/**
 * Tells whether a name mixes Latin with letters of, for example, Cyrillic or Greek.
 * Some of those look identical, so "Admin" could be imitated with one foreign letter.
 */
export function mixesAlphabets(name: string): boolean {
  const letters = name.replace(shared, '').replace(latinCompanions, '');
  const foreign = letters.replace(latin, '');
  return foreign.length > 0 && foreign.length < letters.length;
}
