/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const SMT_UPDATE_ID_PREFIX = 'SMT' as const;
export const GEW_UPDATE_ID_PREFIX = 'GEW' as const;
export const SMT_CURRENT_UPDATE_ID = 'SMT.10.C.1040.7EA' as const;

export interface SmtUpdateIdInput {
  day: number;
  month: number;
  phrase: string;
  hours: number;
  minutes: number;
  seconds?: number;
  style?: 'classic' | 'central';
}

export interface SmtUpdateIdParts {
  prefix: typeof SMT_UPDATE_ID_PREFIX;
  /** Versão: SMT.<DIA_HEX>.<MÊS_HEX> (ex.: SMT.B.C, SMT.C.C) */
  version: string;
  day: number;
  dayHex: string;
  month: number;
  monthHex: string;
  /** Frase ou código referente ao update (ex.: FA, 7EA) */
  phrase: string;
  /** Número do horário do registro no formato HHMM ou HHMMSS (ex.: 0846, 2204, 210852) */
  time: string;
  hours: number;
  minutes: number;
  seconds?: number;
  /** Horário formatado legível HH:MM ou HH:MM:SS (ex.: 08:46, 21:08:52) */
  formattedTime: string;
  /** Formato do identificador */
  format: 'classic' | 'central';
  /** ID completo (ex.: SMT.B.C.FA.0846 ou SMT.C.C.2204.7EA) */
  fullId: string;
}

export const SMT_UPDATE_ID_SPEC = {
  name: 'Super Mario TypeScript',
  pattern: 'SMT.<DIA_HEX>.<MES_HEX>.<HHMM|HHMMSS>.<SUFIXO>',
  legacyPattern: 'SMT.<DIA_HEX>.<MES_HEX>.<FRASE>.<HHMM>',
  versionRule: 'SMT + (O dia em hexadecimal) + (O mês em hexadecimal)',
  phraseRule: 'Referente ao Update',
  numberRule: 'Horário do registro (HHMM / HHMMSS)',
  example: 'SMT.B.C.FA.0846',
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
 * Normaliza a frase/código referente ao update (ex.: "FA", "7EA").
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
 * Formata hora, minuto e opcionalmente segundo no padrão HHMM ou HHMMSS (ex.: 8, 46 -> "0846").
 */
export function formatSmtUpdateTime(hours: number, minutes: number, seconds?: number): string {
  if (!Number.isInteger(hours) || hours < 0 || hours > 23) {
    throw new RangeError(`Hora inválida para ID SMT: ${hours}`);
  }
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 59) {
    throw new RangeError(`Minuto inválido para ID SMT: ${minutes}`);
  }
  const hhmm = `${String(hours).padStart(2, '0')}${String(minutes).padStart(2, '0')}`;
  if (seconds !== undefined) {
    if (!Number.isInteger(seconds) || seconds < 0 || seconds > 59) {
      throw new RangeError(`Segundo inválido para ID SMT: ${seconds}`);
    }
    return `${hhmm}${String(seconds).padStart(2, '0')}`;
  }
  return hhmm;
}

/**
 * Gera um ID de update no padrão "Super Mario TypeScript":
 * - Clássico: `SMT.<DIA_HEX>.<MES_HEX>.<FRASE>.<HHMM>` (ex.: `SMT.B.C.FA.0846`)
 * - Central de Updates: `SMT.<DIA_HEX>.<MES_HEX>.<HHMM|HHMMSS>.<SUFIXO>` (ex.: `SMT.C.C.2204.7EA`)
 */
export function formatSmtUpdateId(input: SmtUpdateIdInput): string {
  const { day, month, phrase, hours, minutes, seconds, style = 'classic' } = input;
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    throw new RangeError(`Dia inválido para ID SMT: ${day}`);
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`Mês inválido para ID SMT: ${month}`);
  }

  const dayHex = toUpdateHexSegment(day);
  const monthHex = toUpdateHexSegment(month);
  const normalizedPhrase = normalizeSmtUpdatePhrase(phrase);
  const time = formatSmtUpdateTime(hours, minutes, seconds);

  if (style === 'central' || seconds !== undefined) {
    return `${SMT_UPDATE_ID_PREFIX}.${dayHex}.${monthHex}.${time}.${normalizedPhrase}`;
  }
  return `${SMT_UPDATE_ID_PREFIX}.${dayHex}.${monthHex}.${normalizedPhrase}.${time}`;
}

/**
 * Gera um ID de update SMT a partir de uma instância `Date` e uma frase referente ao update.
 */
export function formatSmtUpdateIdFromDate(
  date: Date,
  phrase: string,
  options?: { style?: 'classic' | 'central'; includeSeconds?: boolean }
): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error('Data inválida para geração de ID de update SMT.');
  }
  return formatSmtUpdateId({
    day: date.getDate(),
    month: date.getMonth() + 1,
    phrase,
    hours: date.getHours(),
    minutes: date.getMinutes(),
    seconds: options?.includeSeconds ? date.getSeconds() : undefined,
    style: options?.style ?? 'classic',
  });
}

