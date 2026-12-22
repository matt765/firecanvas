# FireCanvas

A local, file-based gallery for **AI-generated design mockup variants** on an
infinite canvas. You point your AI coding agent at a project, it writes
standalone HTML mockups into a folder, and you browse them side by side -
zoom, drag, compare.

Bring your own agent. FireCanvas works with **any AI coding agent** -
Codex, Cursor, Copilot, Gemini CLI, Claude Code, Aider, and more.

## Why

Before you commit to a direction, you want to see several. FireCanvas is the
review surface: one infinite canvas showing many generated variants of the same
brief, so you can compare whole design directions at a glance instead of
regenerating one at a time. The variants are plain HTML files on disk - yours
to keep, edit, or hand off to production.

<!-- Screenshot of the canvas goes here. -->

## Requirements

- [Node.js](https://nodejs.org/), the current LTS line (26, the version CI runs
  on). The minimum is 22.23.4.
- An AI coding agent in your editor/terminal (see _Works with any agent_ below)

## Install & run

Get the code with `git clone`, or download the ZIP from GitHub and unpack it.
FireCanvas is not published as a package, so there is no `npx` command and no
global install.

```bash
git clone https://github.com/matt765/firecanvas.git
cd firecanvas
npm install
npm run dev
```

Open `http://localhost:4321`. Leave the terminal running; `Ctrl+C` stops it.

`npm run start` (or `npm start`) works too: it builds the app every time, then
serves the build.

Astro's telemetry is off: the npm scripts load `ASTRO_TELEMETRY_DISABLED=1` from
`astro.env`. Running `npx astro` by hand skips that file.

Variants live in `projects/<project>/`. Run your agent in this folder: the
design discipline it reads is in `AGENTS.md` and `design-skills/`.

## How it works

1. Open `http://localhost:4321` - you see your projects (at first none, with a
   **New project** button).
2. Click **New project**, name it and pick a layout (canvas or single view).
3. In your editor, ask your AI agent to generate variants (an empty project
   shows a random example prompt with its own name, a button that picks
   another one and a **Copy prompt** button), e.g.:
   > _Generate 8 homepage variants for the project `my-app`. Different styles,
   > each a distinct direction._
4. The agent reads the design discipline in `design-skills/` and writes
   standalone HTML files into that project's folder.
5. The variants appear on the canvas as they are written - the folder is
   watched, so there is nothing to refresh.

The rules your agent follows live in [`AGENTS.md`](AGENTS.md).

## Your own HTML file

A page made elsewhere, in a chat for example, can go on the canvas too:

1. Create a project in the app, or make a folder in `projects/` yourself. Its
   name may hold only lowercase letters `a-z`, digits and hyphens; a folder
   named otherwise is skipped, with a warning only in the server's console.
2. Put the file inside that folder. A file lying loose in `projects/` shows up
   nowhere, and neither does one in a subfolder that is not a page. The app
   reads only `.html` files: a `.htm` file or a file of any other type is
   skipped and does not appear as a variant. The name must not start with `_`.

A variant is a single HTML file and nothing else: its CSS and its JS have to be
inside that file. An image is either an address on the internet (for example
from Unsplash or Pixabay) or embedded in the file; a local image file beside the
variant, such as `logo.jpg`, does not load. FireCanvas does not load local
files kept beside a variant (stylesheets, scripts, images, fonts, data files),
so a variant that needs them shows without them. Files from the internet, such
as the Tailwind CDN, do load.

The file appears by itself. It runs in a sandboxed frame, so a few things work
differently than on a normal site:

- **Save it as UTF-8.** The app reads every file as UTF-8, so another encoding
  shows broken characters even with a correct `<meta charset>`.
- **`localStorage`, `sessionStorage` and cookies throw a `SecurityError`.** A
  script that touches one first stops there: the page looks right, but nothing
  on it reacts.
- **Forms and dialogs do nothing.** Sending a form, `alert`, `confirm` and
  `prompt` are ignored.
