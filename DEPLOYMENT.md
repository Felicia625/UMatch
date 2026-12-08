# UMatch – Deployment

UMatch (Kelompok 1, IF670/IF671) ships in three forms from one codebase:

| Form | Where it lives | How it is built |
|---|---|---|
| Website | https://umatch-theta.vercel.app | Vercel builds `expo export -p web` |
| Android app (APK) | GitHub Releases | EAS Build (`production` profile) |
| Windows app (EXE) | GitHub Releases | `desktop/` (Electron window around the website), built with electron-builder |

Backend: Firebase (Auth, Firestore, AI Logic). Profile photos: Cloudinary (unsigned upload preset).

Versions seen during the build: Expo SDK 58 (`expo ~58.1.0`), React Native 0.88.1, React 19.3.0, Firebase JS `^12.19.0`, Electron 45.6.0, electron-builder 26.18.0.

> **How to read this document.** Steps marked **(done)** were run by the team and worked. Steps marked **(not yet run)** or **(to confirm)** have not been run or confirmed, so do not rely on them until someone does.

---

## 1. Configuration

### Environment variables
The app reads its configuration from nine `EXPO_PUBLIC_*` variables:

```
EXPO_PUBLIC_FIREBASE_API_KEY
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN
EXPO_PUBLIC_FIREBASE_PROJECT_ID
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
EXPO_PUBLIC_FIREBASE_APP_ID
EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME
EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET
EXPO_PUBLIC_GEMINI_MODEL
```

Where each build gets them:

| Build | Source |
|---|---|
| Local development | `.env` (git-ignored; copy `.env.example`) |
| Vercel (website) | Vercel project → Environment Variables |
| EAS (APK) | expo.dev → project UMatch → Environment variables, for the `preview` and `production` environments, visibility **Plain text** |

`EXPO_PUBLIC_*` values are compiled into the app and are public by design. Do not give them the "Secret" visibility in EAS: the build then cannot read them and the app crashes on start (see Troubleshooting). Check what EAS holds with `npx eas-cli env:list preview` (this form works; `env:list --environment preview` listed nothing in our CLI version).

### Why these values are safe to be public
Firebase web config is not a secret. Protection comes from the Firestore rules, the API key restriction in Google Cloud (restricted to the APIs the app uses), and the Cloudinary unsigned preset limits (allowed formats, folder, size). Never put server keys or tokens in `EXPO_PUBLIC_*` variables.

---

## 2. Website (Vercel) – done

