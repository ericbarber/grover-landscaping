import { useState, type ReactNode } from 'react';
import { APP_DISPLAY_NAME } from '../appIdentity';

export function inHomeScreenApp() {
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function isAppleMobile() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

const platforms = {
  ios: 'iPhone or iPad',
  android: 'Android',
  windows: 'Windows',
  mac: 'Mac',
  desktop: 'Linux, Chromebook or another device',
};

type Platform = keyof typeof platforms;

export function devicePlatform(): Platform {
  if (isAppleMobile()) return 'ios';
  const agent = navigator.userAgent;
  if (/Android/i.test(agent)) return 'android';
  if (/Windows/i.test(agent)) return 'windows';
  if (/Macintosh|Mac OS X/i.test(agent)) return 'mac';
  return 'desktop';
}

function SaveSteps({ platform }: { platform: Platform }) {
  if (platform === 'ios') return (
    <ol className="list-decimal space-y-3 pl-5">
      <li>In Safari, Chrome, Firefox or DuckDuckGo, open <strong>Share</strong> (the square with an up arrow). In Safari it may be inside the page menu beside the address bar.</li>
      <li>Choose <strong>Add to Home Screen</strong>. In Safari, look under <strong>Edit Actions</strong> if it’s missing. If your browser doesn’t offer it, open the {APP_DISPLAY_NAME} link in Safari.</li>
      <li>Turn on <strong>Open as Web App</strong> if shown, tap <strong>Add</strong>, then launch {APP_DISPLAY_NAME} from its new icon.</li>
    </ol>
  );
  if (platform === 'android') return (
    <ul className="list-disc space-y-3 pl-5">
      <li><strong>Chrome:</strong> Open the ⋮ menu. Look for <strong>Install and create shortcut</strong> or <strong>Add to Home screen</strong>, then choose Install if offered.</li>
      <li><strong>Firefox:</strong> Open the browser menu and choose Install or Add to Home Screen. Confirm the prompt.</li>
      <li><strong>DuckDuckGo or another browser:</strong> Look in the browser menu for Add to Home Screen. If it’s unavailable, bookmark {APP_DISPLAY_NAME} or open the link in Chrome for installation.</li>
    </ul>
  );
  return (
    <ul className="list-disc space-y-3 pl-5">
      {platform === 'windows' && <li><strong>Firefox:</strong> Look for the web app button in the address bar to add {APP_DISPLAY_NAME} to your taskbar. If your version doesn’t offer it, use the bookmark star.</li>}
      {platform === 'mac' && <li><strong>Safari:</strong> On macOS Sonoma or later, choose File → Add to Dock, then Add.</li>}
      <li><strong>Chrome:</strong> Choose the install icon in the address bar, or open the menu and choose Cast, save, and share → Install page as app.</li>
      <li><strong>Edge:</strong> Open the browser menu and look under Apps for the option to install this site.</li>
      <li><strong>Other browsers, including DuckDuckGo:</strong> Save {APP_DISPLAY_NAME} as a bookmark or favorite to reopen it from your browser.</li>
    </ul>
  );
}

export function HomeScreenGuide({ children }: { children?: ReactNode }) {
  const [platform, setPlatform] = useState(devicePlatform);
  const mobile = platform === 'ios' || platform === 'android';
  return (
    <details className="rounded-xl border border-emerald-200 bg-paper px-4 text-forest">
      <summary className="min-h-11 cursor-pointer py-3 font-bold focus-visible:outline">
        {mobile ? `How to add ${APP_DISPLAY_NAME} to your Home Screen` : `How to save ${APP_DISPLAY_NAME} on your computer`}
      </summary>
      <label className="mb-3 flex flex-wrap items-center gap-2 font-semibold">Instructions for
        <select className="min-h-11 max-w-full rounded-lg border border-slate-300 bg-white px-2" value={platform}
          onChange={event => setPlatform(event.target.value as Platform)}>
          {Object.entries(platforms).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select>
      </label>
      <SaveSteps platform={platform} />
      <p className="py-3 text-sm">You can always use {APP_DISPLAY_NAME} in your browser. For visit alerts, open the bell and check Notification settings on this device.</p>
      {children}
    </details>
  );
}
