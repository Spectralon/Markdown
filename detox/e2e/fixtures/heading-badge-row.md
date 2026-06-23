## Contributors [![NPM](https://img.shields.io/npm/v/mermaid)](https://www.npmjs.com/package/mermaid) [![Build CI](https://img.shields.io/github/actions/workflow/status/mermaid-js/mermaid/build.yml)](https://github.com/mermaid-js/mermaid/actions/workflows/build.yml) [![bundle size](https://img.shields.io/bundlephobia/minzip/mermaid)](https://bundlephobia.com/package/mermaid) [![Coverage Status](https://img.shields.io/coveralls/github/mermaid-js/mermaid)](https://coveralls.io/github/mermaid-js/mermaid) [![CDN](https://img.shields.io/jsdelivr/npm/hm/mermaid)](https://www.jsdelivr.com/package/npm/mermaid) [![Downloads](https://img.shields.io/npm/dm/mermaid)](https://www.npmjs.com/package/mermaid) [![Join our Discord!](https://img.shields.io/static/v1?message=join%20chat&color=9089DA&logo=discord&label=discord)](https://discord.gg/AgrbSrBer3) [![Twitter](https://img.shields.io/badge/Twitter-1DA1F2?logo=twitter&logoColor=white)](https://twitter.com/mermaidjs_) [![Argos](https://img.shields.io/badge/Covered%20by-Argos-blue)](https://argos-ci.com) [![OpenSSF](https://img.shields.io/badge/OpenSSF-passing-brightgreen)](https://bestpractices.coreinfrastructure.org/projects/4178)

This fixture exercises the HEADING render path (`makeHeadingRule`), which is
DISTINCT from the standalone-paragraph badge run in `badge-row.md`. The H2
heading above is intentionally the FIRST content so all of its inline badges sit
inside the initial viewport (Detox `toBeVisible` needs ≥75% of the badge on
screen). On native the plain heading `<View>` had no `flexDirection`/`flexWrap`,
so the inline badges crammed onto one line and overflowed the screen (and never
wrapped). The fix renders an inline-badge heading as a `flexDirection:row,
flexWrap:wrap` row with each badge pinned to its natural width, so the badges
wrap onto new lines without overlap.
