const initialScreen = document.getElementById('InitialScreen');
const gameScreen = document.getElementById('gameScreen');
const lobby = document.getElementById('lobby');
const insertName = document.getElementById('InsertName');
const gameCodeInput = document.getElementById('gameCodeInput');
const gameCodeDisplay = document.getElementById('gameCodeDisplay');
const lobbyPlayers = document.getElementById('lobbyPlayers');
const startGameButton = document.getElementById('startGame');
const gameNameInput = document.getElementById('gameNameInput');
const menuError = document.getElementById('menuError');
const lobbyError = document.getElementById('lobbyError');
const weaponChoices = document.getElementById('weaponChoices');
const weaponIcons = {
  scout: '<rect x="5" y="17" width="65" height="7" fill="#213431"/><rect x="13" y="12" width="37" height="5" fill="#83aa91"/><rect x="47" y="17" width="27" height="3" fill="#bdd2bd"/><rect x="23" y="24" width="9" height="12" fill="#425c4d"/><rect x="2" y="22" width="15" height="8" fill="#526e5a"/>',
  desert_eagle: '<rect x="17" y="13" width="43" height="13" fill="#253435"/><rect x="20" y="11" width="38" height="7" fill="#c8d0c5"/><rect x="24" y="25" width="11" height="13" fill="#66756b"/><rect x="55" y="17" width="8" height="3" fill="#e6cb88"/>',
  smg: '<rect x="11" y="15" width="50" height="9" fill="#183330"/><rect x="18" y="11" width="28" height="6" fill="#63b495"/><rect x="45" y="18" width="19" height="3" fill="#9de1b9"/><rect x="26" y="24" width="9" height="13" fill="#376957"/><rect x="6" y="22" width="11" height="6" fill="#446d5b"/>',
  shotgun: '<rect x="3" y="17" width="72" height="7" fill="#2d2823"/><rect x="8" y="22" width="21" height="9" fill="#bb8b59"/><rect x="29" y="13" width="21" height="5" fill="#80664b"/><rect x="48" y="15" width="29" height="4" fill="#b6c0b8"/><rect x="34" y="24" width="8" height="12" fill="#5b4431"/>',
  sniper: '<rect x="1" y="18" width="77" height="5" fill="#1b2b2c"/><rect x="28" y="12" width="28" height="5" fill="#acc9b5"/><rect x="38" y="17" width="5" height="3" fill="#59796b"/><rect x="14" y="23" width="17" height="8" fill="#668570"/><rect x="33" y="23" width="8" height="14" fill="#314b43"/><rect x="56" y="17" width="22" height="3" fill="#d5d9c7"/>',
  lmg: '<rect x="4" y="14" width="70" height="11" fill="#233332"/><rect x="17" y="10" width="35" height="6" fill="#91a896"/><rect x="49" y="17" width="28" height="4" fill="#c8d2b9"/><rect x="25" y="25" width="18" height="13" fill="#5a725e"/><rect x="3" y="23" width="16" height="7" fill="#516855"/>',
  plasma: '<rect x="8" y="14" width="60" height="11" fill="#163d40"/><rect x="18" y="10" width="34" height="7" fill="#3fc8bf"/><rect x="51" y="16" width="21" height="6" fill="#a4fff0"/><rect x="24" y="25" width="10" height="12" fill="#327b76"/><rect x="4" y="22" width="16" height="7" fill="#296164"/>'
};
const loadoutSelection = (() => {
  const defaults = ['scout', 'desert_eagle'];
  try {
    const saved = JSON.parse(localStorage.getItem('ouiArenaLoadout'));
    if (Array.isArray(saved) && saved.length === 2 && saved[0] !== saved[1] &&
        saved.every(id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(weaponCatalog, id))) return saved;
  } catch (error) { /* Storage may be unavailable or contain an older selection. */ }
  return defaults;
})();
let targetSlot = 0;

