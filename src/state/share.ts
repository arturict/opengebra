import { clampView } from '../view/viewport';
import { COLOR_COUNT, createEntry, MAX_ENTRIES, type DocumentState, type Entry } from './document';

const PREFIX = '#s=';
const VERSION = 1;
/** Far above any real link. Stops before decoding something absurd. */
const MAX_HASH_LENGTH = 300_000;

/**
 * Packs the document into a URL hash: versioned JSON as URL-safe base64. The
 * hash never leaves the browser, so shared maths is not sent to any server.
 */
export function encodeHash(state: DocumentState): string {
  const { centerX, centerY, scale } = state.view;
  const payload = {
    v: VERSION,
    e: state.entries.map(({ text, color, visible }) => [text, color, visible ? 1 : 0]),
    w: [centerX, centerY, scale].map((value) => Number(value.toPrecision(8))),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return PREFIX + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Returns undefined for anything that is not a valid link. Never throws. */
export function decodeHash(hash: string): DocumentState | undefined {
  if (!hash.startsWith(PREFIX) || hash.length > MAX_HASH_LENGTH) return undefined;
  try {
    const base64 = hash.slice(PREFIX.length).replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const payload: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    return readPayload(payload);
  } catch {
    return undefined;
  }
}

function readPayload(payload: unknown): DocumentState | undefined {
  if (typeof payload !== 'object' || payload === null) return undefined;
  if (!('v' in payload && 'e' in payload && 'w' in payload)) return undefined;
  if (payload.v !== VERSION || !Array.isArray(payload.e) || !Array.isArray(payload.w)) {
    return undefined;
  }

  const [centerX, centerY, scale] = payload.w as unknown[];
  if (!isFiniteNumber(centerX) || !isFiniteNumber(centerY) || !isFiniteNumber(scale)) {
    return undefined;
  }

  const entries: Entry[] = [];
  for (const item of payload.e.slice(0, MAX_ENTRIES) as unknown[]) {
    if (!Array.isArray(item)) return undefined;
    const [text, color, visible] = item as unknown[];
    if (typeof text !== 'string') return undefined;
    const validColor = Number.isInteger(color) && Number(color) >= 0 && Number(color) < COLOR_COUNT;
    entries.push(createEntry(text, validColor ? Number(color) : 0, visible !== 0));
  }
  return { entries, view: clampView({ centerX, centerY, scale }) };
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
