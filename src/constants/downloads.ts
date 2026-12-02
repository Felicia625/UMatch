/**
 * What the website's "Download app" page shows for each platform. Fill in `url` once the file exists (an empty url shows
 * a disabled "Coming soon" button), and `version` / `size` if you want them displayed.
 *
 * `url` can be a full link (GitHub Releases, the EAS build page, ...) or a path such as '/downloads/umatch.apk' when the
 * file is placed in the project's `public/downloads/` folder.
 */
export interface DownloadInfo {
  url: string;
  version: string; // for example '1.0.0'; leave empty to hide
  size: string; // for example '58 MB'; leave empty to hide
  requirements: string[];
}

export const DOWNLOADS: { android: DownloadInfo; windows: DownloadInfo } = {
  android: {
    url: 'https://github.com/Felicia625/UMatch/releases/download/v1.0.0/UMatch-1.0.0.apk',
    version: '1.0.0',
    size: '97.9 MB',
    requirements: [
      'Android 7.0 or newer', // check against the minimum Android version of the Expo SDK / React Native version used for the build (SDK 58)
      'An internet connection',
      'When asked, allow your browser or file manager to install unknown apps (the APK does not come from Google Play)',
    ],
  },
  windows: {
    url: 'https://github.com/Felicia625/UMatch/releases/download/v1.0.0/UMatch-Setup-1.0.0.exe',
    version: '1.0.0',
    size: '115.8 MB',
    requirements: [
      'Windows 10 or newer, 64-bit', // check this against the Electron version used to build the .exe
      'An internet connection',
    ],
  },
};
