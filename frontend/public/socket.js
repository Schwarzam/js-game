socket.on('clientId', setId)
socket.on('gameState', handleGameState)

socket.on('gameCode', handleGameCode)

socket.on('unknownGame', handleUnknownGame)
socket.on('tooManyPlayers', handleTooManyPlayers)

socket.on('roomPlayers', handleRoomPlayers)

socket.on('startGame', handleStartGame)
socket.on('winner', handleWin)
socket.on('needPlayers', () => showError(lobbyError, 'Wait for another player before starting.'))

function setId(id){
	myID = id
}

function handleUnknownGame(){
	reset('Room not found. Check the code and try again.');
}

function handleTooManyPlayers(){
	reset('This room is full or already in progress.');
}

function reset(message) {
	playerNumber = null;
	gameCode = null;
	showScreen(initialScreen);
	showError(menuError, message);
}

function handleWin(result) {
 const id = result && typeof result === 'object' ? result.id : result;
 const team = result && typeof result === 'object' ? result.team : null;
 const winner = players.find(player => Object.keys(player)[0] === id);
 const myTeam = latestGameState?.[myID]?.team;
 const title = team ? (team === myTeam ? 'Your team won!' : `${team === 'attack' ? 'Attackers' : 'Defenders'} won!`)
   : !id ? 'Draw!' : id === myID ? 'You won!' : `${winner ? Object.values(winner)[0] : 'Another player'} won!`;
	document.getElementById('resultTitle').textContent = title;
	document.getElementById('gameResult').hidden = false;
}
