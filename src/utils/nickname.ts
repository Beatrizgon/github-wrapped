// src/utils/nickname.ts
import type { Locale, translations } from '../i18n/translations';

type Nicknames = (typeof translations)[Locale]['nicknames'];

/**
 * Apelido do card a partir do horário de pico ("22h" → coruja da noite...).
 * É uma regra fixa (e não IA) de propósito: é instantâneo, não custa nada
 * e o mesmo usuário sempre recebe o mesmo apelido.
 */
export function getNickname(peakHour: string, nicknames: Nicknames): string {
  const hour = Number.parseInt(peakHour, 10);
  if (Number.isNaN(hour)) return nicknames.unknown;
  if (hour < 6) return nicknames.night;
  if (hour < 12) return nicknames.morning;
  if (hour < 18) return nicknames.afternoon;
  return nicknames.evening;
}
