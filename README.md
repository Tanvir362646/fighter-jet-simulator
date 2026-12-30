# Fighter jet simulator

A 3D fighter jet game that runs in the browser. Created by Tanvir Rahman.

**Play it: https://tanvir362646.github.io/fighter-jet-simulator/**

There are three modes:

- **Chapters**: a story in five chapters with 25 levels, over green, snowy and volcanic islands, by day and by night. There are battles, timed defences, ring races and a boss at the end of every chapter.
- **Free mode**: free flight with no raiders, five sorties and an endless patrol over limestone sea stacks. Dogfight raiders, sink ships, stop bombers and face an ace pilot.
- **Online battle**: up to six real pilots, everyone for themselves, by quick match or with a room code for friends.

Collect coins and diamonds as you play, then spend them in the hangar on ten more jets, repair kits, shields, upgrades and paint. Progress is saved in your browser.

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
| 1 | Repair kit |
| 2 | Shield |
| R | Next target |
| V | Nose view |
| P or Esc | Pause and options |

On phones and tablets the game is always horizontal, so hold the device sideways. You get a thumb stick, a speed lever and buttons for Fire, Missile, Boost, Brake, Flares, Target, Repair and Shield. Button size, left-handed layout, automatic guns and vibration are in the options. Gamepads are supported.

## Graphics

Eroded terrain, PBR materials, a wave shader, atmospheric scattering, volumetric clouds, rain, snow and lightning, motion blur and HDR lighting, built with [three.js](https://threejs.org). It needs a browser with WebGL 2. If it runs slowly, lower the picture quality in the options.

## Run it on your computer

With [Node.js](https://nodejs.org) 20 or newer installed, run `npm start` and open http://localhost:8080. There is nothing to install or build.

## Shop

Players can buy coins and diamonds with bKash. A web page cannot see a bKash account, so the owner checks every payment:

1. The player pays in their own bKash app, types the TrxID into the game and sends the order by SMS.
2. The owner opens the link in the SMS (`owner.html`; add the private key there once, after typing the address yourself), finds the money in the bKash app, and presses **Make the code**.
3. The owner sends the code back. The player opens the link or pastes the code, and the pack is added once.

Codes are signed with a private key that is not in this repository. The number, the payment method and the packs are in `js/packs.js`. The game never asks for a bKash PIN or one-time code. Coins are kept in the player's browser, so this protects the shop from false codes, not a player from changing their own game.

## Accounts

"Continue with Google" uses [Firebase](https://firebase.google.com) on its free plan. It stays hidden until it is set up:

1. In the Firebase console, create a project and add a web app. Paste its `firebaseConfig` into `ACCOUNT_CONFIG` in `js/account.js`. This config is meant to be public.
2. In Authentication, enable Google under **Sign-in method**, and add the site's address under **Settings, Authorized domains**.
3. Create a Firestore database in production mode, and paste `firestore.rules` into its **Rules** tab.

## Game server

`server/server.js` runs the online battles and also hands out the game itself, so one address can do both. It needs no packages.

1. Host this repository on any service that runs Node.js and allows web sockets. The start command is `npm start`; the service tells it the port through `PORT`.
2. Set `TRUST_PROXY` to the number of proxies the service puts in front, usually `1`. Without it, all players count as one visitor and only 12 can connect.
3. Put the server's address in `GAME_SERVER` at the top of `js/net.js`, for example `wss://my-game.example.com`, so the page on GitHub uses it too.

Without a server, online battles still work: players' browsers connect directly to each other, introduced by the free public [PeerJS](https://peerjs.com) service, and one of them runs the battle. Run the server's tests with `npm test`.
