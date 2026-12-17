# ApplyWise: notes for Claude

## Git commits

Do these in every session, before any commit:

1. **Turn off commit signing for this repository only:**

   ```bash
   git config --local commit.gpgsign false
   git config --get commit.gpgsign   # must print: false
   ```

   Cloud sessions sign commits with the environment's own SSH key. That key isn't registered on the owner's GitHub account, so GitHub labels those commits "Unverified". Turning signing off avoids that key.

   - Change only the repository's `--local` config. Never edit the global or system Git config.
   - Never sign explicitly (no `-S`, `--gpg-sign`, or `git tag -s`). Never create, register, or import signing keys.
   - Unsigned is not the same as verified. An unsigned commit shows no badge on GitHub. It is not a "Verified" commit, so never describe it as verified.

2. **Author identity:** every commit's author is Folayemi Adebayo <adebayozeba@gmail.com>. Check it before committing with `git config --get user.name` and `git config --get user.email`. Don't change it.

3. **No extra trailers:** add no `Co-Authored-By` or other attribution trailers unless the owner approves them.

4. **Approval first:** never commit or push until the owner has reviewed the changes and explicitly authorized that commit and push.

5. **What to stage:** only the reviewed files. The staged diff must match the reviewed diff, new files included. Never commit generated build output (`dist/`, `dist-e2e/`, `test-results/`) or secrets.

6. **If the remote branch has moved:** don't merge, rebase, or force-push. Stop and report it to the owner.

7. **History:** don't rewrite existing commits unless the owner asks for it.

## Workflow

Work in small parts:

1. **Plan** the part. The owner revises and approves it.
2. **Implement** it.
3. **Test** it.
4. **Review:** show the screenshots, test results, changed files, and diff.
5. **Approval:** commit and push only after the owner approves.

Don't start the next part until the owner asks.
