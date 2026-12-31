---
name: release-lifecycle
description: Autonomous end-to-end PR/release lifecycle (develop -> main, CI monitoring, semantic git tag, GitHub Release, GitHub Pages deploy check) and completed-branch cleanup procedure. Activate when releasing a version, merging develop into main, or cleaning up completed phase branches.
---

# Release Lifecycle & Branch Hygiene (On-Demand Reference)

> [Project Rules 3, 5, and 10](../../../AGENTS.md#2-core-rules) define closeout, authorization, and versioning. Use the relevant checklist when integration, release, or cleanup is in scope.

## 1. Autonomous End-to-End Release (`develop` -> `main`)

For an authorized release:

1. Verify both package files carry the planned version under Rule 10. Push the verified `develop` branch to `origin/develop`.
2. Open the Pull Request (`develop` -> `main`) with a clear English title and structured summary of changes.
3. Monitor all CI/PR checks, autonomously diagnose and resolve any build, lint, test, workflow, or merge conflicts, and re-verify until all checks pass.
4. Merge the verified PR into `main`, monitor GitHub Pages deployment (`deploy.yml`), and resolve any deployment errors.
5. Create and push the matching semantic git tag (`vX.Y.Z`) on `main` and publish the GitHub Release (`gh release create`) with curated release notes highlighting key features, fixes, and improvements.
6. Synchronize `develop` with `main` after the merge if needed.

## 2. Completed Phase Integration

Once every phase task is complete and required checks pass without warnings, close and commit the phase, push its branch, integrate it directly into `develop`, push `develop`, and clean up the verified merged phase branch without further confirmation.

## 3. Completed Branch Cleanup

When cleanup is in scope:

1. Run `git fetch --all --prune`.
2. For each phase branch in scope, verify both conditions:
   - Its phase is marked `Completed` and its tasks are checked off in the phase index under `docs/tasks/`.
   - All commits from the branch tip being deleted are reachable from `develop` and `origin/develop`. Verify the local and remote tips separately when both exist.
3. Delete a verified local branch with `git branch -d <branch>`. The standing phase-closeout instruction authorizes remote cleanup; delete the verified remote branch with `git push origin --delete <branch>`.

### Deletion Safety Guard

- NEVER force-delete (`git branch -D`).
- Leave branches with unmerged commits or incomplete tasks out of this cleanup.
- NEVER delete `main` or `develop`.
