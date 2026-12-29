import React, { useState } from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { auth } from './firebase';

// Must match Firebase → Authentication → Settings → Password policy.
const MIN_PASSWORD = 8;

const FRIENDLY: Record<string, string> = {
  'auth/invalid-credential': 'That email and password don’t match. Check both and try again.',
  'auth/wrong-password': 'That email and password don’t match. Check both and try again.',
  'auth/user-not-found': 'That email and password don’t match. Check both and try again.',
  'auth/invalid-email': 'That email address doesn’t look right.',
  'auth/email-already-in-use': 'An account already exists for this email. Try signing in instead.',
  'auth/weak-password': `Your password needs at least ${MIN_PASSWORD} characters.`,
  'auth/password-does-not-meet-requirements': `Your password needs at least ${MIN_PASSWORD} characters.`,
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
  'auth/network-request-failed': 'Piper couldn’t connect. Check your internet and try again.',
  'auth/user-disabled': 'This account has been turned off. Contact support@mypiperapp.com for help.',
  'auth/missing-password': 'Enter your password.',
  'auth/missing-email': 'Enter your email address.',
};

const friendly = (e: any) =>
  e?.message === 'AUTH_TIMEOUT'
    ? 'This is taking too long. Check your internet and try again.'
    : FRIENDLY[e?.code] || 'Something went wrong. Please try again.';

const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());

function PasswordField({ value, onChange, show, toggle, autoComplete, id }: {
  value: string; onChange: (v: string) => void; show: boolean; toggle: () => void; autoComplete: string; id: string;
}) {
  return (
    <div className="pw-field">
      <input id={id} type={show ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)}
        autoComplete={autoComplete} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button type="button" className="pw-eye" onClick={toggle} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
        {show ? <EyeOff /> : <Eye />}
      </button>
    </div>
  );
}

export default function AuthModal({
  close,
  success,
  initialMode = 'signin',
  skip,
}: {
  close: () => void;
  success: () => void;
  initialMode?: 'signin' | 'signup';
  /** Pass 33: when provided, shows "Continue without an account" (website first visit). */
  skip?: () => void;
}) {
  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(true);
  const [busy, setBusy] = useState(false);

  const signup = mode === 'signup';
  const tooShort = signup && password.length > 0 && password.length < MIN_PASSWORD;
  const mismatch = signup && confirm.length > 0 && password !== confirm;

  // Pass 33: the website first visit isn't "setup", so it gets friendlier wording.
  const subtitle = skip
    ? signup
      ? 'Save your recipes and use them on any device.'
      : 'Welcome back. Your recipes are waiting.'
    : signup
      ? 'Create your account before continuing setup.'
      : 'Sign in before continuing setup.';

  function say(text: string, error = true) { setMessage(text); setIsError(error); }

  async function submit() {
    // Check everything here so the person always gets a message, never a silent button.
    if (!email.trim()) return say('Enter your email address.');
    if (!looksLikeEmail(email)) return say('That email address doesn’t look right.');
    if (!password) return say('Enter your password.');
    if (signup && password.length < MIN_PASSWORD) return say(`Your password needs at least ${MIN_PASSWORD} characters.`);
    if (signup && password !== confirm) return say('The two passwords don’t match.');

    setBusy(true);
    say('', false);
    let timer = 0;
    try {
      const work = signup
        ? createUserWithEmailAndPassword(auth, email.trim(), password)
        : signInWithEmailAndPassword(auth, email.trim(), password);
      const timeout = new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error('AUTH_TIMEOUT')), 20000);
      });
      const cred: any = await Promise.race([work, timeout]);
      if (signup && cred?.user) {
        try { await sendEmailVerification(cred.user); } catch { /* sign-up still succeeds */ }
      }
      success();
    } catch (e: any) {
      console.warn('Piper sign-in:', e?.code || e);
      say(friendly(e));
    } finally {
      window.clearTimeout(timer);
      setBusy(false);
    }
  }

  async function reset() {
    if (!email.trim()) return say('Enter your email first, then tap Forgot password.');
    if (!looksLikeEmail(email)) return say('That email address doesn’t look right.');
    try {
      await sendPasswordResetEmail(auth, email.trim());
      say('If there’s a Piper account for that email, a reset link is on its way. Check your inbox.', false);
    } catch (e: any) {
      say(friendly(e));
    }
  }

  function switchMode() {
    setMode(signup ? 'signin' : 'signup');
    setConfirm('');
    setShow(false);
    say('', false);
  }

  return (
    <div className="modal">
      <div className="modal-card piper-auth">
        <div className="modal-head">
          <div>
            <h2>{signup ? 'Create your Piper account' : 'Sign in to Piper'}</h2>
            <p>{subtitle}</p>
          </div>
          <button onClick={close} aria-label="Close"><X /></button>
        </div>
        <form onSubmit={e => { e.preventDefault(); if (!busy) void submit(); }} noValidate>
          <label htmlFor="auth-email">Email</label>
          <input id="auth-email" type="email" value={email} onChange={e => setEmail(e.target.value)}
            autoComplete="email" autoCapitalize="none" autoCorrect="off" inputMode="email" />
          <label htmlFor="auth-password">Password</label>
          <PasswordField id="auth-password" value={password} onChange={setPassword} show={show} toggle={() => setShow(s => !s)}
            autoComplete={signup ? 'new-password' : 'current-password'} />
          {signup && (
            <p className={'pw-rule' + (tooShort ? ' bad' : password.length >= MIN_PASSWORD ? ' good' : '')}>
              {password.length >= MIN_PASSWORD ? '✓ ' : ''}At least {MIN_PASSWORD} characters
            </p>
          )}
          {signup && (
            <>
              <label htmlFor="auth-confirm">Confirm password</label>
              <PasswordField id="auth-confirm" value={confirm} onChange={setConfirm} show={show} toggle={() => setShow(s => !s)}
                autoComplete="new-password" />
              {mismatch && <p className="pw-rule bad">Passwords don’t match yet</p>}
            </>
          )}
          <button type="submit" className="primary wide" disabled={busy}>
            {busy ? (signup ? 'Creating account…' : 'Signing in…') : signup ? 'Create account' : 'Sign in'}
          </button>
        </form>
        {message && <p className={'auth-message' + (isError ? ' error' : '')} role={isError ? 'alert' : 'status'}>{message}</p>}
        <button className="auth-link" onClick={switchMode}>
          {signup ? 'Already have an account? Sign in' : 'New to Piper? Create account'}
        </button>
        {!signup && <button className="auth-link" onClick={reset}>Forgot password</button>}
        {skip && (
          <button type="button" className="auth-link" onClick={skip} disabled={busy}>
            Continue without an account
          </button>
        )}
      </div>
    </div>
  );
}
