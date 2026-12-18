# Floorplan 3D Walkthrough

Live walkthrough: [https://rdasilvafreitas77-ctrl.github.io/Floorplan-3d-walkthrough-/](https://rdasilvafreitas77-ctrl.github.io/Floorplan-3d-walkthrough-/)

Phone-friendly 3D walkthrough of **Glebe Road, Forest Hall (NE12)**. The page is a single HTML file: Three.js from a CDN, the house inlined, and textures drawn on a canvas. There is no build step.

The site root redirects straight into `glebe-road/`. If the redirect does not fire, use **Open the walkthrough** on that page.

## Project structure

```
index.html              Site root. Redirects to ./glebe-road/
.nojekyll               Skip Jekyll so Pages serves every file
.github/workflows/pages.yml   Publish the repo root with GitHub Actions
glebe-road/
  index.html            Published Glebe Road walkthrough
  house.json            Walls, rooms, openings, stairs, exterior (metres)
  plan.png              Source floor plan
  overlay_check.png     house.json drawn on top of plan.png
  screenshots/          Room captures
template.html           Same shell as glebe-road/index.html, for the next property
verify_overlay.py       Draw walls, windows, and doors on a plan image
capture_rooms.mjs       Headless Chrome screenshots of each room
```

`glebe-road/index.html` does not request `house.json`, `plan.png`, or the screenshots. Those files are the source and the checks. The only network request the walkthrough makes is Three.js:

`https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js`

Paths inside the page are absolute (that CDN URL) or inlined, so the page still works when Pages serves it from `/Floorplan-3d-walkthrough-/glebe-road/`.

## Run locally

From this repository:

```bash
python3 -m http.server 8080
```

Open [http://127.0.0.1:8080/](http://127.0.0.1:8080/). The root page sends you to the walkthrough. On a phone on the same network, use this computer's LAN address and port `8080`.

The browser needs access to jsDelivr so Three.js can load.

## Add a property

1. Create a folder, for example `new-property/`, and add:
   - `plan.png` — the floor plan scan
   - `house.json` — same shape as `glebe-road/house.json`: `meta`, `floors`, `rooms` (bounds and `cameraStart`), `walls` (each opening has `type`, `offset`, `width`, `sill`, `head`), `stairs`, and `exterior`. Units are metres. X is left to right, Z is rear to front, Y is up.

2. Check that the walls sit on the plan. From the property folder:

   ```bash
   python3 ../verify_overlay.py house.json plan.png overlay_check.png
   ```

   This needs Pillow (`pip install pillow`). Red is wall, cyan is window, green is door. The default scale is `430 / 5.68` pixels per metre, and the plan origins are ground `(64, 307)` and first `(585, 308)`, which match the Glebe Road scan. Pass a fourth argument to change the scale. If a new scan is framed differently, edit the `origins` in `verify_overlay.py`.

3. Copy `template.html` to `new-property/index.html`. Replace the `const HOUSE = { ... };` value with the new `house.json` (the page does not fetch that file). Update the `<title>`. Room fixtures in the script are written for Glebe Road, so adjust those for the new plan.

4. Capture screenshots with Chrome or Chromium (WebGL). From the repo root:

   ```bash
   node capture_rooms.mjs new-property
   ```

   With no argument it captures `glebe-road/` next to the script and writes `screenshots/`.

5. Point the redirect in the root `index.html` at the new folder if that property should open first. Push to `main`. The Pages workflow uploads the repository root and deploys it.

## GitHub Pages

`.github/workflows/pages.yml` deploys this repository on every push to `main`, and it can also be run by hand from the Actions tab. The site source has to be **GitHub Actions**:

**Settings → Pages → Build and deployment → Source: GitHub Actions**

Until that is selected, the workflow cannot publish and the live URL above stays empty. After selecting it, rerun the failed workflow (or push again) if the first run started before Pages was turned on.
