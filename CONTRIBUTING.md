# Contributing to Chromatic Breakout

Thanks for your interest in contributing! Whether you want to fix a bug, design a new brick arena, tweak balance, or share a gameplay idea, you are welcome here.

You don't need to be an experienced programmer to help — opening an issue with a bug report, accessibility suggestion, or level idea is just as valuable as submitting code.

## Getting Started

1. **Fork** this repository on GitHub and **clone** your fork locally.
2. Run first-time setup:
   ```bash
   ./setup
   ```
3. Create a branch for your change:
   ```bash
   git checkout -b my-tweak
   ```
4. Start the local dev server and test your changes live in the browser:
   ```bash
   ./serve
   ```
5. Run the full quality gate before opening a Pull Request:
   ```bash
   ./check
   ```
   _(This checks formatting, linting, ThemeCAD palette validity, Tartlet audio checks, unit tests with coverage, and the standalone `dist/` build.)_
6. Commit your changes, push your branch, and open a **Pull Request** describing what you changed and why.

## Keeping Documentation Player-Friendly

- **`README.md`** is for developers and forkers (setup, scripts, architecture).
- **`COGNOTIK.md`** is for everyday players browsing the arcade. If you add a new gameplay feature or mode, keep updates to `COGNOTIK.md` warm, clear, and free of technical jargon.