let playerNumber;
let gameCode;
let name;
let myID;
let playerDead = false;
let players = [];
let mousePositionInterval;
function selectedLoadout() { return [...loadoutSelection]; }
function renderWeaponChoices() {
  document.querySelectorAll('.loadout-slot').forEach((button, slot) => {
    button.textContent = `${slot + 1} ${weaponCatalog[loadoutSelection[slot]].label}`;
    button.classList.toggle('active', slot === targetSlot);
    button.setAttribute('aria-pressed', String(slot === targetSlot));
  });
  for (const button of weaponChoices.children) {
    const slot = loadoutSelection.indexOf(button.dataset.gun);
    button.classList.toggle('in-slot', slot !== -1);
    button.classList.toggle('target-slot', slot === targetSlot);
    button.setAttribute('aria-pressed', String(slot !== -1));
    button.querySelector('.weapon-badge').textContent = slot === -1 ? '' : `SLOT ${slot + 1}`;
  }
}
function chooseWeapon(id) {
  const otherSlot = 1 - targetSlot;
  if (loadoutSelection[otherSlot] === id) loadoutSelection[otherSlot] = loadoutSelection[targetSlot];
  loadoutSelection[targetSlot] = id;
  try { localStorage.setItem('ouiArenaLoadout', JSON.stringify(loadoutSelection)); } catch (error) { /* Play without saved preferences. */ }
  renderWeaponChoices();
  renderLoadoutStats();
  if (!lobby.hidden) socket.emit('setLoadout', selectedLoadout());
}
for (const [id, gun] of Object.entries(weaponCatalog)) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'weapon-choice';
  button.dataset.gun = id;
  const icon = document.createElement('span');
  icon.className = 'weapon-icon';
  icon.innerHTML = `<svg viewBox="0 0 80 40" aria-hidden="true" focusable="false">${weaponIcons[id]}</svg>`;
  const label = document.createElement('strong');
  label.textContent = gun.label;
  const role = document.createElement('small');
  role.textContent = gun.role;
  const badge = document.createElement('span');
  badge.className = 'weapon-badge';
  button.append(icon, label, role, badge);
  button.addEventListener('click', () => chooseWeapon(id));
  weaponChoices.appendChild(button);
}
document.querySelectorAll('.loadout-slot').forEach(button => button.addEventListener('click', () => {
  targetSlot = Number(button.dataset.slot);
  renderWeaponChoices();
}));
renderWeaponChoices();
function renderLoadoutStats() {
  const container = document.getElementById('loadoutStats');
  container.replaceChildren();
  selectedLoadout().forEach((id, slot) => {
    const gun = weaponCatalog[id];
    const card = document.createElement('div');
    card.className = 'weapon-stats';
    const title = document.createElement('h3');
    title.textContent = `${slot + 1}. ${gun.label}`;
    const role = document.createElement('p');
    role.textContent = gun.role + (gun.pellets > 1 ? ` · ${gun.pellets} pellets` : '');
    const grid = document.createElement('div');
    grid.className = 'stat-chart';
    const all = Object.values(weaponCatalog);
    const metrics = [
      ['Power', gun.damage * gun.pellets, Math.max(...all.map(item => item.damage * item.pellets))],
      ['Fire rate', 1 / gun.fire_rate, Math.max(...all.map(item => 1 / item.fire_rate))],
      ['Range', gun.range, Math.max(...all.map(item => item.range))],
      ['Speed', gun.bullet_speed, Math.max(...all.map(item => item.bullet_speed))]
    ];
    for (const [label, value, max] of metrics) {
      const stat = document.createElement('div');
      stat.className = 'stat-row';
      const heading = document.createElement('div');
      heading.className = 'stat-heading';
      const title = document.createElement('span');
      title.textContent = label;
      const number = document.createElement('strong');
      number.textContent = label === 'Fire rate' ? `${value.toFixed(1)}/s` : Math.round(value);
      heading.append(title, number);
      const track = document.createElement('div');
      track.className = 'stat-track';
      track.setAttribute('role', 'progressbar');
      track.setAttribute('aria-label', `${gun.label} ${label}`);
      track.setAttribute('aria-valuenow', String(Math.round(value)));
      track.setAttribute('aria-valuemax', String(Math.round(max)));
      const fill = document.createElement('span');
      fill.className = 'stat-fill';
      fill.style.width = `${Math.max(5, value / max * 100)}%`;
      track.appendChild(fill);
      stat.append(heading, track);
      grid.appendChild(stat);
    }
    card.append(title, role, grid);
    container.appendChild(card);
  });
}
renderLoadoutStats();

