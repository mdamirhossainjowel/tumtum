export const LANGUAGES: Record<string, string> = {
  en: "English", bn: "বাংলা", zh: "中文", hi: "हिन्दी", ar: "العربية", es: "Español", fr: "Français",
  pt: "Português", ru: "Русский", ja: "日本語", de: "Deutsch", ko: "한국어",
  ur: "اردو", ta: "தமிழ்", id: "Bahasa Indonesia", ms: "Bahasa Melayu", tr: "Türkçe", vi: "Tiếng Việt", th: "ไทย",
  fa: "فارسی", it: "Italiano", nl: "Nederlands", pl: "Polski", sw: "Kiswahili",
  af: "Afrikaans",
  sq: "shqip",
  am: "አማርኛ",
  hy: "հայերեն",
  as: "অসমীয়া",
  ay: "Aymara",
  az: "azərbaycan",
  bm: "bamanakan",
  eu: "euskara",
  be: "беларуская",
  bho: "भोजपुरी",
  bs: "bosanski",
  bg: "български",
  ca: "català",
  ceb: "Cebuano",
  ny: "Nyanja",
  co: "Corsican",
  hr: "hrvatski",
  cs: "čeština",
  da: "dansk",
  dv: "Divehi",
  doi: "डोगरी",
  et: "eesti",
  ee: "eʋegbe",
  fil: "Filipino",
  fi: "suomi",
  fy: "Frysk",
  gl: "galego",
  ka: "ქართული",
  el: "Ελληνικά",
  gn: "Guarani",
  gu: "ગુજરાતી",
  ht: "Haitian Creole",
  ha: "Hausa",
  haw: "ʻŌlelo Hawaiʻi",
  he: "עברית",
  hmn: "Hmong",
  hu: "magyar",
  is: "íslenska",
  ig: "Igbo",
  ilo: "Iloko",
  ga: "Gaeilge",
  jv: "Jawa",
  kn: "ಕನ್ನಡ",
  kk: "қазақ тілі",
  km: "ខ្មែរ",
  rw: "Ikinyarwanda",
  gom: "कोंकणी",
  kri: "Krio",
  ku: "kurdî (kurmancî)",
  ckb: "کوردیی ناوەندی",
  ky: "кыргызча",
  lo: "ລາວ",
  la: "Latin",
  lv: "latviešu",
  ln: "lingála",
  lt: "lietuvių",
  lg: "Luganda",
  lb: "Lëtzebuergesch",
  mk: "македонски",
  mai: "मैथिली",
  mg: "Malagasy",
  ml: "മലയാളം",
  mt: "Malti",
  mi: "Māori",
  mr: "मराठी",
  mni: "মৈতৈলোন্",
  lus: "Mizo",
  mn: "монгол",
  my: "မြန်မာ",
  ne: "नेपाली",
  no: "norsk",
  or: "ଓଡ଼ିଆ",
  om: "Oromoo",
  ps: "پښتو",
  pa: "ਪੰਜਾਬੀ",
  qu: "Runasimi",
  ro: "română",
  sm: "Samoan",
  sa: "संस्कृत भाषा",
  gd: "Gàidhlig",
  nso: "Sesotho sa Leboa",
  sr: "српски",
  st: "Sesotho",
  sn: "chiShona",
  sd: "سنڌي",
  si: "සිංහල",
  sk: "slovenčina",
  sl: "slovenščina",
  so: "Soomaali",
  su: "Basa Sunda",
  sv: "svenska",
  tg: "тоҷикӣ",
  tt: "татар",
  te: "తెలుగు",
  ti: "ትግርኛ",
  ts: "Tsonga",
  tk: "türkmen dili",
  ak: "Akan",
  uk: "українська",
  ug: "ئۇيغۇرچە",
  uz: "o‘zbek",
  cy: "Cymraeg",
  xh: "IsiXhosa",
  yi: "ייִדיש",
  yo: "Èdè Yorùbá",
  zu: "isiZulu",
};
export const DEFAULT_TOPICS = [
  "General Chat", "Friendship", "Technology", "Travel", "Education", "Language Learning",
  "Business", "Movies & Entertainment", "Gaming", "Culture", "Science", "Daily Life",
];
export const TOPIC_QUESTIONS: Record<string, readonly string[]> = {
  "General Chat": [
    "What is the best thing that happened to you this week?",
    "If you could have dinner with anyone alive, who would it be?",
    "What small thing makes your day better?",
    "What would you do with an extra free day every week?",
    "What is something you are proud of but rarely talk about?",
    "Morning person or night owl? What does your perfect day look like?",
  ],
  "Friendship": [
    "What makes someone a good friend for you?",
    "What is the longest friendship you have, and how did it start?",
    "What is a kind thing a friend did that you still remember?",
    "Do you prefer a few close friends or lots of friends? Why?",
    "How do you usually make new friends?",
    "What is the best way to cheer up a friend?",
  ],
  "Technology": [
    "Which app or tool could you not live without?",
    "What do you think will be normal in 10 years that is rare today?",
    "What was your first phone or computer?",
    "Do you think AI will make your job or studies easier? How?",
    "What gadget do you wish existed?",
    "How do you take a break from screens?",
  ],
  "Travel": [
    "What is the most beautiful place you have ever been to?",
    "If you could move to any country tomorrow, where would you go?",
    "Beach, mountains or old cities? Pick one and tell me why.",
    "What is the best local food you tried while travelling?",
    "What should every visitor to your country see?",
    "What is one item you never travel without?",
  ],
  "Education": [
    "What subject did you enjoy most at school, and why?",
    "Who was the best teacher you ever had?",
    "What is something you taught yourself?",
    "If you could study anything with no exams, what would it be?",
    "What is your best tip for learning something new quickly?",
    "What do you wish schools taught that they do not?",
  ],
  "Language Learning": [
    "Which language would you like to speak fluently, and why?",
    "What is a word or phrase in your language that is hard to explain?",
    "Teach me one phrase in your language. I will try to use it!",
    "What is the funniest mistake you made in another language?",
    "Do you learn better by reading, listening or speaking?",
    "What is a proverb from your culture you like?",
  ],
  "Business": [
    "If you could start any business, what would it be?",
    "What is the best career advice you ever got?",
    "What does a perfect workday look like for you?",
    "Would you rather work for yourself or for a team? Why?",
    "What skill do you think is most underrated at work?",
    "What is a local product from your country the world should know?",
  ],
  "Movies & Entertainment": [
    "What is the last movie or series that you could not stop watching?",
    "Which film would you recommend to a stranger?",
    "Which fictional world would you want to live in?",
    "What song makes you instantly happy?",
    "Books or movies? Tell me your favourite of the two.",
    "Which actor or singer from your country should I know?",
  ],
  "Gaming": [
    "What is the best game you have ever played?",
    "Do you prefer playing alone or with friends?",
    "What was the first game you remember playing?",
    "Which game world would you love to explore in real life?",
    "What is your most memorable gaming moment?",
    "Which childhood game from your country do you miss?",
  ],
  "Culture": [
    "What festival do you look forward to most, and how do you celebrate it?",
    "What is a tradition in your family that is special?",
    "What is a dish from your culture that everyone should try?",
    "What is something people often misunderstand about your country?",
    "What is the traditional clothing where you live, and when do you wear it?",
    "How do people greet each other where you are from?",
  ],
  "Science": [
    "What is the most amazing fact you know about space?",
    "Which scientist, past or present, do you admire most?",
    "If you could ask science one question and get an answer, what would it be?",
    "Do you think there is life on other planets?",
    "What is a science experiment you remember from school?",
    "What invention changed daily life the most?",
  ],
  "Daily Life": [
    "What does a normal day look like for you?",
    "What is your favourite meal of the day, and what do you usually eat?",
    "What do you do to relax after a long day?",
    "What is the weather like where you are right now?",
    "What hobby would you like to start?",
    "Tea or coffee? How do you make it?",
  ],
};
export const REPORT_REASONS = ["harassment", "spam", "threats", "scam", "inappropriate", "underage", "privacy", "other"] as const;
export const POLICY_VERSION = "2026-12-18";
export const MOODS = ["chat", "lonely", "advice", "fun"] as const;
export const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;
export const PLAY_KINDS = ["ttt", "rps", "guess"] as const;
export type PlayKind = (typeof PLAY_KINDS)[number];
/** What one player sees of a shared game. The server holds the real state; nobody can see the other's hidden pick. */
export type PlayState =
  | { kind: "ttt"; board: string[]; mark: "X" | "O"; myTurn: boolean; outcome?: "win" | "lose" | "draw" }
  | { kind: "rps"; picked: boolean; theirPicked: boolean; mine?: string; theirs?: string; outcome?: "win" | "lose" | "draw" }
  | { kind: "guess"; myTurn: boolean; history: { who: "me" | "them"; n: number; hint: "higher" | "lower" | "correct" }[]; secret?: number; outcome?: "win" | "lose" | "draw" };

