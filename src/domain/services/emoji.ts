/**
 * emoji — GitHub `:shortcode:` → unicode replacement (pure domain helper).
 *
 * GitHub renders text shortcodes like `:trophy:` as the corresponding emoji.
 * `replaceEmojiShortcodes` walks a string and replaces every known shortcode
 * token with its unicode glyph, leaving unknown tokens untouched.
 *
 * IMPORTANT: this is a PURE text transform over an ALREADY-EXTRACTED text run.
 * It does NOT understand markdown structure, so it must only be applied to
 * rendered text — NOT to code fences / inline code / URLs. The caller is
 * responsible for not feeding it code-span or URL text (the markdown-it text
 * rule below only fires on `text` tokens, which never include code or link
 * destinations).
 *
 * No React / RN imports. Unit-tested in `emoji.test.ts`.
 */

/**
 * Shortcode → unicode map. Covers the common GitHub set used by the bundled
 * docs (notably `:trophy:` in examples/README.md) plus the wider set the task
 * lists: rocket, sparkles, tada, warning, white_check_mark, bug, books, etc.
 */
export const EMOJI_SHORTCODES: Readonly<Record<string, string>> = {
  trophy: "🏆",
  rocket: "🚀",
  sparkles: "✨",
  tada: "🎉",
  warning: "⚠️",
  white_check_mark: "✅",
  heavy_check_mark: "✔️",
  x: "❌",
  bug: "🐛",
  books: "📚",
  book: "📖",
  memo: "📝",
  pencil: "✏️",
  bulb: "💡",
  zap: "⚡",
  fire: "🔥",
  star: "⭐",
  star2: "🌟",
  heart: "❤️",
  thumbsup: "👍",
  "+1": "👍",
  thumbsdown: "👎",
  "-1": "👎",
  wrench: "🔧",
  hammer: "🔨",
  gear: "⚙️",
  package: "📦",
  lock: "🔒",
  key: "🔑",
  mag: "🔍",
  link: "🔗",
  pushpin: "📌",
  clipboard: "📋",
  calendar: "📅",
  chart_with_upwards_trend: "📈",
  bar_chart: "📊",
  globe_with_meridians: "🌐",
  computer: "💻",
  iphone: "📱",
  email: "📧",
  envelope: "✉️",
  speech_balloon: "💬",
  bell: "🔔",
  hourglass: "⌛",
  clock: "🕐",
  checkered_flag: "🏁",
  construction: "🚧",
  recycle: "♻️",
  boom: "💥",
  dizzy: "💫",
  100: "💯",
  ok_hand: "👌",
  wave: "👋",
  raised_hands: "🙌",
  clap: "👏",
  pray: "🙏",
  muscle: "💪",
  eyes: "👀",
  point_right: "👉",
  point_left: "👈",
  point_up: "☝️",
  point_down: "👇",
  arrow_right: "➡️",
  arrow_left: "⬅️",
  arrow_up: "⬆️",
  arrow_down: "⬇️",
  question: "❓",
  exclamation: "❗",
  bangbang: "‼️",
  information_source: "ℹ️",
  no_entry: "⛔",
  no_entry_sign: "🚫",
  smile: "😄",
  smiley: "😃",
  grin: "😁",
  joy: "😂",
  laughing: "😆",
  wink: "😉",
  blush: "😊",
  heart_eyes: "😍",
  thinking: "🤔",
  sunglasses: "😎",
  cry: "😢",
  sob: "😭",
  rage: "😡",
  tada2: "🎊",
  gift: "🎁",
  balloon: "🎈",
  crown: "👑",
  gem: "💎",
  moneybag: "💰",
  art: "🎨",
  microscope: "🔬",
  telescope: "🔭",
  test_tube: "🧪",
  dna: "🧬",
  robot: "🤖",
  alien: "👽",
  ghost: "👻",
  skull: "💀",
  snowflake: "❄️",
  sunny: "☀️",
  cloud: "☁️",
  umbrella: "☔",
  coffee: "☕",
  beer: "🍺",
  pizza: "🍕",
  apple: "🍎",
  seedling: "🌱",
  herb: "🌿",
  evergreen_tree: "🌲",
  earth_africa: "🌍",
  earth_americas: "🌎",
  earth_asia: "🌏",
  rainbow: "🌈",
  ocean: "🌊",
  dash: "💨",
  sweat_drops: "💦",
  tools: "🛠️",
  shield: "🛡️",
  label: "🏷️",
  bookmark: "🔖",
  scroll: "📜",
  page_facing_up: "📄",
  open_file_folder: "📂",
  file_folder: "📁",
  card_index: "📇",
  dart: "🎯",
  trophy_gold: "🏆",
};

// Match `:name:` where name is the GitHub shortcode charset. Lookbehind/ahead
// are avoided for engine portability; we instead require boundaries on the
// colons themselves via a capture group.
const SHORTCODE_RE = /:([a-z0-9_+-]+):/gi;

/**
 * Replace every KNOWN `:shortcode:` in `text` with its unicode glyph. Unknown
 * shortcodes are left verbatim. Case-insensitive on the shortcode name.
 */
export function replaceEmojiShortcodes(text: string): string {
  if (typeof text !== "string" || text.indexOf(":") === -1) return text;
  return text.replace(SHORTCODE_RE, (whole, name: string) => {
    const glyph = EMOJI_SHORTCODES[name.toLowerCase()];
    return glyph ?? whole;
  });
}
