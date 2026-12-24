const socket = io('/')
let currentMap = arenaMap;

function handleGameState(data){
    if (!app || !worldLayer || !data) return;
    latestGameState = data;
    playerDead = !!data[myID]?.dead;
    for (const [id, update] of Object.entries(data)) {
      if (!player[id]) continue;
      const wasDead = player[id].direction === 'dead';
      if (wasDead && !update.dead) {
        const x = sizingObjects(update.pos.x), y = sizingObjects(update.pos.y);
        player[id].position.set(x, y);
        player[id].targetX = x;
        player[id].targetY = y;
        player[id].gun.position.set(x, y);
        player[id].gun.recoil = 0;
        if (id === myID) cameraReady = false;
      }
      if (lastHealth[id] !== undefined && update.health < lastHealth[id]) showHit(id);
      if (!wasDead && lastHealth[id] !== undefined && update.health > lastHealth[id]) showHeal(id);
      lastHealth[id] = update.health;
      if (update.gunState && update.gunState.gunName && player[id].gun.gunType !== update.gunState.gunName) setGunType(id, update.gunState.gunName);
      if (id === myID) updateWeaponHud(update);
      walk(update, id);
      displayHealth(update, id);
      const score = document.getElementById(id)?.parentElement;
      if (score) {
        const team = update.team === 'attack' ? 'ATK' : update.team === 'defend' ? 'DEF' : '';
        score.title = `${team ? team + ' · ' : ''}${update.kills || 0} eliminations`;
      }
      if (update.dead) {
        if (player[id].direction !== 'dead') { player[id].textures = playerSheet.dead; player[id].direction = 'dead'; }
        player[id].gun.visible = false;
      } else {
        if (wasDead && player[id].direction === 'dead') {
          player[id].direction = 'standSouth';
          player[id].textures = playerSheet.standSouth;
        }
        player[id].gun.visible = id === myID || typeof canSeeEnemy !== 'function' || canSeeEnemy(update);
      }
    }
    updateCamera(data[myID]);
}

let app;
let player = {};
let keys = {};
let playerSheet = {}
let geralConstant;
let geralWidth;
const VIEW_WIDTH = 1300;
let VIEW_HEIGHT = 780;
const MIN_ZOOM = 0.7;
const MAX_ZOOM = 1.5;
const DEFAULT_ZOOM = 0.8;
let zoomLevel = DEFAULT_ZOOM;
let targetZoom = DEFAULT_ZOOM;
let worldLayer;
let arrowLayer;
let enemyArrows = {};
let cameraX = 0;
let cameraY = 0;
let targetCameraX = 0;
let targetCameraY = 0;
let cameraReady = false;
let latestGameState = null;
let pointerScreenX = null;
let pointerScreenY = null;

let mousePos = {}
let lastHealth = {};
let hitEffects = [];
let hitFlash = {};
let lastMovementSent = 0;

function sizingObjects(num){
	return num * geralConstant;
}

function reverseSizingObjects(num){
	return num / geralConstant;
}

function visibleWorldWidth() { return VIEW_WIDTH / zoomLevel; }
function visibleWorldHeight() { return VIEW_HEIGHT / zoomLevel; }
function clampCamera(value, mapSize, viewSize) {
  return mapSize <= viewSize ? (mapSize - viewSize) / 2 : Math.max(0, Math.min(mapSize - viewSize, value));
}

function updateZoomControls() {
  document.getElementById('zoomLevelLabel').textContent = `${Math.round(targetZoom * 100)}%`;
  document.getElementById('zoomOutButton').disabled = targetZoom <= MIN_ZOOM;
  document.getElementById('zoomInButton').disabled = targetZoom >= MAX_ZOOM;
}

function changeZoom(step) {
  if (!app) return;
  targetZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round((targetZoom + step) * 10) / 10));
  updateZoomControls();
}

