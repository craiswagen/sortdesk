/**
 * Lightweight browser-native replacement for iconv-lite used by @kenjiuno/msgreader
 * for decoding ANSI PT_STRING8 Outlook MAPI properties without Node Buffer polyfills.
 */

const ENCODING_MAP: Record<string, string> = {
  utf8: 'utf-8',
  'utf-8': 'utf-8',
  ascii: 'windows-1252',
  latin1: 'windows-1252',
  'iso-8859-1': 'windows-1252',
  win1252: 'windows-1252',
  cp1252: 'windows-1252',
  windows1252: 'windows-1252',
  '1252': 'windows-1252',
  win1251: 'windows-1251',
  cp1251: 'windows-1251',
  windows1251: 'windows-1251',
  '1251': 'windows-1251',
  shiftjis: 'shift_jis',
  sjis: 'shift_jis',
  ms932: 'shift_jis',
  cp932: 'shift_jis',
  '932': 'shift_jis',
  'windows-31j': 'shift_jis',
  eucjp: 'euc-jp',
  gbk: 'gbk',
  gb2312: 'gbk',
  '936': 'gbk',
  big5: 'big5',
  '950': 'big5',
  euckr: 'euc-kr',
  '949': 'euc-kr',
  utf16le: 'utf-16le',
  'utf-16le': 'utf-16le',
  ucs2: 'utf-16le',
};

function normalizeEncoding(encoding?: string): string {
  if (!encoding) return 'windows-1252';
  const key = encoding.toLowerCase().replace(/[^a-z0-9-]/g, '');
  return ENCODING_MAP[key] || encoding;
}

export function decode(bytes: Uint8Array | ArrayLike<number>, encoding?: string): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const label = normalizeEncoding(encoding);
  try {
    return new TextDecoder(label, { fatal: false }).decode(arr);
  } catch {
    try {
      return new TextDecoder('windows-1252', { fatal: false }).decode(arr);
    } catch {
      return new TextDecoder('utf-8', { fatal: false }).decode(arr);
    }
  }
}

export function encode(str: string, _encoding?: string): Uint8Array {
  return new TextEncoder().encode(str);
}

export function encodingExists(encoding: string): boolean {
  try {
    new TextDecoder(normalizeEncoding(encoding));
    return true;
  } catch {
    return false;
  }
}

export default {
  decode,
  encode,
  encodingExists,
};
