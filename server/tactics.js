const arenaMap = require('../frontend/public/map');

const PLANT_MS = 2200;
const DEFUSE_MS = 3200;
const BOMB_MS = 35000;
const ROUND_MS = 180000;
const RESPAWN_MS = 3500;

function segmentHitsBox(x1, y1, x2, y2, box) {
  let low = 0, high = 1;
  const dx = x2 - x1, dy = y2 - y1;
  for (const [start, delta, min, max] of [
    [x1, dx, box.x, box.x + box.width],
    [y1, dy, box.y, box.y + box.height]
  ]) {
    if (!delta) { if (start < min || start > max) return false; continue; }
    const a = (min - start) / delta, b = (max - start) / delta;
    low = Math.max(low, Math.min(a, b));
    high = Math.min(high, Math.max(a, b));
    if (low > high) return false;
  }
  return high >= 0 && low <= 1;
}

function clearSight(from, to, map = arenaMap) {
  return !map.obstacles.some(box => segmentHitsBox(from.x, from.y, to.x, to.y, box));
}

function near(player, point, radius) {
  return Math.hypot(player.pos.x - point.x, player.pos.y - point.y) <= radius;
}

function validRules(input) {
  return {
    mode: input && input.mode === 'bomb' ? 'bomb' : 'elimination',
    respawn: !!(input && input.respawn && input.mode !== 'bomb'),
    map: input && Object.prototype.hasOwnProperty.call(arenaMap.maps, input.map) ? input.map : 'dust2'
  };
}

function assignTeams(game) {
  let index = 0;
  for (const player of Object.values(game.players)) {
    player.team = index++ % 2 === 0 ? 'attack' : 'defend';
  }
}

function startMatch(game, now = Date.now()) {
  const map = arenaMap.maps[game.rules.map] || arenaMap;
  game.startedAt = now;
  game.bomb = game.rules.mode === 'bomb' ? { status: 'carried', carrier: null, site: null, x: null, y: null, endsAt: null, interaction: null } : null;
  game.grenades = [];
  if (game.bomb) {
    assignTeams(game);
    const nextSpawn = { attack: 0, defend: 1 };
    for (const player of Object.values(game.players)) {
      player.pos = { ...map.spawns[nextSpawn[player.team]] };
      nextSpawn[player.team] += 2;
    }
    game.bomb.carrier = Object.keys(game.players).find(id => game.players[id].team === 'attack');
  } else {
    Object.values(game.players).forEach((player, index) => {
      player.pos = { ...map.spawns[index % map.spawns.length] };
    });
  }
  for (const player of Object.values(game.players)) {
    player.grenades = { flash: 1, smoke: 1 };
    player.kills = 0;
    player.deaths = 0;
    player.respawnAt = 0;
  }
}

function updateRespawns(game, now = Date.now()) {
  if (!game.rules.respawn || game.rules.mode !== 'elimination') return [];
  const map = arenaMap.maps[game.rules.map] || arenaMap;
  const revived = [];
  for (const [id, player] of Object.entries(game.players)) {
    if (!player.dead || !player.respawnAt || now < player.respawnAt) continue;
    player.pos = { ...map.spawns[(player.deaths + Object.keys(game.players).indexOf(id)) % map.spawns.length] };
    player.health = 100;
    player.dead = false;
    player.respawnAt = 0;
    player.vel = { x: 0, y: 0 };
    game.alive[id] = 0;
    revived.push(id);
  }
  return revived;
}