function init() {
	sendMousePosition()

	showScreen(gameScreen);
	playerDead = false;

	const phoneLandscape = isTouchDevice() && window.innerWidth > window.innerHeight;
	VIEW_HEIGHT = phoneLandscape ? VIEW_WIDTH * window.innerHeight / window.innerWidth : 780;
	const maxByHeight = Math.max(180, window.innerHeight - 225) * VIEW_WIDTH / VIEW_HEIGHT;
	geralWidth = phoneLandscape ? window.innerWidth : Math.min(1050, Math.max(180, window.innerWidth - 32), maxByHeight);
	geralConstant = geralWidth / VIEW_WIDTH;

	socket.emit('geralConstant', geralConstant)

    app = new PIXI.Application({
        width: geralWidth,
        height: VIEW_HEIGHT * geralConstant,
        backgroundColor: 0x17242b,
    })

    document.getElementById('GAME').appendChild(app.view);
    app.view.addEventListener('wheel', event => {
      event.preventDefault();
      changeZoom(event.deltaY < 0 ? 0.1 : -0.1);
    }, { passive: false });
    updateZoomControls();
    app.loader.load(doneLoading);

    window.addEventListener("keydown", keysDown)
    window.addEventListener("keyup", keysUp)
    setupMobileControls();

}

function doneLoading(e) {
	worldLayer = new PIXI.Container();
	worldLayer.scale.set(zoomLevel);
	arrowLayer = new PIXI.Container();
	app.stage.addChild(worldLayer, arrowLayer);
	createPlayerSheet();
	createMap();
	
	//Create player for each in lobby
	for (const entry of players) {
		createPlayer(Object.keys(entry)[0], entry);
		createScoreBoard(entry);
		createGun(Object.keys(entry)[0]);
	}
	
	app.ticker.add(gameLoop);
	if (typeof setupTactical === 'function') setupTactical();
}

function updateCamera(localPlayer) {
  if (!localPlayer) return;
  const visibleWidth = visibleWorldWidth();
  const visibleHeight = visibleWorldHeight();
  targetCameraX = clampCamera(localPlayer.pos.x - visibleWidth / 2, currentMap.width, visibleWidth);
  targetCameraY = clampCamera(localPlayer.pos.y - visibleHeight / 2, currentMap.height, visibleHeight);
  if (!cameraReady) {
    cameraX = targetCameraX;
    cameraY = targetCameraY;
    cameraReady = true;
    worldLayer.position.set(-cameraX * geralConstant * zoomLevel, -cameraY * geralConstant * zoomLevel);
  }
}

function advanceCamera(seconds) {
  if (!cameraReady) return;
  const zoomBlend = 1 - Math.exp(-10 * seconds);
  zoomLevel += (targetZoom - zoomLevel) * zoomBlend;
  if (Math.abs(targetZoom - zoomLevel) < 0.001) zoomLevel = targetZoom;
  worldLayer.scale.set(zoomLevel);
  if (latestGameState && latestGameState[myID]) updateCamera(latestGameState[myID]);
  cameraX = clampCamera(cameraX, currentMap.width, visibleWorldWidth());
  cameraY = clampCamera(cameraY, currentMap.height, visibleWorldHeight());
  const blend = 1 - Math.exp(-8 * seconds);
  cameraX += (targetCameraX - cameraX) * blend;
  cameraY += (targetCameraY - cameraY) * blend;
  worldLayer.position.set(-cameraX * geralConstant * zoomLevel, -cameraY * geralConstant * zoomLevel);
  if (pointerScreenX !== null) {
    mousePos.x = cameraX + pointerScreenX * visibleWorldWidth();
    mousePos.y = cameraY + pointerScreenY * visibleWorldHeight();
  }
  if (latestGameState) updateEnemyArrows(latestGameState);
}

