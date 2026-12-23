module.exports = {
	weapons
}


function weapons(){
	return {
		'scout': {
			gunName: 'scout',
			magazine: 10,
			fire_rate: 0.45,
			bullet_speed: 25,
			reload_time: 3,
			damage: 22,
			url: '/imgs/weapons/scout.png'
		},
		'desert_eagle': {
			gunName: 'desert_eagle',
			magazine: 7,
			fire_rate: 0.9,
			bullet_speed: 32,
			reload_time: 2.2,
			damage: 45
		}
	}
}
