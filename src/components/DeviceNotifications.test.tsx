import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { jsonBody, mockApi, renderApp } from '../test/render';
import { DeviceNotifications } from './DeviceNotifications';

const ENDPOINT = 'https://push.example/device-1';

/** A browser with push: a service worker registration whose subscription starts as `sub`. */
function fakePush(sub: { endpoint: string } | null) {
  let current = sub ? { ...sub, unsubscribe: vi.fn(() => Promise.resolve(true)), toJSON: () => ({ endpoint: sub.endpoint, keys: { p256dh: 'pk', auth: 'ak' } }) } : null;
  const pushManager = {
    getSubscription: vi.fn(() => Promise.resolve(current)),
    subscribe: vi.fn(() => {
      current = { endpoint: ENDPOINT, unsubscribe: vi.fn(() => Promise.resolve(true)), toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: 'pk', auth: 'ak' } }) };
      return Promise.resolve(current);
    }),
  };
  const reg = { pushManager };
  vi.stubGlobal('isSecureContext', true);
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistration: () => Promise.resolve(reg), ready: Promise.resolve(reg) } });
  vi.stubGlobal('PushManager', function PushManager() {});
  vi.stubGlobal('Notification', { requestPermission: vi.fn(() => Promise.resolve('granted')) });
  return pushManager;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('DeviceNotifications', () => {
  it('turns notifications on for this device and saves the subscription', async () => {
    const pm = fakePush(null);
    const saved: unknown[] = [];
    let subs: { id: number; endpoint: string; device: string }[] = [];
    mockApi({
      'GET /api/push': () => ({ vapid_public_key: 'BAAA', subscriptions: subs }),
      'POST /api/push/subscribe': (init) => {
        saved.push(jsonBody(init));
        subs = [{ id: 1, endpoint: ENDPOINT, device: 'Linux PC' }];
        return undefined;
      },
    });
    renderApp(<DeviceNotifications />);
    const sw = await screen.findByRole('switch', { name: 'Notifications on this device' });
    await waitFor(() => expect(sw).toBeEnabled());
    expect(sw).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(sw);
    await waitFor(() => expect(sw).toHaveAttribute('aria-checked', 'true'));
    expect(pm.subscribe).toHaveBeenCalledOnce();
    expect(saved[0]).toMatchObject({ endpoint: ENDPOINT, keys: { p256dh: 'pk', auth: 'ak' } });
  });

  it('turns them off and lists the other devices', async () => {
    fakePush({ endpoint: ENDPOINT });
    const removed: unknown[] = [];
    let subs = [
      { id: 1, endpoint: ENDPOINT, device: 'Linux PC' },
      { id: 2, endpoint: 'https://push.example/phone', device: 'Pixel 9' },
    ];
    mockApi({
      'GET /api/push': () => ({ vapid_public_key: 'BAAA', subscriptions: subs }),
      'DELETE /api/push/subscribe': (init) => {
        removed.push(jsonBody(init));
        subs = subs.filter((s) => s.endpoint !== jsonBody<{ endpoint: string }>(init).endpoint);
        return undefined;
      },
    });
    renderApp(<DeviceNotifications />);
    expect(await screen.findByText(/Also on: Pixel 9/)).toBeInTheDocument();
    const sw = screen.getByRole('switch', { name: 'Notifications on this device' });
    await waitFor(() => expect(sw).toHaveAttribute('aria-checked', 'true'));
    await userEvent.click(sw);
    await waitFor(() => expect(sw).toHaveAttribute('aria-checked', 'false'));
    expect(removed[0]).toEqual({ endpoint: ENDPOINT });
  });

  it('says so when the server has no push keys', async () => {
    fakePush(null);
    mockApi({ 'GET /api/push': () => ({ vapid_public_key: '', subscriptions: [] }) });
    renderApp(<DeviceNotifications />);
    expect(await screen.findByText(/not set up on this server/)).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Notifications on this device' })).toBeDisabled();
  });
});
