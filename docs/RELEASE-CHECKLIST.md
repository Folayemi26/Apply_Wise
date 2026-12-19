# Release checklist: Chrome Web Store

The steps to publish ApplyWise 1.0.0. Some need the developer's own accounts,
so only the owner can do them; those are marked **(you)**. The text to paste
is in [`docs/STORE-LISTING.md`](STORE-LISTING.md).

## 1. Before you start (you)

- [ ] Register as a Chrome Web Store developer at the Chrome Web Store
      Developer Dashboard (a one-time US$5 fee) with the Google account
      you'll publish from.
- [ ] Turn on 2-Step Verification for that Google account. The dashboard
      requires it.
- [ ] In the dashboard's **Account** page, set and verify the contact
      email. Users who choose "Contact the developer" in the listing reach
      this address, and `PRIVACY.md` and `SECURITY.md` point people there.

## 2. Check the privacy policy link

The policy is `PRIVACY.md` in this repository, which is public, so GitHub
serves it at:

```
https://github.com/Folayemi26/Apply_Wise/blob/main/PRIVACY.md
```

- [x] Make the `Apply_Wise` repository public (done December 19, 2026).
- [ ] Open the link in a private browser window, signed out of GitHub, and
      check that the policy shows with the same "Last updated" date as
      `PRIVACY.md` on `main`.

## 3. Build the package

- [ ] On an up-to-date `main`, run `npm ci`, then `npm run check`.
- [ ] Run `npm run package`. It builds the local-only version, checks it,
      and writes `release/applywise-1.0.0.zip`. If it stops with a list of
      problems, fix them first; never upload a zip made another way.
- [ ] Optional: load the `dist` folder with **Load unpacked** in
      `chrome://extensions`, check that the ApplyWise card shows no
      **Errors** button, scan a job posting, and check that Settings has no
      AI option.

## 4. Fill in the listing (you)

In the Developer Dashboard, choose **New item**, upload the zip, then:

- [ ] **Store listing:** description, category, language, store icon,
      the five screenshots in order, and the small promo tile.
- [ ] **Privacy practices:** single purpose, each permission
      justification, remote code "No", data usage (nothing collected, all
      three certifications), and the privacy policy URL from step 2.
- [ ] **Distribution:** visibility, regions, free.
- [ ] Read every field against `docs/STORE-LISTING.md` once more, then
      **Submit for review**.

Review usually takes from a few days to a few weeks. Google emails the
contact address if it needs changes.

## 5. After it's published

- [ ] Note the extension ID shown in the dashboard (also in the listing
      address). AI features would need it later:
      `ALLOWED_ORIGINS=chrome-extension://<extension ID>` on both Edge
      Functions (see `docs/SECURITY-REVIEW.md`).
- [ ] Install ApplyWise from the store in a fresh Chrome profile and scan
      a posting on Greenhouse, Lever, and Ashby.
- [ ] Add the store link to `README.md`.

## Later releases

1. Raise `version` in `package.json` (the manifest reads it from there).
2. Update `PRIVACY.md` and its "Last updated" date if what ApplyWise reads,
   keeps, or sends has changed, and merge it into `main` before submitting:
   the privacy policy link always shows `main`'s version.
3. If the screens changed, run `npm run store:assets` and replace the images.
4. Run `npm run package` and upload the new zip on the item's **Package**
   tab.

A version that turns on AI changes what is sent, so before it ships the
privacy practices answers, `PRIVACY.md`, and the listing description must
all be updated, and the backend deployed with `ALLOWED_ORIGINS` set.
