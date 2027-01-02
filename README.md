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

### Keep original chapter numbers

Chapters are normally numbered by position. For a story with missing chapters, add `"numbering": "file"` to `story.json` and name each file by its real number: `166.md` is shown as Chapter 166. Chapters added later slot into place, and existing links and reading progress keep working. With this setting, `seasons` still count positions.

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

- **The wall** (`site/wall.js`): the library opens on a pinned walk past every poster. Scroll position is the only input; the poster in front sets the light, colours and words of the page. The most recently opened story is always first, with a button that continues where the reader stopped. Left and right arrow keys move along the wall.
- **All stories**: a list under the wall with progress per story. Search covers titles, genres, descriptions, chapter titles and arc names.
- **Story page**: poster, description, credits, a bar per chapter (height is length, colour is progress), and the full contents by season and arc.
- **Chapter**: the header hides while reading down and returns on the way up. Left and right arrow keys change chapter. Page colour, text size, typeface, line spacing, column width, motion and presentation are in the Aa menu.
- Titles written as `Series — Title` are billed as a series line above the title.
- Reading position is saved as a paragraph, so it survives a change of text size, window or device rotation. Progress, recency and settings live in the browser under the same keys as before, so existing readers keep their place. No accounts or cross-device sync.
- Fonts are Fraunces for titles, Newsreader for reading and Inter for controls, with Literata only for Greek letters where Georgia is missing (all SIL OFL). They are in `site/fonts`. The site makes no requests to other hosts.
- `site/` is the reusable UI, `stories/` is authoring content, and `docs/` is generated. Do not edit generated files by hand.

### What the build writes

`docs/catalog.js` holds titles, themes and chapter lists only. Each story's text and cast are in `docs/content/<story-id>.js`, loaded the first time that story is opened. Scripts, styles and story files carry a content hash in their address, so readers never mix old and new versions. In tests, use `builtStory(id)` from `test_support.js` to get a story with its text.

### Posters and colours

Name the poster in `story.json` (`"poster": "images/<story-id>/poster.webp"`, 2:3, about 1024 × 1536), then run `python tools/posters.py` (needs Pillow) to make its small versions. Take the `theme` colours from the poster: `bg` and `panel` are deep tints, and `ink`, `dim` and `accent` must be readable on both (contrast of at least 4.5:1). A story without a poster gets a typographic one.

## Known scope limits

No full-text search inside chapters. No cloud synchronization.

## Imported manuscripts

The `imports/` directory contains the verified latest supplied source editions (chapter data only for JavaScript-based readers). The sources are never executed or copied into the deployed website. `legacy_import.py` extracts and sanitizes literary markup; expected chapter counts are checked at every build. The individual story configurations under `stories/` specify the ordered imports and theme. Subsequent chapters use the ordinary Markdown format: Dawn Chorus starts at `041.md`, Olympus at `131.md`, Vertical Limits at `021.md`, the cold-water trilogy at `061.md`. The Borrowed Sun has 50 chapters plus the original epilogue (`051`). Do not reuse an imported chapter ID. Unwritten source placeholders are omitted. 

All published content and source material in this public repository is publicly readable. Keep private drafts elsewhere.

## Narrative presentation

The reader supports optional authored, spoiler-safe narrative components. These are plain Markdown directives, compiled at build time into escaped static HTML. Normal chapters and old manuscripts do not need migration. The existing photo viewer still works, including for portraits. There is no backend, hosted API, analytics, AI, account setup, package installation or paid service required.

Open `#/preview` (or **Presentation preview** in the library footer) for a dedicated test of the feature. This sample is **not part of any story**, not in the catalogue, and does not change library reading progress.

Appearance → Presentation controls the global reading preference:
- **Literary:** clear text-first treatment, no Star Stream theme, drawer or cinematic effects.
- **Enhanced:** styled information windows and optional story panel.
- The Star Stream theme shows its drifting, twinkling stars in both Enhanced and Immersive.
- **Immersive:** also enables authored atmosphere transitions, gentle scroll-entry animation, scene backgrounds, particles and rare Jackpot effects. It respects both the existing Motion setting and system reduced-motion preference.

Story metadata may optionally declare `"presentation": {"profile": "star-stream"}` in story.json. A story may still use all blocks without that metadata. Keep pre-apocalypse chapters plain; at the desired passage in Chapter 3 (or another chapter for another story), place:

```md
:::effect
type: activate
title: Connection established
message: The scenario broadcast has begun.
:::

:::scenario
title: Example scenario
difficulty: F
time: 30 minutes
condition: Example objective.
reward: 300 C
failure: Example consequence
:::

:::constellation
name: An observer
message: What an unusual event.
:::

:::coins
name: An observer
amount: 300
:::

:::status
name: Example incarnation
sponsor: None
strength: Not disclosed
attribute: First known attribute
attribute: Another known attribute
skill: An actually earned skill
story: An actually earned story
item: An actually acquired item
:::

:::effect
type: jackpot
title: JACKPOT
:::
```

Blocks must begin on their own line and close with `:::`. Each field is `key: value`; unrecognized blocks, fields, missing required values, unsafe image paths or unclosed directives fail the build so errors cannot silently go live. Values support basic literary inline formatting. The following types are available:

