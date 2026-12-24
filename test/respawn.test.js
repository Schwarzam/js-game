const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const sprite = {
  x: 100, y: 100, direction: 'dead', textures: ['dead'],
  positionInitialized: true, position: { set() {} },
  gun: { visible: false, position: { set(x, y) { this.x = x; this.y = y; } }, recoil: 5 }
};
const context = vm.createContext({
  io: () => ({}),
  arenaMap: { width: 1900, height: 1200 },
  document: { getElementById: () => null },
  mockSprite: sprite
});
vm.runInContext(fs.readFileSync(require.resolve('../frontend/public/script.js'), 'utf8'), context);
vm.runInContext(`
  app = {}; worldLayer = {}; myID = 'p'; geralConstant = 1;
  player = { p: mockSprite }; playerSheet.standSouth = ['standing'];
  playerDead = true; lastHealth = {};
  updateCamera = () => {}; updateWeaponHud = () => {};
`, context);
vm.runInContext(`handleGameState({ p: {
  pos: { x: 100, y: 100 }, mousePos: { x: 120, y: 100 },
  health: 100, dead: false
} })`, context);
assert.strictEqual(sprite.gun.visible, true);
assert.strictEqual(sprite.gun.position.x, 100);
assert.strictEqual(sprite.gun.recoil, 0);
assert.strictEqual(sprite.direction, 'standSouth');
assert.strictEqual(vm.runInContext('playerDead', context), false);
console.log('Respawn weapon passed');
