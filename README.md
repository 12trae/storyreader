# The Story Archive — v0.1

A reusable, static reading platform inspired by the uploaded Dawn Chorus, Vertical Limits, Olympus, cold-water trilogy and Borrowed Sun HTML interfaces. No original manuscript has been included: the two tiny stories are disposable demo content. The name is provisional. No backend, account, database, paid dependency, or JavaScript framework.

## Run locally

Requires Python 3.10+. From this directory:

```sh
python build.py
python -m http.server 8000 --directory docs
```

Open http://localhost:8000. Alternatively open `docs/index.html` directly (Google Fonts require internet, with local serif/sans fallbacks).

## Publish a chapter

1. In `stories/<story-id>/`, copy a chapter Markdown file to the next zero-padded number, e.g. `003.md`.
2. Edit the `title`, optional `group`, and body. Blank lines separate paragraphs. `*italic*`, `**bold**`, `> quote`, `* * *` scene breaks, and `##`/`###` subheadings are supported. Raw HTML is escaped. This is intentionally a small literary Markdown subset, not a full Markdown engine.
3. Run `python build.py` to preview. Commit and push the source files to `main`. With Pages Actions enabled, the workflow rebuilds and publishes automatically. No HTML/CSS/JS edit is needed for routine chapters.

## Add a story

Copy a demo folder, give it a unique lower-case hyphenated ID, edit `story.json` (title, genre, status, description, symbol and palette), remove the sample chapters, and add your own `001.md`. To hide an entire story from the generated site, set `"draft": true` in its JSON. For a chapter draft, prefix its filename with `_`. **Public repository history still exposes draft source files; keep private manuscripts outside a public repository.** Stable folder and chapter IDs preserve existing links and reading progress. Remove both demo folders when adding actual stories.

## GitHub Pages setup (one-time)

Create an empty public GitHub repository (suggested name `story-archive`), then from this project directory run:

```sh
git init -b main
git add .
git commit -m "Initial story reader"
git remote add origin https://github.com/YOUR-USERNAME/story-archive.git
git push -u origin main
```

In the repository, open Settings → Pages → Build and deployment → Source → GitHub Actions. If the first workflow ran before Pages was enabled, rerun it in Actions. The deployment job will report the actual URL. Future pushes to main automatically rebuild and deploy. Alternatively, use **Deploy from a branch**, select `main` and `/docs`, disable/delete the Actions workflow, and commit freshly generated `docs` after each local build.

## Design and behaviour

- Library, search, story covers, individual chapter routes, grouped chapter contents, previous/next navigation, mobile drawer.
- Per-story palettes, slow animated gradient, subtle grain, literary typography, drop cap, scene dividers, and quote styling.
- Story atmosphere, midnight and paper themes; font size, typeface, spacing and motion controls.
- Local reading position, completed chapters and preferences stored in the browser. No cross-device synchronization or accounts. Opening a public Pages site makes included content publicly accessible.
- `site/` is the reusable UI, `stories/` is authoring content, and `docs/` is generated. Do not edit generated files by hand.

## Known scope limits

Initial CSS motifs rather than custom illustrated covers or WebGL effects. No full-text search across chapters yet; catalogue search covers titles, genre and descriptions. No original HTML manuscript importer yet. No cloud synchronization. Publication workflow is provided but must be enabled in the actual GitHub repository.
