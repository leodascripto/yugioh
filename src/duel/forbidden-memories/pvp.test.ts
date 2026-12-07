import { describe, expect, it } from 'vitest';
import { fmRecordToCardData } from './fm-database.js';
import { createFMPvPMatch, FM_PVP_OPPONENT_ID, getFMKindForCard, mirrorMatch, passTurn, playCardFromHand } from './session.js';
import { generateFMStarterDeck } from './starter-deck.js';

const deckOf = (seed: number) => generateFMStarterDeck(seed).map((record) => fmRecordToCardData(record));

const newMatch = () =>
  createFMPvPMatch({
    host: { nickname: 'Ana', deck: deckOf(1) },
    guest: { nickname: 'Bia', deck: deckOf(2) },
    seed: 42,
  });

describe('Forbidden Memories PvP', () => {
  it('deals both 40-card decks, five cards each, host first, with no CPU opponent', () => {
    // Arrange / Act
    const match = newMatch();
    // Assert
    expect(match.opponentId).toBe(FM_PVP_OPPONENT_ID);
    expect(match.activeSide).toBe('PLAYER');
    expect(match.player.nickname).toBe('Ana');
    expect(match.opponent.nickname).toBe('Bia');
    expect(match.player.hand).toHaveLength(5);
    expect(match.opponent.hand).toHaveLength(5);
    expect(match.player.deck.length + match.player.hand.length).toBe(40);
    expect(match.opponent.deck.length + match.opponent.hand.length).toBe(40);
  });

  it('gives every card in the match a unique uid', () => {
    // Arrange
    const match = newMatch();
    // Act
    const uids = [match.player, match.opponent].flatMap((side) => [...side.deck, ...side.hand]).map((card) => card.uid);
    // Assert
    expect(new Set(uids).size).toBe(80);
  });

  it('is the same match for the same seed and decks (both browsers agree)', () => {
    expect(newMatch()).toEqual(newMatch());
  });

  it('mirrorMatch swaps the sides and is its own inverse', () => {
    // Arrange
    const match = newMatch();
    // Act
    const mirrored = mirrorMatch(match);
    // Assert
    expect(mirrored.player.nickname).toBe('Bia');
    expect(mirrored.player.id).toBe('PLAYER');
    expect(mirrored.opponent.nickname).toBe('Ana');
    expect(mirrored.activeSide).toBe('OPPONENT');
    expect(mirrorMatch(mirrored)).toEqual(match);
  });

  it('passTurn hands the turn over without a CPU play, and the guest plays from its own side', () => {
    // Arrange
    const match = newMatch();
    // Act
    const passed = passTurn(match).state;
    const guestView = mirrorMatch(passed);
    const handIndex = guestView.player.hand.findIndex((card) => getFMKindForCard(card) === 'MONSTER');
    const played = playCardFromHand(guestView, { side: 'PLAYER', handIndex, zoneType: 'MONSTER', zoneIndex: 0 });
    const backToHost = mirrorMatch(played.state);
    // Assert
    expect(passed.activeSide).toBe('OPPONENT');
    expect(passed.opponent.monsterZones.every((zone) => zone === null)).toBe(true);
    expect(passed.opponent.spellTrapZones.every((zone) => zone === null)).toBe(true);
    expect(played.success).toBe(true);
    expect([...backToHost.opponent.monsterZones, ...backToHost.opponent.spellTrapZones].some(Boolean)).toBe(true);
  });

  it('counts a new turn when the host starts again', () => {
    // Arrange
    const match = newMatch();
    // Act
    const round = passTurn(passTurn(match).state).state;
    // Assert
    expect(round.activeSide).toBe('PLAYER');
    expect(round.turn).toBe(2);
  });

  it('refuses to pass the turn after the duel ended', () => {
    // Arrange
    const match = { ...newMatch(), isGameOver: true };
    // Act / Assert
    expect(passTurn(match).success).toBe(false);
  });
});
