# Vendored presentation assets

Static, local browser assets; no CDN runtime requirement and no paid hosting.

- Augmented UI 2.0.0 — https://github.com/propjockey/augmented-ui — BSD-2-Clause; upstream CSS blob 7a1f5fc1ccc4641b4ecee1b4f04140b53a34236d.
- PowerGlitch 2.5.0 — https://github.com/7PH/powerglitch — MIT; upstream browser bundle blob db0767f8e7101c033be7b79bdbc9b1b02f354539.
- Lucide — https://github.com/lucide-icons/lucide — selected SVG icons and upstream LICENSE (ISC / included Feather notices). Individual icons are checked in locally.

The remainder of the animation engine uses native Web Animations, scroll position/viewport checks, and a small bounded Canvas particle layer. No additional framework, npm install, paid service, or external runtime script is necessary. Files are pinned directly in this repository; retain bundled license notices when updating.
