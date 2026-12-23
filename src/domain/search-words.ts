export const words = (text: string) => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];

/** Every query word must start a word in the text. Numbers must match fully. */
export function matchesWords(query: string, ...texts: string[]) {
  const available = texts.flatMap(words);
  return words(query).every((word) => {
    if (/^\d+$/.test(word)) return available.includes(word);
    const singular = word.length > 3 ? word.replace(/s$/, "") : word;
    return available.some((candidate) => candidate.startsWith(singular));
  });
}
