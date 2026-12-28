// Where the old maps lead, and which parts of the reef need help. Positions are rough: each one settles on the nearest open ground.
export const MAPS = [
  { k: 'm1', x: 66, z: 112, n: 'A map from a bottle', where: 'A bottle on the beach', clue: 'Walk east along the south beach, to where the green begins.', got: 'Camp flag', icon: 'flag', give: { pearl: 1, cloth: 2 }, flag: 't_flag', from: 'bottle' },
  { k: 'm2', x: -132, z: 60, n: 'A map with a tea stain', where: 'Another bottle, days later', clue: 'The west beach, where you can hear the grotto breathe.', got: 'Smugglers’ curry', icon: 'curry', give: { pearl: 1 }, flag: 'r_curry', from: 'bottle' },
  { k: 'm3', x: 146, z: 24, n: 'The rowboat’s map', where: 'In the sunken rowboat', clue: 'They rowed for the east point, and walked the rest.', got: 'Ship’s wheel', icon: 'wheel', give: { pearl: 1 }, flag: 't_wheel' },
  { k: 'm4', x: -14, z: 22, n: 'The map in the jar', where: 'In the old jars on the reef', clue: 'Below the falls, where the fresh water sleeps.', got: 'Gramophone', icon: 'gram', give: { pearl: 1 }, flag: 't_gram' },
  { k: 'm5', x: 18, z: 60, n: 'The captain’s own map', where: 'With the ship’s log', clue: 'Halfway from the falls to the south beach, under the trees.', got: 'Captain’s paella', icon: 'paella', give: { pearl: 2 }, flag: 'r_paella' },
  { k: 'm6', x: 84, z: -50, n: 'The map from the chest', where: 'In the smuggler’s chest', clue: 'Climb past the lookout until there is no more up.', got: 'A purse of pearls', icon: 'pearl', give: { pearl: 4 } },
  { k: 'm7', x: -136, z: -70, n: 'Grumble’s last meal', where: 'In Old Grumble’s belly', clue: 'Above the false light, on the highest ledge a goat would try.', got: 'Six fine floats', icon: 'float', give: { float: 6, pearl: 2 } },
  { k: 'm8', x: -26, z: 188, n: 'Tavita’s old map', where: 'A gift from a good friend', clue: 'Out in the lagoon, on the white sand between two towers.', got: 'Grandfather’s pearls', icon: 'pearl', give: { pearl: 5 }, wet: true, flag: 'm_grand' },
];
export const PATCHES = [
  { k: 'h1', x: 14, z: 176, n: 'The near garden', where: 'Just off the camp beach', fish: ['sergeant', 'butterfly', 'tang'] },
  { k: 'h2', x: -92, z: 176, n: 'The west garden', where: 'In the lagoon, towards the grotto', fish: ['tang', 'angel', 'butterfly'] },
  { k: 'h3', x: 112, z: 172, n: 'The channel garden', where: 'By the blue channel, southeast', fish: ['anthias', 'parrot', 'sergeant'] },
  { k: 'h4', x: 34, z: 258, n: 'The tower garden', where: 'Between the outer towers, due south', fish: ['anthias', 'angel', 'tang'] },
  { k: 'h5', x: -150, z: 236, n: 'The far garden', where: 'Out on the western reef', fish: ['parrot', 'anthias', 'butterfly'] },
];
