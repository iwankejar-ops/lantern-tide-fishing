// The lake's fish. depth is the zone they favour (0 surface .. 1 lakebed),
// pull is how hard they fight, dash/diver/jumper give each species a habit
// the angler has to answer during the reel-in, not just a bigger number.
export const SPECIES = [
  { id: 'minnow',  name: 'Ember Minnow',    depth: 0.12, kg: [0.05, 0.3],  value: 2,   pull: 0.25, habit: 'calm',   body: '#e8a04c', fin: '#c46a2a', rarity: 0.30 },
  { id: 'perch',   name: 'Reed Perch',      depth: 0.30, kg: [0.3, 1.1],   value: 6,   pull: 0.45, habit: 'dasher', body: '#7fae56', fin: '#4d7a34', rarity: 0.24 },
  { id: 'bream',   name: 'Copper Bream',    depth: 0.48, kg: [0.8, 2.4],   value: 11,  pull: 0.55, habit: 'calm',   body: '#c98a4b', fin: '#96602c', rarity: 0.17 },
  { id: 'trout',   name: 'Mist Trout',      depth: 0.38, kg: [0.6, 2.0],   value: 16,  pull: 0.75, habit: 'jumper', body: '#9db8c4', fin: '#5f8296', rarity: 0.12 },
  { id: 'pike',    name: 'Lantern Pike',    depth: 0.55, kg: [1.5, 4.5],   value: 26,  pull: 0.95, habit: 'dasher', body: '#5d8a6a', fin: '#33573f', rarity: 0.08 },
  { id: 'catfish', name: 'Mudbell Catfish', depth: 0.88, kg: [2.0, 7.0],   value: 34,  pull: 1.05, habit: 'diver',  body: '#6a6f8e', fin: '#40445e', rarity: 0.05 },
  { id: 'koi',     name: 'Dawn Koi',        depth: 0.22, kg: [1.0, 3.0],   value: 55,  pull: 0.8,  habit: 'jumper', body: '#f2e3c9', fin: '#d96f4e', rarity: 0.025 },
  { id: 'glow',    name: 'Glowfin',         depth: 0.78, kg: [0.4, 1.2],   value: 80,  pull: 0.9,  habit: 'dasher', body: '#7fe3d0', fin: '#2ea89a', rarity: 0.012, night: true },
  { id: 'elder',   name: 'Old Lanternback', depth: 0.95, kg: [6.0, 12.0],  value: 150, pull: 1.45, habit: 'diver',  body: '#4a5d8a', fin: '#2c3a5c', rarity: 0.003, night: true },
];

// Pick a species for a lure resting at `depth` (0..1). Nearer zones and
// rarer fish win by weight; night fish only stir after dark or in rain.
export function pickSpecies(rng, depth, dark, raining) {
  let total = 0;
  const weights = SPECIES.map((s) => {
    if (s.night && !dark && !raining) return 0;
    const zone = Math.exp(-Math.pow((s.depth - depth) / 0.22, 2));
    const w = s.rarity * (0.15 + zone) * (raining && s.depth < 0.4 ? 1.8 : 1);
    total += w;
    return w;
  });
  let roll = rng() * total;
  for (let i = 0; i < SPECIES.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return SPECIES[i];
  }
  return SPECIES[0];
}

export function rollWeight(rng, species) {
  const [lo, hi] = species.kg;
  // Skew small: a fish near the top of its range should feel earned.
  return lo + (hi - lo) * Math.pow(rng(), 1.6);
}
