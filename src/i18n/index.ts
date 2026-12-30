import { en, type Messages } from './en';
import { es } from './es';

const MESSAGES = { en, es } satisfies Record<string, Messages>;
export type Lang = keyof typeof MESSAGES;
const FALLBACK: Lang = 'en';

/** Primer idioma de la lista del navegador que la app soporta; si no hay ninguno, inglés. */
export function detectLang(preferred: readonly string[]): Lang {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split('-')[0];
    if (Object.hasOwn(MESSAGES, base)) return base as Lang;
  }
  return FALLBACK;
}

/** Se resuelve una sola vez al cargar la página: por eso se puede usar `t` en constantes de módulo. */
export const lang = detectLang(navigator.languages?.length ? navigator.languages : [navigator.language ?? '']);
export const t: Messages = MESSAGES[lang];