/** Conversation prompts (not real games): the server picks one at random for both people. */
export const GAMES = {
  truth_lie: ["Each of you writes three statements about yourself: two true, one false. Guess each other's lie!"],
  this_or_that: ["Tea or coffee?", "Mountains or sea?", "Early bird or night owl?", "Cook at home or eat out?", "Cats or dogs?", "Past or future?"],
  story: ["Write a story together, one sentence each. Start: \"The door had never been open before…\"",
    "Write a story together, one sentence each. Start: \"Nobody expected the train to stop here…\"",
    "Write a story together, one sentence each. Start: \"The letter arrived on the wrong day…\""],
} as const;
export interface Evidence { from: "reporter" | "reported"; text: string; at: number }
export const DEFAULT_NAME = "Tum Tum Tedao";
export interface FriendInfo { code: string; name: string; online: boolean; since: number }

export interface Prefs {
  showPlace?: boolean;       // opt in: show "City, Country" to my chat partner (never saved)
  place?: string;            // set by the server only, from the connection; deleted when the chat ends
  vibe?: number;             // index into VIBES, a one-line self description picked from a fixed list
  nickname?: string;         // optional pseudonym; lives only in memory for this search and chat, never saved
  language: string;          // language I read and write
  partnerLanguage: string;   // "" = any
  country: string;           // self-declared, optional ISO code
  partnerCountry: string;    // "" = any
  topics: string[];
  similarOnly: boolean;
  learning: string;          // language exchange: the language I want to practise, "" = off
  mood: string;              // optional: chat | lonely | advice | fun
  timed: boolean;            // optional 5-minute speed chat
  nearby: boolean;           // prefer people close to me; the position is never shown to anyone
  lat?: number;              // coarse position, only sent while searching
  lon?: number;
}
export interface Peer { vibe?: number; place?: string; nickname: string; avatarSeed: string; language: string; learning: string; mood: string }

