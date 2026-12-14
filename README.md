# Kasumi Drive

[Play in your browser](https://lenkazuma.github.io/kasumi-drive/)

An original driving prototype set in a fictional Japanese commercial district at dusk. Explore a roughly one-kilometre-square street grid, or race two rivals through nine gates on the Shinjuku Sprint. The city is not a scale reconstruction of Tokyo.

## Drive

- W/A/S/D or arrows: accelerate, steer and brake. Hold the brake at rest to reverse.
- Space: handbrake. C: cycle chase, wide and bonnet cameras. R: reset or restart the race.
- E: enter or leave the sprint. The first three seconds are a standing countdown. Aim for the turquoise gates in order. Best time is saved in this browser.
- T: cycle dynamic weather, dry and rain. M: mute. Esc: pause, repaint or switch between the S and GT trims in free roam.
- Touch: use the on-screen pedals, steering and drift controls. Landscape orientation recommended.

Sound starts on the first key or tap. The game prefers WebGPU and falls back to WebGL 2. Append `?webgl` to force the fallback. A hardware-accelerated desktop browser and Japanese system fonts are recommended.

## Local development

Use Node 22.12+ and run `npm ci`, then `npm run dev`. Run `npm test` for the physics and race simulations. `npm run build` outputs a self-contained static site in `dist/`. Pushes to `main` test, build and deploy through GitHub Pages.

For browser checks, run `npx vite preview --port 5184` after building, then `node tools/smoke.js` with Google Chrome installed. An optional first argument sets the URL. `WIDTH`, `HEIGHT`, `TOUCH`, `SHORT` and `PREFIX` configure the captures in the ignored `captures/` directory.

## How it works

- `tools/car.py` lofts the body, glazing and trim, builds wheels, light clusters and aero details, generates a weave texture, and exports the GLB with Blender. Regenerate with Python 3.13 and `bpy==5.3.1`. `src/garage.js` builds the GT aero kit on the same chassis.
- `tools/sky.py` ray marches through a seeded three-dimensional density volume and bakes the result to a panorama. Rebuild with Python, NumPy, SciPy and Pillow. Both generated assets are checked in; Python is not needed to play or deploy.
- Three.js renders batched buildings, canvas-generated signs and shopfronts, moving pedestrians and traffic. A planar reflection pass, noise-driven surface distortion and an approximate Fresnel term simulate wet asphalt. Body reflections use a procedural environment map. The clouds are a moving bake, not a live atmospheric simulation. There are no downloaded art assets or sound samples.
- A fixed 120 Hz single-track vehicle model combines longitudinal and lateral grip, automatic shifting, spring motion and handbrake slip. Road and vehicle collisions are simplified, with kinematic traffic. Engine and environmental audio are synthesized in Web Audio.

This is a playable slice, not a full-scale commercial driving simulator. Frame rate depends on GPU, browser and display resolution; rendering resolution adapts to sustained low frame rates.
