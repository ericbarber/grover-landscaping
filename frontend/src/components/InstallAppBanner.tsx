import { useEffect, useState } from 'react';
import { HomeScreenGuide, inHomeScreenApp, isAppleMobile } from './HomeScreenGuide';
import { FIELD_APP_DISPLAY_NAME } from '../appIdentity';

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

export function InstallAppBanner() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installError, setInstallError] = useState<string | null>(null);
  const [isInstalling, setIsInstalling] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(
    () => shouldOfferInstall() && !inHomeScreenApp() && isAppleMobile(),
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
      setShowIosGuide(false);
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
    setShowIosGuide(false);
  }

  function confirmSaved() {
    rememberSaved();
    setShowIosGuide(false);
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
        setShowIosGuide(false);
      } else {
        remindLater();
      }
    } catch {
      setInstallError('The installer did not open. Try again or use your browser menu.');
    } finally {
      setIsInstalling(false);
    }
  }

  if (!installPrompt && !showIosGuide) return null;

  return (
    <aside aria-labelledby="install-app-title" className="border-b border-emerald-200 bg-emerald-50 px-4 py-3 text-forest">
      <div className="mx-auto grid max-w-3xl gap-2">
        <p className="font-bold" id="install-app-title">Install {FIELD_APP_DISPLAY_NAME}</p>
        <p className="text-sm">Open your workspace from your Home Screen and enable visit alerts.</p>
        {showIosGuide && <HomeScreenGuide>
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
    </aside>
  );
}
