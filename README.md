# Fighter jet simulator

A 3D fighter jet game that runs in the browser. Created by Tanvir Rahman.

**Play it: https://tanvir362646.github.io/fighter-jet-simulator/**

There are two modes:

- **Free mode**: free flight with no raiders, five sorties and an endless patrol over limestone sea stacks. Dogfight raiders, sink ships, stop bombers and face an ace pilot.
- **Online battle**: up to six real pilots, everyone for themselves, by quick match or with a room code for friends.

Collect coins and diamonds as you play, then spend them in the hangar on four more jets, upgrades and paint. They are earned in the game only and saved in your browser.

## Controls

| Control | Action |
|---|---|
| Mouse, arrows or WASD | Steer |
| Left click or Space | Guns |
| Right click or E | Missile, once locked |
| Shift | Afterburner |
| Mouse wheel, or Z and X | Speed: slower and faster |
| Q or B | Brake |
| F | Flares: break a lock, or fool a missile |
| R | Next target |
| V | Nose view |
| P or Esc | Pause and options |

On phones and tablets the game is always horizontal, so hold the device sideways. You get a thumb stick, a speed lever and buttons for Fire, Missile, Boost, Brake, Flares and Target. Button size, left-handed layout, automatic guns and vibration are in the options. Gamepads are supported.

## Graphics

Eroded terrain, PBR materials, a wave shader, atmospheric scattering, volumetric clouds, motion blur and HDR lighting, built with [three.js](https://threejs.org). It needs a browser with WebGL 2. If it runs slowly, lower the picture quality in the options.

## Run it on your computer

With [Node.js](https://nodejs.org) 20 or newer installed, run `npm start` and open http://localhost:8080. There is nothing to install or build.

## Game server

`server/server.js` runs the online battles and also hands out the game itself, so one address can do both. It needs no packages.

1. Host this repository on any service that runs Node.js and allows web sockets. The start command is `npm start`; the service tells it the port through `PORT`.
2. Set `TRUST_PROXY` to the number of proxies the service puts in front, usually `1`. Without it, all players count as one visitor and only 12 can connect.
3. Put the server's address in `GAME_SERVER` at the top of `js/net.js`, for example `wss://my-game.example.com`, so the page on GitHub uses it too.

Without a server, online battles still work: players' browsers connect directly to each other, introduced by the free public [PeerJS](https://peerjs.com) service, and one of them runs the battle. Run the server's tests with `npm test`.
