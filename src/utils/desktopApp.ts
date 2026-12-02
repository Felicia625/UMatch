import { Platform } from 'react-native';

/**
 * True inside the Windows app (an Electron window that opens this website), false in a normal browser and on Android.
 * Electron adds "Electron/<version>" to the browser's user agent, so no extra setting is needed in desktop/main.js.
 * The Windows app hides the "Download app" button and page, because the person already has the app.
 */
export const isDesktopApp = Platform.OS === 'web' && typeof navigator !== 'undefined' && /Electron\//.test(navigator.userAgent);