// The five languages the app offers, and the code the furmony API uses for each.
//
// This file imports no Solid and touches no document: the language switcher and the list requests
// both need the answer.
//
// The API codes are the site's own. Its switcher sends `Target-Language` with one of these five, and
// every ordinary tag answers `{"msg":null,"code":500}`: `en`, `ja`, `zh-TW` and `zh-CN` all fail,
// while `us`, `pa` and `ko` return the shelf. `us` is English, `pa` is 日本語 and `ko` is 한국어.

/** The languages the app offers, in the order the switcher shows them. */
export const LOCALES = ["zh", "zh_tw", "ja", "en", "ko"] as const;

export type Locale = (typeof LOCALES)[number];

/** The value for the `Target-Language` header. */
export const API_LANGUAGE: Record<Locale, string> = {
  zh: "zh",
  zh_tw: "zh_tw",
  ja: "pa",
  en: "us",
  ko: "ko",
};

/** Where the reader's choice is kept. The document's own script reads the same key. */
export const LOCALE_KEY = "furmony_lang";

/** Each language's name in its own script, which is how a reader who cannot read the language on
 *  screen finds the one they can. */
export const LOCALE_NAME: Record<Locale, string> = {
  zh: "简体中文",
  zh_tw: "繁體中文",
  ja: "日本語",
  en: "English",
  ko: "한국어",
};

/** The value for `<html lang>`, which screen readers and browser translation tools read. */
export const DOC_LANG: Record<Locale, string> = {
  zh: "zh-Hans",
  zh_tw: "zh-Hant",
  ja: "ja",
  en: "en",
  ko: "ko",
};

/** The language the data is written in. A browser that matches none of our five lands here. */
export const DEFAULT_LOCALE: Locale = "zh";

/** A stored value, or null when it is not one of ours. */
export function asLocale(value: unknown): Locale | null {
  return typeof value === "string" &&
    (LOCALES as readonly string[]).includes(value)
    ? (value as Locale)
    : null;
}

/** A browser language tag, or null when it matches none of our five. */
export function localeFromTag(tag: string): Locale | null {
  const t = tag.toLowerCase();
  if (t.startsWith("zh")) return /tw|hant|hk|mo/.test(t) ? "zh_tw" : "zh";
  if (t.startsWith("ja")) return "ja";
  if (t.startsWith("en")) return "en";
  if (t.startsWith("ko")) return "ko";
  return null;
}

/** The same rule as `localeFromTag`, kept as an expression for tests and tooling. */
export const DETECT_LOCALE_SCRIPT =
  `(function(t){t=(t||'').toLowerCase();` +
  `if(t.indexOf('zh')===0)return /tw|hant|hk|mo/.test(t)?'zh_tw':'zh';` +
  `if(t.indexOf('ja')===0)return 'ja';` +
  `if(t.indexOf('en')===0)return 'en';` +
  `if(t.indexOf('ko')===0)return 'ko';return ${JSON.stringify(DEFAULT_LOCALE)}})`;

/** The API code for a stored choice and a browser tag, which is what both sides need. */
export function resolveApiLanguage(stored: unknown, tag: string): string {
  return API_LANGUAGE[asLocale(stored) ?? localeFromTag(tag) ?? DEFAULT_LOCALE];
}
