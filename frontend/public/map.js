// Shared geometry: the server uses these rectangles for collision and the client draws them.
const arenaMap = {
  width: 1900,
  height: 1200,
  healPoint: { x: 950, y: 600, size: 72, amount: 30, cooldown: 8000 },
  bombSites: [
    { id: 'A', x: 610, y: 390, radius: 80 },
    { id: 'B', x: 1290, y: 810, radius: 80 }
  ],
  obstacles: [
    { x: 390, y: 245, width: 140, height: 130 },
    { x: 875, y: 225, width: 150, height: 120 },
    { x: 1370, y: 245, width: 140, height: 130 },
    { x: 390, y: 825, width: 140, height: 130 },
    { x: 875, y: 855, width: 150, height: 120 },
    { x: 1370, y: 825, width: 140, height: 130 },
    { x: 665, y: 510, width: 155, height: 180 },
    { x: 1080, y: 510, width: 155, height: 180 }
  ],
  spawns: [
    { x: 170, y: 170 }, { x: 1730, y: 1030 },
    { x: 1730, y: 170 }, { x: 170, y: 1030 },
    { x: 950, y: 130 }, { x: 950, y: 1070 },
    { x: 140, y: 600 }, { x: 1760, y: 600 },
    { x: 570, y: 135 }, { x: 1330, y: 1065 }
  ]
};

if (typeof module !== 'undefined' && module.exports) module.exports = arenaMap;
