# ApplyWise: notes for Claude

## Git commits

Do these in every session, before any commit:

1. **Turn off commit signing for this repository:**

   ```bash
   git config --local commit.gpgsign false
   ```

   Cloud sessions sign commits with the environment's own key, which isn't registered on the owner's GitHub account, so GitHub labels those commits "Unverified". Unsigned commits show no badge. Don't sign commits, and don't register or import signing keys.

2. **Author:** Folayemi Adebayo <adebayozeba@gmail.com>. Add no `Co-Authored-By` or other trailers unless the owner approves them.

3. **Approval first:** never commit or push until the owner has reviewed the changes and explicitly authorized that commit and push.

4. **What to stage:** only the reviewed files. The staged diff must match the reviewed diff, new files included. Never commit `dist/`, `dist-e2e/`, `test-results/`, or secrets.

5. **If the remote branch has moved:** don't merge, rebase, or force-push. Stop and report it to the owner.

## Workflow

Work in small parts:

1. Plan the part, and the owner revises it.
2. Build and test.
3. Show the screenshots, test results, changed files, and diff.
4. Push only after the owner approves.

Don't start the next part until the owner asks.
