import React, { useEffect, useRef, useState } from 'react';
import { TERRAIN_EFFECTS } from '@duel/forbidden-memories/session';

/**
 * Terrain look for the Free Duel, in the spirit of Forbidden Memories, where the
 * whole field changes with the terrain. The 3D arena tints its playmat with
 * `board` and turns its background transparent; FMTerrainField sits BEHIND the
 * canvas (colour and particles around the board, never over the cards). Plus a
 * banner when the terrain changes and a small card with the +500 / -500 types.
 */

type ParticleMotion = 'fall' | 'rise' | 'drift';

interface TerrainTheme {
  label: string;
  /** Colour wash over the field (blended with the 3D scene). */
  wash: string;
  /** Glow at the edges of the field. */
  edge: string;
  /** Accent for the banner and card. */
  accent: string;
  /** Playmat tint passed to the 3D arena. */
  board: number;
  particle: { color: string; size: [number, number]; motion: ParticleMotion; count: number; radius: string };
}

const THEMES: Readonly<Record<string, TerrainTheme>> = {
  forest: {
    label: 'Floresta',
    board: 0x4caf50,
    wash: 'radial-gradient(ellipse at 50% 60%, rgba(46,125,50,0.38), rgba(12,48,18,0.62))',
    edge: 'rgba(56,142,60,0.75)',
    accent: '#7bd389',
    particle: { color: '#6aa84f', size: [6, 11], motion: 'fall', count: 18, radius: '60% 0 60% 0' },
  },
  wasteland: {
    label: 'Terra Devastada',
    board: 0xc47a2c,
    wash: 'radial-gradient(ellipse at 50% 60%, rgba(181,101,29,0.36), rgba(74,38,10,0.62))',
    edge: 'rgba(214,137,50,0.75)',
    accent: '#f0a95a',
    particle: { color: '#d9a066', size: [3, 6], motion: 'drift', count: 26, radius: '50%' },
  },
  mountain: {
    label: 'Montanha',
    board: 0x90a4ae,
    wash: 'radial-gradient(ellipse at 50% 60%, rgba(120,144,156,0.34), rgba(38,50,56,0.62))',
    edge: 'rgba(176,190,197,0.7)',
    accent: '#cfd8dc',
    particle: { color: 'rgba(236,239,241,0.55)', size: [18, 40], motion: 'drift', count: 10, radius: '50%' },
  },
  sogen: {
    label: 'Pradaria (Sogen)',
    board: 0xc0ca33,
    wash: 'radial-gradient(ellipse at 50% 60%, rgba(175,180,43,0.34), rgba(70,82,14,0.6))',
    edge: 'rgba(205,220,57,0.7)',
    accent: '#dce775',
    particle: { color: '#c0ca33', size: [3, 12], motion: 'drift', count: 20, radius: '2px' },
  },
  umi: {
    label: 'Mar (Umi)',
    board: 0x29b6f6,
    wash: 'radial-gradient(ellipse at 50% 60%, rgba(3,155,229,0.36), rgba(1,40,82,0.66))',
    edge: 'rgba(41,182,246,0.75)',
    accent: '#81d4fa',
    particle: { color: 'rgba(179,229,252,0.7)', size: [4, 10], motion: 'rise', count: 22, radius: '50%' },
  },
  yami: {
    label: 'Trevas (Yami)',
    board: 0x7e57c2,
    wash: 'radial-gradient(ellipse at 50% 60%, rgba(94,53,177,0.36), rgba(18,4,36,0.74))',
    edge: 'rgba(149,117,205,0.75)',
    accent: '#b39ddb',
    particle: { color: 'rgba(103,58,183,0.55)', size: [20, 46], motion: 'rise', count: 12, radius: '50%' },
  },
};

const RACE_PT: Readonly<Record<string, string>> = {
  insect: 'Inseto', plant: 'Planta', beast: 'Fera', 'beast-warrior': 'Fera-Guerreiro', zombie: 'Zumbi',
  rock: 'Rocha', dinosaur: 'Dinossauro', dragon: 'Dragão', 'winged beast': 'Fera Alada', thunder: 'Trovão',
  warrior: 'Guerreiro', aqua: 'Aqua', fish: 'Peixe', 'sea serpent': 'Serpente Marinha', fiend: 'Demônio',
  spellcaster: 'Mago', machine: 'Máquina', pyro: 'Piro', fairy: 'Fada',
};

export const getTerrainTheme = (terrain: string | null): TerrainTheme | null =>
  terrain ? THEMES[terrain.toLowerCase()] ?? null : null;

/** "+500: ..." and "-500: ..." lines for a terrain, in Portuguese. */
export const describeTerrain = (terrain: string | null): { up: string; down: string } | null => {
  const effect = terrain ? TERRAIN_EFFECTS[terrain.toLowerCase()] : undefined;
  if (!effect) return null;
  const names = (races: readonly string[]) => races.map((race) => RACE_PT[race] ?? race).join(', ');
  return { up: names(effect.up), down: names(effect.down) };
};

