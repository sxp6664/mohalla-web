# Mohalla: Saat Thikri

**Saat Thikri (also called Pitthu or Lagori), the Indian street game, playable in your browser.**

**▶ Play: https://sxp6664.github.io/mohalla-web/**: no download or sign-up, works on phone and laptop.

![Aiming at the pile at golden hour](docs/throw.png)

Smash a pile of seven stones with a tennis ball, then race to rebuild it while the other team tries to tag you out with the same ball. Five-a-side against computer players in a dusty lane: houses with balconies and water tanks, tangled electric wires, bunting, a chai stall, an auto-rickshaw and neighbours watching from their steps.

| The scramble | Night, under the street lamps |
|---|---|
| ![Scramble after the smash](docs/scramble.png) | ![The lane at night](docs/night.png) |

## How to play

1. **Throw:** you get 3 throws from the chalk line. Aim, hold to charge the power, release to throw.
2. **Scramble:** run to the scattered stones, pick them up and stack all 7 in the chalk ring. Shout "Pitthu!"
3. **Dodge:** defenders throw the ball at you. A hit means you're out. If everyone is out, the round goes to them.

Then the teams swap: you defend, catching the ball and throwing it at their runners. First to 5 rounds wins.

| | Keyboard | Touch |
|---|---|---|
| Move / aim | `WASD` or arrows, or drag | Joystick, or drag |
| Charge and throw | Hold `Space`, release | Hold **THROW**, release |
| Pick up / stack | `E` | **PICK** |
| Time of day, quality, sound, FPS, restart | `T` `G` `M` `F` `R` | |

## How it's built

- **Three.js (WebGL)**, written as plain ES modules with no build step and no image or sound files: every texture (dusty ground, weathered plaster, clay tiles, shop signs) is drawn on a canvas at load, and every sound is synthesised with the Web Audio API.
- **The rules, AI and physics are a port of [Mohalla](https://github.com/sxp6664/mohalla-engine)**, my C++20 / Vulkan engine, including the balance constants tuned there with a headless bot simulator.
- **Fixed-step simulation (120 Hz)**, so the game plays the same at any frame rate. That's the lesson from a frame-rate bug the C++ simulator caught.
- **Game feel:** slow motion and camera shake on the smash, dust, a dotted aim guide, a cheering crowd and callouts.
- **Lighting:** a physical sky, soft shadows and image-based lighting, with golden hour, afternoon and night (street lamps and the chai stall's bulbs light the lane).
- **Tested** by playing it in headless Chrome, and by running 348 rounds (44 full matches) of the game code with bot players: no errors, both roles, a median scramble of 14 s.

## Run it locally

Any static file server works:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Credits

Three.js is © the three.js authors (MIT, see `vendor/THREE_LICENSE`). Game code and art: MIT, © 2026 Shrey Patel.
