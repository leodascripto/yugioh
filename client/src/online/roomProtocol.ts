import type { CardData } from '@duel/duel-types';
import { findFMCardFor, fmRecordToCardData, getFMCardById } from '@duel/forbidden-memories/fm-database';
import { mirrorMatch, type FMMatchState } from '@duel/forbidden-memories/session';

/**
 * Wire format of an online room (Firebase Realtime Database, rooms/{code}).
 * Everything read back is treated as untrusted and checked before use.
 * The match is stored as a JSON string because the database drops nulls and
 * empty arrays (empty zones would disappear), and always from the host's side.
 */
export type OnlineRole = 'host' | 'guest';
export type OnlineRoomStatus = 'waiting' | 'playing';

export interface OnlineRoom {
  code: string;
  hostUid: string;
  hostName: string;
  hostDeck: number[];
  guestUid: string | null;
  guestName: string | null;
  guestDeck: number[] | null;
  status: OnlineRoomStatus;
  /** Serialized FMMatchState, host's side. */
  state: string | null;
  /** Grows by one on every published state. */
  version: number;
  /** uid that published the current state. */
  by: string | null;
  /** uids with the room open right now. */
  presence: string[];
}

// No 0/O or 1/I: easier to read out to a friend.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_PATTERN = /^[A-Z0-9]{6}$/;
const MAX_NAME = 24;
const MAX_DECK = 40;

export const generateRoomCode = (random: () => number = Math.random): string =>
  Array.from({ length: 6 }, () => CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length) % CODE_ALPHABET.length]).join('');

/** Accepts what a person types ("ab c-12 3") and returns the code, or null. */
export const normalizeRoomCode = (input: string): string | null => {
  const code = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return ROOM_CODE_PATTERN.test(code) ? code : null;
};

export const cleanName = (name: unknown): string =>
  typeof name === 'string' ? name.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, MAX_NAME) || 'Duelista' : 'Duelista';

/** Deck as FM card ids (cards outside Forbidden Memories are dropped). */
export const encodeDeck = (cards: CardData[]): number[] =>
  cards.flatMap((card) => {
    const record = findFMCardFor(card);
    return record ? [record.id] : [];
  }).slice(0, MAX_DECK);

export const decodeDeck = (ids: unknown): CardData[] => {
  if (!Array.isArray(ids)) return [];
  return ids.slice(0, MAX_DECK).flatMap((id) => {
    const record = Number.isInteger(id) ? getFMCardById(id as number) : undefined;
    return record ? [fmRecordToCardData(record)] : [];
  });
};

const isDeckIds = (value: unknown): value is number[] =>
  Array.isArray(value) && value.length <= MAX_DECK && value.every((id) => Number.isInteger(id));

const isText = (value: unknown, max = 128): value is string => typeof value === 'string' && value.length > 0 && value.length <= max;

/** Checks a raw database value; returns null when it is not a usable room. */
export const parseRoom = (code: string, raw: unknown): OnlineRoom | null => {
  if (!raw || typeof raw !== 'object' || !ROOM_CODE_PATTERN.test(code)) return null;
  const data = raw as Record<string, unknown>;
  if (!isText(data.hostUid) || !isDeckIds(data.hostDeck)) return null;
  const hasGuest = isText(data.guestUid);
  return {
    code,
    hostUid: data.hostUid,
    hostName: cleanName(data.hostName),
    hostDeck: data.hostDeck,
    guestUid: hasGuest ? (data.guestUid as string) : null,
    guestName: hasGuest ? cleanName(data.guestName) : null,
    guestDeck: hasGuest && isDeckIds(data.guestDeck) ? data.guestDeck : null,
    status: data.status === 'playing' ? 'playing' : 'waiting',
    state: typeof data.state === 'string' ? data.state : null,
    version: Number.isInteger(data.version) ? (data.version as number) : 0,
    by: isText(data.by) ? data.by : null,
    presence: data.presence && typeof data.presence === 'object' ? Object.keys(data.presence as object).filter((uid) => isText(uid)) : [],
  };
};

const isSide = (value: unknown): boolean => {
  if (!value || typeof value !== 'object') return false;
  const side = value as Record<string, unknown>;
  return (
    typeof side.lifePoints === 'number' &&
    Array.isArray(side.deck) && Array.isArray(side.hand) && Array.isArray(side.graveyard) &&
    Array.isArray(side.monsterZones) && side.monsterZones.length === 5 &&
    Array.isArray(side.spellTrapZones) && side.spellTrapZones.length === 5
  );
};

export const encodeMatch = (state: FMMatchState): string => JSON.stringify(state);

/** Parses a published match; null when it is not a well-formed match. */
export const decodeMatch = (text: string | null): FMMatchState | null => {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as Record<string, unknown>;
    if (!value || typeof value !== 'object' || !isSide(value.player) || !isSide(value.opponent)) return null;
    if (value.activeSide !== 'PLAYER' && value.activeSide !== 'OPPONENT') return null;
    return value as unknown as FMMatchState;
  } catch {
    return null;
  }
};

/** The match as this player sees it (the guest sees the board mirrored). */
export const toPlayerView = (hostSide: FMMatchState, role: OnlineRole): FMMatchState =>
  role === 'host' ? hostSide : mirrorMatch(hostSide);

/** Back to the host's side, for storage. */
export const toHostSide = (view: FMMatchState, role: OnlineRole): FMMatchState =>
  role === 'host' ? view : mirrorMatch(view);
