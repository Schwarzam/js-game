const arenaMap = require('../frontend/public/map');

module.exports = { gameState, gameLoop, initGame, addPlayer };

function gameState() {
  return {
    gameMode: '', players: {},
    bullets: { numBullets: 0, newBullets: {}, bullets: {} },
    alive: {}, gameOver: false
  };
}

function playerDefault(spawn) {
  return {
    pos: { ...spawn }, vel: { x: 0, y: 0 }, health: 100,
    gunState: {}, lastFire: 0, mousePos: { x: 0, y: 0 }
  };
}

function initGame(playerIdentifier) {
  const state = gameState();
  state.players[playerIdentifier] = playerDefault(arenaMap.spawns[0]);
  return state;
}

function addPlayer(state, playerIdentifier) {
  const spawn = arenaMap.spawns[Object.keys(state.players).length % arenaMap.spawns.length];
  state.players[playerIdentifier] = playerDefault(spawn);
  return state;
}

function blocked(x, y) {
  const radius = 20;
  return arenaMap.obstacles.some(box => {
    const nearestX = Math.max(box.x, Math.min(x, box.x + box.width));
    const nearestY = Math.max(box.y, Math.min(y, box.y + box.height));
    return (x - nearestX) ** 2 + (y - nearestY) ** 2 < radius ** 2;
  });
}

function gameLoop(state) {
  if (!state) return;
  for (const player of Object.values(state.players)) {
    if (player.dead) continue;
    const x = Math.max(20, Math.min(arenaMap.width - 20, player.pos.x + player.vel.x));
    const y = Math.max(20, Math.min(arenaMap.height - 20, player.pos.y + player.vel.y));
    // Resolve each axis separately so players can slide along cover.
    if (!blocked(x, player.pos.y)) player.pos.x = x;
    if (!blocked(player.pos.x, y)) player.pos.y = y;
    player.vel.x = 0;
    player.vel.y = 0;
  }
}