- Vercel is connected to the GitHub repository; a push to `main` triggers a new deploy.
- `vercel.json`:
  - build command `npx expo export -p web && node scripts/inject-meta.js`, output `dist`
  - every path rewrites to `/index.html` (single-page app)
  - security headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`
  - `/_expo/static/*` is cached for one year (`immutable`)
- `scripts/inject-meta.js` runs after the export and adds the icons and the Open Graph / Twitter tags to `dist/index.html`. It works on whatever HTML Expo produced, so it does not depend on Expo's template.
- `public/` holds `favicon-32.png`, `favicon-192.png`, `apple-touch-icon.png` and `og-image.png` (1200×630). Expo copies `public/` into `dist/`. `assets/favicon.png` is the transparent favicon source.

Local check (Windows PowerShell 5 does not accept `&&`, so run the two commands separately):

```powershell
npx expo export -p web
node scripts/inject-meta.js
Select-String -Path dist\index.html -Pattern "og:image","favicon-32"
Test-Path dist\og-image.png
```

Link previews (WhatsApp etc.) are cached by the app that shows them. To re-test, add a query string such as `?v=2` to the link.

---

## 3. Android app (EAS Build)

- Application id: `com.umatch.app`.
- `eas.json`: profiles `preview` (internal distribution) and `production` (`autoIncrement: true`), both `android.buildType: apk`, each with its own EAS `environment`.
- The adaptive icon is `assets/adaptive-icon.png` on a plain `#E6F4FE` background, with `assets/android-icon-monochrome.png` for themed icons. The splash image is `assets/splash-icon.png`.

Build:

```powershell
npx eas-cli login
npx eas-cli build -p android --profile preview      # internal testing
npx eas-cli build -p android --profile production   # the one we release
```

Add `--clear-cache` if a rebuild seems to ignore a changed variable or file. The warning "Detected that your app uses Expo Go for development" is harmless; set `EAS_BUILD_NO_EXPO_GO_WARNING=true` to hide it.

Test an APK by uninstalling the old app from the phone first, then installing the new one. Expo Go cannot be used for this app (it does not contain every native module the app uses), so only test with a real build.

### Keystore
EAS generated the keystore on the first build and stores it. A local backup is still needed: if the keystore is lost, new versions cannot update installed copies.

```powershell
npx eas-cli credentials     # Android → production → Download existing keystore
```

Keep the `.jks` file and its three values (keystore password, key alias, key password) in two places **outside the repository**. **(to confirm: the backup has been made)**

### Naming and release
EAS gives the downloaded file a generated name; rename it to `UMatch-<version>.apk` after downloading. The version in the name should match `version` in `app.json`.

---

## 4. Windows app (`desktop/`)

An Electron window that opens the website. All app logic stays in the website, so a website deploy also updates the Windows app.

- `desktop/main.js`: `APP_URL = 'https://umatch-theta.vercel.app'`; context isolation and sandbox on; single instance; links to other sites open in the system browser; permission requests are denied; a "cannot connect" dialog with retry.
- The website hides its "Download app" button and `/download` page when it detects Electron (`src/utils/desktopApp.ts`, based on `Electron/` in the user agent). The Android app and the plain website are not affected. Signed-out visitors can open `/download` too: the onboarding and login screens have a "Get app" link to it (`src/components/GetAppLink.tsx`, shown on the website only), and `AuthGate` in `app/_layout.tsx` lists `download` as a public route.
- `desktop/build/icon.ico` is the app icon (`win.icon` in `desktop/package.json`). **(to confirm: the released EXE was built after the icon was added; the build log must not say "default Electron icon is used")**
- `electron` and `electron-builder` are in `devDependencies` of `desktop/package.json`.

Build:

```powershell
cd desktop
npm install
npm start          # test window
npm run dist       # desktop/dist/UMatch-Setup-<version>.exe
```

Notes:
- If `npm run dist` fails with a symbolic-link error, enable Developer Mode in Windows or run PowerShell as Administrator.
- npm reports a few audit findings in the build tooling. They are not part of the installer (`build.files` contains only `main.js` and `package.json`). Do not run `npm audit fix --force`.
- The installer is **not code-signed** (decided not to buy a certificate). Windows SmartScreen shows "Windows protected your PC": choose **More info → Run anyway**. Even with a certificate, SmartScreen reputation builds up over time, so a warning may still appear on a first release.

---

## 5. Publishing a release

1. Put the two files in a folder **outside the repository**: `UMatch-<version>.apk` and `UMatch-Setup-<version>.exe`.
2. GitHub → Releases → Draft a new release → new tag `v<version>` → attach both files → Publish.
3. Update `src/constants/downloads.ts` (`url`, `version`, `size` for Android and Windows). Link pattern:
   `https://github.com/Felicia625/UMatch/releases/download/v<version>/<file name>`; the tag and file name must match exactly.
4. Commit and push; after Vercel redeploys, download both files from the website's "Download app" page and install them.

The requirement lines on that page ("Android 7.0 or newer", "Windows 10 or newer, 64-bit") have **not been verified** for Expo SDK 58 and Electron 45. Check them against the official documentation, or use general wording.

### What needs a rebuild after a code change

| What changed | Website | Windows app (EXE) | Android app (APK) |
|---|---|---|---|
| App code (`app/`, `src/`, `assets/` used by the web page) | Push; Vercel redeploys | Nothing to do: it loads the live website, so installed copies update by themselves | Build a new APK and publish a new release; users must install it |
| Android-only settings (`app.json` icon, splash, package, permissions) | no change | no change | New APK |
| Anything in `desktop/` (`main.js`, `package.json`, `build/icon.ico`) | no change | `npm run dist`, upload the new installer, update the link | no change |
| Firestore rules | `firebase deploy --only firestore:rules` (no website deploy needed) | same | same. **Careful:** a rules change can break app versions that were built before it. After the move of private data (section 7), an APK built before the change can no longer register or edit a profile, so release a new APK |

So an update that only touches app code needs one new APK, while the existing EXE release can stay as it is. Do not delete an old release that `src/constants/downloads.ts` still links to; the download button would break. For a new APK release, bump the version, name the file `UMatch-<new version>.apk`, create a new tag, and update the Android entry in `downloads.ts`.

---

## 6. CI (GitHub Actions)

`.github/workflows/ci.yml`, on push and pull request:
- `test`: `npm ci`, `tsc`, `jest --ci`, `expo export -p web`, `expo-doctor` (allowed to fail).
- `rules`: Java 21 (Temurin) and `npm run test:rules`.

Both jobs were green on the first two runs. Locally, `npx tsc --noEmit` printing nothing means no type errors.

## 7. Firestore rules

`firestore.rules` is deployed from the repository root with the Firebase CLI (`firebase.json` points at `firestore.rules`); it can also be pasted into the Firebase console (Firestore → Rules → Publish). **(done)**

```powershell
firebase login                              # once
firebase deploy --only firestore:rules
```

### Private data (full name, email, birth date)
Firestore rules work per document, not per field, so anything in `users/{uid}` can be read by every verified UMN student. The full name, email and birth date are therefore kept in `users/{uid}/private/account`, which only the owner can read, and the rules refuse these three fields in `users/{uid}`. The public document keeps `age` as a number.

- New accounts: `createUserDocument` writes both documents in one batch.
- Old accounts: `moveToPrivateAccount` (called after sign-in from `app/_layout.tsx`, and before Edit Profile loads) copies the three fields to the private document, removes them from the public one, and refreshes `age`. An old account is moved the next time its owner signs in. **An account that never signs in again keeps its data in the public document** until it is cleaned up by hand (delete old test accounts, or edit the documents in the Firebase console).
- Order of a release: the new web build, the rules and a new APK should go out together. Until an APK is updated, the old version cannot register or edit a profile after the rules are published.
- Check after the first release: sign in once with a test account, then confirm in the Firebase console that `users/{uid}` has no `name`, `email` or `birthDate`, and that `users/{uid}/private/account` exists.

`rules-tests/firestore.rules.test.js` has 68 tests (Jest has 108 tests in 14 suites), all passing locally:

```powershell
npm run test:rules     # firebase emulators:exec --only firestore "jest --config jest.rules.config.js"
```

This needs Java and the Firebase emulator. If port 8080 is taken, an earlier emulator is still running; stop it first.

---

## 8. Known limits and accepted risks

- Swipes, blocks and the public user document can be read by every verified UMN student. This is accepted for this project; separate like documents are optional future work. The full name, email and birth date are no longer in the public document (section 7), except for old accounts that have not signed in since the change.
- Connection visibility and the Friend/dating mode rules are applied in the app, not in the rules, so a modified client could read more than the screens show.
- Limits such as five AI requests per day are enforced in the client only. Firebase AI Logic can also be called from outside the app; App Check is not enabled.
- `npm audit` findings that remain are in development tooling (jest chain, firebase-tools, rules-unit-testing, electron-builder), not in the shipped app. `@grpc/grpc-js` is not in the web bundle.
- One Firebase project is used for everything; there is no separate staging project. The `preview` and `production` EAS builds talk to the same data.
- The Windows installer is unsigned (see section 4).
- No license decision has been made yet. The `LICENSE` file in the repository was copied from the Expo template (MIT, copyright 650 Industries, Inc.) and is not a choice made by the team; replace or remove it once a decision is made.
- The Terms page mentions a Privacy Policy and support contact that do not exist yet; either add them or remove those sentences.

## 9. Troubleshooting (problems we actually hit)

| Symptom | Cause | Fix |
|---|---|---|
| `The token '&&' is not a valid statement separator` | Windows PowerShell 5 | Run the commands on separate lines |
| EAS prebuild: `ENOENT ... ./assets/splash.png` | `app.json` pointed to a file that does not exist | Point the `expo-splash-screen` plugin at `./assets/splash-icon.png` |
| App closes right after opening; logcat shows `auth/invalid-api-key` | The build had no `EXPO_PUBLIC_FIREBASE_API_KEY` | Check `npx eas-cli env:list preview` and the visibility; rebuild with `--clear-cache`; uninstall the old app first |
| `Cannot find native module 'ExpoApplication'` in Expo Go | Expo Go lacks the module | Test with a real EAS build, not Expo Go |
| App icon has guide lines behind it | Template `android-icon-background.png` used as background | Remove `backgroundImage`; use `backgroundColor` |
| App icon is cut off | Logo too large for the launcher's circular safe zone | Keep the mark at about 40% of the 1024 px canvas, optically centered |
| `'electron' is not recognized` | `electron` was missing from `desktop/package.json` | `npm install --save-dev electron electron-builder` (two dashes) |
| `npx jest rules-tests`: "No tests found" | Default jest config only matches `__tests__` | Use `npm run test:rules` |

Getting a crash log from an Android phone: enable USB debugging, then `adb logcat -c`, open the app, `adb logcat -d *:E > crash.txt`, and look for `FATAL EXCEPTION` or `ReactNativeJS`.

## 10. Release checklist

- [ ] `npx tsc --noEmit` prints nothing; `npx jest` passes; CI is green
- [ ] `npm run test:rules` passes
- [ ] If the rules changed: rules deployed, and a new APK released if older APKs would break (section 7)
- [ ] After a change to private data: a test account signed in and its `users/{uid}` document checked in the Firebase console
- [ ] Version updated in `app.json` and `desktop/package.json`
- [ ] Website deployed and the "Download app" page works in a normal browser
- [ ] `production` APK installed on a real phone: opens, correct icon, login, register, photo upload, chat **(to confirm)**
- [ ] EXE installed on a real PC: opens, correct icon, login, no "Download app" button **(to confirm)**
- [ ] Keystore backup stored outside the repository **(to confirm)**
- [ ] `git status` shows no `.env`, `.jks`, `.apk` or `.exe`
- [ ] Release created, `downloads.ts` updated, both downloads tested from the website
