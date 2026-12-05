import { useEffect, useState } from 'react';

// The installable dashboard with notifications (#193). Service workers
// only run on https or localhost; elsewhere none of this does anything.

/** Registers public/sw.js (it shows push notices; it caches nothing). */
export function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

// The browser offers installing once per page load, often before React
// mounts: keep the offer until a component asks for it.
let installOffer: BeforeInstallPromptEvent | null = null;
const offerListeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installOffer = e as BeforeInstallPromptEvent;
    offerListeners.forEach((l) => l());
  });
  window.addEventListener('appinstalled', () => {
    installOffer = null;
    offerListeners.forEach((l) => l());
  });
}

/** The browser's install offer, when it makes one; null otherwise. */
export function useInstallPrompt(): (() => void) | null {
  const [offer, setOffer] = useState(installOffer);
  useEffect(() => {
    const l = () => setOffer(installOffer);
    offerListeners.add(l);
    l();
    return () => {
      offerListeners.delete(l);
    };
  }, []);
  if (!offer) return null;
  return () => {
    void offer.prompt();
    void offer.userChoice.finally(() => {
      installOffer = null;
      offerListeners.forEach((l) => l());
    });
  };
}

/** Whether Wera is running as an installed app. */
export function isInstalled(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** iPhones and iPads: notifications need the app on the Home Screen first. */
export function isIOS(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent);
}

/** Whether this browser can take Web Push here (needs https and a service worker). */
export function pushSupported(): boolean {
  return window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** This device's current push subscription, if any. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Asks for permission and subscribes this device with the server's key. */
export async function subscribeDevice(vapidKey: string): Promise<PushSubscriptionJSON> {
  if (!pushSupported()) {
    throw new Error(isIOS() ? 'On iPhone, add Wera to your Home Screen (Share, Add to Home Screen), open it from there, then turn this on.' : 'This browser cannot show notifications from Wera.');
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notifications are blocked for Wera. Allow them in your browser settings, then try again.');
  const reg = await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  const sub = existing ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey) }));
  return sub.toJSON();
}

/** A short name for this device, for the list of devices. */
export function deviceName(): string {
  const ua = navigator.userAgent;
  const android = /Android [\d.]+; ([^;)]+)/.exec(ua);
  if (android) return android[1].trim().slice(0, 60);
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Mac OS X/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows PC';
  if (/Linux/.test(ua)) return 'Linux PC';
  return 'This device';
}
