# The Story Archive — v0.1

A reusable, static reading platform inspired by the uploaded Dawn Chorus, Vertical Limits, Olympus, cold-water trilogy and Borrowed Sun HTML interfaces. The initial library includes the author's uploaded manuscripts; old demo stories are hidden. The name is provisional. No backend, account, database, paid dependency, or JavaScript framework.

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

## Add an in-story photograph

Store an optimized image under `site/images/<story-id>/` (WebP, JPEG or PNG), then add a standalone line between blank lines in the relevant chapter:

```md
![V and Frederick Caldwell aboard La Touraine — from Eleanor Hayes’s photographs.](images/the-art-of-going-nowhere/v-and-caldwell.webp)
```

The reader wraps prose around the photograph on wide screens and stacks it between paragraphs on phones. Captions are also alternative text, and image references are checked at build time. Keep illustrations occasional and relevant rather than decorating every page. For The Art of Going Nowhere, use consistent character likenesses and period-appropriate black-and-white or muted sepia archival photography, never revealing a plot event before the reader encounters it. The photograph is a fictional illustration, not an actual historic photograph.

### Enlarged photographs

Click any inline photograph to open its detail viewer; click it again, click outside it, use the close button, or press Escape to return to the same reading position. The original thumbnail remains unchanged. To supply a clearer enlarged image, save a separate file beside the thumbnail with the same extension and a `-detail` suffix, e.g. `v-and-caldwell-detail.webp`. The builder automatically uses this asset when present, otherwise the original image is used. Detail assets should preserve the same subject and composition, with higher resolution, less simulated print damage, and a lighter photographic treatment.

## Add a story

Copy a demo folder, give it a unique lower-case hyphenated ID, edit `story.json` (title, genre, status, description, symbol and palette), remove the sample chapters, and add your own `001.md`. To hide an entire story from the generated site, set `"draft": true` in its JSON. For a chapter draft, prefix its filename with `_`. **Public repository history still exposes draft source files; keep private manuscripts outside a public repository.** Stable folder and chapter IDs preserve existing links and reading progress. The old demo folders are retained as hidden examples.

### Organize a story into seasons

For an optional season hierarchy, include a `seasons` array in `story.json` with ordered `{ "title": "Season 1", "start": 1, "end": 31 }` entries. Chapter numbers are 1-based, `end` is inclusive, and the final season may omit `end`. Season headings are added above the existing arc groups, in the cover and reader chapter headers; a future season is labeled Upcoming until its first chapter is published. The cover's `status` remains a base value (e.g. `Ongoing`) and the current season and arc are appended automatically. Existing stories without `seasons` retain their original presentation.

## GitHub Pages setup (one-time)

Create an empty public GitHub repository (suggested name `story-archive`), then from this project directory run:

```sh
git init -b main
git add .
git commit -m "Initial story reader"
git remote add origin https://github.com/12trae/storyreader.git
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

## Imported manuscripts

The `imports/` directory contains the verified latest supplied source editions (chapter data only for JavaScript-based readers). The sources are never executed or copied into the deployed website. `legacy_import.py` extracts and sanitizes literary markup; expected chapter counts are checked at every build. The individual story configurations under `stories/` specify the ordered imports and theme. Subsequent chapters use the ordinary Markdown format: Dawn Chorus starts at `041.md`, Olympus at `131.md`, Vertical Limits at `021.md`, the cold-water trilogy at `061.md`. The Borrowed Sun has 50 chapters plus the original epilogue (`051`). Do not reuse an imported chapter ID. Unwritten source placeholders are omitted. 

All published content and source material in this public repository is publicly readable. Keep private drafts elsewhere.