function updateEnemyArrows(states) {
  const visibleWidth = visibleWorldWidth();
  const visibleHeight = visibleWorldHeight();
  for (const [id, opponent] of Object.entries(states)) {
    if (id === myID || opponent.dead) {
      if (enemyArrows[id]) enemyArrows[id].visible = false;
      continue;
    }
    const onScreen = opponent.pos.x >= cameraX && opponent.pos.x <= cameraX + visibleWidth &&
      opponent.pos.y >= cameraY && opponent.pos.y <= cameraY + visibleHeight;
    if (!enemyArrows[id]) {
      const arrow = new PIXI.Graphics();
      arrow.lineStyle(2, 0x10232b).beginFill(0xffcf83)
        .drawPolygon([14, 0, -8, -9, -4, 0, -8, 9]).endFill();
      arrowLayer.addChild(arrow);
      enemyArrows[id] = arrow;
    }
    const arrow = enemyArrows[id];
    arrow.visible = !onScreen && (typeof canSeeEnemy !== 'function' || canSeeEnemy(opponent));
    if (onScreen) continue;
    const dx = opponent.pos.x - (cameraX + visibleWidth / 2);
    const dy = opponent.pos.y - (cameraY + visibleHeight / 2);
    const margin = 26 / (geralConstant * zoomLevel);
    const reach = Math.min((visibleWidth / 2 - margin) / Math.max(Math.abs(dx), 1),
      (visibleHeight / 2 - margin) / Math.max(Math.abs(dy), 1));
    arrow.position.set((visibleWidth / 2 + dx * reach) * geralConstant * zoomLevel,
      (visibleHeight / 2 + dy * reach) * geralConstant * zoomLevel);
    arrow.rotation = Math.atan2(dy, dx);
  }
  for (const id of Object.keys(enemyArrows)) {
    if (states[id]) continue;
    arrowLayer.removeChild(enemyArrows[id]);
    enemyArrows[id].destroy();
    delete enemyArrows[id];
  }
}

