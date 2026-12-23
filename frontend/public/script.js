const socket = io('/')

function handleGameState(data){
    if (!app || !worldLayer || !data) return;
    latestGameState = data;
    for (const [id, update] of Object.entries(data)) {
      if (!player[id]) continue;
      if (lastHealth[id] !== undefined && update.health < lastHealth[id]) showHit(id);
      if (lastHealth[id] !== undefined && update.health > lastHealth[id]) showHeal(id);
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
        if (id === myID) playerDead = true;
        if (player[id].direction !== 'dead') { player[id].textures = playerSheet.dead; player[id].direction = 'dead'; }
        player[id].gun.visible = false;
      } else if (player[id].direction === 'dead') {
        player[id].direction = null;
        player[id].textures = playerSheet.standSouth;
        player[id].gun.visible = true;
        if (id === myID) playerDead = false;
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
  targetCameraX = Math.max(0, Math.min(arenaMap.width - visibleWidth, localPlayer.pos.x - visibleWidth / 2));
  targetCameraY = Math.max(0, Math.min(arenaMap.height - visibleHeight, localPlayer.pos.y - visibleHeight / 2));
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
  cameraX = Math.min(cameraX, Math.max(0, arenaMap.width - visibleWorldWidth()));
  cameraY = Math.min(cameraY, Math.max(0, arenaMap.height - visibleWorldHeight()));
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
  ground.beginFill(0x16252c).drawRect(0, 0, arenaMap.width * s, arenaMap.height * s).endFill();
  // Floor panels and the open lanes make cover positions easy to read.
  for (let x = 30; x < arenaMap.width; x += 80) {
    for (let y = 26; y < arenaMap.height; y += 80) {
      ground.beginFill((Math.floor(x / 80) + Math.floor(y / 80)) % 2 ? 0x1c2d35 : 0x20323a)
        .drawRect(x * s, y * s, 76 * s, 76 * s).endFill();
    }
  }
  const laneLeft = arenaMap.width / 2 - 175;
  const laneTop = arenaMap.height / 2 - 65;
  ground.beginFill(0x29414b, 0.7).drawRect(laneLeft * s, 0, 350 * s, arenaMap.height * s).endFill();
  ground.beginFill(0x31505a, 0.45).drawRect(0, laneTop * s, arenaMap.width * s, 130 * s).endFill();
  ground.lineStyle(2 * s, 0x699198, 0.55)
    .moveTo((laneLeft + 15) * s, 0).lineTo((laneLeft + 15) * s, arenaMap.height * s)
    .moveTo((laneLeft + 335) * s, 0).lineTo((laneLeft + 335) * s, arenaMap.height * s)
    .moveTo(0, (laneTop + 15) * s).lineTo(arenaMap.width * s, (laneTop + 15) * s)
    .moveTo(0, (laneTop + 115) * s).lineTo(arenaMap.width * s, (laneTop + 115) * s);
  ground.lineStyle(5 * s, 0x87b7b2, 0.75).drawRect(8 * s, 8 * s, (arenaMap.width - 16) * s, (arenaMap.height - 16) * s);
  for (const spawn of arenaMap.spawns) {
    const x = spawn.x * s, y = spawn.y * s;
    ground.lineStyle(3 * s, 0x8ecdb3, 0.7)
      .moveTo(x - 22 * s, y - 12 * s).lineTo(x - 22 * s, y - 22 * s).lineTo(x - 12 * s, y - 22 * s)
      .moveTo(x + 12 * s, y - 22 * s).lineTo(x + 22 * s, y - 22 * s).lineTo(x + 22 * s, y - 12 * s)
      .moveTo(x - 22 * s, y + 12 * s).lineTo(x - 22 * s, y + 22 * s).lineTo(x - 12 * s, y + 22 * s)
      .moveTo(x + 12 * s, y + 22 * s).lineTo(x + 22 * s, y + 22 * s).lineTo(x + 22 * s, y + 12 * s);
  }
  for (const box of arenaMap.obstacles) {
    const { x, y, width, height } = box;
    ground.lineStyle(0).beginFill(0x0b151a, 0.8).drawRect((x + 10) * s, (y + 10) * s, width * s, height * s).endFill();
    ground.beginFill(0x49616a).drawRect(x * s, y * s, width * s, height * s).endFill();
    ground.beginFill(0x344b53).drawRect((x + 9) * s, (y + 9) * s, (width - 18) * s, (height - 18) * s).endFill();
    ground.lineStyle(3 * s, 0x94afb1, 0.8).drawRect((x + 9) * s, (y + 9) * s, (width - 18) * s, (height - 18) * s);
    for (let offset = 14; offset < width - 14; offset += 23) {
      ground.beginFill(0xe4c68a, 0.85).drawRect((x + offset) * s, (y + height - 15) * s, 12 * s, 5 * s).endFill();
    }
  }
  for (const site of arenaMap.bombSites) {
    ground.lineStyle(4 * s, 0xf0c574, 0.8).beginFill(0x7d5b32, 0.25)
      .drawCircle(site.x * s, site.y * s, site.radius * s).endFill();
  }
  const station = arenaMap.healPoint;
  const hx = (station.x - station.size / 2) * s;
  const hy = (station.y - station.size / 2) * s;
  ground.lineStyle(4 * s, 0xa8f1b7).beginFill(0x296e56, 0.9)
    .drawRect(hx, hy, station.size * s, station.size * s).endFill();
  ground.lineStyle(0).beginFill(0xd5ffe0)
    .drawRect((station.x - 7) * s, (station.y - 23) * s, 14 * s, 46 * s)
    .drawRect((station.x - 23) * s, (station.y - 7) * s, 46 * s, 14 * s).endFill();
  worldLayer.addChild(ground);
  for (const site of arenaMap.bombSites) {
    const label = new PIXI.Text(site.id, { fontFamily: 'Arial', fontSize: sizingObjects(32), fontWeight: 'bold', fill: 0xf8d79a });
    label.anchor.set(0.5);
    label.position.set(site.x * s, site.y * s);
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


