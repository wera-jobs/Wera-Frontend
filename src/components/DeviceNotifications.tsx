import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { usePushDevice, usePushInfo } from '../api/hooks';
import { errorMessage } from '../api/client';
import { currentSubscription, deviceName, isInstalled, isIOS, pushSupported, subscribeDevice, useInstallPrompt } from '../lib/pwa';
import { Switch } from './Switch';
import { toast } from '../lib/toast';

/**
 * Notifications on this phone or computer, and installing Wera as an app
 * (#193). The notices are the bell's: strong matches, reminders, closed
 * postings and followed companies.
 */
export function DeviceNotifications() {
  const info = usePushInfo();
  const device = usePushDevice();
  const install = useInstallPrompt();
  const [endpoint, setEndpoint] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void currentSubscription().then((s) => setEndpoint(s?.endpoint ?? null), () => setEndpoint(null));
  }, []);

  const key = info.data?.vapid_public_key ?? '';
  // On only when this browser holds a subscription the server also has.
  const on = !!endpoint && !!info.data?.subscriptions.some((s) => s.endpoint === endpoint);
  const others = (info.data?.subscriptions ?? []).filter((s) => s.endpoint !== endpoint);
  const iosNeedsInstall = isIOS() && !isInstalled();

  const toggle = async (want: boolean) => {
    setBusy(true);
    try {
      if (want) {
        const sub = await subscribeDevice(key);
        await device.mutateAsync({ subscribe: sub, device: deviceName() });
        setEndpoint(sub.endpoint ?? null);
        toast.success('Notifications are on for this device.');
      } else if (endpoint) {
        const sub = await currentSubscription();
        await device.mutateAsync({ unsubscribe: endpoint });
        await sub?.unsubscribe().catch(() => undefined);
        setEndpoint(null);
      }
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  let hint = 'Strong matches, interview reminders and closed postings, as they happen.';
  if (info.isSuccess && !key) hint = 'Notifications on devices are not set up on this server yet.';
  else if (iosNeedsInstall) hint = 'On iPhone and iPad: add Wera to your Home Screen (Share, Add to Home Screen), open it from there, then turn this on.';
  else if (!pushSupported()) hint = 'This browser cannot show notifications from Wera.';

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm text-text">Notifications on this device</div>
          <div className="text-xs text-faint">{hint}</div>
          {others.length > 0 && (
            <div className="mt-1 text-xs text-faint">
              Also on: {others.map((s) => s.device || 'another device').join(', ')}.{' '}
              <button type="button" className="underline hover:text-text" onClick={() => others.forEach((s) => device.mutate({ unsubscribe: s.endpoint }))}>
                Turn off there
              </button>
            </div>
          )}
        </div>
        <Switch
          label="Notifications on this device"
          checked={on}
          disabled={busy || endpoint === undefined || !key || iosNeedsInstall || !pushSupported()}
          onChange={(v) => void toggle(v)}
        />
      </div>
      {install && !isInstalled() && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm text-text">Wera as an app</div>
            <div className="text-xs text-faint">Open Wera from your home screen or dock, in its own window.</div>
          </div>
          <button type="button" onClick={install} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-text hover:border-accent/40">
            <Download className="size-3.5" /> Install
          </button>
        </div>
      )}
    </>
  );
}
