import type { CSSProperties } from 'react';

/**
 * Readability zoom per screen (user feedback, 2026-12-06: the menu needed ~150% and the
 * duel HUD ~120% browser zoom to be readable on a 1366x768 notebook).
 * Applied with CSS `zoom` to the UI layers only, never to the 3D canvases, so the
 * arena and backdrops keep their native resolution.
 */
export const MENU_UI_ZOOM = 1.5;
export const DUEL_HUD_ZOOM = 1.2;
/** Login card: slightly less than the menu so the whole card fits a 768px-tall screen. */
export const AUTH_UI_ZOOM = 1.4;

export const uiZoom = (zoom: number): CSSProperties => ({ zoom });
