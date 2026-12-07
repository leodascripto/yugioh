import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CardData } from '@duel/duel-types';
import type { FMMatchState } from '@duel/forbidden-memories/session';
import duelistKingdomCatalog from '../../data/duelist-kingdom-catalog.json';
import { ForbiddenMemoriesFreeDuel, type FMOnlineLink } from '../ForbiddenMemoriesFreeDuel';
import { FMHudStyles } from '../forbidden-memories/FMCardFace';
import { isFirebaseConfigured } from '../../online/firebase';
import { decodeMatch, normalizeRoomCode, toPlayerView, type OnlineRoom } from '../../online/roomProtocol';
import { createRoom, joinRoom, leaveRoom, publishMatch, startOnlineMatch, watchRoom, type OnlineSession } from '../../online/rooms';

const IMAGE_CATALOG = duelistKingdomCatalog as CardData[];

const button = 'rounded-xl border-2 border-amber-600/80 bg-[#2b2115] px-5 py-2.5 font-serif text-sm font-black uppercase tracking-wider text-amber-100 transition hover:border-amber-300 hover:bg-[#48331a] disabled:cursor-not-allowed disabled:opacity-40';

interface FMOnlineDuelProps {
  playerNickname: string;
  playerDeck: CardData[];
  playerDeckName?: string;
  /** Why the active deck was replaced (e.g. not 40 cards). */
  playerDeckNotice?: string;
  onExitToMenu: () => void;
  onHardwareError?: (reason: string) => void;
}