export type ClientEvent =
  | { type: "find"; prefs: Prefs }     // also used for Skip / Next
  | { type: "leave" }                  // end chat or cancel search
  | { type: "message"; text: string; clientId: string }
  | { type: "typing"; active: boolean }
  | { type: "block" }
  | { type: "icebreaker" }
  | { type: "mission" }                // ask for a new shared mission
  | { type: "reveal_ask" }             // ask to swap self-declared country and interests
  | { type: "reveal_reply"; accept: boolean }
  | { type: "correction"; messageId: string; text: string }
  | { type: "report"; reason: (typeof REPORT_REASONS)[number]; details: string; consent?: boolean; evidence?: Evidence[] }
  | { type: "react"; messageId: string; emoji: string }
  | { type: "game"; kind: keyof typeof GAMES }
  | { type: "play_start"; kind: PlayKind }
  | { type: "play_move"; move: number | string }
  | { type: "play_stop" }
  | { type: "friend_add" }
  | { type: "friends" }
  | { type: "friend_invite"; code: string; prefs?: Prefs }
  | { type: "friend_reply"; code: string; accept: boolean; prefs?: Prefs }
  | { type: "friend_remove"; code: string }
  | { type: "extend" }
  | { type: "ping" };

export type ServerEvent =
  | { type: "ready"; online: number; inRoom: boolean; peer?: Peer }
  | { type: "online"; online: number }
  | { type: "searching" }
  | { type: "matched"; roomId: string; peer: Peer; shared: string[]; endsAt?: number; opener: { topic: string; index: number }; mission?: number }
  | { type: "message"; id: string; text: string; at: number; mine: boolean; clientId?: string }
  | { type: "typing"; active: boolean }
  | { type: "peer_connection"; connected: boolean }
  | { type: "ended"; reason: "you" | "partner" | "disconnected" | "blocked" | "reported" | "moderation" | "timeout" }
  | { type: "report_received" }
  | { type: "reaction"; messageId: string; emoji: string; by: "me" | "them" }
  | { type: "game"; kind: keyof typeof GAMES; index: number }
  | { type: "friends"; list: FriendInfo[] }
  | { type: "friend_pending" }
  | { type: "friend_request"; name: string }
  | { type: "play"; state: PlayState | null }
  | { type: "friend_saved"; name: string }
  | { type: "friend_declined" }
  | { type: "friend_unavailable" }
  | { type: "friend_invited"; code: string; name: string }
  | { type: "time_up"; until: number }
  | { type: "extended" }
  | { type: "safety_note"; note: "money" }
  | { type: "icebreaker"; index: number; topic: string }
  | { type: "mission"; index: number }
  | { type: "reveal_pending" }
  | { type: "reveal_asked" }
  | { type: "reveal_declined" }
  | { type: "revealed"; country: string; topics: string[] }
  | { type: "correction"; messageId: string; text: string }
  | { type: "error"; code: string; message: string; clientId?: string };