function throwGrenade(game, id, input, now = Date.now()) {
  const map = arenaMap.maps[game.rules.map] || arenaMap;
  const player = game.players[id];
  if (!player || player.dead || !input || !['flash', 'smoke'].includes(input.type) || !player.grenades[input.type]) return null;
  if (!Number.isFinite(input.x) || !Number.isFinite(input.y)) return null;
  const dx = input.x - player.pos.x, dy = input.y - player.pos.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 1) return null;
  const reach = Math.min(distance, 400);
  const end = { x: Math.max(20, Math.min(map.width - 20, player.pos.x + dx / distance * reach)),
    y: Math.max(20, Math.min(map.height - 20, player.pos.y + dy / distance * reach)) };
  // A grenade lands at the first piece of cover along its path.
  let point = end;
  if (!clearSight(player.pos, end, map)) {
    for (let step = 1; step <= 40; step++) {
      const candidate = { x: player.pos.x + (end.x - player.pos.x) * step / 40,
        y: player.pos.y + (end.y - player.pos.y) * step / 40 };
      if (!clearSight(player.pos, candidate, map)) break;
      point = candidate;
    }
  }
  player.grenades[input.type]--;
  const grenade = { id: game.nextGrenadeId++, type: input.type, x: point.x, y: point.y,
    activatesAt: now + 850, expiresAt: now + (input.type === 'smoke' ? 9000 : 1400), activated: false };
  game.grenades.push(grenade);
  return grenade;
}

function tickGrenades(game, now = Date.now()) {
  const map = arenaMap.maps[game.rules.map] || arenaMap;
  const flashes = [];
  for (const grenade of game.grenades) {
    if (grenade.activated || now < grenade.activatesAt) continue;
    grenade.activated = true;
    if (grenade.type !== 'flash') continue;
    for (const [id, player] of Object.entries(game.players)) {
      if (player.dead || !near(player, grenade, 480) || !clearSight(player.pos, grenade, map)) continue;
      const distance = Math.hypot(player.pos.x - grenade.x, player.pos.y - grenade.y);
      flashes.push({ id, duration: Math.round(600 + (1 - distance / 480) * 1700) });
    }
  }
  game.grenades = game.grenades.filter(item => now < item.expiresAt);
  return flashes;
}

function interactBomb(game, id, pressed, now = Date.now()) {
  const map = arenaMap.maps[game.rules.map] || arenaMap;
  if (!game.bomb || game.gameOver) return false;
  const player = game.players[id], bomb = game.bomb;
  if (!player || player.dead) return false;
  if (!pressed) {
    if (bomb.interaction?.id === id) bomb.interaction = null;
    return true;
  }
  if (bomb.status === 'carried' && bomb.carrier === id && player.team === 'attack') {
    const site = map.bombSites.find(point => near(player, point, point.radius));
    if (!site) return false;
    bomb.interaction = { id, type: 'plant', site: site.id, startedAt: now, endsAt: now + PLANT_MS };
    return true;
  }
  if (bomb.status === 'dropped' && player.team === 'attack' && near(player, bomb, 55)) {
    bomb.carrier = id;
    bomb.status = 'carried';
    bomb.x = bomb.y = null;
    return true;
  }
  if (bomb.status === 'planted' && player.team === 'defend' && near(player, bomb, 65)) {
    bomb.interaction = { id, type: 'defuse', startedAt: now, endsAt: now + DEFUSE_MS };
    return true;
  }
  return false;
}

function tickBomb(game, now = Date.now()) {
  const map = arenaMap.maps[game.rules.map] || arenaMap;
  const bomb = game.bomb;
  if (!bomb) return null;
  const action = bomb.interaction;
  if (action) {
    const player = game.players[action.id];
    const site = map.bombSites.find(point => point.id === action.site);
    const valid = player && !player.dead && (action.type === 'plant'
      ? bomb.status === 'carried' && bomb.carrier === action.id && site && near(player, site, site.radius)
      : bomb.status === 'planted' && near(player, bomb, 65));
    if (!valid) bomb.interaction = null;
    else if (now >= action.endsAt) {
      if (action.type === 'plant') {
        bomb.status = 'planted'; bomb.site = site.id; bomb.x = player.pos.x; bomb.y = player.pos.y;
        bomb.endsAt = now + BOMB_MS; bomb.carrier = null;
      } else { bomb.status = 'defused'; return 'defend'; }
      bomb.interaction = null;
    }
  }
  if (bomb.status === 'planted' && now >= bomb.endsAt) { bomb.status = 'exploded'; return 'attack'; }
  return null;
}

module.exports = { validRules, startMatch, updateRespawns, throwGrenade, tickGrenades, interactBomb, tickBomb, near, clearSight, ROUND_MS, RESPAWN_MS };
