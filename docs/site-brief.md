# Math Foundry · math.huru.ca

A reader should be able to name a result, see exactly what has been checked and reach the source in one click. A Lean developer should also find the pinned environment and citation.

## First screen

The Huru wordmark and sigma anvil sit at the top. The introduction explains how the team explores problems with agents and checks proofs in Lean before sharing them.

The figure on the first card shows eight queens in rows 1, 5, 8, 6, 3, 7, 2, 4 of successive columns, counting from the top. Dashed lines trace the diagonals of the third queen. The accessible description gives the same coordinates. This example illustrates a witness for one size only.

Behind them runs a scene chosen by the card on screen. The queens scene completes the diagram’s own placement from two given queens. It illustrates placements and claims nothing about how many queens can always be completed. The triangles scene draws a colouring of six dots with exactly two single-colour triangles. The text keeps WCAG AA contrast over every frame.

## Workshops

Each workshop is one card with a stable fragment such as `#workshop-queens`. There is no list elsewhere on the page. The card holds the name, the kind of result, a plain sentence on what is presented or achieved, a short explanation, a figure and the mark “Lean checked the proof”. Explore opens the repository in a new tab. On the Queens card, “How the guarantee works in five steps” opens in place below the summary, even without JavaScript. It explains which step is proved by hand. Each README points to the statement, checks and citation. The Queens README also links to its draft paper.

The triangles card also has a “Try it” button, shown only when the script runs. It opens a dialog with six numbered dots and their fifteen lines. Selecting a line switches its colour. The puzzle updates the count and shades and lists the single-colour triangles. In prediction mode it hides the count, shading and list until the visitor answers. The puzzle asks for fewer than two. At two it says that this is the least possible and that Lean confirmed it. “Take one dot away” leaves five dots and ten lines. There a visitor can reach zero. When the five-dot counter shows zero, the feedback reminds you that six dots cannot reach zero. `scripts/test_puzzle.py` runs the page’s own count over all 32,768 colourings of six dots and all 1,024 of five. The markup is `site/cards/triangles.html` and appears only while the entry is checked.

The queens card has a “Try it” button too. The visitor chooses a first square on an empty 4 × 4 board and predicts whether the position can be finished. The visitor can then place the other queens. Selecting a square under attack highlights the attacking queens. A corner start fails. Select “Start again” and choose a neighbouring square along the edge to try a start that works. That the corner fails and the count for every first square were computed, not proved in Lean, so the dialog says “computed” and does not name Lean. It also says that the theorem on the card is about very large boards. The counts stand in a table, and as JSON in a `template` element of the same page, so a program can read them without running the script. `scripts/test_squares.py` checks the messages on each reachable board and independently checks the counts. The markup is `site/cards/queens.html`.

“Build a big board” on the queens card opens an empty 5 × 5 board. When all five queens stand, “Copy it four times” puts the board into four of the 16 blocks of a 20 × 20 board, and the page counts the attacking pairs: none. “Try it with a 4 by 4 board” shows a full 4 × 4 board in the same places of a 16 × 16 board, where four pairs attack each other. The status line says that something works or fails only if the page’s own count agrees. The big boards are pictures, since their squares are too small to touch. “Computed: every full 5 by 5 board works in these four places. Why?” gives the reason in words. It says that the method is attributed to Pólya and names a source. The results are about these two sizes. They were computed, not proved in Lean. They also stand as JSON in a `template` element. `scripts/test_copies.py` checks each reachable position and every full small board. The markup is `site/cards/queens.copies.html`.

Keep the tone modest. Say plainly when a result is already known and by whom. For an improved bound name the previously published one and its source, and say when a paper is a draft or has not been peer reviewed.

Reserve “Lean checked the proof” for a named statement with a successful build at that revision and a reviewed axiom report excluding placeholders and unapproved assumptions. It means neither new nor peer reviewed, and the card’s accessible text says so. The [component standard](component-standard.md) describes the evidence and catalog fields.

## Layout and accessibility

Inter Tight headings, Inter body text and monospace identifiers use the system color preference. The layout stacks on narrow screens. Links have a visible keyboard focus ring and at least 44 pixels of target height. The footer links to the site source when available anonymously. Below it, “Elsewhere” names Palomar, an independent public registry, with one plain link and no logo. It implies no registration, endorsement or partnership.

Cards never move by themselves. They work by swipe, drag, buttons and arrow keys, and each keeps its text on a solid panel. In the triangles puzzle every line is a button with its name and colour, a tap picks the closest line, and red lines are thicker than blue ones. The squares of the boards to play on are buttons named by row and column, and the arrow keys walk over them.

Test both palettes at 320, 390, 768 and 1440 pixels and at 200% zoom. Check keyboard order, headings, contrast, working fragments and horizontal overflow. Exercise an empty catalog, a single workshop and multiple workshops with long titles.

## Static build

Generate semantic HTML and CSS from the versioned catalog. Reject duplicate IDs, escape text and verify each published GitHub destination anonymously. Keep drafts out of the published page. The page is complete without client JavaScript. One self-hosted script moves the cards, draws the background and runs the puzzles, and nothing else. There are no runtime API calls, analytics or remote fonts.
