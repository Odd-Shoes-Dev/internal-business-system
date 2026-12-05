'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { ExclamationTriangleIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { SUBSCRIPTION_EXPIRED_MESSAGE, TRIAL_EXPIRED_MESSAGE } from '@/lib/subscription-access';

const TOAST_ID = 'trial-expired';

// When the server blocks a change because the trial or paid period has ended (402 TRIAL_EXPIRED / SUBSCRIPTION_EXPIRED), show one
// clear message with an Upgrade button, whichever screen made the request. The screen's own
// "failed" toast for the same message is skipped so the user does not see two.
export function TrialExpiredHandler() {
  const router = useRouter();

  useEffect(() => {
    const originalFetch = window.fetch;
    const originalError = toast.error;

    window.fetch = async (...args) => {
      const res = await originalFetch(...args);
      if (res.status === 402) {
        try {
          const data = await res.clone().json();
          if (data?.code === 'TRIAL_EXPIRED' || data?.code === 'SUBSCRIPTION_EXPIRED') {
            toast.custom(
              (t) => (
                <div
                  className={`${t.visible ? 'animate-enter' : 'animate-leave'} flex max-w-sm items-start gap-3 rounded-2xl bg-gradient-to-br from-white via-slate-50 to-red-50 border border-red-100 px-4 py-3.5 shadow-xl`}
                >
                  <ExclamationTriangleIcon className="h-5 w-5 text-red-500 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm text-red-800">
                      {data.error || (data.code === 'SUBSCRIPTION_EXPIRED' ? SUBSCRIPTION_EXPIRED_MESSAGE : TRIAL_EXPIRED_MESSAGE)}
                    </p>
                    <div className="mt-2.5 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          toast.dismiss(TOAST_ID);
                          router.push('/dashboard/billing/upgrade');
                        }}
                        className="inline-flex items-center gap-1 bg-gradient-to-r from-blueox-primary to-blueox-primary-dark hover:from-blueox-primary-hover hover:to-blueox-primary text-black px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-300 shadow"
                      >
                        Upgrade now
                        <span>→</span>
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toast.dismiss(TOAST_ID)}
                    className="flex-shrink-0 text-red-800 hover:opacity-70 transition-opacity"
                    aria-label="Dismiss"
                  >
                    <XMarkIcon className="h-4 w-4" />
                  </button>
                </div>
              ),
              { id: TOAST_ID, duration: 8000 }
            );
          }
        } catch {
          // not JSON; nothing to show here
        }
      }
      return res;
    };

    toast.error = ((message: any, opts?: any) => {
      if (message === TRIAL_EXPIRED_MESSAGE || message === SUBSCRIPTION_EXPIRED_MESSAGE) return TOAST_ID;
      return originalError(message, opts);
    }) as typeof toast.error;

    return () => {
      window.fetch = originalFetch;
      toast.error = originalError;
    };
  }, [router]);

  return null;
}
