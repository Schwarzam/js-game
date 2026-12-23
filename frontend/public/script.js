const socket = io('/')

function handleGameState(data){
    if (!app || !data) return;
    for (const [id, update] of Object.entries(data)) {
      if (!player[id]) continue;
      if (lastHealth[id] !== undefined && update.health < lastHealth[id]) showHit(id);
      if (lastHealth[id] !== undefined && update.health > lastHealth[id]) showHeal(id);
      lastHealth[id] = update.health;
      if (update.gunState && update.gunState.gunName && player[id].gun.gunType !== update.gunState.gunName) setGunType(id, update.gunState.gunName);
      if (id === myID) updateWeaponHud(update);
      walk(update, id);
      displayHealth(update, id);
      if (update.dead) {
        if (id === myID) playerDead = true;
        if (player[id].direction !== 'dead') { player[id].textures = playerSheet.dead; player[id].direction = 'dead'; }
        player[id].gun.visible = false;
      }
    }
}

let app;
let player = {};
let keys = {};
let playerSheet = {}
let geralConstant;
let geralWidth;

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

function init() {
	sendMousePosition()

	showScreen(gameScreen);
	playerDead = false;

	const maxByHeight = Math.max(180, window.innerHeight - 225) * arenaMap.width / arenaMap.height;
	geralWidth = Math.min(1050, Math.max(180, window.innerWidth - 32), maxByHeight);
	geralConstant = geralWidth / arenaMap.width;

	socket.emit('geralConstant', geralConstant)

    app = new PIXI.Application({
        width: geralWidth,
        height: arenaMap.height * geralConstant,
        backgroundColor: 0x17282a,
    })

    document.getElementById('GAME').appendChild(app.view);
    app.loader.load(doneLoading);

    window.addEventListener("keydown", keysDown)
    window.addEventListener("keyup", keysUp)

}

function doneLoading(e) {
	createPlayerSheet();
	createMap();
	
	//Create player for each in lobby
	for (const entry of players) {
		createPlayer(Object.keys(entry)[0], entry);
		createScoreBoard(entry);
		createGun(Object.keys(entry)[0]);
	}
	
	app.ticker.add(gameLoop);
}

function createMap() {
  const ground = new PIXI.Graphics();
  const s = geralConstant;
  ground.beginFill(0x172527).drawRect(0, 0, arenaMap.width * s, arenaMap.height * s).endFill();
  // Floor panels and the open lanes make cover positions easy to read.
  for (let x = 30; x < arenaMap.width; x += 80) {
    for (let y = 26; y < arenaMap.height; y += 80) {
      ground.beginFill((Math.floor(x / 80) + Math.floor(y / 80)) % 2 ? 0x1d3032 : 0x203638)
        .drawRect(x * s, y * s, 76 * s, 76 * s).endFill();
    }
  }
  ground.beginFill(0x203b3b, 0.72).drawRect(500 * s, 0, 350 * s, arenaMap.height * s).endFill();
  ground.beginFill(0x244140, 0.6).drawRect(0, 350 * s, arenaMap.width * s, 114 * s).endFill();
  ground.lineStyle(2 * s, 0x638f80, 0.55)
    .moveTo(515 * s, 0).lineTo(515 * s, arenaMap.height * s)
    .moveTo(835 * s, 0).lineTo(835 * s, arenaMap.height * s)
    .moveTo(0, 365 * s).lineTo(arenaMap.width * s, 365 * s)
    .moveTo(0, 449 * s).lineTo(arenaMap.width * s, 449 * s);
  ground.lineStyle(5 * s, 0x94c0a7, 0.8).drawRect(8 * s, 8 * s, (arenaMap.width - 16) * s, (arenaMap.height - 16) * s);
  for (const spawn of arenaMap.spawns) {
    const x = spawn.x * s, y = spawn.y * s;
    ground.lineStyle(3 * s, 0x87d3ac, 0.7)
      .moveTo(x - 22 * s, y - 12 * s).lineTo(x - 22 * s, y - 22 * s).lineTo(x - 12 * s, y - 22 * s)
      .moveTo(x + 12 * s, y - 22 * s).lineTo(x + 22 * s, y - 22 * s).lineTo(x + 22 * s, y - 12 * s)
      .moveTo(x - 22 * s, y + 12 * s).lineTo(x - 22 * s, y + 22 * s).lineTo(x - 12 * s, y + 22 * s)
      .moveTo(x + 12 * s, y + 22 * s).lineTo(x + 22 * s, y + 22 * s).lineTo(x + 22 * s, y + 12 * s);
  }
  for (const box of arenaMap.obstacles) {
    const { x, y, width, height } = box;
    ground.lineStyle(0).beginFill(0x0a1618, 0.8).drawRect((x + 10) * s, (y + 10) * s, width * s, height * s).endFill();
    ground.beginFill(0x44665f).drawRect(x * s, y * s, width * s, height * s).endFill();
    ground.beginFill(0x34534d).drawRect((x + 9) * s, (y + 9) * s, (width - 18) * s, (height - 18) * s).endFill();
    ground.lineStyle(3 * s, 0x91b99c, 0.8).drawRect((x + 9) * s, (y + 9) * s, (width - 18) * s, (height - 18) * s);
    for (let offset = 14; offset < width - 14; offset += 23) {
      ground.beginFill(0xd7b86b, 0.85).drawRect((x + offset) * s, (y + height - 15) * s, 12 * s, 5 * s).endFill();
    }
  }
  const station = arenaMap.healPoint;
  const hx = (station.x - station.size / 2) * s;
  const hy = (station.y - station.size / 2) * s;
  ground.lineStyle(4 * s, 0x9ef0b8).beginFill(0x245b43, 0.9)
    .drawRect(hx, hy, station.size * s, station.size * s).endFill();
  ground.lineStyle(0).beginFill(0xb7ffd0)
    .drawRect((station.x - 7) * s, (station.y - 23) * s, 14 * s, 46 * s)
    .drawRect((station.x - 23) * s, (station.y - 7) * s, 46 * s, 14 * s).endFill();
  app.stage.addChild(ground);
  const healLabel = new PIXI.Text('HEAL +30', { fontFamily: 'Arial', fontSize: sizingObjects(13), fontWeight: 'bold', fill: 0xb7ffd0 });
  healLabel.anchor.set(0.5);
  healLabel.position.set(station.x * s, (station.y + station.size / 2 + 18) * s);
  app.stage.addChild(healLabel);
}

