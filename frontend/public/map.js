// Shared top-down arena geometry. Every solid shape blocks movement, bullets, and sight.
const arenaMap = {
  id: 'dust2', name: 'Dust II',
  width: 1900,
  height: 1200,
  healPoint: { x: 950, y: 610, size: 72, amount: 30, cooldown: 8000 },
  bombSites: [
    { id: 'A', x: 1585, y: 285, radius: 82 },
    { id: 'B', x: 315, y: 285, radius: 82 }
  ],
  // A/B plazas, mid, lower tunnels, short connectors, and the outer long route.
  // kind changes only the drawing; collision treats every rectangle as solid.
  obstacles: [
    { x: 545, y: 170, width: 240, height: 270, kind: 'building' },
    { x: 545, y: 550, width: 240, height: 235, kind: 'building' },
    { x: 545, y: 880, width: 240, height: 155, kind: 'building' },
    { x: 1115, y: 170, width: 240, height: 270, kind: 'building' },
    { x: 1115, y: 550, width: 240, height: 235, kind: 'building' },
    { x: 1115, y: 880, width: 240, height: 155, kind: 'building' },
    { x: 80, y: 485, width: 165, height: 55, kind: 'wall' },
    { x: 390, y: 485, width: 45, height: 55, kind: 'wall' },
    { x: 80, y: 795, width: 165, height: 55, kind: 'wall' },
    { x: 390, y: 795, width: 45, height: 55, kind: 'wall' },
    { x: 1465, y: 485, width: 45, height: 55, kind: 'wall' },
    { x: 1655, y: 485, width: 165, height: 55, kind: 'wall' },
    { x: 1465, y: 795, width: 45, height: 55, kind: 'wall' },
    { x: 1655, y: 795, width: 165, height: 55, kind: 'wall' },
    { x: 790, y: 440, width: 86, height: 40, kind: 'wall' },
    { x: 1024, y: 440, width: 86, height: 40, kind: 'wall' },
    { x: 790, y: 800, width: 86, height: 40, kind: 'wall' },
    { x: 1024, y: 800, width: 86, height: 40, kind: 'wall' },
    { x: 85, y: 95, width: 110, height: 90, kind: 'building' },
    { x: 442, y: 75, width: 80, height: 100, kind: 'building' },
    { x: 1380, y: 75, width: 85, height: 95, kind: 'building' },
    { x: 1745, y: 95, width: 75, height: 120, kind: 'building' },
    { x: 90, y: 910, width: 100, height: 95, kind: 'building' },
    { x: 1715, y: 930, width: 100, height: 95, kind: 'building' },
    { x: 170, y: 238, width: 72, height: 68, kind: 'crate' },
    { x: 420, y: 320, width: 64, height: 64, kind: 'crate' },
    { x: 1415, y: 330, width: 68, height: 68, kind: 'crate' },
    { x: 1695, y: 230, width: 72, height: 72, kind: 'crate' },
    { x: 830, y: 540, width: 62, height: 72, kind: 'crate' },
    { x: 1010, y: 685, width: 65, height: 68, kind: 'crate' },
    { x: 910, y: 295, width: 70, height: 66, kind: 'crate' },
    { x: 905, y: 905, width: 70, height: 60, kind: 'crate' },
    { x: 235, y: 640, width: 72, height: 70, kind: 'crate' },
    { x: 1590, y: 640, width: 72, height: 70, kind: 'crate' },
    { x: 415, y: 960, width: 65, height: 65, kind: 'crate' },
    { x: 1420, y: 960, width: 65, height: 65, kind: 'crate' }
  ],
  // Alternating T and CT spawns match the alternating team assignment in bomb mode.
  spawns: [
    { x: 900, y: 1090 }, { x: 900, y: 105 },
    { x: 1030, y: 1090 }, { x: 1030, y: 105 },
    { x: 820, y: 1080 }, { x: 820, y: 130 },
    { x: 1080, y: 1080 }, { x: 1080, y: 130 },
    { x: 950, y: 1000 }, { x: 950, y: 215 }
  ]
};

const depotMap = {
  id: 'depot', name: 'Depot', width: 1700, height: 1050,
  healPoint: { x: 850, y: 525, size: 72, amount: 30, cooldown: 8000 },
  bombSites: [
    { id: 'A', x: 1390, y: 245, radius: 78 },
    { id: 'B', x: 310, y: 245, radius: 78 }
  ],
  obstacles: [
    { x: 690, y: 190, width: 320, height: 175, kind: 'building' },
    { x: 690, y: 685, width: 320, height: 175, kind: 'building' },
    { x: 365, y: 335, width: 180, height: 265, kind: 'building' },
    { x: 1155, y: 450, width: 180, height: 260, kind: 'building' },
    { x: 150, y: 460, width: 150, height: 40, kind: 'wall' },
    { x: 545, y: 460, width: 145, height: 40, kind: 'wall' },
    { x: 1010, y: 540, width: 145, height: 40, kind: 'wall' },
    { x: 1335, y: 540, width: 190, height: 40, kind: 'wall' },
    { x: 540, y: 885, width: 150, height: 38, kind: 'wall' },
    { x: 1010, y: 130, width: 145, height: 38, kind: 'wall' },
    { x: 225, y: 700, width: 62, height: 60, kind: 'crate' },
    { x: 405, y: 815, width: 58, height: 60, kind: 'crate' },
    { x: 1300, y: 170, width: 58, height: 64, kind: 'crate' },
    { x: 1485, y: 300, width: 65, height: 65, kind: 'crate' },
    { x: 780, y: 430, width: 65, height: 65, kind: 'crate' },
    { x: 940, y: 560, width: 62, height: 62, kind: 'crate' },
    { x: 580, y: 615, width: 55, height: 55, kind: 'crate' }
  ],
  spawns: [
    { x: 850, y: 950 }, { x: 850, y: 90 },
    { x: 950, y: 950 }, { x: 950, y: 90 },
    { x: 760, y: 955 }, { x: 760, y: 100 },
    { x: 1040, y: 955 }, { x: 1040, y: 100 },
    { x: 850, y: 1020 }, { x: 850, y: 155 }
  ]
};

const arenaMaps = { dust2: arenaMap, depot: depotMap };
Object.defineProperty(arenaMap, 'maps', { value: arenaMaps });

if (typeof module !== 'undefined' && module.exports) module.exports = arenaMap;