function createMap() {
  const ground = new PIXI.Graphics();
  const s = geralConstant;
  const desert = currentMap.id === 'dust2';
  const floorRect = (x, y, width, height, color, alpha = 1) =>
    ground.lineStyle(0).beginFill(color, alpha).drawRect(x * s, y * s, width * s, height * s).endFill();
  floorRect(0, 0, currentMap.width, currentMap.height, desert ? 0xbfa276 : 0x52666d);
  // Paved routes are continuous even when rooftops and low walls cross them.
  const paths = desert ? [
    [80, 55, 445, 415], [1375, 55, 445, 415],
    [790, 55, 320, 1085], [245, 420, 165, 670], [1490, 420, 165, 670],
    [420, 445, 1060, 105], [420, 785, 1060, 115],
    [690, 1035, 520, 105]
  ] : [
    [95, 80, 420, 300], [1190, 80, 425, 285],
    [550, 380, 600, 290], [560, 65, 580, 100],
    [560, 875, 580, 100], [90, 75, 230, 610], [1390, 390, 225, 580]
  ];
  for (const [x, y, width, height] of paths) {
    floorRect(x, y, width, height, desert ? 0xd1b68b : 0x667d83);
    ground.lineStyle(2 * s, desert ? 0xe9d0a3 : 0xa6b6b0, 0.45).drawRect((x + 6) * s, (y + 6) * s,
      (width - 12) * s, (height - 12) * s);
  }
  if (desert) {
    // Shadowed B tunnels, mid doors, catwalk, A ramp, and the long-side pit.
    floorRect(248, 550, 148, 230, 0x866e55, 0.48);
    floorRect(405, 443, 1065, 94, 0xe2c699, 0.22);
    floorRect(1375, 445, 90, 100, 0xe4c99f, 0.42);
    floorRect(1668, 855, 145, 250, 0x8f7558, 0.33);
    ground.lineStyle(3 * s, 0x6d563d, 0.5).drawRect(1673 * s, 860 * s, 135 * s, 240 * s);
    for (let index = 0; index < 7; index++) {
      floorRect(245, 555 + index * 32, 150, 4, 0x5d4c3d, 0.26);
      floorRect(1376 + index * 12, 454, 4, 86, 0x947856, 0.55);
      floorRect(1515, 905 + index * 28, 138, 3, 0x967a57, 0.46);
    }
    floorRect(898, 446, 12, 30, 0x765839, 0.85);
    floorRect(990, 446, 12, 30, 0x765839, 0.85);
    ground.lineStyle(3 * s, 0x765839, 0.8).moveTo(910 * s, 446 * s).lineTo(944 * s, 475 * s)
      .moveTo(990 * s, 446 * s).lineTo(956 * s, 475 * s);
  } else {
    // Depot loading lanes, concrete seams, and painted safety stripes.
    for (let index = 0; index < 8; index++) {
      floorRect(595 + index * 62, 405, 32, 5, 0xd0c17f, 0.55);
      floorRect(595 + index * 62, 635, 32, 5, 0xd0c17f, 0.55);
    }
    floorRect(560, 510, 580, 8, 0xd7c77d, 0.55);
    floorRect(560, 610, 580, 8, 0xd7c77d, 0.55);
    floorRect(125, 170, 325, 10, 0xb4c7bd, 0.46);
    floorRect(1245, 190, 330, 10, 0xb4c7bd, 0.46);
  }
  // Small staggered stone joints and sand grains give the map scale without noisy circles.
  for (let y = 36; y < currentMap.height; y += 64) {
    for (let x = 24 + (Math.floor(y / 64) % 2) * 40; x < currentMap.width; x += 80) {
      floorRect(x, y, 28, 2, desert ? 0x927b5d : 0x263e45, 0.2);
      floorRect(x + 51, y + 34, 12, 2, desert ? 0xf2dcad : 0xb1c6c3, 0.28);
    }
  }
  for (let i = 0; i < 260; i++) {
    const x = (i * 617 + 41) % currentMap.width;
    const y = (i * 433 + 97) % currentMap.height;
    floorRect(x, y, 3 + i % 4, 2, desert ? (i % 3 ? 0x8d7656 : 0xf0d8aa) : (i % 3 ? 0x30454d : 0x9caca8), 0.3);
  }
  if (desert) {
    floorRect(786, 56, 328, 148, 0x6f948e, 0.18);
    floorRect(786, 1025, 328, 120, 0xb8674d, 0.18);
  } else {
    floorRect(690, 880, 320, 140, 0xb8674d, 0.15);
    floorRect(690, 45, 320, 125, 0x6f948e, 0.18);
  }
  ground.lineStyle(7 * s, desert ? 0x8b7152 : 0x31474e).drawRect(12 * s, 12 * s,
    (currentMap.width - 24) * s, (currentMap.height - 24) * s);
  for (const box of currentMap.obstacles) {
    const { x, y, width, height, kind } = box;
    floorRect(x + 13, y + 15, width, height, 0x4d3a2c, 0.33);
    if (kind === 'crate') {
      floorRect(x, y, width, height, desert ? 0x5d4735 : 0x364a50);
      floorRect(x + 5, y + 5, width - 10, height - 10, desert ? 0x9e7045 : 0x7d9297);
      ground.lineStyle(5 * s, desert ? 0xd9a66a : 0xc2d0cb, 0.85).drawRect((x + 7) * s, (y + 7) * s,
        (width - 14) * s, (height - 14) * s);
      ground.lineStyle(4 * s, desert ? 0x725038 : 0x40565d, 0.85).moveTo((x + 10) * s, (y + 10) * s)
        .lineTo((x + width - 10) * s, (y + height - 10) * s)
        .moveTo((x + width - 10) * s, (y + 10) * s).lineTo((x + 10) * s, (y + height - 10) * s);
    } else if (kind === 'wall') {
      floorRect(x, y, width, height, desert ? 0x846345 : 0x30454c);
      floorRect(x + 3, y + 3, width - 6, height - 6, desert ? 0xc4a478 : 0x81959a);
      ground.lineStyle(3 * s, desert ? 0xf0d6a5 : 0xbacbc5, 0.8).drawRect((x + 4) * s, (y + 4) * s,
        (width - 8) * s, (height - 8) * s);
      for (let offset = 14; offset < width - 8; offset += 24) floorRect(x + offset, y + height / 2 - 2, 2, 5, desert ? 0x8d704f : 0x334a52, 0.6);
    } else {
      floorRect(x, y, width, height, desert ? 0x816449 : 0x283e45);
      floorRect(x + 7, y + 7, width - 14, height - 14, desert ? 0xb69167 : 0x61777e);
      floorRect(x + 17, y + 17, width - 34, height - 34, desert ? 0xcaa77a : 0x748b90);
      ground.lineStyle(5 * s, desert ? 0xe5c89b : 0xa5b8b7, 0.9).drawRect((x + 12) * s, (y + 12) * s,
        (width - 24) * s, (height - 24) * s);
      for (let offset = 28; offset < width - 16; offset += 42) {
        floorRect(x + offset, y + 26, 23, 12, desert ? 0xa7835a : 0x455f67, 0.8);
        floorRect(x + offset + 4, y + 30, 15, 4, desert ? 0xe1c397 : 0x9bb2b2, 0.65);
      }
    }
  }
  for (const site of currentMap.bombSites) {
    const size = site.radius * 1.6;
    ground.lineStyle(5 * s, site.id === 'A' ? 0xbe553d : 0x487a88, 0.9)
      .beginFill(site.id === 'A' ? 0xc56a49 : 0x5a9196, 0.15)
      .drawRect((site.x - size / 2) * s, (site.y - size / 2) * s, size * s, size * s).endFill();
    ground.lineStyle(2 * s, 0xf6e5c5, 0.65).drawRect((site.x - size / 2 + 10) * s,
      (site.y - size / 2 + 10) * s, (size - 20) * s, (size - 20) * s);
  }
  const station = currentMap.healPoint;
  const hx = (station.x - station.size / 2) * s;
  const hy = (station.y - station.size / 2) * s;
  ground.lineStyle(4 * s, 0xa8f1b7).beginFill(0x397961, 0.9)
    .drawRect(hx, hy, station.size * s, station.size * s).endFill();
  ground.lineStyle(0).beginFill(0xd5ffe0)
    .drawRect((station.x - 7) * s, (station.y - 23) * s, 14 * s, 46 * s)
    .drawRect((station.x - 23) * s, (station.y - 7) * s, 46 * s, 14 * s).endFill();
  worldLayer.addChild(ground);
  for (const site of currentMap.bombSites) {
    const label = new PIXI.Text(site.id, { fontFamily: 'Arial', fontSize: sizingObjects(44), fontWeight: 'bold', fill: site.id === 'A' ? 0x8e392c : 0x34646e });
    label.anchor.set(0.5);
    label.position.set(site.x * s, site.y * s);
    worldLayer.addChild(label);
  }
  const landmarks = desert ? [
    ['B TUNNELS', 315, 587], ['A LONG', 1585, 587], ['MID', 950, 360],
    ['MID DOORS', 950, 510], ['CATWALK', 1415, 455], ['PIT', 1740, 1040],
    ['T SPAWN', 950, 1050], ['CT SPAWN', 950, 95]
  ] : [
    ['B YARD', 305, 310], ['A PLATFORM', 1390, 310], ['LOADING BAY', 850, 400],
    ['CENTRAL LANE', 850, 620], ['T SPAWN', 850, 990], ['CT SPAWN', 850, 95]
  ];
  for (const [text, x, y] of landmarks) {
    const label = new PIXI.Text(text, { fontFamily: 'Arial', fontSize: sizingObjects(15), fontWeight: 'bold', fill: desert ? 0x715c43 : 0xc0d0c8 });
    label.anchor.set(0.5);
    label.position.set(x * s, y * s);
    label.alpha = 0.75;
    worldLayer.addChild(label);
  }
  const healLabel = new PIXI.Text('HEAL +30', { fontFamily: 'Arial', fontSize: sizingObjects(13), fontWeight: 'bold', fill: 0xa8f1b7 });
  healLabel.anchor.set(0.5);
  healLabel.position.set(station.x * s, (station.y + station.size / 2 + 18) * s);
  worldLayer.addChild(healLabel);
}

