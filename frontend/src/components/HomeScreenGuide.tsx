import type { ReactNode } from 'react';

export function inHomeScreenApp() {
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function isAppleMobile() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

export function HomeScreenGuide({ children }: { children?: ReactNode }) {
  return (
    <details className="rounded-xl border border-emerald-200 bg-paper px-4 text-forest">
      <summary className="min-h-11 cursor-pointer py-3 font-bold focus-visible:outline">
        How to add Grover to your Home Screen
      </summary>
      <ol className="list-decimal space-y-3 pb-3 pl-5 leading-relaxed">
        <li>In Safari, tap <strong>Share</strong> (the square with an up arrow). If it’s hidden, open the page menu beside the address bar and choose <strong>Share</strong>.</li>
        <li>Scroll down the share sheet and choose <strong>Add to Home Screen</strong>. If it’s missing, use <strong>Edit Actions</strong> at the bottom to add it.</li>
        <li>If you see <strong>Open as Web App</strong>, turn it on. Tap <strong>Add</strong>.</li>
        <li>Go to your Home Screen and tap the new <strong>Grover Field</strong> icon. To receive visit alerts, sign in and open the bell, then <strong>Notification settings → Phone notifications</strong>.</li>
      </ol>
      {children}
    </details>
  );
}
