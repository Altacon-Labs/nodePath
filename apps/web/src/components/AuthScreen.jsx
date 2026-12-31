'use client';

import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useRef, useState} from 'react';
import {ThemeToggle} from './ThemeToggle';
import {useToast} from './Toasts';

export function AuthScreen({mode = 'login'}) {
  const signUp = mode === 'sign-up';
  const router = useRouter();
  const toast = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [promo, setPromo] = useState('');
  const [terms, setTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({email: '', password: ''});

  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const termsRef = useRef(null);

  const handleSubmit = async event => {
    event.preventDefault();
    const nextErrors = {email: '', password: ''};
    let firstInvalid = null;

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = 'Enter a valid email address.';
      firstInvalid = firstInvalid || emailRef.current;
    }
    if (!password) {
      nextErrors.password = 'Enter a password.';
      firstInvalid = firstInvalid || passwordRef.current;
    } else if (signUp && password.length < 8) {
      nextErrors.password = 'Minimum 8 characters required.';
      firstInvalid = firstInvalid || passwordRef.current;
    }

    setErrors(nextErrors);

    if (signUp && !terms) {
      toast('Please accept the Terms of Service to continue.', {error: true});
      firstInvalid = firstInvalid || termsRef.current;
    }

    if (firstInvalid) {
      firstInvalid.focus();
      toast('Check the highlighted fields.', {error: true});
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = signUp ? '/api/v1/auth/register' : '/api/v1/auth/login';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({email: email.trim(), password})
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const message = payload?.error?.message || `Authentication failed (${response.status})`;
        toast(message, {error: true});
        setSubmitting(false);
        return;
      }
      setPassword('');
      setSubmitting(false);
      toast(signUp ? 'Account created. Session active.' : 'Signed in. Session active.');
      router.push('/#overview');
    } catch {
      setSubmitting(false);
      toast('Unable to reach authentication service.', {error: true});
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-wrapper">
        <header className="auth-top-nav">
          <Link className="home-back-btn" href="/">
            <img src="/assets/icons/arrow-left.svg" alt="" aria-hidden="true" width={16} height={16} />
            <span>Home</span>
          </Link>
          <Link className="auth-brand" href="/">
            <span className="auth-brand-badge">
              <img src="/assets/icons/cube.svg" alt="" aria-hidden="true" width={18} height={18} />
            </span>
            <span>NodePath</span>
          </Link>
          <ThemeToggle />
        </header>

        <main className="auth-card-container">
          <div className="auth-card">
            <div className="auth-form-column">
              <div id="account-form">
                <h1>{signUp ? 'Create your account' : 'Welcome back'}</h1>
                <p className="auth-form-subtitle">
                  {signUp
                    ? 'Open access to Web3 growth intelligence in 30 seconds'
                    : 'Pick up where your growth journey left off'}
                </p>

                <form
                  className="account-form"
                  noValidate
                  aria-label={signUp ? 'Demo sign-up' : 'Demo sign-in'}
                  onSubmit={handleSubmit}
                >
                  <div className="form-field">
                    <div className="promo-header">
                      <label htmlFor="email">Email</label>
                    </div>
                    <div className="input-shell">
                      <input
                        ref={emailRef}
                        id="email"
                        name="email"
                        type="email"
                        placeholder="trader@example.com"
                        autoComplete="email"
                        required
                        value={email}
                        aria-invalid={errors.email ? 'true' : undefined}
                        aria-describedby="email-error"
                        onChange={e => {
                          setEmail(e.target.value);
                          if (errors.email) setErrors(prev => ({...prev, email: ''}));
                        }}
                      />
                    </div>
                    <p className="field-error" id="email-error">
                      {errors.email}
                    </p>
                  </div>

                  <div className="form-field">
                    <div className="promo-header">
                      <label htmlFor="password">Password</label>
                    </div>
                    <div className="input-shell">
                      <input
                        ref={passwordRef}
                        id="password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder={signUp ? 'Minimum 8 characters' : 'Enter your password'}
                        autoComplete={signUp ? 'new-password' : 'current-password'}
                        required
                        value={password}
                        aria-invalid={errors.password ? 'true' : undefined}
                        aria-describedby="password-error"
                        onChange={e => {
                          setPassword(e.target.value);
                          if (errors.password) setErrors(prev => ({...prev, password: ''}));
                        }}
                      />
                      <button
                        type="button"
                        className="password-toggle"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        onClick={() => setShowPassword(prev => !prev)}
                      >
                        <img
                          className="icon"
                          src={`/assets/icons/${showPassword ? 'eye-slash' : 'eye'}.svg`}
                          alt=""
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                    <p className="field-error" id="password-error">
                      {errors.password}
                    </p>
                  </div>

                  {signUp ? (
                    <>
                      <div className="form-field">
                        <div className="promo-header">
                          <label htmlFor="promo">Promo code</label>
                          <span className="promo-optional">Optional</span>
                        </div>
                        <div className="input-shell">
                          <input
                            id="promo"
                            name="promo"
                            type="text"
                            placeholder="Enter promo code"
                            value={promo}
                            onChange={e => setPromo(e.target.value)}
                          />
                        </div>
                      </div>

                      <label className="terms-row" htmlFor="terms-check">
                        <input
                          ref={termsRef}
                          id="terms-check"
                          type="checkbox"
                          required
                          checked={terms}
                          onChange={e => setTerms(e.target.checked)}
                        />
                        <span>
                          I accept the{' '}
                          <a href="#" className="terms-link" onClick={e => e.preventDefault()}>
                            Terms of Service
                          </a>{' '}
                          and{' '}
                          <a href="#" className="terms-link" onClick={e => e.preventDefault()}>
                            Privacy Policy
                          </a>
                        </span>
                      </label>
                    </>
                  ) : null}

                  <button className="submit-btn" type="submit" disabled={submitting}>
                    {submitting ? 'Authenticating…' : signUp ? 'Create account' : 'Sign in'}
                  </button>
                </form>

                <p className="auth-switch">
                  {signUp ? 'Already have an account? ' : 'New to NodePath? '}
                  <Link href={signUp ? '/login' : '/sign-up'}>{signUp ? 'Sign in' : 'Create account'}</Link>
                </p>
              </div>
            </div>

            <div className="auth-hero-column">
              <div className="hero-brand-tag">
                <span className="hero-cube-badge">
                  <img src="/assets/icons/cube.svg" alt="" aria-hidden="true" width={18} height={18} />
                </span>
                <span>NodePath</span>
              </div>
              <div className="hero-illustration">
                <div className="hero-space-bg">
                  <div className="hero-stars" />
                  <div className="hero-globe">
                    <div className="globe-atmosphere" />
                    <div className="globe-grid" />
                    <div className="globe-lights" />
                    <div className="globe-ring" />
                  </div>
                  <div className="hero-gateway">
                    <div className="gateway-door" />
                    <div className="gateway-traveler" />
                    <div className="gateway-horizon" />
                  </div>
                </div>
              </div>
              <div className="hero-copy-block">
                <h3>Predict. Track. Grow.</h3>
                <p>Create an account and access Web3 growth analytics in 30 seconds.</p>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
