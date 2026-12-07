import { beforeEach, describe, expect, it } from 'vitest';
import { buyFMCard, getAcquisition, getDuelistRecord, getOwnedCopies, getStarterDeckRecords, loadFMProgress, recordFMDuel } from './fmProgress';
import { computeDuelRank, createDuelStats } from '@duel/forbidden-memories/rank';
import { findFMCardByName } from '@duel/forbidden-memories/fm-database';

class LocalStorageMock {
  private store: Record<string, string> = {};
  getItem(key: string) { return this.store[key] ?? null; }
  setItem(key: string, value: string) { this.store[key] = String(value); }
  removeItem(key: string) { delete this.store[key]; }
  clear() { this.store = {}; }
}

const rankOf = (turns: number) => computeDuelRank({
  ...createDuelStats(), turns, remainingCards: 20, remainingLifePoints: 5000, victory: 'LIFE_POINTS',
});

describe('fmProgress', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = new LocalStorageMock();
  });

  it('gives a new player no chips and a chest holding only the 40-card starter deck', () => {
    // Act
    const progress = loadFMProgress('Leo', 99);
    // Assert
    expect(progress.starchips).toBe(0);
    expect(getStarterDeckRecords(progress)).toHaveLength(40);
    const chestTotal = Object.values(progress.chest).reduce((sum, count) => sum + count, 0);
    expect(chestTotal).toBe(40);
    expect(getOwnedCopies(progress, { name: 'Blue-eyes White Dragon' })).toBe(0);
  });

  it('takes the old Yugi and Kaiba starting cards out of an older save, keeping bought ones', () => {
    // Arrange: an older save whose chest had one Blue-eyes from Kaiba's deck plus one bought.
    const fresh = loadFMProgress('Old', 5);
    const blueEyes = String(findFMCardByName('Blue-eyes White Dragon')!.id);
    const kaibaCopies = 3; // Kaiba's classic deck runs three Blue-eyes.
    globalThis.localStorage.setItem('ygo_fm_progress_old', JSON.stringify({
      ...fresh, collectionVersion: undefined, chest: { ...fresh.chest, [blueEyes]: kaibaCopies + 1 },
    }));
    // Act
    const migrated = loadFMProgress('Old');
    // Assert
    expect(migrated.chest[blueEyes]).toBe(1);
    expect(migrated.collectionVersion).toBe(2);
  });

  it('keeps the same starter deck across loads', () => {
    const first = loadFMProgress('Leo', 1);
    expect(loadFMProgress('Leo', 2).starterDeck).toEqual(first.starterDeck);
  });

  it('adds Star Chips on a win and counts a loss without chips', () => {
    // Arrange
    const win = rankOf(3);
    // Act
    recordFMDuel('Leo', 'teana', win, { ownDeck: true, random: () => 0 });
    const after = recordFMDuel('Leo', 'teana', null, { ownDeck: true }).progress;
    // Assert
    expect(after.starchips).toBe(win.starchips);
    expect(after.earnedStarchips).toBe(win.starchips);
    expect(getDuelistRecord(after, 'teana')).toMatchObject({ wins: 1, losses: 1, bestRank: { letter: win.letter } });
    expect(loadFMProgress('leo')).toEqual(after);
  });

  it('a win with the player’s own deck adds one card from the rival’s drop pool to the chest', () => {
    // Arrange
    const win = rankOf(3);
    const before = loadFMProgress('Leo', 1);
    // Act
    const { progress, reward } = recordFMDuel('Leo', 'teana', win, { ownDeck: true, random: () => 0 });
    // Assert
    expect(reward.card).not.toBeNull();
    expect(reward.starchips).toBe(win.starchips);
    const key = String(reward.card!.id);
    expect(progress.chest[key]).toBe((before.chest[key] ?? 0) + 1);
  });

  it('a win with a borrowed deck (Yugi or Kaiba) pays no Star Chips and no card', () => {
    // Arrange
    const before = loadFMProgress('Leo', 1);
    // Act
    const { progress, reward } = recordFMDuel('Leo', 'teana', rankOf(3), { ownDeck: false });
    // Assert
    expect(reward).toEqual({ starchips: 0, card: null, ownDeck: false });
    expect(progress.starchips).toBe(0);
    expect(progress.chest).toEqual(before.chest);
    expect(getDuelistRecord(progress, 'teana').wins).toBe(1);
  });

  it('keeps the best rank letter', () => {
    const good = rankOf(3);
    const worse = rankOf(40);
    recordFMDuel('Leo', 'jono', good, { ownDeck: true });
    const after = recordFMDuel('Leo', 'jono', worse, { ownDeck: true }).progress;
    expect(getDuelistRecord(after, 'jono').bestRank?.letter).toBe(good.letter);
  });

  it('buys a card: lowers the balance, not the ranking, and adds a copy to the chest', () => {
    // Arrange
    const elf = findFMCardByName('Mystical Elf')!;
    const start = loadFMProgress('Leo', 5);
    localStorage.setItem('ygo_fm_progress_leo', JSON.stringify({ ...start, starchips: 200, earnedStarchips: 200 }));
    const before = getOwnedCopies(start, elf);
    // Act
    const { result, progress } = buyFMCard('Leo', elf);
    // Assert
    expect(result.ok).toBe(true);
    expect(progress.starchips).toBe(40);
    expect(progress.earnedStarchips).toBe(200);
    expect(getOwnedCopies(progress, elf)).toBe(before + 1);
    expect(loadFMProgress('Leo')).toEqual(progress);
  });

  it('records when a card was won or bought, newest date per card, and keeps it across loads', () => {
    // Arrange
    const elf = findFMCardByName('Mystical Elf')!;
    const start = loadFMProgress('Leo', 5);
    localStorage.setItem('ygo_fm_progress_leo', JSON.stringify({ ...start, starchips: 400, earnedStarchips: 400 }));
    // Act
    const { reward } = recordFMDuel('Leo', 'teana', rankOf(3), { ownDeck: true, random: () => 0, now: 1_000 });
    buyFMCard('Leo', elf, 2_000);
    const progress = loadFMProgress('Leo');
    // Assert
    expect(getAcquisition(progress, reward.card!)).toEqual(
      reward.card!.id === elf.id ? { at: 2_000, source: 'bought' } : { at: 1_000, source: 'won' }
    );
    expect(getAcquisition(progress, elf)).toEqual({ at: 2_000, source: 'bought' });
  });

  it('starter cards and duels with a borrowed deck have no acquisition date', () => {
    // Arrange
    const starterCard = getStarterDeckRecords(loadFMProgress('Leo', 5))[0];
    // Act
    const { progress } = recordFMDuel('Leo', 'teana', rankOf(3), { ownDeck: false, now: 1_000 });
    // Assert
    expect(getAcquisition(progress, starterCard)).toBeNull();
    expect(progress.acquired).toBeUndefined();
  });

  it('refuses a purchase without enough chips and saves nothing', () => {
    loadFMProgress('Leo', 5);
    const { result, progress } = buyFMCard('Leo', findFMCardByName('Mystical Elf')!);
    expect(result).toMatchObject({ ok: false, reason: 'NOT_ENOUGH' });
    expect(progress.starchips).toBe(0);
  });

  it('migrates an old save: the balance becomes the earned total and a chest is created', () => {
    localStorage.setItem('ygo_fm_progress_leo', JSON.stringify({ starchips: 12, duels: {} }));
    const progress = loadFMProgress('Leo', 3);
    expect(progress.earnedStarchips).toBe(12);
    expect(progress.starterDeck).toHaveLength(40);
  });

  it('recovers from corrupted storage', () => {
    localStorage.setItem('ygo_fm_progress_leo', '{bad');
    expect(loadFMProgress('Leo', 4).starchips).toBe(0);
  });
});
