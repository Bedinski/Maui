// Cooking, perks and pearl upgrades: the numbers behind them, in one place.
export const GROUP = { small: ['tang', 'butterfly', 'sergeant', 'fusilier', 'angel', 'soldier'], firm: ['parrot', 'snapper', 'grouper'], fast: ['trevally', 'mahi', 'barracuda'], crab: ['crab'], lobster: ['lobster'] };
export const GROUPS = { small: 'Small reef fish', firm: 'Firm fish', fast: 'Fast fish', crab: 'Crab', lobster: 'Lobster' };
export const groupOf = k => Object.keys(GROUP).find(g => GROUP[g].includes(k)) || 'small';
// food, water, health for everything that can be eaten
export const FOODS = { coconut: [6, 32, 0], lime: [4, 14, 0], grape: [6, 6, 2], fish: [11, 2, -5], meal: [32, 0, 10], smoked: [48, 0, 12], ceviche: [40, 14, 20], stew: [55, 20, 30], steak: [55, 0, 25], salad: [38, 14, 20], thermidor: [50, 8, 30], feast: [90, 30, 60], skewers: [34, 8, 16], leaf: [52, 10, 26], soup: [48, 24, 28], platter: [95, 30, 70], truffle: [8, 2, 4], curry: [62, 18, 34], paella: [80, 16, 50], truffled: [60, 6, 34] };
export const DISHES = [
  { k: 'ceviche', n: 'Lime ceviche', c: { small: 2, lime: 1 }, perk: 'breath' },
  { k: 'stew', n: 'Coconut stew', c: { firm: 2, coconut: 1 }, perk: 'warm' },
  { k: 'steak', n: 'Seared steak', c: { fast: 2 }, perk: 'swift' },
  { k: 'salad', n: 'Crab and sea grapes', c: { crab: 1, grape: 2 }, perk: 'aim' },
  { k: 'thermidor', n: 'Coconut lobster', c: { lobster: 1, coconut: 1 }, perk: 'eyes' },
  { k: 'feast', n: 'Castaway’s feast', c: { small: 1, firm: 1, fast: 1, lime: 1 }, perk: 'feast', need: 'fish' },
  // Mags teaches these
  { k: 'skewers', n: 'Reef skewers', c: { small: 2, grape: 1 }, perk: 'aim', need: 'r_skewers' },
  { k: 'leaf', n: 'Leaf-baked fish', c: { firm: 1, lime: 1, frond: 1 }, perk: 'warm', need: 'r_leaf' },
  { k: 'soup', n: 'Crab soup', c: { crab: 2, coconut: 1 }, perk: 'eyes', need: 'r_soup' },
  { k: 'platter', n: 'Captain’s platter', c: { prime: 1, lime: 1, grape: 1 }, perk: 'feast', need: 'r_platter' },
  // these were buried in the sand, or need what a good nose digs up
  { k: 'truffled', n: 'Truffled fish', c: { firm: 1, truffle: 1 }, perk: 'swift', need: 'truffle' },
  { k: 'curry', n: 'Smugglers’ curry', c: { firm: 1, crab: 1, coconut: 1 }, perk: 'warm', need: 'r_curry' },
  { k: 'paella', n: 'Captain’s paella', c: { small: 2, crab: 1, lobster: 1 }, perk: 'feast', need: 'r_paella' },
];
// what a good meal does, and for how many seconds
export const PERK_TIME = 480, PERK_MAX = 2;
export const PERKS = {
  breath: { n: 'Big lungs', d: 'Hold your breath 40% longer' }, warm: { n: 'Warm inside', d: 'Dive 8 m deeper before the cold bites' }, swift: { n: 'Quick fins', d: 'Swim 20% faster' },
  aim: { n: 'Steady hand', d: 'Draw faster, and time slows more as you aim' }, eyes: { n: 'Night eyes', d: 'See far further in dark water' }, feast: { n: 'Full of life', d: 'A little of everything' },
};
export const UPGRADES = [
  { k: 'lungs', n: 'Trained lungs', d: '15% more breath', p: [1, 2, 3] },
  { k: 'belt', n: 'Weight belt', d: 'Dive 8 m deeper in comfort', p: [2, 4] },
  { k: 'lamp', n: 'Dive lamp', d: 'Lights the dark and makes corals glow', p: [2] },
  { k: 'barb', n: 'Barbed tip', d: 'Big fish strain the line far less', p: [2] },
  { k: 'bands', n: 'Double bands', d: 'The spear flies further and faster', p: [3] },
  { k: 'knife', n: 'Mags’ good knife', d: 'Every fish gives one more portion', p: [3], need: 'met_mags' },
  { k: 'flame', n: 'Steady flame', d: 'A wider golden moment when you cook dinner', p: [2, 3], need: 'met_mags' },
];
export const COMFORT = ['seats', 'hammock', 'torch', 'rack', 'rain', 'radio', 'chime', 'lights', 'trophy', 'oven', 'pond', 'tank', 'planter', 'rug', 'flag', 'wheel', 'gram', 'idol'];
// everything that changes the diver, folded into one set of numbers
export function mods(up, on, rested) {
  const f = on('feast') ? .6 : 0, k = (p, v) => on(p) ? v : v * f;
  return { breath: 1 + up.lungs * .15 + k('breath', .4) + (rested ? .1 : 0), deep: 18 + up.belt * 8 + k('warm', 8), swim: 1 + k('swift', .2), draw: 1 + k('aim', .6), slow: k('aim', 1), light: Math.max(up.lamp ? 1 : 0, on('eyes') ? 1.25 : 0, f), line: up.barb ? .58 : 1, range: up.bands ? 1.4 : 1 };
}