function showHit(id) {
  const target = player[id];
  if (!target) return;
  target.tint = 0xff8585;
  hitFlash[id] = 0.18;
  spawnImpact(target.x, target.y, 0xff8888, 7);
}

function showHeal(id) {
  const target = player[id];
  if (!target) return;
  target.tint = 0xa0ffc0;
  hitFlash[id] = 0.28;
  spawnImpact(target.x, target.y, 0x91efb1, 9);
}

function updateWeaponHud(update) {
  if (!update.loadout) return;
  update.loadout.forEach((id, slot) => {
    const button = document.getElementById(`weaponSlot${slot}`);
    const label = `${slot + 1} ${weaponCatalog[id].label}`;
    if (button.textContent !== label) button.textContent = label;
    button.classList.toggle('active', slot === update.activeSlot);
  });
}

function spawnImpact(x, y, color, count) {
  if (!app) return;
  for (let i = 0; i < count; i++) {
    const spark = new PIXI.Graphics();
    spark.beginFill(i % 2 ? 0xffdfa2 : color).drawRect(0, 0, sizingObjects(2 + Math.random() * 3), sizingObjects(2 + Math.random() * 3)).endFill();
    spark.position.set(x, y);
    if (visionShade) worldLayer.addChildAt(spark, worldLayer.getChildIndex(visionShade));
    else worldLayer.addChild(spark);
    const angle = Math.random() * Math.PI * 2;
    hitEffects.push({ spark, vx: Math.cos(angle) * sizingObjects(140), vy: Math.sin(angle) * sizingObjects(140), life: 0.35 });
  }
}

