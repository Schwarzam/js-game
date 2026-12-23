const assert = require('assert');
const arenaMap = require('../frontend/public/map');
const { initGame, addPlayer } = require('../server/gameState');
const tactics = require('../server/tactics');

assert.strictEqual(tactics.clearSight({ x: 300, y: 300 }, { x: 600, y: 300 }), false);
assert.strictEqual(tactics.clearSight({ x: 300, y: 150 }, { x: 600, y: 150 }), true);
assert.deepStrictEqual(tactics.validRules({ mode: 'bomb', respawn: true }), { mode: 'bomb', respawn: false });

const game = addPlayer(initGame('attacker'), 'defender');
game.rules = tactics.validRules({ mode: 'bomb' });
tactics.startMatch(game, 1000);
assert.strictEqual(game.players.attacker.team, 'attack');
assert.strictEqual(game.players.defender.team, 'defend');
assert.strictEqual(game.bomb.carrier, 'attacker');

const site = arenaMap.bombSites[0];
game.players.attacker.pos = { x: site.x, y: site.y };
assert.strictEqual(tactics.interactBomb(game, 'attacker', true, 2000), true);
assert.strictEqual(tactics.tickBomb(game, 4200), null);
assert.strictEqual(game.bomb.status, 'planted');
game.players.defender.pos = { x: site.x, y: site.y };
assert.strictEqual(tactics.interactBomb(game, 'defender', true, 5000), true);
assert.strictEqual(tactics.tickBomb(game, 8200), 'defend');
assert.strictEqual(game.bomb.status, 'defused');

const respawnGame = addPlayer(initGame('one'), 'two');
respawnGame.rules = tactics.validRules({ mode: 'elimination', respawn: true });
respawnGame.players.one.dead = true;
respawnGame.players.one.health = 0;
respawnGame.players.one.deaths = 1;
respawnGame.players.one.respawnAt = 4500;
assert.deepStrictEqual(tactics.updateRespawns(respawnGame, 4499), []);
assert.deepStrictEqual(tactics.updateRespawns(respawnGame, 4500), ['one']);
assert.strictEqual(respawnGame.players.one.health, 100);

const flash = tactics.throwGrenade(respawnGame, 'one', { type: 'flash', x: 200, y: 200 }, 5000);
assert.ok(flash);
assert.strictEqual(respawnGame.players.one.grenades.flash, 0);
assert.strictEqual(tactics.throwGrenade(respawnGame, 'one', { type: 'flash', x: 200, y: 200 }, 5100), null);
assert.strictEqual(tactics.tickGrenades(respawnGame, 5849).length, 0);
assert.ok(tactics.tickGrenades(respawnGame, 5850).some(item => item.id === 'one'));

console.log('Tactical rules passed');
