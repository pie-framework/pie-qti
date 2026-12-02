# Branching Strategy & Release Process

This document describes the git workflow and release process for pie-qti.

## Branch Structure

```
master (production)
  ↑
  └── develop (integration)
        ↑
        ├── feature/add-new-interaction
        ├── feature/improve-accessibility
        ├── fix/timing-bug
        └── docs/update-readme
```

### Branch Descriptions

- **`master`** - Production branch
  - Always stable and deployable
  - Protected branch (requires PR approval)
  - Merges to master trigger the Release workflow, which publishes the version commit a
    promotion carries (see [Releasing to Production](#5-releasing-to-production))
  - Tagged per release (`v<version>`, for example `v1.0.0-beta.6`)

- **`develop`** - Integration branch
  - Active development happens here
  - All feature branches merge into develop first
  - CI runs on every push
  - Should always be in a working state

- **`feature/*`** - Feature branches
  - Created from develop
  - Merge back to develop via PR
  - Branch naming: `feature/short-description`
  - Examples: `feature/add-drag-drop`, `feature/improve-scoring`

- **`fix/*`** - Bug fix branches
  - Created from develop
  - Merge back to develop via PR
  - Branch naming: `fix/short-description`
  - Examples: `fix/navigation-bug`, `fix/memory-leak`

- **`docs/*`** - Documentation branches
  - Created from develop
  - Merge back to develop via PR
  - Branch naming: `docs/short-description`

- **`hotfix/*`** - Emergency production fixes
  - Created from master (only exception!)
  - Merge to both master and develop
  - Branch naming: `hotfix/critical-issue`
  - Use sparingly for critical production bugs

## Development Workflow

### 1. Starting New Work

```bash
# Update develop branch
git checkout develop
git pull origin develop

# Create feature branch
git checkout -b feature/my-new-feature

# Make changes and commit
git add .
git commit -m "feat: add my new feature"
```

### 2. Creating a Pull Request

```bash
# Push your branch
git push origin feature/my-new-feature

# Create PR on GitHub
# - Base branch: develop
# - Compare branch: feature/my-new-feature
# - Fill out PR template
# - Wait for CI checks to pass
# - Request review from team
```

### 3. Merging to Develop

- PR must have at least one approval
- All CI checks must pass (lint, tests, build)
- Merge with a merge commit (matches develop's history; this is also how local doc/fix branches land)
- Delete branch after merge

### 4. Preparing a Release

Changesets are normally added on the branch that carries the change. If a change shipped without
one, add it before promoting `develop`:

```bash
# Switch to develop
git checkout develop
git pull origin develop

# Create changeset (if not already done)
bun run changeset

# Follow prompts:
# 1. Select the packages that changed
# 2. Record the semver type that describes your change (major/minor/patch)
# 3. Write a summary of the changes

# Commit changeset
git add .changeset
git commit -m "chore: add changeset"
git push origin develop
```

The type you record describes the change for the changelog; it does not choose the published
version. See [How the published version is chosen](#how-the-published-version-is-chosen).

### 5. Releasing to Production

A release is a version commit on `develop`, promoted to `master`. Merging the promotion runs the
Release workflow, which publishes every publishable package through npm trusted publishing (OIDC,
with provenance; see [docs/development/trusted-publishing.md](../docs/development/trusted-publishing.md)).
While `.changeset/pre.json` is active the packages publish as `1.0.0-beta.N` under the `beta`
dist-tag.

1. Cut the version commit on an up-to-date `develop`. The temporary changeset gives every
   publishable package a patch, so the whole fixed group moves together; `bun run version` consumes
   it with the pending changesets, bumps the manifests and assembles the `CHANGELOG.md` files.
   `verify:publish` rebuilds `tools/cli/oclif.manifest.json` with the new version, so it runs
   before the commit.

   ```bash
   git checkout develop
   git pull origin develop
   bun ./scripts/create-temporary-release-changeset.mjs
   bun run version
   bun run restore:workspace-ranges
   bun run verify:publish
   git add -A
   git commit -m "chore(release): version packages (beta)"
   git push origin develop
   ```

2. Once CI is green on that commit, open a PR from `develop` to `master` titled
   `chore(release): promote <version> to master` and squash-merge it. Promote straight after the
   version commit: a changeset merged to `develop` in between makes the Release workflow open a
   version PR instead of publishing.
3. The Release workflow runs `verify:publish`, the tests and `check:fixed-versioning:full`, then
   publishes, tags `v<version>` and creates the GitHub release. It then opens a `master` ->
   `develop` back-merge PR; merge it with a merge commit before the next promotion.
4. In pre mode `latest` stays where it was. Moving it is a local step; see the
   [releases-and-changesets skill](../.agents/skills/releases-and-changesets/SKILL.md).

`bun run release:with-version` versions and publishes from a local machine with `npm login` or a
token, without provenance. It is the fallback for when the Release workflow cannot publish, run
only at the maintainer's request.

## Semantic Versioning

We use [Semantic Versioning 2.0.0](https://semver.org/) vocabulary to describe the intent of changes:

- **Major** - Breaking changes
  - API changes that break existing code
  - Removed features
  - Changed behavior that breaks compatibility

- **Minor** - New features (backwards compatible)
  - New interactions or components
  - New configuration options
  - Enhanced functionality

- **Patch** - Bug fixes (backwards compatible)
  - Bug fixes
  - Performance improvements
  - Documentation updates

### How the published version is chosen

The changeset type does **not** control the published version bump. All publishable `packages/*`
release together in lockstep and the release flow is **patch-only**: the version commit adds a
temporary patch changeset for every publishable package, and `check:fixed-versioning` enforces
that the shared version line only moves through deliberate version-line preparations (such as the
1.0.0-beta prep).

Changeset files still matter — use them to document what changed, including backwards-compatibility
notes for the changelog:

```bash
bun run changeset

# Record the semver type that describes your change (patch/minor/major);
# the release machinery normalizes the published bump to a patch per release.
```

See [docs/development/publish-verification.md](../docs/development/publish-verification.md).

> Note: `.changeset/config.json` keeps `baseBranch: "master"` even though contributors author
> changesets on `develop`. The custom release flow (the version commit on `develop`, the Release
> workflow) drives versioning directly, so the stock base-branch accumulation is intentionally bypassed;
> treat the config value as release plumbing, not a branch-model statement.

## CI/CD Behavior

### On Feature Branches

- No automated workflows (push to GitHub to trigger PR checks)

### On Pull Requests to Develop

✅ Runs full CI pipeline:
- Linting and formatting checks
- Unit tests across all packages
- End-to-end tests (Playwright against the demo app)
- Accessibility verification (`bun run verify:a11y`)
- QTI public certification gate (`bun run test:certification:public`)
- Publish-readiness checks (`verify:publish:quick`)
- Docs/demo deployability builds

### On Push to Develop

✅ Same as PR checks
- Ensures develop stays stable
- Catches integration issues early

### On Push to Master

✅ Full CI pipeline PLUS the Release workflow:
- Publishes when the push carries a version bump not yet on npm, after the publish-readiness
  checks, the tests and the fixed-versioning check
- Opens a version PR instead when the push carries pending changesets (the hotfix path)
- Creates the git tag and the GitHub release
- Opens a `master` -> `develop` back-merge PR after every publish
- Does nothing for a push with neither

## Hotfix Process (Emergency Only)

For critical production bugs that can't wait for normal release cycle:

```bash
# Create hotfix branch from master
git checkout master
git pull origin master
git checkout -b hotfix/critical-security-fix

# Fix the issue and test thoroughly
git commit -m "fix: critical security vulnerability"

# Create changeset describing the fix
bun run changeset
# Record the semver type that describes the change; the published bump is normalized

# Push and create PR to master
git push origin hotfix/critical-security-fix

# After PR is merged to master:
# 1. The Release workflow opens a version-bump PR; merging it publishes
# 2. Merge the master -> develop back-merge PR the workflow opens
#    (it carries the fix, the version bump and the changesets the release consumed)
```

## Changeset Best Practices

### Writing Good Changeset Summaries

```bash
# Bad
"Fixed stuff"
"Updates"

# Good
"Fixed navigation bug where back button didn't restore scroll position"
"Added support for custom outcome processors via pluggable architecture"
```

### Multiple Changes in One PR

If your PR includes multiple changes, create separate changesets:

```bash
bun run changeset  # First change
bun run changeset  # Second change
```

### No User-Facing Changes

For internal refactors, infrastructure, or non-user-facing changes:

```bash
# Don't create a changeset
# Or create one with "patch" and mark as internal in summary
```

## Branch Protection Rules

Recommended settings on GitHub:

### Master Branch
- ✅ Require pull request reviews (at least 1)
- ✅ Require status checks to pass
- ✅ Require branches to be up to date
- ✅ Require conversation resolution
- ✅ Do not allow bypassing the above settings
- ✅ Restrict who can push to this branch

### Develop Branch
- ✅ Require pull request reviews (at least 1)
- ✅ Require status checks to pass
- ✅ Allow force pushes (for admins only)

## Common Scenarios

### Scenario 1: Regular Feature Development

```bash
develop → feature/my-feature → PR → develop
```

### Scenario 2: Release to Production

```bash
develop → version commit → promote PR → master → publish → back-merge PR → develop
```

### Scenario 3: Critical Hotfix

```bash
master → hotfix/critical → PR → master → version-bump PR → publish → back-merge PR → develop
```

### Scenario 4: Multiple Developers

```bash
Developer A: develop → feature/feature-a → PR → develop
Developer B: develop → feature/feature-b → PR → develop
Developer C: develop → fix/bug-fix → PR → develop

Later: develop → version commit → promote PR → master → publish
```

## Troubleshooting

### "Changeset not detected in release"

- Make sure changeset files are in `.changeset/` directory
- Ensure changeset files are committed and pushed
- Check that changeset files have correct format

### "Release workflow didn't run"

- Check that you merged to master (not develop)
- Verify workflows are enabled in repository settings
- Check Actions tab for any error messages

### "NPM publish failed"

- Verify the package's npm trusted-publisher record matches this repo and workflow
  (`bun run trusted-publishers --verify`; see docs/development/trusted-publishing.md)
- If a legacy `NPM_TOKEN` secret is set, check it hasn't expired and has publish permissions
- Ensure you have publish permissions for @pie-qti packages
- Check if package version already exists on NPM

### "Merge conflicts between develop and master"

```bash
# Update develop with master
git checkout develop
git pull origin master
# Resolve conflicts
git add .
git commit -m "chore: merge master into develop"
git push origin develop
```

## Summary

1. **Daily work**: Feature branches → develop, with a changeset when a publishable package changes
2. **Release**: version commit on develop → promote PR → master → publish → back-merge PR → develop
3. **Emergency**: hotfix from master → master, then the same release path

This workflow ensures:
- Stable production branch (master)
- Safe integration branch (develop)
- Automated releases with proper versioning
- Clear history and release notes