function createPlayerSheet(){
	playerSheet.standSouth = [PIXI.Texture.from('/imgs/p_default_frente.png')];
	playerSheet.standWest = [PIXI.Texture.from('/imgs/p_default_esquerda.png')];
	playerSheet.standEast = [PIXI.Texture.from('/imgs/p_default_direita.png')];
	playerSheet.standNorth = [PIXI.Texture.from('/imgs/p_default_costa.png')];
	playerSheet.dead = [PIXI.Texture.from('/imgs/dead.png')];
}

function createPlayer(n, data) {
	player[`${n}`] = new PIXI.AnimatedSprite(playerSheet.standSouth);
	player[`${n}`].anchor.set(0.5);
	player[`${n}`].animationSpeed = .5
	// Source frames are 64px. A fixed scale stays correct while textures load or change.
	player[`${n}`].scale.set(geralConstant);

	player[`${n}`].loop = false;

	player[`${n}`].x = app.view.width / 2;
	player[`${n}`].y = app.view.height / 2;

	worldLayer.addChild(player[`${n}`]);


	player[`${n}`].nameTop = new PIXI.Text(`${data[Object.keys(data)[0]]}` , {
	    fontFamily: 'Snippet',
	    fontSize: sizingObjects(14),
	    fill: 'white',
	    align: 'center',
	});
	player[`${n}`].nameTop.position.set(player[`${n}`].x, player[`${n}`].y - 40);

	worldLayer.addChild(player[`${n}`].nameTop);
}

function createGun(n) {
  const gun = new PIXI.Container();
  gun.scale.set(geralConstant);
  gun.position.set(player[n].x, player[n].y);
  gun.recoil = 0;
  player[n].gun = gun;
  setGunType(n, 'scout');
  worldLayer.addChild(gun);
}