function showHit(id) {
  const target = player[id];
  if (!target) return;
  target.tint = 0xff6868;
  hitFlash[id] = 0.18;
  spawnImpact(target.x, target.y, 0xff6b6b, 7);
}

function showHeal(id) {
  const target = player[id];
  if (!target) return;
  target.tint = 0x87ffab;
  hitFlash[id] = 0.28;
  spawnImpact(target.x, target.y, 0x87ffab, 9);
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
    spark.beginFill(i % 2 ? 0xffca7d : color).drawCircle(0, 0, sizingObjects(2 + Math.random() * 3)).endFill();
    spark.position.set(x, y);
    app.stage.addChild(spark);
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

	app.stage.addChild(player[`${n}`]);


	player[`${n}`].nameTop = new PIXI.Text(`${data[Object.keys(data)[0]]}` , {
	    fontFamily: 'Snippet',
	    fontSize: sizingObjects(14),
	    fill: 'black',
	    align: 'center',
	});
	player[`${n}`].nameTop.position.set(player[`${n}`].x, player[`${n}`].y - 40);

	app.stage.addChild(player[`${n}`].nameTop);
}

function createGun(n) {
  const gun = new PIXI.Container();
  gun.scale.set(geralConstant);
  gun.position.set(player[n].x, player[n].y);
  gun.recoil = 0;
  player[n].gun = gun;
  setGunType(n, 'scout');
  app.stage.addChild(gun);
}

