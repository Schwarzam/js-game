# Simple Socket.io JavaScript Game

I created a simple multiplayer game where players take shoot down their opponents. The game is fast-paced and highly competitive, making for an exciting gameplay experience.

This game is good to play on LAN, but also, if you want to play online just open router ports.

#### To install:

```
npm install
```

Then just run:

```
npm start 
```

Have fun!

### Playing

- Enter a name once; the browser remembers it. Use **Change name** on the menu to edit it.
- Create a room, pick one from **Available rooms**, or join with a room code. The room host can choose Dust II or Depot in the waiting room.
- The room host chooses **Elimination** or **Bomb round**. Elimination can enable 3.5 second respawns; that match lasts three minutes and the most eliminations wins.
- In a bomb round, attackers plant at site A or B by holding **E** for 2.2 seconds. Defenders hold **E** near the planted bomb for 3.2 seconds to defuse it. The bomb explodes after 35 seconds. A fallen carrier drops the bomb for another attacker to collect with **E**.
- Press **Q** for a flash or **G** for smoke. Each player has one of each per match. The flash blinds nearby players with a clear line of sight; smoke blocks sight for a few seconds.
- Choose two different weapons in the waiting room. The browser remembers both slots for your next visit. Compare their power, fire rate, range, and projectile speed in the stats panel.
- Move with **W A S D**, aim and fire with the mouse, and switch weapons with **1** and **2**.
- Stand on the green healing station to recover 30 health. Each player can heal once every eight seconds, up to 100 health.
- The camera follows your character across the chosen map. Dust II has A and B sites, mid, tunnels, catwalk, and long routes; Depot has warehouses and open loading lanes. Arrows at the edge of the screen point toward visible off-screen opponents.
- Use the **+** and **−** buttons or the mouse wheel over the arena to zoom in and out.
- On a phone, rotate to landscape. Use the left stick to move, the right stick to aim, and hold **FIRE** to shoot. Tap the weapon buttons to switch guns.
- The arena has short vision in all directions and a longer 30° cone toward your aim. Cover and smoke cast shadows. Phone players can use the on-screen flash, smoke, and plant/defuse buttons.