function renderAvailableRooms(rooms) {
  const container = document.getElementById('availableRooms');
  container.replaceChildren();
  if (!rooms.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-rooms';
    empty.textContent = 'No open rooms yet. Create one to invite friends.';
    container.appendChild(empty);
    return;
  }
  for (const room of rooms) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'available-room';
    const code = document.createElement('strong');
    code.textContent = room.code;
    const count = document.createElement('span');
    count.textContent = `${room.players} / ${room.capacity} · ${arenaMaps[room.map]?.name || 'Dust II'} · ${room.mode === 'bomb' ? 'Bomb' : room.respawn ? 'Respawn' : 'Elimination'} · Join →`;
    button.append(code, count);
    button.addEventListener('click', () => joinRoom(room.code));
    container.appendChild(button);
  }
}
socket.on('availableRooms', renderAvailableRooms);
document.getElementById('refreshRoomsButton').addEventListener('click', () => socket.emit('listRooms'));

function showScreen(screen) {
  [insertName, initialScreen, lobby, gameScreen].forEach(item => item.hidden = item !== screen);
  document.body.classList.toggle('touch-playing', screen === gameScreen && isTouchDevice());
}
function showError(element, message) {
  element.textContent = message;
  element.hidden = !message;
}

try {
  const savedName = localStorage.getItem('ouiArenaName');
  if (savedName) {
    name = savedName;
    gameNameInput.value = savedName;
    showScreen(initialScreen);
  }
} catch (error) { /* Storage may be unavailable in private browsing. */ }
socket.on('connect', () => { if (name) socket.emit('clientName', name); socket.emit('listRooms'); });
if (socket.connected && name) socket.emit('clientName', name);
socket.emit('listRooms');

