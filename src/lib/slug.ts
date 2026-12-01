/**
 * Bangla → Latin letters, roughly as people type Bangla in Latin ("বিড়ালের জ্বর" →
 * "biraler jwor"), so a Bangla title still gives a readable URL. Phonetic, not a
 * scholarly transliteration: it only has to be stable and recognisable.
 */
const VOWELS: Record<string, string> = {
  অ: "o",
  আ: "a",
  ই: "i",
  ঈ: "i",
  উ: "u",
  ঊ: "u",
  ঋ: "ri",
  এ: "e",
  ঐ: "oi",
  ও: "o",
  ঔ: "ou",
};

/** Vowel signs after a consonant (they replace its inherent "o"). */
const SIGNS: Record<string, string> = {
  "া": "a",
  "ি": "i",
  "ী": "i",
  "ু": "u",
  "ূ": "u",
  "ৃ": "ri",
  "ে": "e",
  "ৈ": "oi",
  "ো": "o",
  "ৌ": "ou",
};

const CONSONANTS: Record<string, string> = {
  ক: "k",
  খ: "kh",
  গ: "g",
  ঘ: "gh",
  ঙ: "ng",
  চ: "ch",
  ছ: "chh",
  জ: "j",
  ঝ: "jh",
  ঞ: "n",
  ট: "t",
  ঠ: "th",
  ড: "d",
  ঢ: "dh",
  ণ: "n",
  ত: "t",
  থ: "th",
  দ: "d",
  ধ: "dh",
  ন: "n",
  প: "p",
  ফ: "f",
  ব: "b",
  ভ: "bh",
  ম: "m",
  য: "j",
  র: "r",
  ল: "l",
  শ: "sh",
  ষ: "sh",
  স: "s",
  হ: "h",
  ড়: "r",
  ঢ়: "rh",
  য়: "y",
};

/** ড, ঢ, য + nukta: how ড়, ঢ় and য় arrive after Unicode normalisation. */
const NUKTA: Record<string, string> = { ড: "r", ঢ: "rh", য: "y" };

/** The second letter of a conjunct that is spoken differently: য-ফলা and ব-ফলা (but ম্ব is "mb"). */
const phala = (first: string, second: string | undefined): string | null =>
  second === "য" ? "y" : second === "ব" ? (first === "ম" ? "b" : "w") : null;

const OTHER: Record<string, string> = { "ং": "ng", "ঃ": "", "ঁ": "", ৎ: "t", "।": " " };

const HASANTA = "্";
const NUKTA_SIGN = "়";

export function transliterateBangla(text: string): string {
  const chars = Array.from(text.normalize("NFC"));
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i] ?? "";
    const consonant = CONSONANTS[c];
    if (consonant !== undefined) {
      let sound = consonant;
      let next = chars[i + 1];
      if (next === NUKTA_SIGN) {
        sound = NUKTA[c] ?? sound;
        i++;
        next = chars[i + 1];
      }
      out += sound;
      if (next === HASANTA) {
        // A conjunct: the next consonant follows with no vowel between.
        const extra = phala(c, chars[i + 2]);
        if (extra === null) {
          i++;
          continue;
        }
        out += extra;
        i += 2;
        next = chars[i + 1];
      }
      const sign = next === undefined ? undefined : SIGNS[next];
      if (sign !== undefined) {
        out += sign;
        i++;
      } else if (sound !== "y" && next !== undefined && (next in CONSONANTS || next === "ং")) {
        // The inherent vowel between two consonants (dropped at the end of a word; য় is a glide).
        out += "o";
      }
      continue;
    }
    const mapped = VOWELS[c] ?? SIGNS[c] ?? OTHER[c];
    if (mapped !== undefined) out += mapped;
    else if (c >= "০" && c <= "৯") out += String(c.charCodeAt(0) - 0x09e6);
    else if (!/[ঀ-৿]/.test(c)) out += c; // other Bangla marks are dropped
  }
  return out;
}

/**
 * "Dr. Nusrat Jahan" → "dr-nusrat-jahan", "বিড়ালের জ্বর" → "biraler-jwor".
 * Bangla is written in Latin letters first; text with no letters left falls back to `fallback`.
 */
export function slugify(text: string, fallback = "vet"): string {
  const slug = transliterateBangla(text)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/, "");
  return slug || fallback;
}

/** A short random suffix for unique slugs ("x7k2"). */
export function shortId(length = 4): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}
