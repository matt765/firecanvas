# Changelog

## Unreleased

- one `_project.json` per project holds its pages and, for every page, the order, widths, measured heights and notes - it replaces `_meta.json`, `_order.json`, `_widths.json` and `_notes.json` in the project folder and in every page folder
- a variant's measured height is kept in the project, so the canvas lays every card out at its page's length from the first paint, in any browser
- AGENTS.md: the project file, the three edits an agent may make to it, and a check after every edit

## 1.0.1

- allow photos from Unsplash and Pixabay in AGENTS.md
- mark design skills as adapted and list all their sources in third-party notices
- readme: make sure your agent reads AGENTS.md, fonts note, project structure
- add npm run format to PR template, ignore Thumbs.db and desktop.ini
- remove unused constants

## 1.0.0

- initial upload
- added changelog, readme and license
- add first tag
