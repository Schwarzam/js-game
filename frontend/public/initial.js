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

let playerNumber;
let gameCode;
let name;
let myID;
let playerDead = false;
let players = [];
let mousePositionInterval;

function showScreen(screen) {
  [insertName, initialScreen, lobby, gameScreen].forEach(item => item.hidden = item !== screen);
}
function showError(element, message) {
  element.textContent = message;
  element.hidden = !message;
}

document.getElementById('nameForm').addEventListener('submit', event => {
  event.preventDefault();
  name = gameNameInput.value.trim();
  if (!name) return gameNameInput.focus();
  socket.emit('clientName', name);
  showScreen(initialScreen);
});
document.getElementById('newGameButton').addEventListener('click', () => {
  showError(menuError, '');
  socket.emit('newGame');
  socket.emit('chooseGun', document.querySelector('.weapon-option.selected').dataset.gun);
  showScreen(lobby);
});
document.getElementById('joinForm').addEventListener('submit', event => {
  event.preventDefault();
  const code = gameCodeInput.value.trim().toUpperCase();
  if (code.length !== 5) return showError(menuError, 'Enter a 5-character room code.');
  showError(menuError, '');
  socket.emit('joinGame', code);
  socket.emit('chooseGun', document.querySelector('.weapon-option.selected').dataset.gun);
  gameCode = code;
  gameCodeDisplay.textContent = code;
  showScreen(lobby);
});
document.getElementById('startGame').addEventListener('click', () => socket.emit('gameStatus', gameCode));
document.getElementById('leaveGameButton').addEventListener('click', backToMenu);
document.getElementById('backToMenuButton').addEventListener('click', backToMenu);
document.querySelectorAll('.weapon-option').forEach(button => button.addEventListener('click', () => {
  document.querySelectorAll('.weapon-option').forEach(option => {
    const selected = option === button;
    option.classList.toggle('selected', selected);
    option.setAttribute('aria-pressed', String(selected));
  });
  socket.emit('chooseGun', button.dataset.gun);
}));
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
  window.removeEventListener('keydown', keysDown);
  window.removeEventListener('keyup', keysUp);
  if (mousePositionInterval) clearInterval(mousePositionInterval);
  mousePositionInterval = null;
  if (app) { app.destroy(true, { children: true, texture: false, baseTexture: false }); app = null; }
  document.getElementById('GAME').replaceChildren();
  document.getElementById('health').replaceChildren();
  document.getElementById('gameResult').hidden = true;
  gameCode = null;
  players = [];
  playerDead = false;
  player = {};
  bullets = {};
  keys = {};
  lastHealth = {};
  hitEffects = [];
  hitFlash = {};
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
function handleStartGame() { init(); }
function handleGameCode(code) { gameCode = code; gameCodeDisplay.textContent = code; }
function sendMousePosition() {
  if (mousePositionInterval) clearInterval(mousePositionInterval);
  mousePositionInterval = setInterval(() => socket.emit('mousePos', mousePos), 100);
}
let startTime;
setInterval(() => { startTime = Date.now(); socket.emit('ping'); }, 2000);
socket.on('pong', () => document.getElementById('ping').textContent = `${Date.now() - startTime} ms`);