function setGunType(n, type) {
  const gun = player[n].gun;
  for (const child of gun.removeChildren()) child.destroy();
  const shape = new PIXI.Graphics();
  if (type === 'desert_eagle') {
    // Grip at the origin; barrel extends along +X.
    shape.beginFill(0x121a1d).drawRect(-3, -8, 37, 14).endFill();
    shape.beginFill(0xc5c6b2).drawRect(0, -10, 31, 8).endFill();
    shape.beginFill(0x8f9d98).drawRect(5, -3, 24, 5).endFill();
    shape.beginFill(0x283535).drawRect(0, 4, 10, 17).endFill();
    shape.beginFill(0x6e8179).drawRect(2, 7, 6, 11).endFill();
    shape.beginFill(0xe9c27c).drawRect(30, -7, 5, 3).endFill();
  } else if (type === 'smg') {
    shape.beginFill(0x102222).drawRect(-12, -5, 45, 10).endFill();
    shape.beginFill(0x5c9b87).drawRect(-5, -8, 27, 7).endFill();
    shape.beginFill(0x9bc5ad).drawRect(22, -5, 14, 4).endFill();
    shape.beginFill(0x29443d).drawRect(2, 4, 9, 15).endFill();
    shape.beginFill(0x182e2c).drawRect(-13, 2, 11, 6).endFill();
  } else if (type === 'shotgun') {
    shape.beginFill(0x251f1c).drawRect(-20, -4, 62, 8).endFill();
    shape.beginFill(0xb68b59).drawRect(-18, 1, 18, 8).endFill();
    shape.beginFill(0x7e6650).drawRect(0, -7, 19, 7).endFill();
    shape.beginFill(0xa5adb0).drawRect(17, -5, 27, 5).endFill();
    shape.beginFill(0x453a2c).drawRect(2, 4, 8, 15).endFill();
  } else if (type === 'sniper') {
    shape.beginFill(0x151c21).drawRect(-22, -3, 73, 7).endFill();
    shape.beginFill(0x8faaa3).drawRect(15, -5, 39, 4).endFill();
    shape.beginFill(0x4c685d).drawRect(-15, 2, 18, 8).endFill();
    shape.beginFill(0x243637).drawRect(1, 4, 8, 16).endFill();
    shape.beginFill(0xa9c7b7).drawRect(0, -13, 23, 5).endFill();
    shape.beginFill(0x354b47).drawRect(8, -8, 4, 5).endFill();
  } else if (type === 'lmg') {
    shape.beginFill(0x182124).drawRect(-19, -6, 67, 11).endFill();
    shape.beginFill(0x729187).drawRect(-8, -9, 31, 7).endFill();
    shape.beginFill(0x9eb9a7).drawRect(22, -6, 29, 5).endFill();
    shape.beginFill(0x3d5249).drawRect(-17, 2, 17, 9).endFill();
    shape.beginFill(0x394d45).drawRect(8, 5, 14, 17).endFill();
  } else if (type === 'plasma') {
    shape.beginFill(0x10252a).drawRect(-14, -7, 54, 12).endFill();
    shape.beginFill(0x39b6b6).drawRect(-4, -10, 30, 7).endFill();
    shape.beginFill(0x9affef).drawRect(24, -6, 18, 6).endFill();
    shape.beginFill(0x286268).drawRect(-11, 3, 15, 7).endFill();
    shape.beginFill(0x1d4c51).drawRect(2, 5, 9, 16).endFill();
  } else {
    shape.beginFill(0x101a1d).drawRect(-17, -2, 56, 8).endFill();
    shape.beginFill(0x6f8e7c).drawRect(-7, -8, 28, 7).endFill();
    shape.beginFill(0xa6b7a0).drawRect(18, -5, 24, 4).endFill();
    shape.beginFill(0x3a534d).drawRect(-18, 1, 14, 7).endFill();
    shape.beginFill(0x253532).drawRect(1, 4, 7, 15).endFill();
    shape.beginFill(0xdac681).drawRect(36, -7, 7, 3).endFill();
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
  for (const sprite of Object.values(player)) {
    if (!sprite.gun || !sprite.gun.recoil) continue;
    sprite.gun.recoil = Math.max(0, sprite.gun.recoil - 60 * seconds);
  }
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
    if (effect.life <= 0) { app.stage.removeChild(effect.spark); effect.spark.destroy(); hitEffects.splice(i, 1); }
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
	}
}

function walk(obj, n){
	const sprite = player[n];
	const nextX = sizingObjects(obj.pos.x);
	const nextY = sizingObjects(obj.pos.y);
	const dx = nextX - sprite.x;
	const dy = nextY - sprite.y;
	let direction = sprite.direction || 'standSouth';
	if (Math.abs(dx) > Math.abs(dy) && dx !== 0) direction = dx > 0 ? 'standEast' : 'standWest';
	else if (dy !== 0) direction = dy > 0 ? 'standSouth' : 'standNorth';
	if (!obj.dead && direction !== sprite.direction) { sprite.textures = playerSheet[direction]; sprite.direction = direction; }
	sprite.position.set(nextX, nextY);
	const aim = Math.atan2(obj.mousePos.y - obj.pos.y, obj.mousePos.x - obj.pos.x);
	const reach = sizingObjects(7 - sprite.gun.recoil);
	sprite.gun.position.set(nextX + Math.cos(aim) * reach, nextY + sizingObjects(5) + Math.sin(aim) * reach);
	sprite.gun.rotation = aim;
	sprite.gun.scale.set(geralConstant * 0.85, Math.abs(aim) > Math.PI / 2 ? -geralConstant * 0.85 : geralConstant * 0.85);
	sprite.nameTop.position.set(nextX - 20, nextY - sizingObjects(40));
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
	if (element && element.textContent !== String(data.health)) element.textContent = data.health;
}


