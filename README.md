# Tekyon

**Visit the site: [gyropalah.github.io/tekyon](https://gyropalah.github.io/tekyon/)**

Orbit mechanics, machine-learning, reverse engineering, aerospace and more, made by students, for students. Tekyon is a student aerospace project, and this repository holds its website.

[Preview](https://gyropalah.github.io/tekyon/) · [About](https://gyropalah.github.io/tekyon/about.html) · [Projects](https://gyropalah.github.io/tekyon/projects.html) · [Contact](https://gyropalah.github.io/tekyon/contact.html)

Plain HTML, CSS and JavaScript. There is no build step, so GitHub Pages can serve it as it is.

## Pages

- `index.html`: Preview. The dotted globe with live satellites and a transfer planner under the cursor. The Moon opens the projects page, and each floating rock opens one project.
- `about.html`: About. The mission and the Δv math (fold-out).
- `projects.html`: Projects. Five project ideas (none built yet) with search, tag and status filters and the sources behind each, then a sketch of each with its core math in pseudocode.
- `contact.html`: Contact.

## Adding a project

Projects live in `projects.json`. Add an entry with an `id`, `title`, `summary`, `status` (`idea`, `in-progress` or `live`), `tags`, at least one entry in `sources`, the `added` date, and a `url` once it's online. The projects page shows an entry only if it lists sources. `sketch` (0 to 4) links a card to one of the drawings on the page.

## How it works

- `js/engine.js` draws every canvas on the site: the moving space behind each page, the globe, and the small demos.
- `js/site.js` connects the engine to the canvases on each page and runs the project picker and the fade-ins. The other pages pick their backdrop with `data-body` on `<body>`: About the Moon, Projects Mars, Contact the Voyager 1 probe, and the 404 page Jupiter.
- `js/projects.js` loads `projects.json` and runs the search, filters and cards on the projects page.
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
