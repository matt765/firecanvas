# Contributing guide

Hi there! 👋 Thanks for checking out this project.
Below are the main ways to get involved:

## 1. Share Feedback and Ideas 💡

Open an [issue](https://github.com/matt765/firecanvas/issues) to report a bug, ask a question or suggest an improvement.

## 2. Contribute code

### Development setup

You need Node.js 26.

```bash
git clone https://github.com/matt765/firecanvas.git
cd firecanvas
npm install
npm run dev
```

The app runs at `http://localhost:4321`.

### Submitting a pull request

1. Fork the repository
2. Create a branch from `main` (`git checkout -b my-fix`)
3. Make your changes, one concern per pull request
4. Run the checks:
   ```bash
   npm run format
   npm run lint
   npm run type-check
   npm run test
   ```
5. Push your branch and open a pull request against `main`
6. Fill in the template: what changed and why

Your own projects in `projects/` are not ignored by git, so leave them out of the pull request. If you edit files in `design-skills/`, keep their attribution headers.

## 3. Report security issues

Open an [issue](https://github.com/matt765/firecanvas/issues) with a description of the problem, steps to reproduce it and the affected version. Issues are public, so don't include secrets or personal data. See [`SECURITY.md`](SECURITY.md) for details.

## License Information for Contributors

By submitting a contribution to this project, you agree that your contributions are licensed under the MIT License.