- **Links open nothing on the canvas, in the single view or in the canvas
  export.** A link to a spot in the same variant (`#pricing`) scrolls to it.
  Any other link works under **Open full size** and once you open the file in a
  new tab (**Open in new tab** in the variant's options menu, `⋯`).
- **Nothing can be clicked on the canvas.** Try buttons in the single view (see
  _Layout modes_).

## Works with any agent

The rules your agent follows are in [`AGENTS.md`](AGENTS.md). Not every agent
reads this file on its own, and an agent that skips it writes variants without
the rules FireCanvas relies on.

**Before you start, make sure your agent has read `AGENTS.md`.** Ask it, for
example, what the file says about the size of a variant.

**We recommend renaming `AGENTS.md` to the file your agent reads by default**,
for example `CLAUDE.md` for Claude Code or `GEMINI.md` for Gemini CLI. The
rules are then loaded at the start of every session, with nothing to set up.

FireCanvas ships no files for any single agent on purpose - it doesn't favor
any of them.

**Let your agent look at its variants.** An agent with a browser tool opens
each variant and checks it before it reports that it is done. One such tool is
Microsoft's [Playwright MCP server](https://github.com/microsoft/playwright-mcp):
add it in your agent's MCP configuration, for example:

```json
{
  "mcpServers": {
    "playwright": {
      "command": "npx",
      "args": ["@playwright/mcp@latest"]
    }
  }
}
```

With FireCanvas running, the agent opens a variant at its own address,
`http://localhost:4321/variant/<project>/<file>.html`, or
`http://localhost:4321/variant/<project>/<page>/<file>.html` for a page other
than the first one. The server's README has the steps for each agent.

## The design knowledge base

`design-skills/` holds the rules that keep output from looking like default AI
slop. Your agent reads whatever is in that folder - plain Markdown, no schema,
no manifest, no build step.

It opens [`design-skills/SKILLS-INDEX.md`](design-skills/SKILLS-INDEX.md) first: a
small table saying which files to read always (identity, anti-AI-slop, the craft
floor, self-critique, full output) and which to add for the task in hand - a
landing page, a dashboard, an article, a phone screen, a form, charts, an AI
feature. Delete that index along with the rest and an agent simply reads every
file you leave in the folder, so your own set works without any wiring.

What ships there is a **starting set**: 26 files, distilled from the open-source
projects listed in [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md), with the
sources named at the top of every file and listed file by file in the appendix at
the bottom of this README. It is enough to begin with, and it is meant to be
replaced. Those upstream projects move faster than this snapshot does, so if the
output matters to you, bring your own rules.

**Where to get them**

- [Open Design](https://github.com/nexu-io/open-design) - the `craft/` folder
  holds self-contained Markdown files on typography, colour, accessibility,
  state coverage and more. Download them, drop them in here, done.
- [Impeccable](https://github.com/pbakaus/impeccable) - the `skill/reference/`
  folder carries in-depth guidance on typography, colour, layout and motion.
  Those files also contain passages tied to that project's own tooling -
  script invocations, cross-links to files that only exist there. Strip those
  and keep the guidance.
- [taste-skill](https://github.com/Leonxlnx/taste-skill) and
  [refero_skill](https://github.com/referodesign/refero_skill) - two more
  bodies of design rules worth reading through.
- Wider search: the [`agent-skills`](https://github.com/topics/agent-skills),
  [`anti-slop`](https://github.com/topics/anti-slop) and
  [`design-skills`](https://github.com/topics/design-skills) topics on GitHub.

Your own house style works just as well: a folder of Markdown files stating how
your product should look is all this needs. Delete what you don't want, add
what you do - the agent follows the folder, not a fixed list.

## Variant sizes

A variant sets its own width by declaring it in the `<head>`:

```html
<meta name="firecanvas:viewport" content="393x852" />
```

so a single project can hold a desktop page, a tablet layout and three phone
screens side by side. Instead of a size the tag can name a preset (`mobile`,
`tablet`, `iphone-15-pro`, `pixel-8`, `ipad-pro-11`, `desktop`, ...); presets
live in [`firecanvas.config.json`](firecanvas.config.json) and are yours to
edit. Without the tag a variant uses the project default.

The same presets fill the width menu on a variant's title bar and the **Set
common width** dialog, which change how wide a variant is shown without
touching its file. Each width appears there once, under the label of the first
preset with that width that has one - so `mobile` and `tablet`, which carry no
label, work in the tag while the menus name the device.

## Layout modes

**Canvas (zoom + drag)** - all variants on one infinite plane. The mouse wheel
zooms the canvas, drag pans. A sideways two-finger swipe on a trackpad, or
`Shift` + wheel in Chrome, pans the canvas sideways. `Ctrl` + wheel and `Ctrl` +
`+` / `−` / `0` are left to the browser, so they zoom the whole page as usual. FireCanvas
runs on your own computer, and a separate phone or tablet cannot reach it. On a
touch screen one finger pans, two fingers pinch to zoom.

- `+` / `−` - zoom the canvas in and out
- `Space` - back to the view the page opened at, fitted to its variants
- `0` - 100% zoom, back to the top-left corner of the canvas
- arrow keys - move around the canvas (`Shift` moves further)
- toolbar: add a note (its tooltip counts the open notes of the variants shown
  on the canvas of this page, as in _Add note (Currently: 3)_),
  the design system picker (marked while the project uses a style), `−` `+`
  zoom with the current level and the **Project settings** menu, which also
  has the **Switch to single view** / **Switch to canvas** toggle

The keys stand down while a dialog, a menu or the Settings drawer is open, and
while you type in a text field. Every project opens at the same starting zoom
and position, fitted to its variants: up to four variants open centred, their
first row across most of the screen; more open at 25% from the top-left corner,
unless their first row would leave the screen half empty there (a row of
phones, say), and then it opens larger, up to 50%, and centred. A note is pinned to a spot on a variant and kept in the
project's `_project.json`, where your agent can read it and apply it. While a
variant has an open note, **Copy prompt for notes** in its options menu (`⋯`)
copies a prompt that asks your agent to apply that variant's open notes.

Nothing inside a variant can be clicked on the canvas: its buttons and links do
not react there.

**Single view** - one variant at a time, with a variant list on the left. The
variant's buttons work here. While the focus is outside the variant, `↑` / `←`
show the previous variant and `↓` / `→` the next one. The variant shown stays in
the address as `?variant=<file>`, so a link with it opens the single view on
that variant.

Notes work in the single view too, and they are the same notes as on the
canvas. Turn on **Add note** in the toolbar and click a spot in the variant:
while it is on, a click places a note instead of pressing the variant's buttons
or links. The notes scroll with the variant, `Esc` or the button turns the mode
off, and showing another variant turns it off too, dropping a note not saved
yet. **Copy prompt for notes** is in the variant options menu (`⋯`) of the
toolbar while the variant shown has an open note.

On the canvas, **Open full size** in a variant's options menu (`⋯`) shows it at
its real width over the canvas, and its buttons work there too. `Esc` closes it
while the focus is outside the variant (after a click inside, use the close
button), and there is a link to open it in a new tab. The **Previous variant**
and **Next variant** buttons on its bar, and `←` / `→` while the focus
is outside the variant, step through the variants in their order on the canvas.

Links in a variant open nothing on the canvas, in the single view or in the
canvas export: a link to a spot in the same variant scrolls to it. Any other
link works under **Open full size** and once the file is open in a new tab.

## Design system window

The design system picker in the toolbar opens a window with a catalog of
ready-made styles. Search by name or description and click a style: it is saved at once, its
`DESIGN.md` is copied into the project folder, and your agent follows it
whenever your prompt does not name a style of its own. **Done** only closes the
window. One `DESIGN.md` holds for every page of the project.
**No design system** removes that copy, and the agent decides the look again.

A `DESIGN.md` you put in the project folder yourself, or one your agent wrote,
shows as **Own DESIGN.md** at the top of the grid. Picking a catalog style or
**No design system** while it is in use asks first, because your file then
goes to `projects/_trash/` (see _Browsing projects_); move it back from there to
restore it. A file that is still an exact copy of a catalog style is
replaced without asking. Don't drop in a `DESIGN.md` from a source you don't
trust without reading it: your agent reads it along with its instructions.

The button on each card, and **Full screen** under the grid for the style in
use, open a preview over the whole window, drawn from that `DESIGN.md` when you
open it: **Sample page** builds a small page out of its
colours, type, corners and buttons, and **Spec sheet** lists every value. Which
colour is the page, the text or the accent is guessed from the names the file
gives them, so a file with unusual names can come out wrong on the sample page;
the spec sheet shows the values as they are. **Use this style** saves it
straight away and leaves the preview open; the arrow keys step through the
styles, and the back and close buttons and `Esc` return to the grid. **Current**,
in the grid and in the preview, names the style the project uses; click it to
go to that style.

Most of the catalog names proprietary brand fonts. The preview, and your agent,
use the Google Fonts substitutes listed in
[`design-systems/FONT-SUBSTITUTES.md`](design-systems/FONT-SUBSTITUTES.md); a
face with no substitute shows in your system font.

The catalog is a copy of
[VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md)
(MIT), taken on 10 November 2026 at commit `fcc7028`. Its `DESIGN.md` files are
unmodified; one style, `1win`, is left out, and the five folders whose names
carry a dot use a hyphen instead (`linear.app` is `linear-app`). The grid names
each style after its brand, the way the catalog's own README lists it, even
where a file spells the name differently, and the one-line description on each
card is written for this app from the style's `DESIGN.md`. The brand-inspired styles are aesthetic inspirations, not official brand assets and
not an endorsement by the brands they are named after.

<!-- Screenshot of the design system window goes here. -->

## Variant order

The number on a variant is its position, and the position is yours to set:
drag a variant by its title bar to move it, or use the `‹` `›` arrows in its
options menu (`⋯`) to shift it one place. The arrangement is saved in
`_project.json` in the project folder and survives a reload. While **Free
placement** is on, variants are placed anywhere on the canvas instead, and
reordering is off.

Variants your agent adds later are appended at the end, in the order the files
were made, so a fresh batch arrives together and nothing you arranged moves. A
project with no order saved yet gets one on first view, oldest file first.

Since the order is kept against file names, **Rename** in the app keeps a
variant's place and **Duplicate** puts the copy right after its original, at
the same width and with a copy of its notes - but a rename done elsewhere, by
hand or by an agent, reads as a new file: it goes to the end, and its width and
notes stay behind under the old name.

## Pages

A project can be split into pages - a home page, a pricing page, a checkout -
each with its own variants. Add a page with `+` next to the tabs, and drag the
tabs to reorder them; the first page (**Home** unless you rename it) always
stays first. Its variants sit in the project folder, every other page's in a
subfolder of its own. A page cannot be called `assets`, and adding one is
refused when a folder of that name already holds files. **Delete page** moves
that subfolder, with everything in it, to `projects/_trash/` (see _Browsing
projects_); the first page cannot be deleted.

Pages are off by default. Turn them on with **Enable pages** in the **Project
settings** menu, on the canvas and in the single view; adding a page turns them
on too. While they are off only the first page is shown, and the other pages
stay on disk and come back when you turn them on.

**Move to page…** in a variant's options menu (`⋯`), on the canvas and in the
single view, moves it to the end of another page, with its width and notes. It
is there while pages are on and the project has another page. With several pages
to choose from, you pick the page from a list. A move is refused when that page
already has a file of that name, and a spot from **Free placement** does not
travel along.

Everything in the **Project settings** menu is shared by all pages of a project:
**Set common width** and **Reset all settings** act on the whole project. Only
the spots **Free placement** remembers are kept per page. **Reset all settings**
is in this menu on the canvas and in the single view, and wherever you use it,
it resets the settings of both views.

## Export

**Export** in a project's menu (or in the **Project settings** menu) offers two
things:

- **Download ZIP** - the HTML file of every variant and nothing else; the first
  page's at the top of the archive, each other page's in a folder of its own.
- **Export canvas** - one page as a single HTML file, laid out the way the
  canvas shows it (widths, **Fixed height**, **Free placement**), with the app's
  theme, font and background pattern. A project with several pages asks which one.

**Export** in a variant's options menu offers **Download HTML** (the file as it
is on disk) and **Export PNG**: the whole page as one image at the variant's
width, full height, 1:1 scale. The PNG is rendered by an installed Chrome,
Edge, Brave or Chromium, whatever `thumbnails.generateWithChromium` says; the
check for one runs once you click to export.

## Browsing projects

The project list has two views - a grid that previews the first variant of each
project, and a table - plus search and sorting, including a custom order you set
by dragging the cards or the rows. The grid is the default. The choice is
remembered per browser, so a browser that has opened the project list before
keeps the view it showed then. The number next to **Your projects** counts all
your projects. The theme is dark by default; the switch in the header flips it
between dark and light.

The table lists one project per row: **Project** (a small preview and the
name), **View mode**, **Variants**, **Pages**, **Device**, **Created**,
**Updated** and **Actions**. **Device** says which screen most variants of the
project are made for - **Mobile** under 600 px, **Tablet** under 1200 px,
**Desktop** from 1200 px - or **Mixed** when no size covers more than half of
them. Click a column title to sort by it, and click it again to reverse the
order. The table remembers its own sorting, apart from the grid's. Projects
that tie in a sort keep the order they were created in, so a rename or a
duplicate does not move a project among its equals.

The grid shows 2, 3, 4 or 5 cards in a row, set under **Homepage cards per
row** in the Settings drawer. The select at the bottom left of the list sets how
many projects a page holds, counted in full rows; without a choice a page holds
32 cards at 2 and 4 cards in a row, and 30 at 3 and 5. The page numbers show
even when there is only one page, as long as **Homepage pagination** is on.

The **Settings** drawer (the gear button in the bottom-right corner, or in the
header on screens narrower than 1024 px) holds the rest: theme (Dark, Light or
System), the background pattern (Default or Grid; click the selected one again
for none, and choose whether it shows on the project list), an alternative font,
**Homepage pagination**, **Homepage cards per row** and the default number of
variants per row.

A project's folder name is its identity. The name you type is turned into one
of lowercase letters `a-z`, digits and hyphens, at most 64 characters; a folder
in `projects/` named otherwise is skipped, with a warning in the server's
console. Variants are the `.html` files in it (any letter case of the
extension; files starting with `_` are the app's own). Rename, duplicate and
delete projects and variants in the app rather than in the folders: it carries
the order, the widths and the notes along, and clears a project's cached
thumbnails when the project is renamed or deleted. A folder created by hand,
with or without a `_project.json`, gets the layout set in `newProject.layout` when
it does not name one.

**Delete** moves a variant, a page or a project to `projects/_trash/`, into a
folder of its own named after the time and the item, such as
`_trash/2026-11-26-143205-landing1-aurora-dark/aurora-dark.html`. The
confirmation shows two paths, each with a copy button: **Current location**,
where the item is now, and **Destination**, the trash folder. Once the item is
moved, a message names it, such as `"aurora-dark.html" moved to
projects/_trash`. The app never
empties the trash and never restores from it: to restore an item, move it back
by hand. A project comes back whole, with its order, widths and notes, which
live in its `_project.json`. A variant comes back as a new file, at the end of
the order, without its width and its notes. A page folder comes back without its
tab, and the app refuses to add a page over a folder that holds files, so its
entry has to go back into `"pages"` in `_project.json` (see
[`AGENTS.md`](AGENTS.md), _Pages_); its variants then show in the order they
were made, without their widths and notes, which went with the page's entry.

## Project thumbnails

The project list shows a picture of each project's first variant. While a
picture is being made, its card shows a loading spinner; where no picture can
be made, the card renders that variant in a frame instead, so a card is never
blank.

Pictures are files under `projects/_thumbs`, shared by every browser: whichever
one draws them fills them in for all of them. Reordering variants changes which
one is the cover, so its picture is drawn again.

A variant under 800px wide - a phone or a small tablet screen - shows one full
screen, centred on the card, instead of a strip from the top, so a mobile project
reads as one at a glance. A variant says what it was drawn for with a `firecanvas:viewport` meta
tag, and a width you pick on the canvas (on the variant's title bar or with
**Set common width**) overrides it for that project.

The pictures are made by Chrome, Edge, Brave or Chromium installed on your
computer, whichever browser you use FireCanvas in. FireCanvas looks for one in
the standard install locations (`Program Files` and `AppData\Local` on Windows) and
runs it in the background, headless, with an empty temporary profile, so it
never sees your own tabs, logins or extensions. It opens the variant as an
ordinary page and photographs it, so the picture matches the page exactly.

If none is installed, or `thumbnails.generateWithChromium` is set to `false`
(see _Configuration_), Chrome, Edge and Brave draw the pictures themselves while
the project list is open. Firefox and Safari cannot do that - Firefox mixes up
the pictures between cards and Safari refuses it for security reasons - so there
the cards show the variant in a frame on every visit, until a Chromium-based
browser has made the pictures.

A file styled by the Tailwind CDN script (one made in ChatGPT, for example) needs
its script to get any styles, and a card's preview runs no scripts. When the
project list draws such a picture itself, FireCanvas first builds the Tailwind
styles in a separate sandboxed frame and adds them to the preview. Either way
this needs internet access to reach the Tailwind CDN; without it the card shows
the page unstyled.

## `_project.json`

Every project folder has one `_project.json` file. It is the project's data,
not a variant, and the app writes it for you. Because it sits in the project
folder, every browser and every computer that opens the project sees the same
data.

It holds:

- the project's name, its kind (`web` or `mobile`) and its view mode (canvas or
  single variant view)
- the pages: the name of the first page, whether pages are turned on, and for
  every other page its folder and its name
- for every page: the order of its variants, the widths you set yourself, the
  measured heights of the variants and the notes

Widths work like this. A variant is shown at the width its HTML file declares
in its `firecanvas:viewport` tag. Without the tag it is 1440 px wide, or 393 px
in a mobile project. Those widths come from the HTML files and are not written
to `_project.json`. When you set a width yourself, on one variant in its width
menu or on every variant with **Set common width**, it is saved in
`_project.json` and shown instead of the width from the HTML file. **Set common
width** works the same as setting that width on each variant one by one.
**Reset all settings** removes the widths you set, and the widths from the HTML
files are used again.

The heights are measured by the app, so the next visit, in any browser, draws
every variant at its full height from the start.

Rename, duplicate, move and delete variants, pages and projects in the app
rather than in the folders: the app carries their order, widths and notes
along. A broken `_project.json` stops the project in the app - its order,
pages, widths and notes - until the file is fixed. The few changes an agent may
make to it by hand, and how, are described in [`AGENTS.md`](AGENTS.md), _The
project file_.

## Where FireCanvas keeps things

Some things are saved in the project folder, so every browser sees them. Others
are saved only in the browser you use, so another browser or computer starts
without them.

Saved in the project folder:

- **The HTML files of the variants** hold the variants themselves and the width
  each one declares in its `firecanvas:viewport` tag. The app never edits them.
- **`_project.json`** holds the project's name, its view mode, its pages, the
  order of the variants, the widths you set yourself (for one variant or with
  **Set common width**), the measured heights of the variants and the notes.
- **`DESIGN.md`** holds the design system you picked for the project.
- **`projects/_thumbs`** holds the thumbnails of the project list. They are
  shared by every browser.

Saved only in the local storage of your browser:

- the settings from the **Settings** drawer: theme, background pattern,
  alternative font, homepage pagination, the number of cards per row on the
  homepage and the default number of variants per row
- the project list: table or grid view, the sorting of each view, your custom
  order of projects and the number of projects per page
- the view settings of each project: variants per row, **All in one row**,
  **Free placement** and its positions, **Fixed height** with its height in px,
  and **Scrollbar on fixed height**. **Reset all settings** clears these, and
  the widths you set yourself in `_project.json`.

Saved in a cookie of your browser: the table or grid view of the project list,
so the server can draw the page that way from the start.

## Configuration

A single file, [`firecanvas.config.json`](firecanvas.config.json), with
sensible defaults already filled in:

```json
{
  "newProject": { "layout": "canvas" },
  "canvas": {
    "referenceWidth": 1440,
    "referenceHeight": 900,
    "allVariantsAlwaysLoaded": false
  },
  "variants": {
    "web": { "width": 1440, "height": 2200 },
    "mobile": { "width": 393, "height": 852 },
    "presets": {
      "mobile": [393, 852],
      "iphone-15-pro": { "size": [393, 852], "label": "iPhone 15 Pro" }
    }
  },
  "thumbnails": { "generateWithChromium": true },
  "settingsDrawerDefaultValues": {
    "theme": "dark",
    "backgroundPattern": "default",
    "showPatternOnHomepage": false,
    "alternativeFont": false,
    "homepagePagination": false,
    "homepageCardsPerRow": 4,
    "variantsPerRow": 8
  }
}
```

- `newProject.layout` - the layout preselected when you create a project, and
  the one a project folder gets when its `_project.json` names none or is
  missing. A new project is always `web`; every variant sets its own size.
- `canvas` - `referenceHeight` is the screen height used to substitute `vh`
  units to fixed px while rendering, for variants that declare no height of
  their own (your variant files on disk keep their real `vh`/`vw`).
  `referenceWidth` is unused: `vw` always follows the variant's own width.
  `allVariantsAlwaysLoaded` is `false` in the shipped file: a variant loads only
  when it comes into view, so opening a large project does not load all of its
  variants at once, and a variant that has been far out of view for a while is
  unloaded and loads again when you come back to it. A large project uses far
  less memory this way. `true`: every variant of a page is loaded right after
  the page opens, including the ones you have not scrolled to, and all of them
  stay loaded as long as the page is open.
- `variants` - the size a variant without the tag falls back to (`web`;
  `mobile` only for a project whose `_project.json` says `"kind": "mobile"`), and
  the presets: the names a variant can give in its `firecanvas:viewport` meta
  tag, and the widths offered in the width menus. A preset is either
  `[width, height]` or `{ "size": [width, height], "label": "Name" }`; the
  label is what the menus show. A preset without a label shows the built-in
  label when its name is one of the built-in presets, and its own name
  otherwise. `mobile` and `tablet` carry no label on purpose. `web.height` is
  unused: such a variant grows with its content.
- `thumbnails.generateWithChromium` - `true` in the shipped file: the project
  thumbnails are made by an installed Chromium-based browser (Chrome, Edge,
  Brave, Chromium), found in the standard install locations and run headless.
  `false`: nothing is searched for or launched for thumbnails, and only
  Chromium-based browsers draw them themselves. See _Project thumbnails_ above.
- `settingsDrawerDefaultValues` - what the **Settings** drawer starts from in
  a browser where nothing was changed yet. A choice made in the drawer is kept
  in that browser and wins over these. `theme` is `dark`, `light` or `system`;
  `backgroundPattern` is `default`, `grid` or `none`; `showPatternOnHomepage`,
  `alternativeFont` and `homepagePagination` are the drawer's switches;
  `homepageCardsPerRow` is 2 to 5 and `variantsPerRow` is 1 to 12.

The file is read when the server starts, so a change takes effect on the next
`npm run dev` or `npm start`.

Two environment variables move these folders: `FIRECANVAS_ROOT_FOLDER` is the
folder holding `firecanvas.config.json` and, by default, `projects/` (the folder
you start the app from by default), and `FIRECANVAS_PROJECTS_FOLDER` is the
folder of your projects, when you want it somewhere other than `projects/` in
the root folder.

## Project structure

```
.
├── .github/                 CI workflow, issue and pull request templates,
│                            contributing guide, code of conduct, security
│                            policy
├── AGENTS.md                rules your agent follows when generating variants
├── firecanvas.config.json   defaults: new project, canvas reference size,
│                            variant sizes, device presets, thumbnails
├── astro.env                turns Astro's telemetry off for the npm scripts
├── design-skills/           the active design discipline (swappable)
├── design-systems/          ready-made DESIGN.md files for the design system
│                            picker, and the font substitutes they use
├── projects/                your projects and their variants (git-ignored,
│                            empty after cloning)
└── src/                     the Astro app, with its tests in src/tests/
```

## Development

```bash
npm install       # also installs the git hooks
npm run dev
npm run lint      # eslint
npm run type-check # astro check
npm run test      # vitest
npm run format    # prettier
```

`npm run delete-variants -- <project> [--page <dir>] <file.html> [...]` moves
variants to `projects/_trash` without the app running, the way your agent is
told to delete them in `AGENTS.md`.

A commit runs ESLint and Prettier on staged files. CI runs the format check,
lint, type check and tests on Node.js 26, then builds the app.

See [`CONTRIBUTING.md`](.github/CONTRIBUTING.md) for what fits in scope.

## Build

```bash
npm run build     # build only
npm start         # build, then serve
```

`npm run preview` serves the last build. Keep it on the port the build was made
for: on another one (`npm run preview -- --port 4322`) the app opens, but it
cannot draw thumbnails or PNG exports.

## Stack

- Astro with the Node adapter (standalone)
- TypeScript
- Vanilla JS for the canvas (no React, no zoom/drag libraries)
- React with vaul for the Settings drawer
- CSS with OKLCH tokens

## Contributing

Bug reports and small, sharp features are welcome - see
[`CONTRIBUTING.md`](.github/CONTRIBUTING.md) for scope and setup, and
[`CHANGELOG.md`](CHANGELOG.md) for what has changed. Questions, bugs and
[security issues](.github/SECURITY.md) go to
[GitHub Issues](https://github.com/matt765/firecanvas/issues).

Maintained by [matt765](https://github.com/matt765).

## License

[MIT](LICENSE). The bundled design discipline is a derivative work of
third-party projects - see
[`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md). The `DESIGN.md` files in
`design-systems/` are third-party too, under the MIT license in
[`design-systems/LICENSE`](design-systems/LICENSE).

## Appendix: what ships in `design-skills/`

The starting set is 26 files, about 27k tokens in total - but an agent never reads all of
them. Eight are read on every task, so a task starts from eight files plus the index: the
five always-read ones and `typography.md`, `color.md` and `layout.md`. The rest are pulled
in by what the brief actually is.
Sources are named per file here and again at the top of each file; licence details are in
[`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).

### The router

| File              | What it does                                                                                       | Sources |
| ----------------- | -------------------------------------------------------------------------------------------------- | ------- |
| `SKILLS-INDEX.md` | The table an agent reads first: which files are always read, and which to add for the task in hand | -       |

### Always read - about 5k tokens

| File               | What it does                                                                                                                                                              | Sources                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `identity.md`      | Who the agent is on this task, the four surface modes (persuade, operate, read, experience), why the brief beats every default, content discipline, non-negotiable scales | Open Design · Impeccable · Anthropic `frontend-design`                |
| `anti-ai-slop.md`  | The looks, details and structures generated design converges on, with alternatives - the 2026 calibration                                                                 | refero_skill · Anthropic `frontend-design` · taste-skill · Impeccable |
| `craft-floor.md`   | The mechanical finish check: contrast, depth, spacing rhythm, type limits, states, browser surfaces, plus the default patterns to refuse                                  | Impeccable · refero_skill · WCAG 2.2                                  |
| `self-critique.md` | The silent five-dimension pass after each variant, and the gate that sends a weak one back                                                                                | Open Design · Impeccable                                              |
| `full-output.md`   | Eight variants means eight finished variants: no stubs, no thinning out towards the end                                                                                   | taste-skill                                                           |

### Read by task - about 21k tokens, of which every task pulls the first three

| File                      | When it applies                                                                                                                                                         | Sources                                                                              |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `typography.md`           | Any surface with text: choosing faces, hierarchy, scale, measure, tracking, the reflex-reject list                                                                      | Open Design · Impeccable · refero_skill                                              |
| `color.md`                | Any surface with colour: strategy, roles, accent budget, OKLCH ramps, dark themes, when a gradient is a decision                                                        | Impeccable · Open Design · refero_skill · Radix Colors · WCAG 2.2                    |
| `layout.md`               | Any composition: spacing, grouping, structure, the squint test, surviving narrow widths, depth, hit areas                                                               | Impeccable · Open Design · Every Layout · Utopia                                     |
| `interaction-states.md`   | Anything clickable: the eight element states, the five data-surface states, overlays, destructive actions, keyboard                                                     | Open Design · refero_skill · ARIA APG                                                |
| `motion.md`               | Anything that animates: what is possible in a static mockup, timings per control, easing, performance, reduced motion                                                   | refero_skill · Open Design · Impeccable · Emil Kowalski's animation standards        |
| `forms.md`                | Forms, sign-up, checkout, multi-step flows: structure, input attributes, validation timing, error copy, submit                                                          | Open Design · refero_skill · GOV.UK Design System · Baymard Institute                |
| `ux-writing.md`           | Labels, errors, empty states, headlines, product-UI register, and the banned vocabulary                                                                                 | refero_skill · Open Design · Impeccable · GOV.UK and Microsoft style guides          |
| `accessibility.md`        | Contrast, focus, keyboard, structure, touch targets, motion and contrast preferences, ARIA used sparingly                                                               | W3C WCAG 2.2 · Open Design · ARIA APG                                                |
| `laws-of-ux.md`           | Choice-heavy screens, pricing, onboarding, dashboards: the composition laws, as directives                                                                              | Open Design                                                                          |
| `persuade.md`             | Landing pages, marketing, pricing, portfolios: structure, the first screen, proof and trust, manipulative patterns to never ship                                        | Impeccable · taste-skill · NN/g · Baymard · Spiegel Research Center · EU DSA Art. 25 |
| `expressive.md`           | Landing pages, portfolios, showcases: how far the look may go - a named lane, enormous type, committed colour, generous space, static depth, page concepts for a spread | Impeccable (pre-v4 brand register) · Open Design · taste-skill                       |
| `operate.md`              | Apps, dashboards, admin panels, tools: density, tables, saving, degradation, navigation, states                                                                         | Impeccable · Open Design · GitHub Primer · IBM Carbon                                |
| `read.md`                 | Articles, documentation, long-form: the reading column, editorial hierarchy, pacing, structure                                                                          | Open Design · Impeccable · NN/g                                                      |
| `mobile.md`               | Phone and tablet screens: the screen alone at device size, status bar and safe areas, navigation, touch, platform surfaces                                              | Apple HIG · Material Design 3 · Impeccable · Hoober (UXmatters)                      |
| `dataviz.md`              | Charts and metrics: picking the form, colour, marks and axes, honesty about sample data                                                                                 | Datawrapper · Wilke, _Fundamentals of Data Visualization_ · IBM Carbon               |
| `ai-features.md`          | Any AI-powered feature: disclosure, entry points, answers, correction, states, tone                                                                                     | NN/g · IBM Carbon for AI · Google PAIR · Apple HIG · Shape of AI · EU AI Act Art. 50 |
| `imagery-and-icons.md`    | Photography, placeholders, alt text, icon sizing and consistency, illustration                                                                                          | refero_skill · Impeccable · Unsplash guidelines                                      |
| `modern-css.md`           | Reaching for a recent CSS feature: what is interoperable, what needs a fallback, what to avoid                                                                          | web.dev Baseline · webstatus.dev · WebKit and Chrome release notes                   |
| `brand-asset-protocol.md` | Matching an existing brand the user named: extracting real values instead of remembered ones                                                                            | Open Design                                                                          |
| `redesign-audit.md`       | Improving a variant that already exists: what to diagnose, in what order to fix it                                                                                      | taste-skill                                                                          |

## Security

FireCanvas is a local tool, and the HTML it shows comes from whatever agent wrote
it. This is what the code does about that:

- **Your computer only.** The server listens on `localhost`. Do not put it on a
  network; it has no login.
- **Other sites stay out.** A request whose `Host` is not `localhost`,
  `127.0.0.1` or `[::1]` is refused, which stops a website from pointing its own
  domain at this machine. So is a change sent from any other origin, and a ZIP,
  PNG or thumbnail request started by another site.
- **Variants run in a sandbox.** On the canvas, in the single view and in the
  canvas export, a variant's scripts run in a frame with no access to the app or
  its API. The live preview on the project list runs no scripts at all; for a
  cover styled by the Tailwind CDN script, the script runs briefly in a separate
  sandboxed frame with no access to the app, and only the CSS it produces is
  added to the preview. The style preview in the design system window runs no
  scripts either: it is built from
  checked values only, may load nothing but Google Fonts, and reads no
  `DESIGN.md` larger than 1 MB.
- **Opening a variant in its own tab.** The server adds the same sandbox when
  the browser reports that it is loading a page. A browser that does not report
  this gets no such sandbox.
- **No framing from outside.** Other sites cannot put the app or a variant in a
  frame.
- **Response headers.** The browser is told not to guess file types and not to
  send the address to other sites, and pages get no camera, microphone, location,
  screen capture, payment, USB, serial, HID, MIDI or Bluetooth access.
- **Files stay inside the project.** Project and page names are limited to
  lowercase letters, digits and hyphens. The variant route refuses `..`, Windows
  stream names and links that lead out of the project, and it does not serve files
  or folders starting with `_` or a dot.
- **Exports take only the variants.** Neither export embeds files kept beside a
  variant. Names written into the canvas export are escaped, and ZIP entry paths
  are checked before they are added.
- **Size limits.** A request body can be at most 50 MB in the built app
  (`npm start`, `npm run preview`); `npm run dev` has no such limit. A note can
  be at most 500 characters.
- **Saved data.** The app's JSON files are written to a temporary file and then
  renamed, so a failed write does not leave half a file.
- **The browser used for pictures.** Thumbnails and PNG exports run an installed
  Chromium-based browser headless, with a temporary profile, extensions off and
  no open debugging port. Set `thumbnails.generateWithChromium` to `false` and
  thumbnails no longer run it.
- **No account, no API key, no telemetry.** The app has no login and never talks
  to a model. Astro's telemetry is off in every npm script; `npx astro` run by
  hand skips that setting.
- **What does reach the internet.** A canvas export loads the interface fonts
  from Google Fonts when opened, so does a style preview in the design system
  window, and a variant can load whatever its HTML asks for, as a normal page
  would.
- **CI.** Workflows get a read-only token, and actions are pinned to a commit hash.

See [`.github/SECURITY.md`](.github/SECURITY.md) for how to report a problem.

## FAQ

**Is it a replacement for Figma or Stitch?**

No. FireCanvas is not a design editor and does not generate designs itself: it
has no drawing tools and no built-in AI. It is a place to review and compare
design variants that your agent writes as HTML files, so it sits next to your
design tools rather than instead of them.

**Is it free and open source?**

Yes. FireCanvas is free and released under the [MIT license](LICENSE). It runs
on your own machine, with no account and no subscription.

**Is there an MCP server?**

No. FireCanvas does not need one: your agent writes plain HTML files into the
project folder and the app picks them up by itself. Giving your agent a browser
tool such as the Playwright MCP server is strongly advised, though: it lets the
agent look at its own variants and fix what does not render the way it meant.

**Do I need an AI agent to use this app?**

Not at all. Any HTML file you put in a project folder shows up on the canvas, whether
you wrote it by hand or copied it from a chat. The app is built around AI coding
agents, though, because they make it easy to produce many variants at once.

**Does it work with Tailwind styles in HTML variants?**

Yes. Pages that load Tailwind from its CDN show fully styled on the canvas. For
security reasons, project cards on the home page don't run a variant's scripts,
so their pictures are made by a separate browser in the background, or, without
one, from Tailwind styles FireCanvas builds in a sealed frame first. A short
loading spinner shows meanwhile. This needs internet access to reach the
Tailwind CDN.
