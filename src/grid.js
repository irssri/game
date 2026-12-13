// District grid shared by the layout, the campaign and the simulation tests.
export const BLOCK = 30
export const HALF = 8 // lots per side from the centre
export const LIMIT = HALF * BLOCK + 8

// Meridian Avenue replaces one column of lots: a 42 m boulevard between
// building faces, with an elevated expressway over its median.
export const AVENUE = -3
export const AVENUE_X = (AVENUE + 0.5) * BLOCK
export const DECK = { y: 10.4, top: 11.6, half: 7 }
