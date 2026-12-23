/** True for Hindi in its own script, which is also how spoken Hindi arrives. */
export const isDevanagari = (text: string) => /[\u0900-\u097F]/.test(text);