const gunPixelPlans = {
  scout: [[0, 8, 8, 4, 1], [8, 6, 18, 6, 2], [26, 8, 12, 2, 3], [13, 12, 4, 7, 1], [15, 3, 8, 2, 3]],
  desert_eagle: [[8, 7, 20, 5, 3], [28, 8, 7, 3, 2], [11, 12, 7, 8, 1], [15, 5, 11, 2, 2], [19, 12, 5, 2, 1]],
  smg: [[1, 9, 8, 3, 1], [9, 6, 18, 6, 2], [27, 8, 9, 2, 3], [13, 12, 5, 7, 1], [16, 4, 7, 2, 3]],
  shotgun: [[0, 9, 11, 4, 1], [11, 7, 15, 5, 2], [26, 8, 14, 2, 3], [14, 12, 4, 7, 1], [17, 5, 7, 2, 3]],
  sniper: [[0, 9, 10, 3, 1], [10, 7, 17, 5, 2], [27, 9, 17, 2, 3], [14, 12, 4, 7, 1], [14, 3, 13, 2, 3], [19, 5, 3, 2, 1]],
  lmg: [[0, 9, 9, 4, 1], [9, 5, 21, 8, 2], [30, 8, 13, 3, 3], [15, 13, 8, 8, 1], [17, 3, 9, 2, 3]],
  plasma: [[2, 9, 8, 4, 1], [10, 5, 20, 9, 2], [30, 7, 10, 5, 3], [15, 14, 5, 6, 1], [15, 7, 12, 3, 3]]
};

function setGunType(n, type) {
  const gun = player[n].gun;
  for (const child of gun.removeChildren()) child.destroy();
  const shape = new PIXI.Graphics();
  const palettes = {
    scout: [0x101d20, 0x2d5550, 0x71a894, 0xc7ead1],
    desert_eagle: [0x171b20, 0x46535b, 0xaab9bd, 0xf4e8cf],
    smg: [0x102524, 0x296e61, 0x64bea1, 0xc8f3cf],
    shotgun: [0x231c1a, 0x6d4a36, 0xb37d53, 0xe5c798],
    sniper: [0x1d202e, 0x4a5875, 0x8ba6c1, 0xd7e4f0],
    lmg: [0x242719, 0x626d3c, 0xa7b675, 0xe5dda2],
    plasma: [0x102b35, 0x1c7891, 0x46c9d8, 0xc2faff]
  };
  const shades = palettes[type] || palettes.scout;
  for (const [x, y, width, height, shade] of (gunPixelPlans[type] || gunPixelPlans.scout)) {
    for (let px = x; px < x + width; px++) {
      for (let py = y; py < y + height; py++) {
        const edge = px === x || px === x + width - 1 || py === y || py === y + height - 1;
        const detail = (px * 7 + py * 3) % 11 === 0;
        const tone = edge ? Math.max(1, shade - 1) : detail ? Math.min(3, shade + 1) : shade;
        shape.beginFill(shades[tone]).drawRect((px - 9) * 2, (py - 9) * 2, 2, 2).endFill();
      }
    }
  }
  gun.addChild(shape);
  gun.gunType = type;
}

function keysDown(e) {
    keys[e.keyCode] = true;
    if (!e.repeat && !gameScreen.hidden && !playerDead && (e.code === 'Digit1' || e.code === 'Digit2')) {
      socket.emit('switchGun', e.code === 'Digit1' ? 0 : 1);
    }
}

function keysUp(e) {
	keys[e.keyCode] = false;
}

