# UMatch — Connecting UMN Students
<img width="1265" height="1044" alt="logo" src="https://github.com/user-attachments/assets/1eaf676b-36f5-4de5-a551-0e4262bdb75a" />

**Final Project, IF671 — Mobile Cross-Platform Programming**
Informatics Study Program, Faculty of Engineering and Informatics, Universitas Multimedia Nusantara (UMN), 2026


UMatch is an app for Universitas Multimedia Nusantara students to meet each other, either by **matching** (the default mode) or as **friends** (Friend Mode). Only verified UMN student e-mail addresses (`@student.umn.ac.id`) can register. It is one TypeScript codebase (React Native with Expo) that runs as a website, an Android app and a Windows app, and it uses Firebase as its backend.

\---

## 1\. Group

**Group name:** Group 1 — UMatch

|Name|NIM|Role|
|-|-|-|
|Eufrat Algaws|00000106760|Manual QA, milestone report, demo video|
|Felicia Sabatini Gunawan|00000093843|Main developer (setup, Firebase, security rules, tests, deployment)|
|Vanessa Audrelia Christianto|00000104990|Main frontend developer (UI refinement, user feedback, requirement checks)|

\---

## 2\. Links

|What|Link|
|-|-|
|Source code (repository)|https://github.com/Felicia625/UMatch|
|Live website|https://umatch-theta.vercel.app|
|Release page (Android APK and Windows installer, v1.0.0)|https://github.com/Felicia625/UMatch/releases|
|**Direct APK \& EXE download**|https://umatch-theta.vercel.app/download|
|**Demo video**|https://www.youtube.com/watch?v=M0Bw0OsRZ\_0|
|Google Play|not published|
|Final report (PDF)|see the submitted file]|

The APK is installed by hand (not through Google Play): allow installing apps from unknown sources when Android asks. The Windows installer is not code-signed, so Windows SmartScreen shows a warning.

\---

## 3\. Demo credentials (test accounts only)

Use these test accounts to try the app. They are made for testing and are **not real accounts and not real passwords**.

|Account|E-mail|Password|Mode|
|-|-|-|-|
|Test user 1|felicia.sabatini@student.umn.ac.id|feli123|Friend|
|Test user 2|vanessa.audrelia@student.umn.ac.id|vanessa31|Friend|

Notes:

* The app only accepts `@student.umn.ac.id` addresses, and an account must have a **verified e-mail** before it can log in, so the test accounts must already be verified.
* Two accounts are listed so that a match and a chat can be tried: both users must like each other, and in Match mode they must be of opposite gender (Friend Mode users of any gender can match each other).

\---

## 4\. Features

* **Account:** register and log in with a UMN e-mail, e-mail verification, password reset, edit profile with photo, change password, delete account.
* **Discover:** swipe deck with like and pass, "It's a Match!" dialog, filter by school year and major. Two modes: Match mode (default) and Friend Mode.
* **Likes:** who liked me, people I liked, people I passed (with undo).
* **Matches and chat:** match list (Active, Inactive, Blocked), favourites, block and unblock; chat with reply, edit, delete and pin; AI conversation starters (Gemini through Firebase AI Logic, limited per day, with built-in ideas as a fallback).
* **Connections graph:** a graph of who is connected to whom (pink lines are Match connections, orange lines are Friend connections); each user decides whether their connections are visible.
* **Notifications:** local notifications for new matches and messages (no push notifications).
* **Platforms:** website, Android (APK) and Windows (an Electron window that opens the website). An iOS app was not built.
* **Other:** light and dark theme, Guide, Settings, Terms and Conditions.

\---

## 5\. Tech stack

|Area|Technology|
|-|-|
|App|React Native 0.88, Expo \~58.1 (SDK 58), TypeScript|
|Navigation|Expo Router (file-based routing)|
|Backend|Firebase Authentication, Cloud Firestore, Firebase AI Logic (Gemini). There is no custom server or REST API.|
|Photos|Cloudinary (unsigned upload preset)|
|Windows app|Electron and electron-builder (folder `desktop/`)|
|Tests|Jest (`jest-expo`), React Native Testing Library, Firestore Security Rules tests (Firebase emulator), k6 load test|
|Delivery|GitHub Actions (CI), Vercel (website), EAS Build (Android \& Windows), GitHub Releases|

\---

## 6\. Run the project locally

### 6.1 Prerequisites

* Node.js 22 (LTS) and npm
* A Firebase project with a **Web app**, **Email/Password** sign-in turned on and **Cloud Firestore** created
* A Cloudinary account with an **unsigned upload preset** (for profile photos)
* Optional, for AI conversation starters: Firebase AI Logic with the Gemini Developer API turned on
* Optional, for the Firestore rules tests: Java 21 (the Firebase CLI is installed with `npm install`)
* Optional, for an Android build: Android Studio, or an Expo account for EAS Build

### 6.2 Clone and install

```bash
git clone https://github.com/Felicia625/UMatch.git
cd UMatch
npm install
```

### 6.3 Configure

Copy `.env.example` to `.env` and fill in the values. Never commit `.env`.

```bash
cp .env.example .env        # on Windows PowerShell: Copy-Item .env.example .env
```

