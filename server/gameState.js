const arenaMap = require('../frontend/public/map');
const { weapons } = require('./weapons');

module.exports = { gameState, gameLoop, initGame, addPlayer, setPlayerLoadout, switchPlayerGun };

function setPlayerLoadout(player, loadout) {
  const catalog = weapons();
  if (!Array.isArray(loadout) || loadout.length !== 2 || loadout[0] === loadout[1] ||
      !loadout.every(id => Object.prototype.hasOwnProperty.call(catalog, id))) return false;
  player.loadout = [...loadout];
  player.activeSlot = 0;
  player.gunState = catalog[loadout[0]];
  return true;
}

function switchPlayerGun(player, slot) {
  if ((slot !== 0 && slot !== 1) || !player.loadout) return false;
  player.activeSlot = slot;
  player.gunState = weapons()[player.loadout[slot]];
  return true;
}

function gameState() {
  return {
    gameMode: '', players: {},
    bullets: { numBullets: 0, newBullets: {}, bullets: {} },
    alive: {}, gameOver: false, rules: { mode: 'elimination', respawn: false, map: 'dust2' },
    bomb: null, grenades: [], nextGrenadeId: 0, startedAt: 0, hostId: null
  };
}

function playerDefault(spawn) {
  return {
    pos: { ...spawn }, vel: { x: 0, y: 0 }, health: 100,
    gunState: {}, loadout: ['scout', 'desert_eagle'], activeSlot: 0,
    lastFire: 0, lastHeal: 0, mousePos: { x: 0, y: 0 },
    team: null, kills: 0, deaths: 0, respawnAt: 0,
    grenades: { flash: 1, smoke: 1 }
  };
}

function initGame(playerIdentifier) {
  const state = gameState();
  state.players[playerIdentifier] = playerDefault(arenaMap.spawns[0]);
  return state;
}

function addPlayer(state, playerIdentifier) {
  const map = arenaMap.maps[state.rules.map] || arenaMap;
  const spawn = map.spawns[Object.keys(state.players).length % map.spawns.length];
  state.players[playerIdentifier] = playerDefault(spawn);
  return state;
}

function blocked(x, y, map) {
  const radius = 20;
  return map.obstacles.some(box => {
    const nearestX = Math.max(box.x, Math.min(x, box.x + box.width));
    const nearestY = Math.max(box.y, Math.min(y, box.y + box.height));
    return (x - nearestX) ** 2 + (y - nearestY) ** 2 < radius ** 2;
  });
}

function gameLoop(state) {
  if (!state) return;
  const map = arenaMap.maps[state.rules.map] || arenaMap;
  for (const player of Object.values(state.players)) {
    if (player.dead) continue;
    const x = Math.max(20, Math.min(map.width - 20, player.pos.x + player.vel.x));
    const y = Math.max(20, Math.min(map.height - 20, player.pos.y + player.vel.y));
    // Resolve each axis separately so players can slide along cover.
    if (!blocked(x, player.pos.y, map)) player.pos.x = x;
    if (!blocked(player.pos.x, y, map)) player.pos.y = y;
    const station = map.healPoint;
    const insideStation = Math.abs(player.pos.x - station.x) <= station.size / 2 && Math.abs(player.pos.y - station.y) <= station.size / 2;
    if (insideStation && player.health < 100 && Date.now() - player.lastHeal >= station.cooldown) {
      player.health = Math.min(100, player.health + station.amount);
      player.lastHeal = Date.now();
    }
    player.vel.x = 0;
    player.vel.y = 0;
  }
}
