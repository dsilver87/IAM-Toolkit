# Publishing checklist

One-off setup
1. Create the Google account (danielsilverdev@gmail.com), turn on 2-step verification with an authenticator app and save the backup codes.
2. Register at https://chrome.google.com/webstore/devconsole (US$5 one-off fee).
3. Account tab: set the publisher name and contact email, then verify the email.

Each release
1. `dev/release.sh <version>` (changelog entry first), then `dev/store-zip.sh`. Upload `../iam-toolkit-store.zip`.
2. Chrome only: load the unzipped folder at chrome://extensions once and check the toolkit opens, Alt+Shift+Y works and the Copy buttons work.
3. Dashboard: Store listing and Privacy tabs from LISTING.md; screenshots from store/screenshots; set visibility.
4. Submit for review. First reviews usually take a few days. Reviewers receive no test account because none is needed.
5. After approval, tag the release in GitHub and attach `iam-toolkit.zip`.