document.getElementById('nameForm').addEventListener('submit', event => {
  event.preventDefault();
  name = gameNameInput.value.trim();
  if (!name) return gameNameInput.focus();
  try { localStorage.setItem('ouiArenaName', name); } catch (error) { /* Keep playing without storage. */ }
  socket.emit('clientName', name);
  showScreen(initialScreen);
});
document.getElementById('changeNameButton').addEventListener('click', () => { showScreen(insertName); gameNameInput.focus(); });
document.getElementById('newGameButton').addEventListener('click', () => {
  showError(menuError, '');
  socket.emit('newGame');
  socket.emit('setLoadout', selectedLoadout());
  showScreen(lobby);
});
document.getElementById('joinForm').addEventListener('submit', event => {
  event.preventDefault();
  joinRoom(gameCodeInput.value);
});
function joinRoom(roomCode) {
  const code = String(roomCode).trim().toUpperCase();
  if (code.length !== 5) return showError(menuError, 'Enter a 5-character room code.');
  showError(menuError, '');
  socket.emit('joinGame', code);
  socket.emit('setLoadout', selectedLoadout());
  gameCode = code;
  gameCodeDisplay.textContent = code;
  showScreen(lobby);
}
document.getElementById('startGame').addEventListener('click', () => socket.emit('gameStatus', gameCode));
document.getElementById('exitMatchButton').addEventListener('click', backToMenu);
const roomModeInput = document.getElementById('roomMode');
const respawnRuleInput = document.getElementById('respawnRule');
let roomHostId = null;
let selectedMap = 'dust2';
for (const button of document.querySelectorAll('.map-choice')) {
  const map = arenaMaps[button.dataset.map];
  const thumb = button.querySelector('.map-thumb');
  if (!map || !thumb) continue;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${map.width} ${map.height}`);
  const shape = (tag, attributes) => {
    const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    svg.appendChild(element);
  };
  shape('rect', { width: map.width, height: map.height, fill: map.id === 'dust2' ? '#c9a878' : '#728990' });
  for (const box of map.obstacles) shape('rect', {
    x: box.x, y: box.y, width: box.width, height: box.height,
    fill: map.id === 'dust2' ? '#77583b' : '#344e57'
  });
  for (const site of map.bombSites) shape('rect', {
    x: site.x - site.radius, y: site.y - site.radius,
    width: site.radius * 2, height: site.radius * 2,
    fill: site.id === 'A' ? '#c66a50' : '#62a0a8', opacity: 0.85
  });
  thumb.replaceChildren(svg);
}
function sendRoomRules() {
  if (myID !== roomHostId) return;
  socket.emit('setRoomRules', { mode: roomModeInput.value, respawn: respawnRuleInput.checked, map: selectedMap });
}
roomModeInput.addEventListener('change', sendRoomRules);
respawnRuleInput.addEventListener('change', sendRoomRules);
document.querySelectorAll('.map-choice').forEach(button => button.addEventListener('click', () => {
  if (myID !== roomHostId) return;
  selectedMap = button.dataset.map;
  sendRoomRules();
}));
socket.on('roomRules', rules => {
  roomHostId = rules.hostId;
  selectedMap = arenaMaps[rules.map] ? rules.map : 'dust2';
  currentMap = arenaMaps[selectedMap];
  document.querySelectorAll('.map-choice').forEach(button => {
    const active = button.dataset.map === selectedMap;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
    button.disabled = myID !== roomHostId;
  });
  roomModeInput.value = rules.mode;
  respawnRuleInput.checked = !!rules.respawn;
  const bomb = rules.mode === 'bomb';
  roomModeInput.disabled = myID !== roomHostId;
  respawnRuleInput.disabled = bomb || myID !== roomHostId;
  document.getElementById('rulesSummary').textContent = bomb
    ? 'Attackers plant at A or B. Defenders defuse. No respawns.'
    : rules.respawn ? '3 minute match. Most eliminations wins.' : 'Last player standing wins.';
  startGameButton.hidden = myID !== roomHostId;
});
document.getElementById('leaveGameButton').addEventListener('click', backToMenu);
document.getElementById('backToMenuButton').addEventListener('click', backToMenu);
document.querySelectorAll('.slot-button').forEach(button => button.addEventListener('click', () => socket.emit('switchGun', Number(button.dataset.slot))));
document.getElementById('zoomOutButton').addEventListener('click', () => changeZoom(-0.1));
document.getElementById('zoomInButton').addEventListener('click', () => changeZoom(0.1));
document.getElementById('copyCodeButton').addEventListener('click', async event => {
  try {
    await navigator.clipboard.writeText(gameCode);
    event.currentTarget.textContent = 'Copied!';
    setTimeout(() => event.currentTarget.textContent = 'Copy code', 1800);
  } catch (error) {
    showError(lobbyError, 'Could not copy the code. Select it above to share.');
  }
});

function backToMenu() {
  socket.emit('leaveGame');
  stopMobileControls();
  window.removeEventListener('keydown', keysDown);
  window.removeEventListener('keyup', keysUp);
  if (mousePositionInterval) clearInterval(mousePositionInterval);
  mousePositionInterval = null;
  if (app) { app.destroy(true, { children: true, texture: false, baseTexture: false }); app = null; }
  document.getElementById('GAME').replaceChildren();
  document.getElementById('health').replaceChildren();
  document.getElementById('gameResult').hidden = true;
  gameCode = null;
  roomHostId = null;
  selectedMap = 'dust2';
  currentMap = arenaMap;
  players = [];
  playerDead = false;
  player = {};
  bullets = {};
  keys = {};
  lastHealth = {};
  hitEffects = [];
  hitFlash = {};
  worldLayer = null;
  arrowLayer = null;
  enemyArrows = {};
  cameraX = 0;
  cameraY = 0;
  targetCameraX = 0;
  targetCameraY = 0;
  cameraReady = false;
  latestGameState = null;
  if (typeof resetTactical === 'function') resetTactical();
  pointerScreenX = null;
  pointerScreenY = null;
  zoomLevel = DEFAULT_ZOOM;
  targetZoom = DEFAULT_ZOOM;
  updateZoomControls();
  VIEW_HEIGHT = 780;
  gameCodeInput.value = '';
  showScreen(initialScreen);
}
function handleRoomPlayers(clients) {
  players = clients;
  lobbyPlayers.replaceChildren();
  for (const client of clients) {
    const id = Object.keys(client)[0];
    const element = document.createElement('p');
    element.textContent = client[id] + (id === myID ? ' (you)' : '');
    lobbyPlayers.appendChild(element);
  }
  document.getElementById('playerCount').textContent = `${clients.length} / 10`;
  startGameButton.disabled = clients.length < 2;
  showError(lobbyError, '');
}
function handleStartGame() { startGameForDevice(); }
function handleGameCode(code) { gameCode = code; gameCodeDisplay.textContent = code; }
function sendMousePosition() {
  if (mousePositionInterval) clearInterval(mousePositionInterval);
  mousePositionInterval = setInterval(() => {
    if (Number.isFinite(mousePos.x) && Number.isFinite(mousePos.y)) socket.emit('mousePos', mousePos);
  }, 100);
}
let startTime;
setInterval(() => { startTime = Date.now(); socket.emit('ping'); }, 2000);
socket.on('pong', () => document.getElementById('ping').textContent = `${Date.now() - startTime} ms`);
