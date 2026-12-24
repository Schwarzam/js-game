const assert = require('assert');
const { maps } = require('../frontend/public/map');

const radius = 20;
function checkMap(map) {
  function open(x, y) {
    if (x < radius || y < radius || x > map.width - radius || y > map.height - radius) return false;
    return !map.obstacles.some(box => {
      const nearestX = Math.max(box.x, Math.min(x, box.x + box.width));
      const nearestY = Math.max(box.y, Math.min(y, box.y + box.height));
      return (x - nearestX) ** 2 + (y - nearestY) ** 2 < radius ** 2;
    });
  }

  for (const point of [...map.spawns, ...map.bombSites, map.healPoint]) {
    assert.ok(open(point.x, point.y), `Spawn or objective overlaps cover at ${point.x}, ${point.y}`);
  }

  // Flood fill the same clearance used by the player collision code.
  const step = 10;
  const width = Math.floor(map.width / step) + 1;
  const height = Math.floor(map.height / step) + 1;
  const visited = new Uint8Array(width * height);
  const start = map.spawns[0];
  const queue = [[Math.round(start.x / step), Math.round(start.y / step)]];
  visited[queue[0][1] * width + queue[0][0]] = 1;
  for (let index = 0; index < queue.length; index++) {
    const [x, y] = queue[index];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nextX = x + dx, nextY = y + dy;
      if (nextX < 0 || nextY < 0 || nextX >= width || nextY >= height) continue;
      const key = nextY * width + nextX;
      if (visited[key] || !open(nextX * step, nextY * step)) continue;
      visited[key] = 1;
      queue.push([nextX, nextY]);
    }
  }
  for (const point of [...map.spawns, ...map.bombSites, map.healPoint]) {
    const x = Math.round(point.x / step), y = Math.round(point.y / step);
    assert.ok(visited[y * width + x], `Unreachable objective at ${point.x}, ${point.y}`);
  }
  console.log(`${map.name} routes passed`);
}
for (const map of Object.values(maps)) checkMap(map);
