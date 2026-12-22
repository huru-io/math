# Math Foundry · math.huru.ca

A reader should be able to name a result, see exactly what has been checked and reach the source in one click. A Lean developer should also find the pinned environment and citation.

## First screen

The Huru wordmark and sigma anvil sit beside a link to Workshops. The introduction explains how the team explores problems with agents and checks proofs in Lean before sharing them.

The diagram shows eight queens in rows 1, 5, 8, 6, 3, 7, 2, 4 of successive columns, counting from the top. Dashed lines trace the diagonals of the third queen. The accessible description gives the same coordinates. This example illustrates a witness for one size only.

Behind them a scene casts queens onto boards. One of them completes the diagram’s own placement from two given queens. It illustrates placements and claims nothing about how many queens can always be completed. The text keeps WCAG AA contrast over every frame.

## Workshops

Each numbered workshop has a stable fragment such as `#workshop-queens`. Its title links to the repository. The card states the scope of the result, then links to the exact statement, build evidence, citation and readings. The release and Lean version appear below the links.

Reserve “Checked” for a named statement with a successful build at that revision and a reviewed axiom report excluding placeholders and unapproved assumptions. The [component standard](component-standard.md) describes the evidence and catalog fields.

## Layout and accessibility

Inter Tight headings, Inter body text and monospace identifiers use the system color preference. The layout stacks on narrow screens. Links have a visible keyboard focus ring and at least 44 pixels of target height. The footer links to the site source when available anonymously.

Test both palettes at 320, 390, 768 and 1440 pixels and at 200% zoom. Check keyboard order, headings, contrast, working fragments and horizontal overflow. Exercise an empty catalog, a single workshop and multiple workshops with long titles.

## Static build

Generate semantic HTML and CSS from the versioned catalog. Reject duplicate IDs, escape text and verify each published GitHub destination anonymously. Keep drafts out of the published page. The page is complete without client JavaScript. One self-hosted script draws the moving background and nothing else. There are no runtime API calls, analytics or remote fonts.
