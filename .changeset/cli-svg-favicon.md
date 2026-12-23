---
"@expo/cli": patch
---

Support SVG favicons on web. Set `web.favicon` to an SVG or add `public/favicon.svg`. The SVG is served without changes, so it can use `prefers-color-scheme`. Previously, an SVG `web.favicon` failed `npx expo export -p web`.
