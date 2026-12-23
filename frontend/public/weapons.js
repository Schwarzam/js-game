const weaponCatalog = {
  scout: { gunName: 'scout', label: 'Scout', role: 'Fast rifle', damage: 22, fire_rate: 0.45, bullet_speed: 25, range: 850, pellets: 1, spread: 0 },
  desert_eagle: { gunName: 'desert_eagle', label: 'Desert Eagle', role: 'Heavy pistol', damage: 45, fire_rate: 0.9, bullet_speed: 32, range: 900, pellets: 1, spread: 0 },
  smg: { gunName: 'smg', label: 'SMG', role: 'Rapid fire', damage: 12, fire_rate: 0.18, bullet_speed: 24, range: 620, pellets: 1, spread: 0 },
  shotgun: { gunName: 'shotgun', label: 'Shotgun', role: 'Close range spread', damage: 12, fire_rate: 1.1, bullet_speed: 22, range: 290, pellets: 5, spread: 0.14 },
  sniper: { gunName: 'sniper', label: 'Sniper', role: 'Long range precision', damage: 70, fire_rate: 1.4, bullet_speed: 44, range: 1300, pellets: 1, spread: 0 },
  lmg: { gunName: 'lmg', label: 'LMG', role: 'Sustained fire', damage: 15, fire_rate: 0.25, bullet_speed: 23, range: 760, pellets: 1, spread: 0 },
  plasma: { gunName: 'plasma', label: 'Plasma Blaster', role: 'Slow energy bolt', damage: 32, fire_rate: 0.6, bullet_speed: 18, range: 500, pellets: 1, spread: 0 }
};
if (typeof module !== 'undefined' && module.exports) module.exports = weaponCatalog;