/** Online Forbidden Memories duel: a room with a 6-character code, two people, no CPU. */
export const FMOnlineDuel: React.FC<FMOnlineDuelProps> = ({ playerNickname, playerDeck, playerDeckName, playerDeckNotice, onExitToMenu, onHardwareError }) => {
  const [session, setSession] = useState<OnlineSession | null>(null);
  const [room, setRoom] = useState<OnlineRoom | null>(null);
  const [roomGone, setRoomGone] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const [copied, setCopied] = useState(false);
  const starting = useRef(false);

  useEffect(() => {
    if (!session) return;
    let seen = false;
    return watchRoom(session.code, (next) => {
      if (next) seen = true;
      else if (seen) setRoomGone(true);
      setRoom(next);
    });
  }, [session]);

  // The host deals the match as soon as the guest is in.
  useEffect(() => {
    if (!session || session.role !== 'host' || !room?.guestDeck || room.state || starting.current) return;
    starting.current = true;
    startOnlineMatch(session, room, IMAGE_CATALOG).catch((reason: Error) => {
      starting.current = false;
      setError(`Não foi possível começar: ${reason.message}`);
    });
  }, [session, room]);

  const run = async (action: () => Promise<OnlineSession>) => {
    setWorking(true);
    setError('');
    try {
      setSession(await action());
    } catch (reason) {
      setError(reason instanceof Error ? friendlyError(reason.message) : 'Algo deu errado.');
    } finally {
      setWorking(false);
    }
  };

  const leave = useCallback(() => {
    if (session) void leaveRoom(session).catch(() => undefined);
    onExitToMenu();
  }, [session, onExitToMenu]);

  const remote = useMemo(() => {
    if (!room || !session) return null;
    const hostSide = decodeMatch(room.state);
    return hostSide ? { view: toPlayerView(hostSide, session.role), version: room.version, fromSelf: room.by === session.uid } : null;
  }, [room, session]);

  const publish = useCallback((view: FMMatchState, version: number) => {
    if (!session) return;
    publishMatch(session, view, version).catch(() => setError('Falha ao enviar a jogada. Verifique a conexão.'));
  }, [session]);

  const rivalUid = session && room ? (session.role === 'host' ? room.guestUid : room.hostUid) : null;
  const rivalOnline = Boolean(rivalUid && room?.presence.includes(rivalUid));

  if (!isFirebaseConfigured()) {
    return (
      <Screen>
        <p className="max-w-md text-center text-sm text-stone-300">O online ainda não está configurado neste computador (faltam as variáveis VITE_FIREBASE_* no .env.local).</p>
        <button className={button} onClick={onExitToMenu}>Voltar</button>
      </Screen>
    );
  }

  if (roomGone) {
    return (
      <Screen>
        <p className="font-serif text-xl text-amber-100">A sala foi fechada.</p>
        <button className={button} onClick={onExitToMenu}>Menu</button>
      </Screen>
    );
  }

  if (session && room && remote) {
    const link: FMOnlineLink = {
      remote,
      publish,
      status: `Sala ${session.code} · ${rivalOnline ? 'rival conectado' : 'rival desconectado'}`,
      onLeave: leave,
    };
    return <ForbiddenMemoriesFreeDuel playerNickname={playerNickname} playerDeck={playerDeck} online={link} onExitToMenu={onExitToMenu} onHardwareError={onHardwareError} />;
  }

  if (session) {
    return (
      <Screen>
        <p className="text-[11px] font-black uppercase tracking-[0.4em] text-amber-500">Sala criada</p>
        <p className="text-sm text-stone-300">Passe este código para o seu rival:</p>
        <button
          className="rounded-2xl border-2 border-amber-400 bg-black/60 px-8 py-4 font-mono text-5xl font-black tracking-[0.3em] text-amber-200 shadow-[0_0_40px_rgba(251,191,36,0.2)]"
          title="Copiar código"
          onClick={() => { void navigator.clipboard?.writeText(session.code).then(() => setCopied(true)); }}
        >
          {session.code}
        </button>
        <p className="h-4 text-xs text-emerald-300">{copied ? 'Código copiado.' : ''}</p>
        <p className="animate-pulse text-sm text-stone-400">{room?.guestUid ? `${room.guestName} entrou. Embaralhando...` : 'Esperando o rival entrar...'}</p>
        {error && <p className="text-sm text-rose-300">{error}</p>}
        <button className={button} onClick={leave}>Cancelar</button>
      </Screen>
    );
  }

  const code = normalizeRoomCode(codeInput);
  return (
    <Screen>
      <FMHudStyles />
      <p className="text-[11px] font-black uppercase tracking-[0.4em] text-amber-500">Forbidden Memories · Online</p>
      <h1 className="font-serif text-4xl font-black uppercase tracking-[0.12em] text-amber-100">Duelo Online</h1>
      <p className="text-sm text-stone-400">Deck: <span className="font-bold text-amber-200">{playerDeckName ?? 'Deck ativo'}</span> ({playerDeck.length} cartas)</p>
      {playerDeckNotice && <p className="max-w-md text-center text-xs text-amber-300">{playerDeckNotice}</p>}
      <div className="mt-4 grid w-full max-w-2xl gap-4 sm:grid-cols-2">
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-amber-900/70 bg-black/40 p-5">
          <p className="font-serif text-lg font-black text-amber-100">Criar sala</p>
          <p className="text-center text-xs text-stone-400">Você recebe um código para mandar ao seu amigo.</p>
          <button className={button} disabled={working} onClick={() => void run(() => createRoom(playerNickname, playerDeck))}>Criar</button>
        </div>
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-amber-900/70 bg-black/40 p-5">
          <p className="font-serif text-lg font-black text-amber-100">Entrar com código</p>
          <input
            value={codeInput}
            onChange={(event) => setCodeInput(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter' && code && !working) void run(() => joinRoom(code, playerNickname, playerDeck)); }}
            maxLength={9}
            placeholder="ABC234"
            className="w-44 rounded-xl border border-amber-800 bg-[#1c1917] px-3 py-2 text-center font-mono text-2xl font-black uppercase tracking-[0.25em] text-amber-100 placeholder-stone-700"
          />
          <button className={button} disabled={working || !code} onClick={() => code && void run(() => joinRoom(code, playerNickname, playerDeck))}>Entrar</button>
        </div>
      </div>
      {error && <p className="text-sm text-rose-300">{error}</p>}
      <p className="max-w-lg text-center text-[11px] text-stone-500">Duelo entre amigos: sem Star Chips nem cartas. Cada um usa o próprio deck ativo de 40 cartas.</p>
      <button className={`${button} border-stone-700`} onClick={onExitToMenu}>Voltar</button>
    </Screen>
  );
};

const Screen: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex h-[100dvh] w-full flex-col items-center justify-center gap-3 overflow-y-auto bg-[radial-gradient(ellipse_at_top,#2a1d0f,#080706_70%)] p-6 text-stone-100">{children}</div>
);

const friendlyError = (message: string): string =>
  /permission|PERMISSION_DENIED/i.test(message)
    ? 'O banco recusou o acesso. Confira as regras do Realtime Database e se o login anônimo está ativo.'
    : /network|offline/i.test(message)
    ? 'Sem conexão com o servidor.'
    : message;