function gameLoop(delta) {
  const seconds = Math.min(delta / 60, 0.05);
  if (mobileActive) updateTouchAim();
  const playerBlend = 1 - Math.exp(-18 * seconds);
  for (const sprite of Object.values(player)) {
    if (!sprite.positionInitialized) continue;
    sprite.position.set(sprite.x + (sprite.targetX - sprite.x) * playerBlend,
      sprite.y + (sprite.targetY - sprite.y) * playerBlend);
    sprite.gun.recoil = Math.max(0, sprite.gun.recoil - 60 * seconds);
    const aim = sprite.aim || 0;
    const reach = sizingObjects(7 - sprite.gun.recoil);
    sprite.gun.position.set(sprite.x + Math.cos(aim) * reach,
      sprite.y + sizingObjects(5) + Math.sin(aim) * reach);
    sprite.gun.rotation = aim;
    sprite.gun.scale.set(geralConstant * 0.85,
      Math.abs(aim) > Math.PI / 2 ? -geralConstant * 0.85 : geralConstant * 0.85);
    sprite.nameTop.position.set(sprite.x - sizingObjects(20), sprite.y - sizingObjects(40));
  }
  advanceCamera(seconds);
  if (typeof updateTactical === 'function') updateTactical(seconds);
  for (const id of Object.keys(hitFlash)) {
    hitFlash[id] -= seconds;
    if (hitFlash[id] <= 0) { if (player[id]) player[id].tint = 0xffffff; delete hitFlash[id]; }
  }
  for (let i = hitEffects.length - 1; i >= 0; i--) {
    const effect = hitEffects[i];
    effect.life -= seconds;
    effect.spark.x += effect.vx * seconds;
    effect.spark.y += effect.vy * seconds;
    effect.spark.alpha = Math.max(0, effect.life / 0.35);
    if (effect.life <= 0) { worldLayer.removeChild(effect.spark); effect.spark.destroy(); hitEffects.splice(i, 1); }
  }
	if (!playerDead && document.getElementById('gameResult').hidden && performance.now() - lastMovementSent >= 33){
		lastMovementSent = performance.now();
		if (keys["87"]) {
			socket.emit('keyDown', 87)
		}
		if (keys["65"]) {
			socket.emit('keyDown', 65)
		}
		if (keys["68"]) {
			socket.emit('keyDown', 68)
		}
		if (keys["83"]) {
			socket.emit('keyDown', 83)
		}
		if (mobileActive) {
			if (touchMoveVector.y < -0.25) socket.emit('keyDown', 87);
			if (touchMoveVector.x < -0.25) socket.emit('keyDown', 65);
			if (touchMoveVector.x > 0.25) socket.emit('keyDown', 68);
			if (touchMoveVector.y > 0.25) socket.emit('keyDown', 83);
		}
	}
}

function walk(obj, n){
	const sprite = player[n];
	const nextX = sizingObjects(obj.pos.x);
	const nextY = sizingObjects(obj.pos.y);
	if (!sprite.positionInitialized) {
		sprite.position.set(nextX, nextY);
		sprite.positionInitialized = true;
	}
	const dx = nextX - sprite.x;
	const dy = nextY - sprite.y;
	let direction = sprite.direction || 'standSouth';
	if (Math.abs(dx) > Math.abs(dy) && dx !== 0) direction = dx > 0 ? 'standEast' : 'standWest';
	else if (dy !== 0) direction = dy > 0 ? 'standSouth' : 'standNorth';
	if (!obj.dead && direction !== sprite.direction) { sprite.textures = playerSheet[direction]; sprite.direction = direction; }
	sprite.targetX = nextX;
	sprite.targetY = nextY;
	sprite.aim = Math.atan2(obj.mousePos.y - obj.pos.y, obj.mousePos.x - obj.pos.x);
}

function createScoreBoard(data){
	const board = document.getElementById('health')
	const individual = document.createElement('p')
	const id = Object.keys(data)[0];
	individual.append(document.createTextNode(`${data[id]} `));
	const health = document.createElement('code');
	health.id = id;
	individual.appendChild(health);
	board.appendChild(individual)
}

function displayHealth(data, id){
	const element = document.getElementById(id);
	if (!element) return;
	const visible = id === myID || typeof canSeeEnemy !== 'function' || canSeeEnemy(data);
	const value = visible ? String(data.health) : '—';
	if (element.textContent !== value) element.textContent = value;
}


