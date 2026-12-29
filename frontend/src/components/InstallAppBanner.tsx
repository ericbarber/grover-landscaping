import { useEffect, useState } from 'react';
import { HomeScreenGuide, inHomeScreenApp } from './HomeScreenGuide';
import { APP_DISPLAY_NAME, FIELD_APP_DISPLAY_NAME } from '../appIdentity';

const LEGACY_DISMISSED_KEY = 'yardfolio-install-guidance-dismissed';
const REMIND_AFTER_KEY = 'yardfolio-install-guidance-remind-after';
const SAVED_KEY = 'yardfolio-install-guidance-saved';
export const INSTALL_REMINDER_DELAY_MS = 7 * 24 * 60 * 60 * 1000;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function storageValue(storageName: 'localStorage' | 'sessionStorage', key: string) {
  try {
    return window[storageName].getItem(key);
  } catch {
    return null;
  }
}

export function installReminderIsDue(remindAfter: string | null, now = Date.now()) {
  if (!remindAfter) return true;
  const reminderTime = Number(remindAfter);
  return !Number.isFinite(reminderTime) || reminderTime <= now;
}

function wasSaved() {
  return storageValue('localStorage', SAVED_KEY) === 'true';
}

function shouldOfferInstall() {
  const dismissedThisSession = storageValue('sessionStorage', LEGACY_DISMISSED_KEY)
    === 'true';
  return !dismissedThisSession
    && !wasSaved()
    && installReminderIsDue(storageValue('localStorage', REMIND_AFTER_KEY));
}

function rememberSaved() {
  try {
    window.localStorage.setItem(SAVED_KEY, 'true');
    window.localStorage.removeItem(REMIND_AFTER_KEY);
  } catch {
    // Installed display mode still prevents the guidance from returning when storage is unavailable.
  }
}

function scheduleReminder() {
  try {
    window.localStorage.setItem(
      REMIND_AFTER_KEY,
      String(Date.now() + INSTALL_REMINDER_DELAY_MS),
    );
  } catch {
    // The guidance may return during a later browsing session when storage is unavailable.
  }
}

export function InstallAppBanner({ compact = false }: { compact?: boolean } = {}) {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installError, setInstallError] = useState<string | null>(null);
  const [isInstalling, setIsInstalling] = useState(false);
  const [showGuide, setShowGuide] = useState(
    () => shouldOfferInstall() && !inHomeScreenApp(),
  );

  useEffect(() => {
    if (inHomeScreenApp() || wasSaved()) return;

    const offerInstall = (event: Event) => {
      event.preventDefault();
      if (shouldOfferInstall()) setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const markInstalled = () => {
      rememberSaved();
      setInstallPrompt(null);
      setShowGuide(false);
    };
    window.addEventListener('beforeinstallprompt', offerInstall);
    window.addEventListener('appinstalled', markInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', offerInstall);
      window.removeEventListener('appinstalled', markInstalled);
    };
  }, []);

  function remindLater() {
    scheduleReminder();
    setInstallPrompt(null);
    setShowGuide(false);
  }

  function confirmSaved() {
    rememberSaved();
    setShowGuide(false);
  }

  async function install() {
    if (!installPrompt || isInstalling) return;
    setIsInstalling(true);
    setInstallError(null);
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallPrompt(null);
      if (choice.outcome === 'accepted') {
        rememberSaved();
        setShowGuide(false);
      } else {
        remindLater();
      }
    } catch {
      setInstallError('The installer did not open. Try again or use your browser menu.');
    } finally {
      setIsInstalling(false);
    }
  }

  if (!installPrompt && !showGuide) return null;

  const content = (
      <div className="mx-auto grid max-w-3xl gap-2">
        {!compact && <p className="font-bold" id="install-app-title">Save {FIELD_APP_DISPLAY_NAME} on this device</p>}
        <p className="text-sm">Keep your workspace easy to find the next time you need it.</p>
        {showGuide && <HomeScreenGuide>
          <button className="yardfolio-button-secondary mb-3" onClick={confirmSaved} type="button">I’ve saved it</button>
        </HomeScreenGuide>}
        <div className="flex flex-wrap items-center gap-3">
          {installPrompt && (
            <button className="yardfolio-button-primary" disabled={isInstalling} onClick={() => void install()} type="button">
              {isInstalling ? 'Opening installer…' : 'Install app'}
            </button>
          )}
          <button className="min-h-11 rounded-lg px-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 focus-visible:outline" onClick={remindLater} type="button">
            Remind me in a week
          </button>
        </div>
        {installError && <p className="text-sm" role="status">{installError}</p>}
      </div>
  );
  return compact ? (
    <details className="border-t border-slate-200 text-forest">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">Save {APP_DISPLAY_NAME} on this device</summary>
      {content}
    </details>
  ) : <aside aria-labelledby="install-app-title" className="border-b border-emerald-200 bg-emerald-50 px-4 py-3 text-forest">{content}</aside>;
}
