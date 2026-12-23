socket.on('newBullets', handleNewBullets)
socket.on('bulletsState', updateBullets)
// socket.on('playerHit', playerHit)

gameScreen.addEventListener('pointerdown', fireFunction)
gameScreen.addEventListener("mousemove", updateMousePos);

function updateMousePos(e) {
	if (!app || e.target !== app.view) return;
	const rect = app.view.getBoundingClientRect();
	mousePos.x = (e.clientX - rect.left) * arenaMap.width / rect.width;
	mousePos.y = (e.clientY - rect.top) * arenaMap.height / rect.height;
}

let bullets = {};

function fireFunction(e) {
	if (!app || e.target !== app.view || playerDead || !document.getElementById('gameResult').hidden) return;
	updateMousePos(e);
	const info = { mouseX: mousePos.x, mouseY: mousePos.y };
	socket.emit('fireBullet', info);
}

function handleNewBullets(newBullets){
	if (!app) return;
	for (const bullet of Object.values(newBullets)) {
		bullets[bullet.id] = createBullet(bullet);
		if (player[bullet.owner] && player[bullet.owner].gun) player[bullet.owner].gun.recoil = 9;
	}
}

function createBullet(newBullet) {
	let bullet = new PIXI.Sprite(PIXI.Texture.from('/imgs/progetil.png'));
	
	bullet.scale.set(geralConstant * 12 / 32);

	bullet.anchor.set(0.5);
	bullet.angle = newBullet.angle;
	if (newBullet.gunName === 'plasma') bullet.tint = 0x7affec;
	if (newBullet.gunName === 'sniper') bullet.tint = 0xffd884;
	bullet.x = sizingObjects(newBullet.posX);
	bullet.y = sizingObjects(newBullet.posY);

	app.stage.addChild(bullet);
	return bullet
}

function updateBullets(bulletsState){
	if (!app) return;
	for (const state of Object.values(bulletsState)) {
		const bullet = bullets[state.id];
		if (!bullet) continue;
		if (state.dead){
			spawnImpact(sizingObjects(state.posX), sizingObjects(state.posY), 0x9ce5bf, 4);
			app.stage.removeChild(bullet);
			bullet.destroy();
			delete bullets[state.id];
		}else{
			bullet.x = sizingObjects(state.posX);
			bullet.y = sizingObjects(state.posY);
		}
	}
}
