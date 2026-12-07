import { describe, expect, it } from 'vitest';
import { fmRecordToCardData } from '@duel/forbidden-memories/fm-database';
import { createFMPvPMatch } from '@duel/forbidden-memories/session';
import { generateFMStarterDeck } from '@duel/forbidden-memories/starter-deck';
import {
  cleanName,
  decodeDeck,
  decodeMatch,
  encodeDeck,
  encodeMatch,
  generateRoomCode,
  normalizeRoomCode,
  parseRoom,
  ROOM_CODE_PATTERN,
  toHostSide,
  toPlayerView,
} from './roomProtocol';

const deckOf = (seed: number) => generateFMStarterDeck(seed).map((record) => fmRecordToCardData(record));
const match = () => createFMPvPMatch({ host: { nickname: 'Ana', deck: deckOf(1) }, guest: { nickname: 'Bia', deck: deckOf(2) }, seed: 7 });

describe('roomProtocol', () => {
  it('generates 6-character codes without look-alike characters', () => {
    // Arrange
    const codes = Array.from({ length: 200 }, () => generateRoomCode());
    // Assert
    expect(codes.every((code) => ROOM_CODE_PATTERN.test(code) && !/[01OI]/.test(code))).toBe(true);
  });

  it('normalizes a typed code and rejects a wrong one', () => {
    expect(normalizeRoomCode(' ab c-23 4 ')).toBe('ABC234');
    expect(normalizeRoomCode('ABC')).toBeNull();
    expect(normalizeRoomCode('ABCDEFG')).toBeNull();
  });

  it('cleans names from the network', () => {
    expect(cleanName('<script>Ana</script>')).toBe('scriptAna/script');
    expect(cleanName(42)).toBe('Duelista');
    expect(cleanName('x'.repeat(80))).toHaveLength(24);
  });

  it('a deck survives the trip through the database', () => {
    // Arrange
    const deck = deckOf(3);
    // Act
    const back = decodeDeck(encodeDeck(deck));
    // Assert
    expect(back.map((card) => card.name)).toEqual(deck.map((card) => card.name));
  });

  it('decodeDeck drops junk and caps at 40 cards', () => {
    expect(decodeDeck(['x', 1.5, -3, null])).toEqual([]);
    expect(decodeDeck(Array.from({ length: 60 }, () => 1))).toHaveLength(40);
    expect(decodeDeck('nope')).toEqual([]);
  });

  it('a match with empty zones survives encoding (the database would drop nulls)', () => {
    // Arrange
    const state = match();
    // Act
    const back = decodeMatch(encodeMatch(state));
    // Assert
    expect(back).toEqual(state);
    expect(back!.player.monsterZones).toEqual([null, null, null, null, null]);
  });

  it('decodeMatch refuses malformed data', () => {
    expect(decodeMatch('{bad json')).toBeNull();
    expect(decodeMatch(JSON.stringify({ player: {}, opponent: {} }))).toBeNull();
    expect(decodeMatch(null)).toBeNull();
  });

  it('the guest sees the board mirrored, and its moves go back to the host side', () => {
    // Arrange
    const hostSide = match();
    // Act
    const guestView = toPlayerView(hostSide, 'guest');
    // Assert
    expect(guestView.player.nickname).toBe('Bia');
    expect(toPlayerView(hostSide, 'host')).toBe(hostSide);
    expect(toHostSide(guestView, 'guest')).toEqual(hostSide);
  });

  it('parseRoom reads a valid room and refuses broken ones', () => {
    // Arrange
    const raw = { hostUid: 'u1', hostName: 'Ana', hostDeck: [1, 2], status: 'waiting', createdAt: 1, presence: { u1: true } };
    // Act
    const room = parseRoom('ABC234', raw);
    // Assert
    expect(room).toMatchObject({ code: 'ABC234', hostUid: 'u1', guestUid: null, status: 'waiting', version: 0, presence: ['u1'] });
    expect(parseRoom('abc', raw)).toBeNull();
    expect(parseRoom('ABC234', { hostName: 'x' })).toBeNull();
    expect(parseRoom('ABC234', { ...raw, hostDeck: 'x' })).toBeNull();
  });
});
