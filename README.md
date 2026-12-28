<p align="center">
  <br />
  <img src=".github/assets/logo-dark.svg#gh-dark-mode-only" alt="FireCanvas" width="240" />
  <img src=".github/assets/logo-light.svg#gh-light-mode-only" alt="FireCanvas" width="240" />
</p>

<p align="center">
  <strong>An open source app with an infinite canvas for designing websites and apps with
  your own coding agent.</strong>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="License: MIT" /></a>
  <a href="CHANGELOG.md"><img src="https://img.shields.io/badge/version-1.0.2-orange" alt="Version 1.0.2" /></a>
  <br /><br />
</p>

<img width="1920" height="1008" alt="firecanvas" src="https://github.com/user-attachments/assets/4a63af0a-f211-49ff-87a6-6f7120ba60a2" />

## Overview

FireCanvas is a simple browser for HTML variants that shows them side by side on
an infinite canvas. Your coding agent writes the variants as plain HTML files on
your disk, and they appear in the app as they are written, so you can zoom, drag
and compare whole design directions at a glance. It also comes with a set of
design guidelines based on projects like Impeccable, to help your agent make
better design decisions. There is no built-in chat, so you can use any coding
agent you like.

Tech stack: Astro 7, CSS, TypeScript and a bit of React

## How to install

You can get started with FireCanvas by cloning the repository:

```bash
git clone https://github.com/matt765/firecanvas.git
cd firecanvas
npm install
npm start
```

That's it! The app is live on http://localhost:4321

## How to use

Add a new project in the app, give your AI agent access to the FireCanvas folder
and make sure it has read [`AGENTS.md`](AGENTS.md) before you ask for designs.

### Example prompts

> Design a complete online store with healthy food in the project
> `healthy-food-store`. 15 views in one consistent style.

