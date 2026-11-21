# Contributing guide

Hi there! 👋 Thanks for checking out this project.
FireCanvas is small on purpose, so the most useful contributions are usually bug fixes and sharp, narrow features. Below are the main ways to get involved:

## 1. Share Feedback and Ideas 💡

- Open an **[Issue](https://github.com/matt765/firecanvas/issues)** if you've found a bug, something doesn't work as expected, or you have a question or an idea for improvement.

## 2. Contribute code

Feel free to fork the repository and submit a pull request. If you've spotted something that can be improved or fixed, your input is more than welcome.

### Development setup

Use Node.js 26, the version named in `.nvmrc`.

```bash
git clone https://github.com/matt765/firecanvas.git
cd firecanvas
npm install
npm run dev
```

The app runs at `http://localhost:4321` and reads the `projects/` folder in your checkout, the same folder a production build reads. `npm install` also installs the git hooks.

Everything in `projects/` is git-ignored except the empty example project, so your own variants stay out of commits. Variants are not part of the app's source: never lint, format or refactor them.

### Submitting a pull request

1. Fork the repository
2. Create a branch from `main` (`git checkout -b my-fix`)
3. Make your changes
4. Run checks before pushing:
   ```bash
   npm run lint
   npm run type-check
   npm run test
   npm run format
   ```
5. Push and open a pull request against `main`, then fill in the PR template

A pre-commit hook runs ESLint and Prettier on staged files. CI runs the format check, lint, type check and tests with the Node version from `.nvmrc`, then builds and boots the app to check that it serves.

### Code conventions

- Prettier and ESLint decide formatting and lint rules - don't hand-format
- TypeScript everywhere in `src/`, and avoid `any`
- Named exports over default exports
- Arrow functions over function declarations
- Aim to keep new files under 300 lines - split into smaller modules if needed
- Use `async/await` with `try/catch` instead of `.then()/.catch()`
- Always log errors in `catch` blocks
- Take colors from the theme tokens
- Comments explain why, not what, and only where the reason is not obvious from the code
- Test in both light and dark theme when touching UI
- Check that the canvas still pans and zooms with a mouse and with two fingers - this is easy to break in ways tests do not catch

### What fits

FireCanvas renders the HTML your coding agent writes. Everything follows from that:

- **Variants are files.** A variant is a standalone HTML file in a folder. No database, no import step, no proprietary format. If a feature needs state that cannot live in the folder, it probably does not belong here.
- **No account, no API key.** The tool never talks to a model. Your agent does that, on your own subscription, in your own terminal.
- **Any agent.** Instructions live in `AGENTS.md`, the cross-tool standard. Nothing may assume one specific assistant.
- **Small dependency surface.** Eight runtime dependencies today. A PR that adds a ninth needs to argue for it.

Features that need a server-side model call, a login, or a sync service are out of scope.

### The design skills

`design-skills/` holds the design discipline the agent reads, distilled from several upstream projects under Apache-2.0 and MIT. If you change those files, keep the attribution headers intact and update [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md) when the provenance changes.

### What makes a good PR

- Focused - one concern per PR
- Passes all CI checks (format, lint, type-check, tests, build, boot)
- Includes a clear description of what changed and why
- Does not introduce console errors or warnings

## 3. Report security issues

Open a **[GitHub issue](https://github.com/matt765/firecanvas/issues)**. Issues are public, so keep secrets and personal data out of the report. See [`.github/SECURITY.md`](.github/SECURITY.md) for what to include and what is in scope.

## License Information for Contributors

By submitting a contribution to this project, you agree that your contributions are licensed under the MIT License.
