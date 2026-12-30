import { useEffect, useRef, useState, type FormEvent } from 'react';
import { KeyRound } from 'lucide-react';
import { ASSET_PATHS } from '../game/assets';
import { soundEngine } from '../game/audio';
import { getEmailTypoSuggestion, isValidEmail, saveLead } from '../lib/leads';

interface EmailGateModalProps {
  onContinue: () => void;
}

export function EmailGateModal({ onContinue }: EmailGateModalProps) {
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<'email' | 'consent' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [unlocked, setUnlocked] = useState(false);

  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const checkboxRef = useRef<HTMLInputElement | null>(null);

  // Brief focus delay prevents leftover movement/interact keystrokes from typing into the input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      emailInputRef.current?.focus({ preventScroll: true });
    }, 140);
    return () => window.clearTimeout(timer);
  }, []);

  const suggestion = getEmailTypoSuggestion(email);
  const formReady = isValidEmail(email) && consent && !submitting && !unlocked;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting || unlocked) return;
    setError(null);
    setErrorField(null);

    if (!isValidEmail(email)) {
      setError('Enter a valid email address so we can send your key.');
      setErrorField('email');
      emailInputRef.current?.focus();
      return;
    }

    if (!consent) {
      setError('Tick the box above to unlock the engine car key and continue.');
      setErrorField('consent');
      checkboxRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await saveLead(email, consent);
      soundEngine.playInteract();
      setUnlocked(true);
      window.setTimeout(() => {
        onContinue();
      }, 420);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Quota exceeded')) {
        setError('Daily signup quota reached. Please try again tomorrow.');
      } else if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
        setError('Unable to save right now. Check your email format and try again.');
      } else {
        setError('Could not connect to save your email. Check your connection and try again.');
      }
      setSubmitting(false);
    }
  }

  return (
    <main className="relative flex h-[100dvh] w-full items-center justify-center overflow-y-auto bg-[#090B0E] px-4 py-6 text-[#EAE4D9]">
      <img
        src={ASSET_PATHS.engine}
        alt="Locked iron bulkhead leading toward the Nightline 05 engine car"
        referrerPolicy="no-referrer"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-40 blur-[2px] brightness-75"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-b from-[#090B0E]/82 via-[#090B0E]/74 to-[#090B0E]/94"
      />

      <div className="relative z-10 my-auto w-full max-w-md border border-[#D4A359]/35 bg-[#12100F]/95 p-7 shadow-2xl sm:p-9">
        <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-[#D4A359]">
          <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Engine Car Door · Locked</span>
        </div>

        <h1 className="font-display mt-3 text-xl font-bold leading-snug text-[#F5EFE4] sm:text-2xl [text-wrap:balance]">
          Engine Car Door Locked
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-[#D2C9BA]">
          The engine car is locked. Enter your email to get the key, and I&apos;ll let you know when
          the full games drop on GameJolt, itch.io, and my LinkedIn.
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
          <div>
            <label htmlFor="rider-email" className="block text-sm font-medium text-[#E5DDD0]">
              Email address
            </label>
            <input
              ref={emailInputRef}
              id="rider-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              aria-invalid={errorField === 'email'}
              aria-describedby={error ? 'email-gate-error' : undefined}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) {
                  setError(null);
                  setErrorField(null);
                }
              }}
              placeholder="you@example.com"
              className={`mt-2 block w-full min-h-[46px] border bg-[#090B0E] px-4 py-2.5 text-sm text-[#F5EFE4] placeholder:text-[#6E675C] focus:outline-none ${
                errorField === 'email'
                  ? 'border-[#EF4444] focus:border-[#EF4444]'
                  : 'border-[#D4A359]/30 focus:border-[#D4A359]'
              }`}
            />

            {suggestion && (
              <button
                type="button"
                onClick={() => {
                  setEmail(suggestion);
                  setError(null);
                  setErrorField(null);
                }}
                className="mt-2 text-left text-xs font-medium text-[#D4A359] underline underline-offset-2 hover:text-[#F5E7CE] cursor-pointer"
              >
                Did you mean {suggestion}?
              </button>
            )}
          </div>

          <label
            className={`flex cursor-pointer items-start gap-3 border p-3 text-sm transition-colors ${
              errorField === 'consent'
                ? 'border-[#EF4444]/75 bg-[#2A1212]/45 text-[#F8E7E7]'
                : 'border-[#D4A359]/20 bg-[#0C0B0A]/70 text-[#D6CEC0] hover:border-[#D4A359]/45'
            }`}
          >
            <input
              ref={checkboxRef}
              type="checkbox"
              checked={consent}
              aria-invalid={errorField === 'consent'}
              onChange={(e) => {
                setConsent(e.target.checked);
                if (error) {
                  setError(null);
                  setErrorField(null);
                }
              }}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[#B91C1C] cursor-pointer"
            />
            <span className="leading-snug">
              Notify me when Ima Martin&apos;s full games come out
            </span>
          </label>

          {error && (
            <p id="email-gate-error" role="alert" className="text-sm font-medium text-[#F87171]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || unlocked}
            className={`w-full min-h-[48px] px-6 py-3 text-sm font-semibold tracking-wide transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4A359] whitespace-nowrap cursor-pointer ${
              unlocked
                ? 'bg-[#166534] text-[#F0FDF4]'
                : formReady
                ? 'bg-[#B91C1C] text-[#F8F4EC] hover:bg-[#DC2626]'
                : 'border border-[#D4A359]/30 bg-[#231B19] text-[#B5AAA0] hover:bg-[#2E2220]'
            }`}
          >
            {unlocked
              ? 'Key Unlocked — Opening Door…'
              : submitting
              ? 'Unlocking Key…'
              : 'Get Key & Continue'}
          </button>

          <p className="text-center text-xs text-[#918778]">
            No spam. Only new game releases.
          </p>
        </form>
      </div>
    </main>
  );
}
