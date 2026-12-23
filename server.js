const express = require("express");
const app = express()
const http = require('http').Server(app);
const io = require('socket.io')(http);
app.use(express.static("frontend/public"));

const { makeid } = require('./server/utils')
// const { startGameInterval } = require('./server/gameSocket')
const { gameState, gameLoop, initGame, addPlayer } = require('./server/gameState')
const { weapons } = require('./server/weapons')

const state = {};
const clientRooms = {};
const gameIntervals = {};

function roomPlayers(roomName) {
	const room = io.sockets.adapter.rooms.get(roomName);
	return room ? [...room].map(id => ({ [id]: io.sockets.sockets.get(id)?.name || 'Player' })) : [];
}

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
}

io.on('connection', client => {
	
	client.on('clientName', function(name) {
		client.name = name;
		client.emit('clientId', client.id)
	})

	//NEW GAME
	client.on('newGame', function() {
		leaveGame(client);
		let roomName = makeid(5);
		clientRooms[client.id] = roomName;
		client.emit('gameCode', roomName);

		state[roomName] = initGame(client.id);
		client.join(roomName)

		chooseGun(client, 'scout')
		state[roomName].gameMode = 'PVP'

		io.to(roomName).emit('roomPlayers', roomPlayers(roomName));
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

		chooseGun(client, 'scout')

		io.to(gameCode).emit('roomPlayers', roomPlayers(gameCode));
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

	client.on('gameStatus', function(code){
		if (clientRooms[client.id] !== code || !state[code] || state[code].onGoing) return;
		const members = io.sockets.adapter.rooms.get(code);
		if (!members || members.size < 2) {
			client.emit('needPlayers');
			return;
		}
		state[code].alive = Object.fromEntries(Object.keys(state[code].players).map(id => [id, 0]));
		state[code].onGoing = true;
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
		emitGameState(roomName);
		updateBullets(roomName);
		if (!state[roomName].gameOver) {
			checkWin(roomName)
		}
		if (state[roomName].gameOver) {
			clearInterval(gameIntervals[roomName]);
			delete gameIntervals[roomName];
		}
	}, 1000 / 50)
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

	if (Object.keys(state[roomName].bullets.newBullets).length > 0){
		io.sockets.in(roomName)
			.emit('newBullets', state[roomName].bullets.newBullets)
		state[roomName].bullets.newBullets = {}
	}
}

function chooseGun(client, gun){
	try{
		const roomName = clientRooms[client.id];
		state[roomName].players[client.id].gunState = weapons()[gun]
	}catch(e){

	}
	
}

function firingBullet(bullet, client){
	try{
		const roomName = clientRooms[client.id];
		if (!roomName || !state[roomName] || !state[roomName].onGoing || state[roomName].gameOver || !(client.id in state[roomName].alive)) return;
		var damage = state[roomName].players[client.id].gunState.damage;

		if (+new Date() - state[roomName].players[client.id].lastFire < state[roomName].players[client.id].gunState.fire_rate * 1000){

		}else{
		
			var x = state[roomName].players[client.id].pos.x
			var y = state[roomName].players[client.id].pos.y
			
			const a = Math.atan2(bullet.mouseY - y, bullet.mouseX - x);
			const id = state[roomName].bullets.numBullets

			newBullet = {
							id: id,
							angle: a * 180/Math.PI, 
							posX: x + Math.cos(a) * 30,
							posY: y + Math.sin(a) * 50,
							speedX: Math.cos(a) * state[roomName].players[client.id].gunState.bullet_speed,
							speedY: Math.sin(a) * state[roomName].players[client.id].gunState.bullet_speed,
							damage: damage
						}

			state[roomName].bullets.newBullets[state[roomName].bullets.numBullets] = newBullet
			state[roomName].bullets.bullets[state[roomName].bullets.numBullets] = newBullet
			state[roomName].bullets.numBullets = state[roomName].bullets.numBullets + 1	

			state[roomName].players[client.id].lastFire = +new Date();
		}

	}catch(e){console.error(e)}
}


function updateBullets(roomName){
	const keys = Object.keys(state[roomName].bullets.bullets)
	for (i in keys){

		if(state[roomName].bullets.bullets[keys[i]].dead){
				delete state[roomName].bullets.bullets[keys[i]]

		}else if (state[roomName].bullets.bullets[keys[i]].posX > 1600 || state[roomName].bullets.bullets[keys[i]].posX < -100){
			state[roomName].bullets.bullets[keys[i]].dead = true
		}else if (state[roomName].bullets.bullets[keys[i]].posY > 1600 || state[roomName].bullets.bullets[keys[i]].posY < -100){
			state[roomName].bullets.bullets[keys[i]].dead = true
		}else{
			state[roomName].bullets.bullets[keys[i]].posX += state[roomName].bullets.bullets[keys[i]].speedX;
			state[roomName].bullets.bullets[keys[i]].posY += state[roomName].bullets.bullets[keys[i]].speedY;
			
			checkIfHit(roomName, state[roomName].bullets.bullets[keys[i]].posX, state[roomName].bullets.bullets[keys[i]].posY, state[roomName].bullets.bullets[keys[i]].damage, keys[i])
		}
	}
	io.sockets.in(roomName)
			.emit('bulletsState', state[roomName].bullets.bullets)
}

function checkIfHit(roomName ,BulletPosx, BulletPosy, damage, BulletId){
	if (!state[roomName] || state[roomName].gameOver) return;
	for (const id of Object.keys(state[roomName].players)){
		
		const target = state[roomName].players[id];
		if (target.dead) continue;
		if (BulletPosx > target.pos.x - 13 && BulletPosx < target.pos.x + 13 && BulletPosy > target.pos.y - 32 && BulletPosy < target.pos.y + 32){
			target.health -= damage
			state[roomName].bullets.bullets[BulletId].dead = true

			if (target.health < 1){
				target.dead = true
				delete state[roomName].alive[id]
			}
			break;
		}
	}
}
