const express = require("express");
const app = express()
const http = require('http').Server(app);
const io = require('socket.io')(http);
app.use(express.static("frontend/public"));

const { makeid } = require('./server/utils')
// const { startGameInterval } = require('./server/gameSocket')
const { gameLoop, initGame, addPlayer, setPlayerLoadout, switchPlayerGun } = require('./server/gameState')
const arenaMap = require('./frontend/public/map')

const state = {};
const clientRooms = {};
const gameIntervals = {};

function roomPlayers(roomName) {
	const room = io.sockets.adapter.rooms.get(roomName);
	return room ? [...room].map(id => ({ [id]: io.sockets.sockets.get(id)?.name || 'Player' })) : [];
}

function availableRooms() {
	return Object.keys(state).filter(code => {
		const room = io.sockets.adapter.rooms.get(code);
		return room && room.size > 0 && room.size < 10 && !state[code].onGoing;
	}).map(code => ({ code, players: io.sockets.adapter.rooms.get(code).size, capacity: 10 }));
}

function publishRooms() { io.emit('availableRooms', availableRooms()); }

function leaveGame(client) {
	const roomName = clientRooms[client.id];
	if (!roomName) return;
	client.leave(roomName);
	delete clientRooms[client.id];
	const game = state[roomName];
	if (!game) return;
	delete game.players[client.id];
	delete game.alive[client.id];
	const room = io.sockets.adapter.rooms.get(roomName);
	if (!room || room.size === 0) {
		clearInterval(gameIntervals[roomName]);
		delete gameIntervals[roomName];
		delete state[roomName];
	} else {
		io.to(roomName).emit('roomPlayers', roomPlayers(roomName));
		if (game.onGoing && !game.gameOver) checkWin(roomName);
	}
	publishRooms();
}

