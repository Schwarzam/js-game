// Shared geometry: the server uses these rectangles for collision and the client draws them.
const arenaMap = {
  width: 1350,
  height: 814,
  healPoint: { x: 675, y: 555, size: 72, amount: 30, cooldown: 8000 },
  obstacles: [
    { x: 285, y: 195, width: 115, height: 125 },
    { x: 950, y: 195, width: 115, height: 125 },
    { x: 285, y: 500, width: 115, height: 125 },
    { x: 950, y: 500, width: 115, height: 125 },
    { x: 565, y: 335, width: 220, height: 145 }
  ],
  spawns: [
    { x: 140, y: 130 }, { x: 1210, y: 685 },
    { x: 1210, y: 130 }, { x: 140, y: 685 },
    { x: 675, y: 100 }, { x: 675, y: 715 },
    { x: 130, y: 410 }, { x: 1220, y: 410 },
    { x: 455, y: 115 }, { x: 895, y: 700 }
  ]
};

if (typeof module !== 'undefined' && module.exports) module.exports = arenaMap;