const SMT_UPDATE_ID_CLASSIC_REGEX =
  /^SMT\.([1-9A-F]|1[0-9A-F])\.([1-9ABC])\.([A-Z0-9]+)\.(\d{4})$/;
const SMT_UPDATE_ID_CENTRAL_REGEX =
  /^SMT\.([1-9A-F]|1[0-9A-F])\.([1-9ABC])\.(\d{4}|\d{6})\.([A-Z0-9]+)$/;

/**
 * Faz o parsing e validação completa de um ID no padrão "Super Mario TypeScript"
 * (aceitando tanto `SMT.<DIA>.<MES>.<FRASE>.<HHMM>` quanto `SMT.<DIA>.<MES>.<HHMM|HHMMSS>.<SUFIXO>`).
 * Retorna `null` caso o identificador não siga o padrão oficial.
 */
export function parseSmtUpdateId(id: string): SmtUpdateIdParts | null {
  const trimmed = id.trim();

  const centralMatch = SMT_UPDATE_ID_CENTRAL_REGEX.exec(trimmed);
  if (centralMatch) {
    const [, dayHex, monthHex, time, suffix] = centralMatch;
    // Suffix must contain at least one letter or alphanumeric tag (cannot collide with 4-digit HHMM in classic position)
    if (/^[A-Z0-9]+$/.test(suffix)) {
      const day = Number.parseInt(dayHex, 16);
      const month = Number.parseInt(monthHex, 16);
      const hours = Number.parseInt(time.slice(0, 2), 10);
      const minutes = Number.parseInt(time.slice(2, 4), 10);
      const seconds = time.length === 6 ? Number.parseInt(time.slice(4, 6), 10) : undefined;

      if (day < 1 || day > 31 || month < 1 || month > 12) return null;
      if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
      if (seconds !== undefined && (seconds < 0 || seconds > 59)) return null;

      return {
        prefix: SMT_UPDATE_ID_PREFIX,
        version: `${SMT_UPDATE_ID_PREFIX}.${dayHex}.${monthHex}`,
        day,
        dayHex,
        month,
        monthHex,
        phrase: suffix,
        time,
        hours,
        minutes,
        ...(seconds !== undefined ? { seconds } : {}),
        formattedTime:
          seconds !== undefined
            ? `${time.slice(0, 2)}:${time.slice(2, 4)}:${time.slice(4, 6)}`
            : `${time.slice(0, 2)}:${time.slice(2, 4)}`,
        format: 'central',
        fullId: trimmed,
      };
    }
  }

  const classicMatch = SMT_UPDATE_ID_CLASSIC_REGEX.exec(trimmed);
  if (!classicMatch) return null;

  const [, dayHex, monthHex, phrase, time] = classicMatch;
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
    format: 'classic',
    fullId: trimmed,
  };
}

export function isValidSmtUpdateId(id: string): boolean {
  return parseSmtUpdateId(id) !== null;
}

const CENTRAL_REPORT_ID_REGEX =
  /^(SMT|GEW)\.([1-9A-F]|1[0-9A-F])\.([1-9ABC])\.(\d{4}|\d{6})\.([A-Z0-9]+)$/;

export function parseCentralReportUpdateId(
  id: string
): (Omit<SmtUpdateIdParts, 'prefix'> & { prefix: 'SMT' | 'GEW' }) | null {
  const smt = parseSmtUpdateId(id);
  if (smt) return smt;
  const trimmed = id.trim();
  const match = CENTRAL_REPORT_ID_REGEX.exec(trimmed);
  if (!match) return null;
  const [, prefix, dayHex, monthHex, time, suffix] = match;
  const day = Number.parseInt(dayHex, 16);
  const month = Number.parseInt(monthHex, 16);
  const hours = Number.parseInt(time.slice(0, 2), 10);
  const minutes = Number.parseInt(time.slice(2, 4), 10);
  const seconds = time.length === 6 ? Number.parseInt(time.slice(4, 6), 10) : undefined;
  if (day < 1 || day > 31 || month < 1 || month > 12) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  if (seconds !== undefined && (seconds < 0 || seconds > 59)) return null;
  return {
    prefix: prefix as 'SMT' | 'GEW',
    version: `${prefix}.${dayHex}.${monthHex}`,
    day,
    dayHex,
    month,
    monthHex,
    phrase: suffix,
    time,
    hours,
    minutes,
    ...(seconds !== undefined ? { seconds } : {}),
    formattedTime:
      seconds !== undefined
        ? `${time.slice(0, 2)}:${time.slice(2, 4)}:${time.slice(4, 6)}`
        : `${time.slice(0, 2)}:${time.slice(2, 4)}`,
    format: 'central',
    fullId: trimmed,
  };
}