io.on('connection', client => {
	client.emit('availableRooms', availableRooms());
	client.on('listRooms', () => client.emit('availableRooms', availableRooms()));
	
	client.on('clientName', function(name) {
		client.name = name;
		client.emit('clientId', client.id)
	})

	//NEW GAME
	client.on('newGame', function() {
		leaveGame(client);
		let roomName = makeid(5);
		while (state[roomName]) roomName = makeid(5);
		clientRooms[client.id] = roomName;
		client.emit('gameCode', roomName);

		state[roomName] = initGame(client.id);
		client.join(roomName)

		setLoadout(client, ['scout', 'desert_eagle'])
		state[roomName].gameMode = 'PVP'

		io.to(roomName).emit('roomPlayers', roomPlayers(roomName));
		publishRooms();
	})

	//JOIN GAME
	client.on('joinGame', function(gameCode){
		gameCode = String(gameCode || '').trim().toUpperCase();
		const room = io.sockets.adapter.rooms.get(gameCode);
		let allUsers;
		let numClients;
		if (room){
			numClients = room ? room.size : 0;
		}
		if (numClients === 0 || numClients === undefined ){
			client.emit('unknownGame')
			return;
		} else if (numClients >= 10) { // Define numero de players
			client.emit('tooManyPlayers')
			return;
		} 
		if (!state[gameCode] || state[gameCode].onGoing) {
			client.emit('tooManyPlayers')
			return;
		}
		leaveGame(client);
		clientRooms[client.id] = gameCode;
		client.join(gameCode);
		client.number = numClients + 1;
		state[gameCode] = addPlayer(state[gameCode], client.id)

		setLoadout(client, ['scout', 'desert_eagle'])

		io.to(gameCode).emit('roomPlayers', roomPlayers(gameCode));
		publishRooms();
	})

	client.on('leaveGame', () => leaveGame(client));
	client.on('disconnect', () => leaveGame(client));

	
	client.on('mousePos', function(mousePos){
		try{
			const roomName = clientRooms[client.id];
			state[roomName].players[client.id].mousePos = mousePos
		}catch(err){

		}
	})
	// client.on('geralConstant', function(geralConstant){
	// 	const roomName = clientRooms[client.id];
	// 	state[roomName].players[client.id].widthConst = geralConstant
	// })

	client.on('fireBullet', function(bullet){
		firingBullet(bullet, client)
	})
	client.on('setLoadout', loadout => {
		const roomName = clientRooms[client.id];
		if (roomName && state[roomName] && !state[roomName].onGoing) setLoadout(client, loadout);
	});
	client.on('switchGun', slot => {
		const roomName = clientRooms[client.id];
		const game = state[roomName];
		if (!game || !game.onGoing || game.gameOver || !(client.id in game.alive)) return;
		switchPlayerGun(game.players[client.id], slot);
	});

	client.on('gameStatus', function(code){
		if (clientRooms[client.id] !== code || !state[code] || state[code].onGoing) return;
		const members = io.sockets.adapter.rooms.get(code);
		if (!members || members.size < 2) {
			client.emit('needPlayers');
			return;
		}
		state[code].alive = Object.fromEntries(Object.keys(state[code].players).map(id => [id, 0]));
		state[code].onGoing = true;
		publishRooms();
		io.sockets.in(code)
			.emit('startGame', 'start');
		startGameInterval(code);
	})

	//KEYS PRESSED 
	client.on('keyDown', function(keyCode) {
		const roomName = clientRooms[client.id];
		const vel = moveClient(keyCode);
		if (vel) {
			try{
				if (state[roomName].players[client.id].vel.x === 0){
					state[roomName].players[client.id].vel.x += vel.x;
				}
				if (state[roomName].players[client.id].vel.y === 0){
					state[roomName].players[client.id].vel.y += vel.y;
				}
				if (Math.abs(state[roomName].players[client.id].vel.x) > 3 && Math.abs(state[roomName].players[client.id].vel.y) > 3){	
					state[roomName].players[client.id].vel.x = state[roomName].players[client.id].vel.x/1.4
					state[roomName].players[client.id].vel.y = state[roomName].players[client.id].vel.y/1.4
				}
			}catch(err){
				console.error(err)
			}
		}
	})

	client.on('ping', function() {
	    client.emit('pong');
	});
})

app.get("/", (request, response) => {
  response.sendFile(__dirname + "/frontend/views/index.html");
});

const listener = http.listen(3000, () => {
  console.log("Your app is listening on port " + listener.address().port);
});

function moveClient(keyCode){
	try{
		keyCode = parseInt(keyCode)
	}catch(e){
		console.error(e)
		return;
	}

	switch (keyCode) {
		case 87: { // W up
			return { x: 0, y: -5 }
		}
		case 65: { //A left
			return { x: -5, y: 0 }
		}
		case 68: { //D right
			return { x: 5, y: 0 }
		}
		case 83: { // S down
			return { x: 0, y: 5 }
		}
	}
}

function startGameInterval(roomName) {
	if (gameIntervals[roomName]) return;
	gameIntervals[roomName] = setInterval(() => {
		if (!state[roomName] || !io.sockets.adapter.rooms.get(roomName)) {
			clearInterval(gameIntervals[roomName]);
			delete gameIntervals[roomName];
			return;
		}
		gameLoop(state[roomName]);
		emitNewBullets(roomName);
		updateBullets(roomName);
		emitGameState(roomName);
		if (!state[roomName].gameOver) {
			checkWin(roomName)
		}
		if (state[roomName].gameOver) {
			clearInterval(gameIntervals[roomName]);
			delete gameIntervals[roomName];
		}
	}, 1000 / 30)
}

function checkWin(roomName) {
	if (Object.keys(state[roomName].alive).length <= 1 && state[roomName].gameMode === 'PVP'){
				state[roomName].gameOver = true
				const winner = Object.keys(state[roomName].alive)[0] || null;
				io.sockets.in(roomName)
					.emit('winner', winner)
	}
}