**Example output:**
[Healthy food store](https://firecanvas.matt765.dev/projects/healthy-food-store)

> Generate 12 dark landing pages for fictional products in the project
> `dark-landing-pages`. All in a dark theme, each in a different direction.

**Example output:**
[Dark landing pages](https://firecanvas.matt765.dev/projects/dark-landing-pages)

> Design a full set of screens for a mobile fitness app in the project
> `fitness-app`. Black background, lime accent, black and white gym photos.

**Example output:**
[Fitness app](https://firecanvas.matt765.dev/projects/fitness-app)

The variants appear on the canvas as they are written - the folder is watched,
so there is nothing to refresh.

Once a design is ready, you can implement it in your target app (Astro, Next.js
or anything else). You can also export it, either as a ZIP or as a single HTML
file with the whole canvas.

## Files & folders

- **`AGENTS.md`** - a text file with various instructions for AI chat agents, like
  where variants go, the HTML file format, how variants are sized, how several
  variants in one run should differ, and what the agent may change in
  `_project.json` by hand.
- **`firecanvas.config.json`** - a file with default values for screen sizes,
  thumbnail generation, the settings drawer and more.
- **`design-skills/`** - text files with general design rules for your agent:
  typography, color, layout, accessibility, avoiding AI slop and more. Every time
  your agent creates a design, it reads some of these files, and AGENTS.md tells
  it which ones and when. You can delete all of them and add your own rules, or
  not use any at all. The rules were hand-picked from Impeccable, Open Design,
  taste-skill, refero_skill and Anthropic's frontend-design skill, then curated
  into one coherent set and battle-tested on hundreds of designs.
- **`design-systems/`** - a collection of 83 `DESIGN.md` files, each describing
  how to make a design similar to a specific well-known brand. To use one, open
  your project in the app and pick a brand in the design system modal. The app
  then copies the file into the project folder, and your agent follows it for
  every new design, unless your prompt says otherwise. Picking one is completely
  optional and only adds a brand's look on top of the general rules from
  `design-skills/`. Source:
  [awesome-design-md](https://github.com/VoltAgent/awesome-design-md).
- **`_project.json`** - a text file in the folder of each project
  (`projects/<project>/`). It keeps the project's name, view mode and pages, the
  order of the variants, their widths and heights, and your notes.
- **`projects/`** - your projects, one folder each. It also holds `_thumbs/` with
  the project thumbnails and `_trash/` with everything you deleted in the app.

## Project structure

```
├── .github                    # CI workflow, templates, contributing & security
├── design-skills              # Design rules your agent reads
├── design-systems             # Ready-made DESIGN.md files for the style picker
├── projects                   # Your projects and their variants
├── src
│   ├── assets                 # Static assets
│   │   ├── fonts              # Interface fonts
│   │   └── guide              # Screenshots for the guide page
│   ├── components             # Main components folder
│   │   ├── canvas             # Canvas, single view & their menus
│   │   ├── common             # Reusable components
│   │   ├── dialogs            # Modal windows
│   │   ├── home               # Project list
│   │   └── settings           # Settings drawer (React)
│   ├── layouts                # Page shell
│   ├── pages                  # Astro pages
│   │   ├── api                # API routes
│   │   ├── design-system      # Style previews
│   │   ├── projects           # Project page
│   │   ├── thumb              # Project thumbnails
│   │   └── variant            # Variant HTML files
│   ├── scripts                # Browser scripts
│   │   ├── canvas             # Zoom, drag, notes, order & live updates
│   │   ├── common             # Shared helpers
│   │   ├── dialogs            # Dialog logic
│   │   ├── home               # Sorting, search & card dragging
│   │   ├── shell              # Theme toggle, tooltips & navigation
│   │   └── thumbnails         # Thumbnail drawing
│   ├── styles                 # Themes and global styles
│   ├── tests                  # Test files
│   └── utils                  # Server logic & utilities
├── AGENTS.md                  # Rules your agent follows
├── astro.config.mjs           # Astro configuration
└── firecanvas.config.json     # App configuration
```

## Links

- Live demo: https://firecanvas.matt765.dev
- Guide: https://firecanvas.matt765.dev/guide
- Source code of the example projects:
  https://github.com/matt765/firecanvas-examples

## FAQ

### Why would I use FireCanvas?

It makes front-end development easier with a convenient and efficient design
workflow. Let's say you're building a new feature for your app: drop a
screenshot of your page into your agent's chat, ask for 10-15 variants made in
FireCanvas, then choose the best one or combine ideas from several and move the
result to your target app. In many cases you'll get a great result faster than
by reworking a single version directly in your app over and over until it looks
right.

Another good reason is that it's really handy to have all the views of your app
or website in one place, so you can see the bigger picture and stay in control.
Take a look at the demo projects like
[ski resort website](https://firecanvas.matt765.dev/projects/ski-resort-website),
[healthy food store](https://firecanvas.matt765.dev/projects/healthy-food-store)
or [fitness app](https://firecanvas.matt765.dev/projects/fitness-app) to see
what I mean.

### Is it a replacement for Figma?

No, and it's not meant to be. Figma is a complete design platform with layers,
design tokens, components and team collaboration, while FireCanvas is basically
a simple browser for HTML variants. You can use both: Figma for manual editing
and collaboration, and FireCanvas for quickly exploring many directions with your
coding agent.

### Is it a replacement for tools like Open Design, Claude Design or Google Stitch?

It can be. The difference is that FireCanvas mainly focuses on one well-defined
workflow and aims to keep it simple and efficient. To achieve that, it combines
a few key principles:

- **No built-in chat.** Many other tools have a prompt box built into their
  interface. FireCanvas was designed from the start to work with your own
  external coding agent.
- **Just local HTML files.** Similar apps often rely on accounts, cloud storage
  or databases. In FireCanvas every variant is a plain HTML file in a folder on
  your computer, with no account and no database.
- **Feedback instead of manual edits.** Design tools usually come with sliders,
  dropdowns and color pickers. In FireCanvas you tell your agent what to change,
  or leave notes in chosen places on a variant. I considered adding such
  controls, but after months of using the app myself I came to the conclusion
  that there's no real need for them and a simpler UI makes for a better
  developer experience. Of course, it's a trade-off that not everybody would
  prefer, so I'm not ruling out adding some visual controls in the future.
- **Focused on UI design.** FireCanvas is made for comparing many variants of
  websites, app screens, game interfaces or even simple graphics. If you want to
  make an MP4 video, a PowerPoint presentation, a PDF document or an
  AI-generated image, you'll still need another tool.

### Do I need AI to use this app?

Not at all. Any HTML file you put in a project folder shows up on the canvas,
whether you wrote it by hand or copied it from a chat. The app is built around
AI coding agents, though, because they make it easy to produce many variants at
once.

If you add your own HTML files, there are a few rules to follow:

- Put the file straight into the project's folder, as `.html`, saved in UTF-8.
- Keep the CSS and JS inside the file. Local files beside it do not load, so
  images have to be internet addresses or embedded in the HTML. I chose this
  trade-off because loading extra files would make the app much more complex, but
  I'm open to changing it if enough people ask for it.
- A variant is 1440 px wide by default. To set a different starting size, add a
  tag to its `<head>`, for example
  `<meta name="firecanvas:viewport" content="393x852" />` for a phone screen. You
  can still change the width later in the app.
- `localStorage`, `sessionStorage` and cookies are blocked, so a script that
  relies on them may stop working.

These rules are also covered in `AGENTS.md`, so there's no need to repeat them
in your prompts.

### What do I need to have installed?

- **Node.js** to run the app.
- **Chrome, Edge, Brave or Chromium** installed on your computer, for generating
  project thumbnails on the homepage and for PNG exports. FireCanvas runs it in
  the background, so you can use the app itself in any browser, including Safari
  and Firefox. Without it the app still works, but project cards show a spinner
  for a moment on every visit instead of loading thumbnails instantly, and PNG
  export isn't available.

### Is there an MCP server?

No. FireCanvas does not need one: your agent writes plain HTML files into the
project folder and the app picks them up by itself. Just make sure your agent
has read `AGENTS.md` first. Giving your agent a browser tool such as the
**Playwright MCP server is strongly advised**, though: it lets the agent look at
its own variants and fix what does not render the way it meant.

### Does it work with Tailwind styles in HTML variants?

Yes. Pages that load Tailwind from its CDN show fully styled on the canvas. This
needs internet access to reach the Tailwind CDN.

### Is it free and open source?

Yes. FireCanvas is free and released under the MIT license.

## Author

Made by [matt765](https://github.com/matt765)
