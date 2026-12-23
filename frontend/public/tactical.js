let tacticalState = null;
let visionShade = null;
let tacticalMarks = null;
let tacticalElapsed = 0;
let flashUntil = 0;
let serverClockOffset = 0;
let bombHeld = false;

const flashButton = document.getElementById('flashButton');
const smokeButton = document.getElementById('smokeButton');
const interactButton = document.getElementById('interactButton');

function resetTactical() {
  tacticalState = null;
  visionShade = null;
  tacticalMarks = null;
  flashUntil = 0;
  bombHeld = false;
  document.getElementById('flashOverlay').hidden = true;
  document.getElementById('objectiveHud').textContent = '';
}

function setupTactical() {
  tacticalMarks = new PIXI.Graphics();
  visionShade = new PIXI.Graphics();
  worldLayer.addChild(tacticalMarks, visionShade);
  tacticalElapsed = 0;
}

function aimPoint() {
  const own = latestGameState?.[myID];
  if (!own) return null;
  if (Number.isFinite(mousePos.x) && Number.isFinite(mousePos.y)) return { x: mousePos.x, y: mousePos.y };
  return { x: own.pos.x + 400, y: own.pos.y };
}

function useGrenade(type) {
  if (gameScreen.hidden || playerDead || !app) return;
  const point = aimPoint();
  if (point) socket.emit('throwGrenade', { type, ...point });
}

function setBombHeld(pressed) {
  if (bombHeld === pressed) return;
  bombHeld = pressed;
  if (gameScreen.hidden || !app) return;
  socket.emit('bombInteract', pressed);
}

