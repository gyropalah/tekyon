# Adding your project to Tekyon

Tekyon's hub lists orbit mechanics and aerospace projects made by students. Your project stays on your own site; the hub keeps a short entry in `projects.json` that points to it.

The full guide, with an example entry, is on the site: **[gyropalah.github.io/tekyon/submit.html](https://gyropalah.github.io/tekyon/submit.html)**

## The rules

1. **Sources are required.** Every entry lists at least one source: the papers, books, datasets and code you built on. No sources, no listing.
2. **On topic.** Orbit mechanics, spaceflight or aerospace engineering.
3. **Open.** The code is public, with a license.
4. **It works.** The `url` opens your project. A GitHub Pages site that runs in the browser is ideal.
5. **Honest.** Say what it does and what it doesn't, mark its status (`idea`, `in-progress`, `live`) and credit the people you worked with.
6. **Clean.** No ads, trackers, logins or anything that could harm a visitor.

## How to submit

1. Open [`projects.json`](projects.json) on GitHub and press the pencil to edit it. GitHub makes your own copy.
2. Add your entry at the end of the `projects` list.
3. Commit, then open a pull request.
4. A check (`.github/scripts/check-projects.js`) reads the file. If it shows a red ✕, its log says what to fix.
5. Once the entry is accepted, it appears on the hub within a few minutes.

You can run the same check on your own computer with `node .github/scripts/check-projects.js`.