function emitGameState(roomName){
	io.sockets.in(roomName)
		.emit('gameState', state[roomName].players);
}

function emitNewBullets(roomName) {
	if (Object.keys(state[roomName].bullets.newBullets).length > 0){
		io.sockets.in(roomName)
			.emit('newBullets', state[roomName].bullets.newBullets)
		state[roomName].bullets.newBullets = {}
	}
}

function setLoadout(client, loadout) {
	const roomName = clientRooms[client.id];
	const player = state[roomName]?.players[client.id];
	if (!player) return;
	setPlayerLoadout(player, loadout);
}

function firingBullet(bullet, client){
	try{
		const roomName = clientRooms[client.id];
		if (!roomName || !state[roomName] || !state[roomName].onGoing || state[roomName].gameOver || !(client.id in state[roomName].alive)) return;
		if (!bullet || !Number.isFinite(bullet.mouseX) || !Number.isFinite(bullet.mouseY)) return;
		const player = state[roomName].players[client.id];
		const gun = player.gunState;
		if (Date.now() - player.lastFire < gun.fire_rate * 1000) return;
		const aim = Math.atan2(bullet.mouseY - player.pos.y, bullet.mouseX - player.pos.x);
		for (let pellet = 0; pellet < gun.pellets; pellet++) {
			const angle = aim + (pellet - (gun.pellets - 1) / 2) * gun.spread;
			const id = state[roomName].bullets.numBullets++;
			const newBullet = {
				id, owner: client.id, gunName: gun.gunName, angle: angle * 180 / Math.PI,
				posX: player.pos.x + Math.cos(angle) * 35,
				posY: player.pos.y + Math.sin(angle) * 35,
				speedX: Math.cos(angle) * gun.bullet_speed,
				speedY: Math.sin(angle) * gun.bullet_speed,
				damage: gun.damage, range: gun.range, traveled: 0
			};
			state[roomName].bullets.newBullets[id] = newBullet;
			state[roomName].bullets.bullets[id] = newBullet;
		}
		player.lastFire = Date.now();

	}catch(e){console.error(e)}
}


function updateBullets(roomName){
	const bullets = state[roomName].bullets.bullets;
	if (Object.keys(bullets).length === 0) return;
	for (const [id, bullet] of Object.entries(bullets)) {
		if (bullet.dead) { delete bullets[id]; continue; }
		// Small steps prevent fast bullets from passing through thin targets.
		const stepDistance = Math.hypot(bullet.speedX, bullet.speedY) / 5;
		for (let step = 0; step < 5 && !bullet.dead; step++) {
			bullet.posX += bullet.speedX / 5;
			bullet.posY += bullet.speedY / 5;
			bullet.traveled += stepDistance;
			if (bullet.traveled >= bullet.range || bullet.posX < 0 || bullet.posX > arenaMap.width || bullet.posY < 0 || bullet.posY > arenaMap.height ||
				arenaMap.obstacles.some(box => bullet.posX >= box.x && bullet.posX <= box.x + box.width && bullet.posY >= box.y && bullet.posY <= box.y + box.height)) {
				bullet.dead = true;
				break;
			}
			checkIfHit(roomName, bullet, id);
		}
	}
	io.to(roomName).emit('bulletsState', bullets);
}

function checkIfHit(roomName, bullet, bulletId){
	if (!state[roomName] || state[roomName].gameOver) return;
	for (const id of Object.keys(state[roomName].players)){
		
		const target = state[roomName].players[id];
		if (target.dead || id === bullet.owner) continue;
		if (bullet.posX > target.pos.x - 13 && bullet.posX < target.pos.x + 13 && bullet.posY > target.pos.y - 32 && bullet.posY < target.pos.y + 32){
			target.health = Math.max(0, target.health - bullet.damage);
			state[roomName].bullets.bullets[bulletId].dead = true

			if (target.health === 0){
				target.dead = true
				delete state[roomName].alive[id]
			}
			break;
		}
	}
}
