# Next Gen Welcome Call (prototype)

Clickable prototype of SubcontractorHub's next-generation Welcome Call: admin dashboard, welcome calls list and call review, surveys, the AI Survey Builder, and the homeowner call. Built with Angular 18 and the SubHub Design System. All data is sample data.

## Run locally

```bash
npm ci
npm start        # http://localhost:4200
npm run build    # output in dist/browser
```

## Hosting on Vercel

Import the repo in Vercel. `vercel.json` sets the build (`npm run build`) and output folder (`dist/browser`). Turn on Vercel Authentication under Deployment Protection so only your team can open it.

## What works outside claude.ai

The prototype was first built as a claude.ai artifact, which offers live Claude, voices and dictation. On Vercel:

- **Survey Builder** runs in guided (scripted) mode. Live Claude needs a small server function that calls the Anthropic API with a key stored in a Vercel environment variable (never in the code).
- **Presenter voice samples** use the browser's built-in voices.
- **Exports** download directly in the browser.

Everything else works the same.

## Notes

- Presenter headshots (Olivia, Daniel, James, Sarah) are LiveAvatar preset avatars used as placeholders. Check LiveAvatar's terms before sharing outside the team.
- Survey edits are saved in the browser (localStorage), per viewer.
