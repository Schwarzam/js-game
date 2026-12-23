socket.on('newBullets', handleNewBullets)
socket.on('bulletsState', updateBullets)
// socket.on('playerHit', playerHit)

gameScreen.addEventListener('pointerdown', fireFunction)
gameScreen.addEventListener("mousemove", updateMousePos);

function updateMousePos(e) {
	if (!app || e.target !== app.view) return;
	const rect = app.view.getBoundingClientRect();
	pointerScreenX = (e.clientX - rect.left) / rect.width;
	pointerScreenY = (e.clientY - rect.top) / rect.height;
	mousePos.x = cameraX + pointerScreenX * visibleWorldWidth();
	mousePos.y = cameraY + pointerScreenY * visibleWorldHeight();
}

let bullets = {};

function fireFunction(e) {
	if (!app || e.target !== app.view || playerDead || !document.getElementById('gameResult').hidden) return;
	updateMousePos(e);
	const info = { mouseX: mousePos.x, mouseY: mousePos.y };
	socket.emit('fireBullet', info);
}

function handleNewBullets(newBullets){
	if (!app || !worldLayer) return;
	for (const bullet of Object.values(newBullets)) {
		bullets[bullet.id] = createBullet(bullet);
		if (player[bullet.owner] && player[bullet.owner].gun) player[bullet.owner].gun.recoil = 9;
	}
}

function createBullet(newBullet) {
	let bullet;
	if (newBullet.gunName === 'plasma') {
		bullet = new PIXI.Graphics();
		bullet.beginFill(0x238da7).drawRect(-30, -4, 60, 8).endFill();
		bullet.beginFill(0xc8ffff).drawRect(-27, -2, 54, 4).endFill();
		bullet.scale.set(geralConstant);
	} else {
		bullet = new PIXI.Sprite(PIXI.Texture.from('/imgs/progetil.png'));
		bullet.scale.set(geralConstant * 12 / 32);
		bullet.anchor.set(0.5);
		const tints = { scout: 0xc7ead1, desert_eagle: 0xf4e8cf, smg: 0x84dfb7, shotgun: 0xe5c798, sniper: 0xd7e4f0, lmg: 0xe5dda2 };
		bullet.tint = tints[newBullet.gunName] || 0xffffff;
	}
	bullet.angle = newBullet.angle;
	bullet.x = sizingObjects(newBullet.posX);
	bullet.y = sizingObjects(newBullet.posY);

	if (visionShade) worldLayer.addChildAt(bullet, worldLayer.getChildIndex(visionShade));
	else worldLayer.addChild(bullet);
	return bullet
}

function updateBullets(bulletsState){
	if (!app || !worldLayer) return;
	for (const state of Object.values(bulletsState)) {
		const bullet = bullets[state.id] || (!state.dead ? (bullets[state.id] = createBullet(state)) : null);
		if (!bullet) continue;
		if (state.dead){
			spawnImpact(sizingObjects(state.posX), sizingObjects(state.posY), state.gunName === 'plasma' ? 0x73d9ee : 0xf4d7a5, 4);
			worldLayer.removeChild(bullet);
			bullet.destroy();
			delete bullets[state.id];
		}else{
			bullet.x = sizingObjects(state.posX);
			bullet.y = sizingObjects(state.posY);
		}
	}
}