|Variable|Purpose|
|-|-|
|`EXPO\_PUBLIC\_FIREBASE\_API\_KEY`, `EXPO\_PUBLIC\_FIREBASE\_AUTH\_DOMAIN`, `EXPO\_PUBLIC\_FIREBASE\_PROJECT\_ID`, `EXPO\_PUBLIC\_FIREBASE\_STORAGE\_BUCKET`, `EXPO\_PUBLIC\_FIREBASE\_MESSAGING\_SENDER\_ID`, `EXPO\_PUBLIC\_FIREBASE\_APP\_ID`|Firebase web app settings (Firebase console, Project settings, Your apps)|
|`EXPO\_PUBLIC\_CLOUDINARY\_CLOUD\_NAME`, `EXPO\_PUBLIC\_CLOUDINARY\_UPLOAD\_PRESET`|Profile photo upload|
|`EXPO\_PUBLIC\_GEMINI\_MODEL`|Optional. Name of a Gemini model; leave empty to use only the built-in conversation starters|

Everything with the `EXPO\_PUBLIC\_` prefix is bundled into the app, so no secret belongs in it.

Then publish the security rules to your Firebase project (needs `firebase login`):

```bash
npx firebase deploy --only firestore:rules
```

### 6.4 Run

```bash
npx expo start          # press w to open the website
npx expo start -c       # the same, with a clean cache (use it after changing .env)
```

* **Website:** press `w` in the Expo CLI. This is the quickest way to try the app.
* **Android:** UMatch uses a native module that Expo Go does not include, so Expo Go cannot run it. Use a build instead: `npx expo run:android` (Android Studio and a device or emulator) or `eas build -p android --profile preview` (APK).
* **Production web build:** `npx expo export -p web \&\& node scripts/inject-meta.js` (output in `dist/`).
* **Windows installer:** `cd desktop \&\& npm install \&\& npm run dist`.

### 6.5 Tests

```bash
npm test                # Jest unit and UI tests
npx jest --coverage     # with a coverage table
npx tsc --noEmit        # type check
npm run test:rules      # Firestore Security Rules tests (starts the Firebase emulator, needs Java)
```

Load test with k6 (it creates 50 test accounts in the Firebase project, so use a test project, not production):

```bash
k6 run -e API\_KEY=<firebase web api key> -e PROJECT\_ID=<firebase project id> loadtest.js
```

Latest results: 119 Jest tests in 14 suites and 68 rules tests, all passing; 89.55% line coverage of the covered code. The checks also run in GitHub Actions (`.github/workflows/ci.yml`) on every push.

\---

## 7\. Project structure

```
app/                  Screens (Expo Router): (auth), (tabs), chat, profile, lists, connections, settings, guide, terms, download
src/
  components/         UI parts (swipe deck, chat, connections graph, dialogs, side navigation, ...)
  services/           All Firebase access (auth, users, swipes, likes, matches, chat, connections, starters, uploads, notifications, account)
  providers/ hooks/   Auth and theme providers, useMatches
  utils/ constants/   Pure logic (validation, age, preferences, like modes, graph layout, ...), options, theme
  config/ types/      Firebase start-up, TypeScript types
\_\_tests\_\_/            Jest unit and UI tests
rules-tests/          Firestore Security Rules tests
desktop/              Electron wrapper for the Windows installer
scripts/              inject-meta.js (runs after the web export)
.github/workflows/    ci.yml (CI pipeline)
firestore.rules       Firestore Security Rules
firestore.indexes.json, firebase.json, app.json, eas.json, vercel.json, loadtest.js
```

\---

## 8\. Backend and database

UMatch has **no custom backend or REST API**. The app talks directly to Firebase, and the **Firestore Security Rules** (`firestore.rules`) are the only server-side protection. The database is Cloud Firestore (NoSQL); its structure is described in Chapter 2.2 of the final report. Main collections:

|Collection|Content|
|-|-|
|`users/{uid}`|Public profile: username, gender, major, school year, bio, photo, Friend Mode flag, preferences|
|`users/{uid}/private/account`|Private data (full name, e-mail, birth date), readable only by the owner|
|`swipes/{uid}`, `blocks/{uid}`, `favorites/{uid}`|Likes and passes (with the mode of each like), blocked users, favourite matches|
|`matches/{uidA\_uidB}` and `chats/{id}` below it|A match (ids sorted) and its messages|
|`connections/{uid}`|Public document the connections graph is drawn from|

Because there is no server database to export, no database dump is included. The structure is defined by the rules and described in the report.

\---

## 9\. Security in short

Only verified UMN accounts can read profiles; users can write only their own documents; a match needs a mutual like; only the two members of a match can read or write its chat, and the sender must be the signed-in user. The full name, e-mail and birth date are in a private document. The app contains no secret: Firebase web settings only identify the project and access is decided by the rules. Details and known limitations are in Chapters 2.5 and 3.3 of the final report.

\---

## 10\. Known limitations

* Notifications are local only (no push notifications).
* The daily AI limit is enforced in the app only, and some rules (for example, who can see connections) are applied in the app and not in the database rules.
* The Windows installer is not code-signed.
* One Firebase project is used for development and production; there is no staging environment.

The full list is in Table 8 of the final report.

\---

## 11\. License

No license has been chosen for this project (course work).

