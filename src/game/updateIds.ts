/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const SMT_UPDATE_ID_PREFIX = 'SMT' as const;
export const SMT_CURRENT_UPDATE_ID = 'SMT.B.C.FA.0846' as const;

export interface SmtUpdateIdInput {
  day: number;
  month: number;
  phrase: string;
  hours: number;
  minutes: number;
}

export interface SmtUpdateIdParts {
  prefix: typeof SMT_UPDATE_ID_PREFIX;
  /** Versão: SMT.<DIA_HEX>.<MÊS_HEX> (ex.: SMT.B.C) */
  version: string;
  day: number;
  dayHex: string;
  month: number;
  monthHex: string;
  /** Frase referente ao update (ex.: FA) */
  phrase: string;
  /** Número do horário do registro no formato HHMM (ex.: 0846) */
  time: string;
  hours: number;
  minutes: number;
  /** Horário formatado legível HH:MM (ex.: 08:46) */
  formattedTime: string;
  /** ID completo (ex.: SMT.B.C.FA.0846) */
  fullId: string;
}

export const SMT_UPDATE_ID_SPEC = {
  name: 'Super Mario TypeScript',
  pattern: 'SMT.<DIA_HEX>.<MES_HEX>.<FRASE>.<HHMM>',
  versionRule: 'SMT + (O dia em hexadecimal) + (O mês em hexadecimal)',
  phraseRule: 'Referente ao Update',
  numberRule: 'Horário do registro (HHMM)',
  example: SMT_CURRENT_UPDATE_ID,
} as const;

/**
 * Converte dia (1..31) ou mês (1..12) para hexadecimal maiúsculo sem zero à esquerda
 * (ex.: 10 -> "A", 11 -> "B", 12 -> "C", 16 -> "10").
 */
export function toUpdateHexSegment(value: number): string {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`Valor inválido para segmento hexadecimal de update: ${value}`);
  }
  return value.toString(16).toUpperCase();
}

/**
 * Normaliza a frase/código referente ao update (ex.: "FA").
 */
export function normalizeSmtUpdatePhrase(phrase: string): string {
  const cleaned = phrase
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (!cleaned) {
    throw new Error('A frase referente ao update deve conter ao menos um caractere alfanumérico.');
  }
  return cleaned;
}

/**
 * Formata hora e minuto no padrão de 4 dígitos HHMM (ex.: 8, 46 -> "0846").
 */
export function formatSmtUpdateTime(hours: number, minutes: number): string {
  if (!Number.isInteger(hours) || hours < 0 || hours > 23) {
    throw new RangeError(`Hora inválida para ID SMT: ${hours}`);
  }
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 59) {
    throw new RangeError(`Minuto inválido para ID SMT: ${minutes}`);
  }
  return `${String(hours).padStart(2, '0')}${String(minutes).padStart(2, '0')}`;
}

/**
 * Gera um ID de update no padrão "Super Mario TypeScript":
 * `SMT.<DIA_HEX>.<MES_HEX>.<FRASE>.<HHMM>`
 * Exemplo (dia 11, mês 12, frase "FA", horário 08:46): `SMT.B.C.FA.0846`.
 */
export function formatSmtUpdateId(input: SmtUpdateIdInput): string {
  const { day, month, phrase, hours, minutes } = input;
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    throw new RangeError(`Dia inválido para ID SMT: ${day}`);
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`Mês inválido para ID SMT: ${month}`);
  }

  const dayHex = toUpdateHexSegment(day);
  const monthHex = toUpdateHexSegment(month);
  const normalizedPhrase = normalizeSmtUpdatePhrase(phrase);
  const time = formatSmtUpdateTime(hours, minutes);

  return `${SMT_UPDATE_ID_PREFIX}.${dayHex}.${monthHex}.${normalizedPhrase}.${time}`;
}

/**
 * Gera um ID de update SMT a partir de uma instância `Date` e uma frase referente ao update.
 */
export function formatSmtUpdateIdFromDate(date: Date, phrase: string): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error('Data inválida para geração de ID de update SMT.');
  }
  return formatSmtUpdateId({
    day: date.getDate(),
    month: date.getMonth() + 1,
    phrase,
    hours: date.getHours(),
    minutes: date.getMinutes(),
  });
}

const SMT_UPDATE_ID_REGEX = /^SMT\.([1-9A-F]|1[0-9A-F])\.([1-9ABC])\.([A-Z0-9]+)\.(\d{4})$/;

/**
 * Faz o parsing e validação completa de um ID no padrão "Super Mario TypeScript".
 * Retorna `null` caso o identificador não siga o padrão oficial.
 */
export function parseSmtUpdateId(id: string): SmtUpdateIdParts | null {
  const trimmed = id.trim();
  const match = SMT_UPDATE_ID_REGEX.exec(trimmed);
  if (!match) return null;

  const [, dayHex, monthHex, phrase, time] = match;
  const day = Number.parseInt(dayHex, 16);
  const month = Number.parseInt(monthHex, 16);
  const hours = Number.parseInt(time.slice(0, 2), 10);
  const minutes = Number.parseInt(time.slice(2, 4), 10);

  if (day < 1 || day > 31 || month < 1 || month > 12) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;

  return {
    prefix: SMT_UPDATE_ID_PREFIX,
    version: `${SMT_UPDATE_ID_PREFIX}.${dayHex}.${monthHex}`,
    day,
    dayHex,
    month,
    monthHex,
    phrase,
    time,
    hours,
    minutes,
    formattedTime: `${time.slice(0, 2)}:${time.slice(2, 4)}`,
    fullId: trimmed,
  };
}

export function isValidSmtUpdateId(id: string): boolean {
  return parseSmtUpdateId(id) !== null;
}