| Block | Required fields | Optional fields |
|---|---|---|
| system | message | title |
| constellation | name, message | — |
| coins | amount (positive integer) | name |
| warning | message | title |
| scenario | title | difficulty, time, reward, failure, condition, message |
| clear | title | message, reward |
| story, skill, item | title | message |
| status | name | sponsor, strength, physique, agility, magic, coins, attribute, skill, story, item, note |
| scene | title | location, time, atmosphere, image |
| pov | name | title |
| document | title, text | from, to |
| memory | text | title |
| portrait | name, image | caption |
| effect | type | title, message |

`status` allows repeated attribute/skill/story/item fields. `document` and `memory` allow repeated text fields. A profile is a **complete snapshot at its actual point in the narrative**, not a delta. Do not write future stats in an earlier chapter. The Story panel presents only the latest reached profile (including a previous-chapter snapshot when applicable), and the broadcast tab shows reached messages from the current chapter. Scroll back to restore the earlier visible state.

Scene atmosphere values: neutral, city, night, demon, cosmic, warm, storm. Images must be verified local WebP/JPG/PNG paths under site/images. The optional scene image appears as a subtle background in Immersive mode; the existing photograph syntax and portrait directive support reader-visible illustrations. Effect types: activate (engage Star Stream theme), jackpot (reader-side golden/glitch effect), fade (subtle scene cue), reset (restore atmosphere). Effect blocks are presentation, not necessarily native system messages. The Chapter 3 transition is driven by an authored activation block; the first two chapters can remain ordinary text. No event forces scrolling or hides subsequent text until animation completes.

Run `python -m unittest test_narrative` to validate the block parser and the preview. Run the existing `python build.py` to produce the static site in docs. Vendor licensing is recorded under site/vendor. Do not edit the generated docs files manually.

## Optional character encyclopedia

Any story may opt in by adding `stories/<story-id>/characters.json`. Stories without that file retain their existing reader and layout. The encyclopedia and inline name references are entirely static; no API, account or backend is needed. The manuscript text is unchanged. Names become subtle clickable references, and the Cast button opens a searchable list of discovered characters. The reader limits information to previous chapters and reached blocks of the current chapter. From the cover, it conservatively includes only the previous chapters and the current chapter if marked completed.

The ORV story includes a public reference file and original illustrative portrait atlas. Other stories can supply their own files. Example:

```json
{
  "atlas": {"src": "images/example/cast-atlas.png", "columns": 4, "rows": 4},
  "characters": [
    {
      "id": "ada",
      "name": "Ada Vale",
      "aliases": ["Ada"],
      "portrait": 0,
      "events": [
        {"chapter": "001", "at": "Ada Vale entered the room.",
         "category": "People", "role": "Traveler", "summary": "A newcomer.",
         "status": "Alive"},
        {"chapter": "002", "at": "Ada accepted the charter.",
         "relationship": "Ally"}
      ]
    }
  ]
}
```

- `atlas` and `portrait` are optional; the zero-based portrait index selects a square cell in a regular row-major grid. Missing portraits use a monogram or constellation symbol.
- Events are cumulative updates, ordered by manuscript position, not a complete history repeated in every chapter. The first event requires category, role and summary. Optional public fields are status, affiliation, relationship, sponsor, abilities and location. Categories: People, Incarnations, Constellations, Dokkaebis, Other.
- `chapter` must be a published chapter ID. `at` is an exact, normalized-whitespace substring of a single rendered top-level prose or narrative block, chosen where the information actually becomes known. It must match one block; if genuinely ambiguous, set integer `occurrence` (1-based). The builder verifies these anchors and computes indices; it rejects unavailable chapters, missing/ambiguous anchors, out-of-order events, ambiguous aliases and invalid atlas paths. Keep author-only lore, unrevealed identities, and future outcomes OUT of the public JSON entirely. The spoiler controls are a reading experience, not access control against inspecting the static files.
- Keep aliases accurate and specific. Matching is case-sensitive and word-aware in the prose, while encyclopedia search is case-insensitive over currently revealed information.
- When writing new chapters, append public reveal events for newly introduced characters and changed status/locations/relationships only when depicted. Run `python -m unittest test_narrative.py test_cast.py`, `python build.py`, `node test_recent.js` and `node test_cast.js` before publishing. The latter uses the generated catalog.


### Optional adventure journal (The Other Greyrat)

The Greyrat story uses `story.json`'s `presentation.profile = "greyrat-journal"`. This reuses the reader's narrative engine with a warm fantasy journal instead of the Star Stream aesthetic. Its three reading modes are Literary (original prose; editorial inserts removed), Enhanced (cards), and Immersive (restrained scene effects, honoring reduced motion).

- Maintain `stories/mushoku-tensei-the-other-greyrat/characters.json` with public, passage-linked cast updates; aliases revealed later belong on the relevant event, not the initial profile. Portrait indices refer to the 4-column × 8-row atlas; characters without assigned artwork use monograms.
- `journal.json` is a sidecar, not manuscript content. Entries contain `chapter`, `at` (unique passage text), `kind`, and `fields`; use `occurrence` only for intentional repeated anchors. In reading order, each card is inserted after its anchor, and the cast reveal coordinates are adjusted automatically. Never include unpublished lore, private continuity or future identities.
- Before publishing a chapter, update these files where new information warrants it, run `python build.py`, `python -m unittest test_cast test_narrative test_greyrat`, and `node test_cast.js && node test_greyrat.js && node test_recent.js`. Skip filler cards; the manuscript and word count remain unchanged.
