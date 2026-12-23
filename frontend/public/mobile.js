let pendingMobileStart = false;
let mobileActive = false;
let touchMoveVector = { x: 0, y: 0 };
let touchAimVector = { x: 1, y: 0 };
let touchFireTimer = null;

function isTouchDevice() {
  return navigator.maxTouchPoints > 0 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
}

function startGameForDevice() {
  if (!isTouchDevice()) { init(); return; }
  showScreen(gameScreen);
  if (window.innerHeight >= window.innerWidth) {
    pendingMobileStart = true;
    document.getElementById('rotateOverlay').hidden = false;
    return;
  }
  init();
}

function setupMobileControls() {
  if (!isTouchDevice()) return;
  mobileActive = true;
  document.getElementById('touchControls').hidden = false;
  document.getElementById('rotateOverlay').hidden = true;
}

function stopTouchFire() {
  if (touchFireTimer) clearInterval(touchFireTimer);
  touchFireTimer = null;
}

function stopMobileControls() {
  pendingMobileStart = false;
  mobileActive = false;
  touchMoveVector = { x: 0, y: 0 };
  touchAimVector = { x: 1, y: 0 };
  stopTouchFire();
  document.getElementById('touchControls').hidden = true;
  document.getElementById('rotateOverlay').hidden = true;
  if (document.fullscreenElement === gameScreen && document.exitFullscreen) document.exitFullscreen().catch(() => {});
}

function updateTouchAim() {
  if (!mobileActive || !latestGameState || !latestGameState[myID]) return;
  const { x, y } = latestGameState[myID].pos;
  mousePos.x = x + touchAimVector.x * 450;
  mousePos.y = y + touchAimVector.y * 450;
}

function bindStick(stickId, thumbId, onMove, onRelease) {
  const stick = document.getElementById(stickId);
  const thumb = document.getElementById(thumbId);
  let activePointer = null;
  function move(event) {
    const rect = stick.getBoundingClientRect();
    const radius = rect.width * 0.32;
    let x = (event.clientX - rect.left - rect.width / 2) / radius;
    let y = (event.clientY - rect.top - rect.height / 2) / radius;
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    thumb.style.left = `${50 + x * 28}%`;
    thumb.style.top = `${50 + y * 28}%`;
    onMove({ x, y });
  }
  function release(event) {
    if (event.pointerId !== activePointer) return;
    activePointer = null;
    thumb.style.left = '50%';
    thumb.style.top = '50%';
    onRelease();
  }
  stick.addEventListener('pointerdown', event => {
    if (!mobileActive || activePointer !== null) return;
    event.preventDefault();
    activePointer = event.pointerId;
    if (stick.setPointerCapture) stick.setPointerCapture(event.pointerId);
    move(event);
  });
  stick.addEventListener('pointermove', event => {
    if (event.pointerId === activePointer) { event.preventDefault(); move(event); }
  });
  stick.addEventListener('pointerup', release);
  stick.addEventListener('pointercancel', release);
  stick.addEventListener('lostpointercapture', release);
}

bindStick('moveStick', 'moveThumb', vector => { touchMoveVector = vector; }, () => { touchMoveVector = { x: 0, y: 0 }; });
bindStick('aimStick', 'aimThumb', vector => {
  if (Math.hypot(vector.x, vector.y) > 0.15) touchAimVector = vector;
  updateTouchAim();
}, () => {});

function fireTouch() {
  if (!mobileActive || !app || playerDead || !document.getElementById('gameResult').hidden) return;
  updateTouchAim();
  if (Number.isFinite(mousePos.x) && Number.isFinite(mousePos.y)) {
    socket.emit('fireBullet', { mouseX: mousePos.x, mouseY: mousePos.y });
  }
}
const fireTouchButton = document.getElementById('touchFireButton');
fireTouchButton.addEventListener('pointerdown', event => {
  if (!mobileActive) return;
  event.preventDefault();
  if (fireTouchButton.setPointerCapture) fireTouchButton.setPointerCapture(event.pointerId);
  fireTouch();
  stopTouchFire();
  touchFireTimer = setInterval(fireTouch, 100);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) fireTouchButton.addEventListener(type, stopTouchFire);

function handleMobileOrientation() {
  if (!isTouchDevice() || gameScreen.hidden) return;
  const portrait = window.innerHeight >= window.innerWidth;
  document.getElementById('rotateOverlay').hidden = !portrait;
  if (portrait) {
    touchMoveVector = { x: 0, y: 0 };
    stopTouchFire();
  } else if (pendingMobileStart && !app) {
    pendingMobileStart = false;
    init();
  }
}
window.addEventListener('resize', handleMobileOrientation);
if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', handleMobileOrientation);
document.getElementById('landscapeButton').addEventListener('click', async () => {
  try {
    if (gameScreen.requestFullscreen && !document.fullscreenElement) await gameScreen.requestFullscreen();
    if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
  } catch (error) { /* The rotate prompt remains available when orientation lock is unsupported. */ }
  handleMobileOrientation();
});
