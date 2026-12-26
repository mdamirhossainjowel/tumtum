// Rule-based checks. A starter list, not complete moderation: add terms in the admin dashboard.
const SEVERE = [
  "fuck", "fucking", "motherfucker", "bitch", "slut", "whore", "cunt", "nigger", "faggot", "rape you", "send nudes",
  "madarchod", "madarchot", "bainchod", "banchod", "behenchod", "bhenchod", "chutiya", "khanki", "khankir", "chudbo", "chodbo",
  "মাদারচোদ", "বাইনচোদ", "বানচোদ", "খানকি", "খানকির", "চোদা", "চুদি", "চুদবো", "মাগি", "মাগী",
  "मादरचोद", "बहनचोद", "चूतिया",
];
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// whole words only, so ordinary words that contain a term are not blocked
const severe = new RegExp(`(?<![\\p{L}\\p{M}])(${SEVERE.map(escape).join("|")})(?![\\p{L}\\p{M}])`, "u");
export const isSevere = (text: string) => severe.test(text.toLowerCase().replace(/(\p{L})\1{2,}/gu, "$1"));

const MONEY = /\b(b-?kash|nagad|recharge|gift ?cards?|western union|usdt|bitcoin|send (me )?(some )?money|(taka|tk) (pathao|dao|den|din))\b|বিকাশ (কর|নাম্বার|নম্বর)|টাকা (পাঠা|দাও|দিন|দে)|রিচার্জ (দাও|দিন|কর)|转账|打钱|发红包|पैसे (भेज|दो)|envía(me)? dinero|envoie(-moi)? de l'argent|أرسل (لي )?(المال|مال|فلوس)/iu;
export const asksForMoney = (text: string) => MONEY.test(text);

const MINOR = /\b(i am|i'm|im|my age is) (1[0-7])(?![\d:.])(?!\s*(minutes?|mins?|hours?|days?|km|miles|%|th\b|st\b|rd\b))|\b(amar (boyos|boyosh|age)) 1[0-7](?!\d)|আমার বয়স 1[0-7](?!\d)|我(今年)?1[0-7]岁/iu;
export const suggestsMinor = (text: string) =>
  MINOR.test(text.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))));

/** Matching regex for masking: tolerates stretched letters ("fuuuck") and, for longer Latin words, separators ("f.u.c.k"). */
let masker: RegExp | undefined;
export function severeTerms(): RegExp {
  if (!masker) {
    const word = (t: string) => {
      const chars = [...t];
      const latin = /^[a-z ]+$/.test(t) && t.length >= 4;
      return chars.map((c) => (c === " " ? "\\s+" : `${escape(c)}+`)).join(latin ? "[\\s._*\\-]*" : "");
    };
    masker = new RegExp(`(?<![\\p{L}\\p{M}])(${SEVERE.map(word).join("|")})(?![\\p{L}\\p{M}])`, "giu");
  }
  masker.lastIndex = 0;
  return masker;
}
