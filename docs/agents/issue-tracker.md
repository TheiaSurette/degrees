# GitHub Issues

Track specs and implementation tickets in the GitHub repository identified by this clone’s origin. Inspect `git remote get-url origin` and pass that owner/repo to `gh --repo` operations. This keeps community forks independent. Enable Issues in your fork’s settings if necessary.

Read with `gh issue view NUMBER --repo OWNER/REPO --comments` and list with `gh issue list --repo OWNER/REPO`. Publish a ticket with `gh issue create --repo OWNER/REPO --title TITLE --body-file FILE`. Use native sub-issues to link implementation work to its spec, and issue dependencies for blockers. Apply or remove triage labels with `gh issue edit`. Close completed work with a reference to its implementation.

PRs as a request surface: no.
