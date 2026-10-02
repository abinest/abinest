import { createI18n } from "vue-i18n";

import en from "@/locales/en";
import tr from "@/locales/tr";

export type MessageSchema = typeof en;
export type AppLocale = "en" | "tr";

export const SUPPORTED_LOCALES: AppLocale[] = ["en", "tr"];

const LOCALE_STORAGE_KEY = "abitrack.locale";

function resolveInitialLocale(): AppLocale {
  const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
  if (stored && SUPPORTED_LOCALES.includes(stored as AppLocale)) {
    return stored as AppLocale;
  }
  return "en";
}

const initialLocale = resolveInitialLocale();
document.documentElement.setAttribute("lang", initialLocale);

export const i18n = createI18n<[MessageSchema], AppLocale, false>({
  legacy: false,
  locale: initialLocale,
  fallbackLocale: "en",
  messages: { en, tr },
});

export function setLocale(locale: AppLocale): void {
  i18n.global.locale.value = locale;
  localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  document.documentElement.setAttribute("lang", locale);
}
