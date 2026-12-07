import { get, onDisconnect, onValue, ref, remove, runTransaction, serverTimestamp, set, update } from 'firebase/database';
import type { CardData } from '@duel/duel-types';
import { createFMPvPMatch, type FMMatchState } from '@duel/forbidden-memories/session';
import { ensureOnlineUser, onlineDatabase } from './firebase';
import {
  cleanName,
  decodeDeck,
  encodeDeck,
  encodeMatch,
  generateRoomCode,
  parseRoom,
  toHostSide,
  type OnlineRole,
  type OnlineRoom,
} from './roomProtocol';

/** Firebase side of online duels: create, join, watch and play a room. */

const roomRef = (code: string) => ref(onlineDatabase(), `rooms/${code}`);

export interface OnlineSession {
  code: string;
  uid: string;
  role: OnlineRole;
}

/** Marks this browser as present; the mark goes away by itself when the tab closes. */
const markPresent = async (code: string, uid: string): Promise<void> => {
  const presence = ref(onlineDatabase(), `rooms/${code}/presence/${uid}`);
  await set(presence, true);
  await onDisconnect(presence).remove();
};

export const createRoom = async (nickname: string, deck: CardData[]): Promise<OnlineSession> => {
  const user = await ensureOnlineUser();
  // A few tries in the unlikely case the code is taken.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = generateRoomCode();
    const result = await runTransaction(roomRef(code), (current) =>
      current === null
        ? { hostUid: user.uid, hostName: cleanName(nickname), hostDeck: encodeDeck(deck), status: 'waiting', version: 0, createdAt: serverTimestamp() }
        : undefined
    );
    if (result.committed) {
      await markPresent(code, user.uid);
      // A room nobody joined disappears when its creator leaves.
      await onDisconnect(roomRef(code)).remove();
      return { code, uid: user.uid, role: 'host' };
    }
  }
  throw new Error('Não foi possível criar a sala. Tente de novo.');
};

export const joinRoom = async (code: string, nickname: string, deck: CardData[]): Promise<OnlineSession> => {
  const user = await ensureOnlineUser();
  const snapshot = await get(roomRef(code));
  const room = parseRoom(code, snapshot.val());
  if (!room) throw new Error('Sala não encontrada. Confira o código.');
  if (room.hostUid === user.uid) return { code, uid: user.uid, role: 'host' };
  if (room.guestUid === user.uid) {
    await markPresent(code, user.uid);
    return { code, uid: user.uid, role: 'guest' };
  }
  if (room.guestUid) throw new Error('Essa sala já está cheia.');
  await update(roomRef(code), { guestUid: user.uid, guestName: cleanName(nickname), guestDeck: encodeDeck(deck) });
  await markPresent(code, user.uid);
  return { code, uid: user.uid, role: 'guest' };
};

/** Calls back with every change of the room (null when it is gone). */
export const watchRoom = (code: string, onRoom: (room: OnlineRoom | null) => void): (() => void) =>
  onValue(roomRef(code), (snapshot) => onRoom(parseRoom(code, snapshot.val())), () => onRoom(null));

/** Host only: deals the match once both decks are in. */
export const startOnlineMatch = async (session: OnlineSession, room: OnlineRoom, imageCatalog: CardData[]): Promise<void> => {
  if (session.role !== 'host' || !room.guestDeck || room.state) return;
  const match = createFMPvPMatch({
    host: { nickname: room.hostName, deck: decodeDeck(room.hostDeck) },
    guest: { nickname: room.guestName ?? 'Duelista', deck: decodeDeck(room.guestDeck) },
    seed: (Date.now() ^ Math.floor(Math.random() * 0xffff)) >>> 0,
    imageCatalog,
  });
  // The room now outlives a dropped connection: the duel can be resumed.
  await onDisconnect(roomRef(session.code)).cancel();
  await markPresent(session.code, session.uid);
  await update(roomRef(session.code), { status: 'playing', state: encodeMatch(match), version: 1, by: session.uid });
};

/** Publishes the match after one of this player's moves (view = this player's side). */
export const publishMatch = async (session: OnlineSession, view: FMMatchState, version: number): Promise<void> => {
  await update(roomRef(session.code), { state: encodeMatch(toHostSide(view, session.role)), version, by: session.uid });
};

/** Leaves the room; the last one out (or the host of a room still waiting) deletes it. */
export const leaveRoom = async (session: OnlineSession): Promise<void> => {
  await remove(ref(onlineDatabase(), `rooms/${session.code}/presence/${session.uid}`));
  const snapshot = await get(roomRef(session.code));
  const room = parseRoom(session.code, snapshot.val());
  const hostLeavesLobby = room?.status === 'waiting' && session.role === 'host';
  if (room && (room.presence.length === 0 || hostLeavesLobby)) await remove(roomRef(session.code));
};