const STYLES = `
@keyframes fmTerrainFall { from { transform: translate3d(0,-10%,0) rotate(0deg); } to { transform: translate3d(40px,115%,0) rotate(320deg); } }
@keyframes fmTerrainRise { from { transform: translate3d(0,110%,0); opacity: 0; } 15% { opacity: 1; } to { transform: translate3d(-20px,-15%,0); opacity: 0; } }
@keyframes fmTerrainDrift { from { transform: translate3d(-10%,0,0); } to { transform: translate3d(110%,-30px,0); } }
@keyframes fmTerrainBanner { 0% { opacity: 0; transform: scale(1.25); letter-spacing: 0.6em; } 15% { opacity: 1; transform: scale(1); letter-spacing: 0.3em; } 80% { opacity: 1; } 100% { opacity: 0; } }
@keyframes fmTerrainWash { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .fm-terrain-particle { animation: none !important; display: none; } }
`;

// Fixed pseudo-random layout, so particles do not jump on every render.
const seeded = (index: number, salt: number): number => {
  const x = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

const Particles: React.FC<{ theme: TerrainTheme }> = ({ theme }) => {
  const { color, size, motion, count, radius } = theme.particle;
  const keyframes = motion === 'fall' ? 'fmTerrainFall' : motion === 'rise' ? 'fmTerrainRise' : 'fmTerrainDrift';
  return (
    <>
      {Array.from({ length: count }, (_, index) => {
        const dimension = size[0] + seeded(index, 1) * (size[1] - size[0]);
        const style: React.CSSProperties = {
          position: 'absolute',
          width: dimension,
          height: motion === 'drift' && radius === '2px' ? dimension * 0.25 : dimension,
          background: color,
          borderRadius: radius,
          filter: dimension > 16 ? 'blur(8px)' : undefined,
          left: motion === 'drift' ? 0 : `${seeded(index, 2) * 100}%`,
          top: motion === 'drift' ? `${seeded(index, 3) * 100}%` : 0,
          animation: `${keyframes} ${7 + seeded(index, 4) * 7}s linear ${-seeded(index, 5) * 14}s infinite`,
          willChange: 'transform',
        };
        return <span key={index} className="fm-terrain-particle" style={style} />;
      })}
    </>
  );
};

/** Colour and particles around the board; render it BEFORE the 3D arena (behind the canvas). */
export const FMTerrainField: React.FC<{ terrain: string | null }> = ({ terrain }) => {
  const theme = getTerrainTheme(terrain);
  if (!theme) return null;
  return (
    <div key={terrain ?? 'none'} className="pointer-events-none absolute inset-0 overflow-hidden bg-[#0c0a09]" aria-hidden="true">
      <style>{STYLES}</style>
      <div className="absolute inset-0" style={{ background: theme.wash, animation: 'fmTerrainWash 900ms ease-out both' }} />
      <div className="absolute inset-0" style={{ boxShadow: `inset 0 0 120px 30px ${theme.edge}`, opacity: 0.4 }} />
      <Particles theme={theme} />
    </div>
  );
};

/** Big name when the terrain changes, as the original announces it. */
export const FMTerrainBanner: React.FC<{ terrain: string | null }> = ({ terrain }) => {
  const [shown, setShown] = useState<string | null>(null);
  const previous = useRef(terrain);
  useEffect(() => {
    if (terrain === previous.current) return;
    previous.current = terrain;
    if (!terrain) return;
    setShown(terrain);
    const timer = window.setTimeout(() => setShown(null), 2400);
    return () => window.clearTimeout(timer);
  }, [terrain]);
  const theme = getTerrainTheme(shown);
  const effect = describeTerrain(shown);
  if (!theme || !effect) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-[54] flex flex-col items-center justify-center" style={{ animation: 'fmTerrainBanner 2400ms ease-out both' }}>
      <style>{STYLES}</style>
      <p className="text-[11px] font-black uppercase tracking-[0.5em] text-stone-200 drop-shadow">Terreno</p>
      <p className="font-serif text-5xl font-black uppercase drop-shadow-[0_4px_18px_rgba(0,0,0,0.9)]" style={{ color: theme.accent }}>{theme.label}</p>
      <p className="mt-2 rounded-full bg-black/70 px-4 py-1 text-xs font-bold text-stone-100">
        +500: {effect.up}{effect.down ? ` · −500: ${effect.down}` : ''}
      </p>
    </div>
  );
};

/** Small always-visible card with the active terrain and its effect. */
export const FMTerrainBadge: React.FC<{ terrain: string | null }> = ({ terrain }) => {
  const theme = getTerrainTheme(terrain);
  const effect = describeTerrain(terrain);
  if (!theme || !effect) {
    return (
      <div className="rounded-lg border border-stone-700/70 bg-black/65 px-2.5 py-1.5 text-[10px] backdrop-blur">
        <p className="font-black uppercase tracking-widest text-stone-400">Terreno: Normal</p>
        <p className="text-stone-500">Nenhum tipo ganha ou perde força.</p>
      </div>
    );
  }
  return (
    <div className="rounded-lg border bg-black/70 px-2.5 py-1.5 text-[10px] backdrop-blur" style={{ borderColor: theme.edge }}>
      <p className="font-black uppercase tracking-widest" style={{ color: theme.accent }}>Terreno: {theme.label}</p>
      <p className="text-emerald-200">+500: {effect.up}</p>
      {effect.down && <p className="text-rose-200">−500: {effect.down}</p>}
    </div>
  );
};
