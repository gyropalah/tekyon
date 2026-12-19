# Tekyon

**Visit the site: [gyropalah.github.io/tekyon](https://gyropalah.github.io/tekyon/)**

Orbit mechanics, machine-learning, reverse engineering, aerospace and more, made by students, for students. Tekyon is a student aerospace project, and this repository holds its website.

[Preview](https://gyropalah.github.io/tekyon/) · [About](https://gyropalah.github.io/tekyon/about.html) · [Projects](https://gyropalah.github.io/tekyon/projects.html) · [Contact](https://gyropalah.github.io/tekyon/contact.html)

Plain HTML, CSS and JavaScript. There is no build step, so GitHub Pages can serve it as it is.

## Pages

- `index.html`: Preview. The dotted globe with live satellites and a transfer planner under the cursor.
- `about.html`: About. The mission, the Δv math (fold-out) and the crew.
- `projects.html`: Projects. Five project ideas (none built yet), each with a sketch and its core math in pseudocode.
- `contact.html`: Contact.

## How it works

- `js/engine.js` draws every canvas on the site: the moving space behind each page, the globe, and the small demos.
- `js/site.js` connects the engine to the canvases on each page and runs the project picker and the fade-ins.
- `js/live.js` downloads satellite orbital elements from [CelesTrak](https://celestrak.org) and works out where each satellite is now with [satellite.js](https://github.com/shashwatak/satellite-js) (MIT, bundled in `js/vendor`). The data is kept in the browser for 6 hours. If it can't be downloaded, the globe falls back to a simulated layout.

## Run it on your own computer

Open `index.html` in a browser. Live satellites need the page to be served over http, for example:

```
python -m http.server 8000
```

then open http://localhost:8000.

## Put it online with GitHub Pages (free)

1. The repository has to be public on a free GitHub account: Settings → General → Danger Zone → Change visibility.
2. Settings → Pages → Build and deployment → Source: "Deploy from a branch", Branch: `main`, folder `/ (root)`, Save.
3. After a minute the site is at `https://<your-username>.github.io/tekyon/`.