export const ICEBREAKERS = [
  "What food from your country should everyone try?",
  "What did you do today that you enjoyed?",
  "Which place would you most like to visit, and why?",
  "What festival matters most where you live?",
  "What song or film have you liked recently?",
  "What is a word in your language that is hard to translate?",
  "What would you learn if you had a free year?",
  "Tea or coffee? How do people make it where you are?",
];

/** Shared two-person missions: both people see the same prompt. Text only, nothing is stored. */
export const MISSIONS = [
  "Find 3 things you both like. First one to finish wins!",
  "Guess each other's country, then tell the truth.",
  "Guess your partner's favourite food in 3 tries.",
  "Each describe your day using only 3 emojis. Can you decode them?",
  "Tell one thing most people don't know about your hometown.",
  "Agree on one movie you would both watch tonight.",
  "Teach each other one word from your language.",
  "Build a story together: each person adds one sentence, 6 sentences in total.",
] as const;

/** TumTum Night: one themed matching window per day. The theme depends on the weekday (0 = Sunday). */
export const NIGHT_THEMES = [
  { name: "Late Night Talks", emoji: "🌙", questions: ["What keeps you awake at night?", "What is a memory you think about when it's quiet?", "What would you tell your younger self?", "What is something you want to do before the year ends?"] },
  { name: "Unpopular Opinion Night", emoji: "🔥", questions: ["What is your most unpopular opinion?", "Which popular thing is overrated, in your view?", "What do you disagree about with most of your friends?", "Which rule would you remove from your school or work?"] },
  { name: "Guess the Movie Night", emoji: "🎬", questions: ["Describe a film in one sentence without naming it. Can they guess?", "Which film have you watched the most times?", "Which movie ending surprised you the most?", "Which actor would you want to play you?"] },
  { name: "Confession Night", emoji: "🤫", questions: ["Tell a harmless confession, like a silly habit.", "What is a small thing you pretend to like?", "What is the funniest thing you did as a kid?", "What is a food you secretly love?"] },
  { name: "Music Night", emoji: "🎧", questions: ["Which song is stuck in your head right now?", "Which song reminds you of home?", "What was the first concert or song you loved?", "Share a song that cheers you up."] },
  { name: "Would You Rather Night", emoji: "🎲", questions: ["Would you rather travel to the past or the future?", "Would you rather be able to fly or be invisible?", "Would you rather never use social media again or never watch a film again?", "Would you rather live by the sea or in the mountains?"] },
  { name: "Dream & Goals Night", emoji: "✨", questions: ["What is one dream you have not told many people?", "Where do you want to be in five years?", "Which skill would you love to learn?", "What would you do with one free month?"] },
] as const;
export const nightTopic = (name: string) => `🔥 ${name}`;
for (const th of NIGHT_THEMES) (TOPIC_QUESTIONS as Record<string, readonly string[]>)[nightTopic(th.name)] = th.questions;

/** Fixed one-line "vibes" people can pick. Preset only, so there is nothing to moderate. */
export const VIBES = ["🦉 Night owl", "☕ Tea or coffee person", "🎧 Music lover", "🎬 Movie fan", "📚 Bookworm", "⚽ Sports fan", "🍜 Foodie", "🎮 Gamer", "✈️ Dreams of travel", "😄 Here for laughs", "🧘 Calm listener", "💡 Curious mind"] as const;

/** One question per day, the same for everyone (chosen by the UTC date, no server needed). */
export const DAILY_TOPIC = "📅 Today's question";
export const DAILY_QUESTIONS = [
  "Which song is stuck in your head today?", "What small thing made you smile this week?", "If you could have dinner with anyone, who?",
  "What is the best advice you ever got?", "Which place would you like to visit this year?", "What is your comfort food?",
  "What did you want to be as a kid?", "Which film can you watch again and again?", "What is a skill you wish you had?",
  "What is your favourite time of the day, and why?", "What is something you are proud of this year?", "Which book or story changed you?",
  "What would your perfect Friday look like?", "What is a habit you want to start?", "Who made you laugh the most?",
  "If you could live anywhere for a year, where?", "What is the nicest thing a stranger did for you?", "Tea, coffee or something else?",
  "What is a tradition from your home that you love?", "What is the most useless talent you have?", "Which season do you like most?",
  "What is a dream you have not told many people?", "What was the best meal you ever had?", "What do you do when you cannot sleep?",
  "Which app could you not live without?", "What is a language you would love to speak?", "What is your favourite memory from school?",
  "What is a small luxury you enjoy?", "If you had a free day, what would you do?", "What would you tell yourself one year ago?",
] as const;
export const dailyIndex = (now = Date.now()) => Math.floor(now / 86400000) % DAILY_QUESTIONS.length;
(TOPIC_QUESTIONS as Record<string, readonly string[]>)[DAILY_TOPIC] = DAILY_QUESTIONS;
