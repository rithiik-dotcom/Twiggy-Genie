export type Language = "english" | "hinglish" | "hindi";

/** True for Hindi in its own script, which is also how spoken Hindi arrives. */
export const isDevanagari = (text: string) => /[\u0900-\u097F]/.test(text);

/** What the chat's buttons send. The user pressed them, but did not write them. */
export const YES_BUTTON = "Yes, place the order";
export const YES_SCHEDULE_BUTTON = "Yes, start this schedule";
export const NO_BUTTON = "No, do not order it yet";

const wordSet = (words: string) => new Set(words.split(/\s+/));

/** Common Hindi words in Latin letters. None of them is also an English word. */
const HINDI = wordSet(`
  aaj abhi accha acha achha achhi aap aapka aapke aapki andar aur batao batana bhai bhej bhejo
  bhi bhook bhookh bina chahiye chahie chaiye chalega chalo dedo dena dijiye dikhao dikha dono
  ek gaya gayi haan haanji hai hain hata hatao hatado hoga hum isko iska jaldi kaha kahan kam
  kar kardo karo karna karke kaun kaunsa kaunsi khana khane khaana khilao khilado kitna kitne
  kitni ko koi krdo kro kuch kuchh kya kyun lagao lagega lena liye logon magar mai maine mangao
  mangwa mangwao mangwana mat matlab meetha meethi mein mera mere meri mujhe mujhko nahi nahin
  nai nhi paanch rakho rehne rukho ruko sab sabse sasta saste se sirf teekha tikha teekhi teen
  thik theek thoda thodi tumhara waala wahi wala wale wali yaar yeh zyada`);

/** Small English words that a Hinglish sentence rarely needs. */
const ENGLISH = wordSet(`
  a am an and any are can for from get give have i in is it less like me more my need not of on
  or show some something that the then this to under want was what when where which will with
  without would you`);

/** Words that say nothing about the language, because every Indian uses them. */
const NEUTRAL = wordSet(`
  ok okay hmm aloo bhaji bhature bhel biryani butter chaat chicken chikki chilli chole curry
  dabeli dal dosa egg fish gulab idli jamun jeera kadai kathi khichdi makhani manchurian masala
  medu mutton mysore paneer pani paratha pav poori prawn puri rasmalai rogan josh roll sambar
  schezwan thali tikka upma vada veg`);

/** Null when the text alone does not tell, such as "2" or "paneer tikka". */
export function detectLanguage(text: string): Language | null {
  if (isDevanagari(text)) return "hindi";
  if ([YES_BUTTON, YES_SCHEDULE_BUTTON, NO_BUTTON].includes(text.trim())) return null;
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const hindi = words.filter((word) => HINDI.has(word)).length;
  const english = words.filter((word) => ENGLISH.has(word)).length;
  // "Order one meetha dish for me" is English with a Hindi word in it.
  if (hindi > 0) return hindi >= english ? "hinglish" : "english";
  return words.every((word) => NEUTRAL.has(word)) ? null : "english";
}

/** The language to answer in: that of the latest message that shows one. */
export function replyLanguage(userMessages: string[]): Language {
  for (const text of userMessages.toReversed()) {
    const language = detectLanguage(text);
    if (language) return language;
  }
  return "english";
}
