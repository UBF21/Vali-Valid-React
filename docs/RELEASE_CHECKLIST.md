# Release checklist — vali-valid-react

Internal checklist for publishing this package. Not user-facing — see `README.md`/`CHANGELOG.md`
for that.

## Order matters: core first, then this adapter

`vali-valid-react` depends on `vali-valid` (peer dependency). Publish `vali-valid` to npm first,
then this package — never the other way around, since `npm install vali-valid-react` would
otherwise resolve a peer range nothing on the registry satisfies yet.

## Steps

- [ ] Confirm `vali-valid`'s own release checklist is done and the version is live on npm
      (check `npm view vali-valid version`).
- [ ] In this repo, swap the local dev pin for a real semver range:
      ```diff
      - "vali-valid": "file:../Vali-Valid",
      + "vali-valid": "^4.3.0",
      ```
      (`devDependencies` only — `peerDependencies.vali-valid` already uses a real range and needs
      no change.)
- [ ] `npm install` (picks up the real published package instead of the local `file:` copy).
- [ ] Re-run the full gate against the real package: `npm run typecheck && npm run test:coverage && npm run build`.
      This is the only way to catch a resolution quirk (e.g. a subpath export the local `file:`
      link happened to paper over) before it reaches real consumers.
- [ ] `npm publish`.
- [ ] Revert the `devDependencies` pin back to `file:../Vali-Valid` for local development, commit.
