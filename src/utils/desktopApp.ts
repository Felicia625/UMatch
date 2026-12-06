import { Platform } from 'react-native';

/**
 * True inside the Windows app (an Electron window that opens this website), false in a normal browser and on Android.
 * Electron adds "Electron/<version>" to the browser's user agent, so no extra setting is needed in desktop/main.js.
 * The Windows app hides the "Download app" button and page, because the person already has the app.
 */
export const isDesktopApp = Platform.OS === 'web' && typeof navigator !== 'undefined' && /Electron\//.test(navigator.userAgent);

/** Only the website offers the app downloads: not the Android app, and not the Windows app (the person already has it). */
export const shouldOfferDownload = (os: string, desktop: boolean) => os === 'web' && !desktop;

/** True when a "Get app" link / button should be shown on this device. */
export const canOfferDownload = shouldOfferDownload(Platform.OS, isDesktopApp);