flashButton.addEventListener('click', () => useGrenade('flash'));
smokeButton.addEventListener('click', () => useGrenade('smoke'));
interactButton.addEventListener('pointerdown', event => {
  event.preventDefault();
  interactButton.setPointerCapture?.(event.pointerId);
  setBombHeld(true);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) interactButton.addEventListener(type, () => setBombHeld(false));
window.addEventListener('keydown', event => {
  if (gameScreen.hidden || event.repeat) return;
  if (event.code === 'KeyQ') useGrenade('flash');
  if (event.code === 'KeyG') useGrenade('smoke');
  if (event.code === 'KeyE') { event.preventDefault(); setBombHeld(true); }
});
window.addEventListener('keyup', event => { if (event.code === 'KeyE') setBombHeld(false); });
window.addEventListener('blur', () => setBombHeld(false));

socket.on('tacticalState', state => {
  tacticalState = state;
  serverClockOffset = state.now - Date.now();
});
socket.on('flash', duration => {
  flashUntil = Math.max(flashUntil, performance.now() + duration);
});

function rayBoxDistance(origin, dx, dy, box) {
  let enter = 0, exit = Infinity;
  for (const [start, direction, min, max] of [
    [origin.x, dx, box.x, box.x + box.width],
    [origin.y, dy, box.y, box.y + box.height]
  ]) {
    if (Math.abs(direction) < 0.000001) { if (start < min || start > max) return Infinity; continue; }
    const first = (min - start) / direction, second = (max - start) / direction;
    enter = Math.max(enter, Math.min(first, second));
    exit = Math.min(exit, Math.max(first, second));
    if (enter > exit) return Infinity;
  }
  return enter;
}

function rayCircleDistance(origin, dx, dy, circle) {
  const ox = origin.x - circle.x, oy = origin.y - circle.y;
  const projection = ox * dx + oy * dy;
  const discriminant = projection * projection - (ox * ox + oy * oy - circle.radius * circle.radius);
  if (discriminant < 0) return Infinity;
  const hit = -projection - Math.sqrt(discriminant);
  return hit >= 0 ? hit : 0;
}

function angleDifference(a, b) { return Math.atan2(Math.sin(a - b), Math.cos(a - b)); }
function smokeClouds() {
  return (tacticalState?.grenades || []).filter(item => item.type === 'smoke' && item.activated)
    .map(item => ({ x: item.x, y: item.y, radius: 105 }));
}

function sightDistance(origin, angle, maxDistance) {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  let distance = maxDistance;
  for (const box of arenaMap.obstacles) distance = Math.min(distance, rayBoxDistance(origin, dx, dy, box));
  for (const cloud of smokeClouds()) distance = Math.min(distance, rayCircleDistance(origin, dx, dy, cloud));
  if (dx > 0) distance = Math.min(distance, (arenaMap.width - origin.x) / dx);
  else if (dx < 0) distance = Math.min(distance, -origin.x / dx);
  if (dy > 0) distance = Math.min(distance, (arenaMap.height - origin.y) / dy);
  else if (dy < 0) distance = Math.min(distance, -origin.y / dy);
  return Math.max(0, distance);
}

function canSeeEnemy(opponent) {
  const own = latestGameState?.[myID];
  if (!own || !opponent || opponent.dead) return false;
  const dx = opponent.pos.x - own.pos.x, dy = opponent.pos.y - own.pos.y;
  const range = Math.hypot(dx, dy);
  if (range < 1) return true;
  const aim = Math.atan2(own.mousePos.y - own.pos.y, own.mousePos.x - own.pos.x);
  const angle = Math.atan2(dy, dx);
  const maxRange = Math.abs(angleDifference(angle, aim)) <= Math.PI / 12 ? 760 : 280;
  return range <= maxRange && sightDistance(own.pos, angle, range + 2) >= range - 12;
}

function drawVision() {
  if (!visionShade || !latestGameState?.[myID]) return;
  const own = latestGameState[myID];
  const aim = Math.atan2(own.mousePos.y - own.pos.y, own.mousePos.x - own.pos.x);
  const points = [];
  // Extra rays at cover corners keep the shadows from jumping as the player moves.
  const angles = Array.from({ length: 181 }, (_, index) => -Math.PI + index * Math.PI * 2 / 180);
  for (const box of arenaMap.obstacles) for (const x of [box.x, box.x + box.width]) for (const y of [box.y, box.y + box.height]) {
    const corner = Math.atan2(y - own.pos.y, x - own.pos.x);
    angles.push(corner - 0.002, corner, corner + 0.002);
  }
  for (const edge of [-Math.PI / 12, Math.PI / 12]) angles.push(aim + edge - 0.002, aim + edge, aim + edge + 0.002);
  for (let index = 0; index < angles.length; index++) angles[index] = Math.atan2(Math.sin(angles[index]), Math.cos(angles[index]));
  angles.sort((a, b) => a - b);
  for (const angle of angles) {
    const maxRange = Math.abs(angleDifference(angle, aim)) <= Math.PI / 12 ? 760 : 280;
    const length = sightDistance(own.pos, angle, maxRange);
    points.push((own.pos.x + Math.cos(angle) * length) * geralConstant,
      (own.pos.y + Math.sin(angle) * length) * geralConstant);
  }
  visionShade.clear();
  visionShade.beginFill(0x03080c, 0.94).drawRect(-800 * geralConstant, -800 * geralConstant,
    (arenaMap.width + 1600) * geralConstant, (arenaMap.height + 1600) * geralConstant)
    .beginHole().drawPolygon(points).endHole().endFill();
  visionShade.lineStyle(2 * geralConstant, 0x8ac5c2, 0.15).drawPolygon(points);
}

function drawTacticalMarks() {
  if (!tacticalMarks || !tacticalState) return;
  tacticalMarks.clear();
  const s = geralConstant;
  for (const grenade of tacticalState.grenades) {
    if (grenade.type === 'smoke' && grenade.activated) {
      tacticalMarks.lineStyle(2 * s, 0xa6bcc5, 0.5).beginFill(0xa3aeb6, 0.5)
        .drawCircle(grenade.x * s, grenade.y * s, 105 * s).endFill();
    } else if (!grenade.activated) {
      tacticalMarks.lineStyle(2 * s, grenade.type === 'flash' ? 0xffeab9 : 0xa6bcc5)
        .beginFill(0x25343b).drawCircle(grenade.x * s, grenade.y * s, 10 * s).endFill();
    }
  }
  const bomb = tacticalState.bomb;
  if (bomb && (bomb.status === 'dropped' || bomb.status === 'planted')) {
    tacticalMarks.lineStyle(3 * s, 0xffd177).beginFill(0x9d6732)
      .drawRect((bomb.x - 13) * s, (bomb.y - 10) * s, 26 * s, 20 * s).endFill();
  }
}

function updateTactical(seconds) {
  if (!app || !worldLayer) return;
  tacticalElapsed += seconds;
  if (tacticalElapsed >= 0.08) {
    tacticalElapsed = 0;
    drawVision();
    drawTacticalMarks();
    for (const [id, sprite] of Object.entries(player)) {
      if (id === myID) continue;
      const visible = canSeeEnemy(latestGameState?.[id]);
      sprite.visible = visible;
      sprite.gun.visible = visible && !latestGameState?.[id]?.dead;
      sprite.nameTop.visible = visible;
    }
  }
  const flash = document.getElementById('flashOverlay');
  flash.hidden = performance.now() >= flashUntil;
  if (!flash.hidden) flash.style.opacity = String(Math.min(1, (flashUntil - performance.now()) / 700));
  if (!tacticalState) return;
  const own = latestGameState?.[myID];
  flashButton.disabled = !own?.grenades?.flash || playerDead;
  smokeButton.disabled = !own?.grenades?.smoke || playerDead;
  const bomb = tacticalState.bomb;
  const now = Date.now() + serverClockOffset;
  const inRange = (point, radius) => own && point && Math.hypot(own.pos.x - point.x, own.pos.y - point.y) <= radius;
  const canPlant = bomb?.status === 'carried' && bomb.carrier === myID &&
    arenaMap.bombSites.some(site => inRange(site, site.radius));
  const canCollect = bomb?.status === 'dropped' && own?.team === 'attack' && inRange(bomb, 55);
  const canDefuse = bomb?.status === 'planted' && own?.team === 'defend' && inRange(bomb, 65);
  interactButton.hidden = !(canPlant || canCollect || canDefuse) || playerDead;
  interactButton.textContent = canPlant ? (mobileActive ? 'Hold · Plant' : 'Hold E · Plant')
    : canCollect ? (mobileActive ? 'Pick up bomb' : 'E · Pick up bomb')
    : (mobileActive ? 'Hold · Defuse' : 'Hold E · Defuse');
  const remaining = bomb?.status === 'planted' ? Math.max(0, Math.ceil((bomb.endsAt - now) / 1000))
    : Math.max(0, Math.ceil((tacticalState.startedAt + 180000 - now) / 1000));
  const action = bomb?.interaction;
  const actionProgress = action ? ` · ${action.type.toUpperCase()} ${Math.min(100, Math.round((now - action.startedAt) / (action.endsAt - action.startedAt) * 100))}%` : '';
  document.getElementById('objectiveHud').textContent = bomb
    ? `${own?.team === 'attack' ? 'ATTACK' : 'DEFEND'} · ${bomb.status === 'planted' ? `BOMB ${remaining}s` : `${bomb.status === 'carried' && bomb.carrier === myID ? 'YOU HAVE BOMB' : bomb.status.toUpperCase()} ${remaining}s`}${actionProgress}`
    : tacticalState.rules.respawn ? `RESPAWN · ${remaining}s · ${own?.kills || 0} K` : '';
}
