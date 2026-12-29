# Fighter jet simulator

A 3D fighter jet game that runs in the browser. Created by Tanvir Rahman.

**Play it: https://tanvir362646.github.io/fighter-jet-simulator/**

Fly five sorties and an endless patrol over limestone sea stacks. Dogfight raiders, sink ships, stop bombers and face an ace pilot.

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
| F | Flares |
| R | Next target |
| V | Nose view |
| P or Esc | Pause and options |

On phones and tablets the game is always horizontal, so hold the device sideways. You get a thumb stick, a speed lever and buttons for Fire, Missile, Boost, Brake, Flares and Target. Button size, left-handed layout, automatic guns and vibration are in the options. Gamepads are supported.

## Graphics

Eroded terrain, PBR materials, a wave shader, atmospheric scattering, volumetric clouds, motion blur and HDR lighting, built with [three.js](https://threejs.org). It needs a browser with WebGL 2. If it runs slowly, lower the picture quality in the options.

## Run it on your computer

With [Node.js](https://nodejs.org) installed, run `node serve.js` and open http://localhost:5201. There is nothing to build.
