import { useState } from 'react';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { Btn } from './ui';

function Shell({ children, title, sub }) {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center p-5 bg-bg">
      <div className="w-full max-w-sm anim-rise">
        <div className="flex flex-col items-center text-center mb-8">
          <img src="/logo.png" alt="" className="w-16 h-16 rounded-2xl mb-4 object-cover shadow-lg" />
          <h1 className="text-3xl font-black tracking-tight">{title}</h1>
          <p className="text-sm text-muted mt-1.5">{sub}</p>
        </div>
        {children}
      </div>
    </div>
  );
}

const inputCls = 'w-full px-4 py-3.5 rounded-2xl bg-card border-2 border-line text-base outline-none focus:border-brand transition';

function PasswordInput({ value, onChange, placeholder, minLength }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input type={show ? 'text' : 'password'} placeholder={placeholder} value={value} onChange={onChange} required minLength={minLength} className={inputCls + ' pr-12'} />
      <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-muted hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
      </button>
    </div>
  );
}

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [forgot, setForgot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    if (forgot) {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      setMsg(error ? { bad: true, text: error.message } : { text: 'Reset link sent — check your email.' });
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMsg({ bad: true, text: error.message });
    }
    setBusy(false);
  };

  return (
    <Shell title="MELE Reviewer" sub={forgot ? 'Enter your email and we will send a reset link.' : 'Study smart. Pass the board.'}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <input type="email" placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required className={inputCls} />
        {!forgot && <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" />}
        {msg && <div className={`text-sm font-semibold px-1 ${msg.bad ? 'text-bad' : 'text-good'}`}>{msg.text}</div>}
        <Btn type="submit" size="lg" disabled={busy} className="mt-1">
          {busy && <LoaderCircle className="w-5 h-5 animate-spin" />}
          {forgot ? 'Send reset link' : 'Log in'}
        </Btn>
        <button type="button" onClick={() => { setForgot(!forgot); setMsg(null); }} className="text-sm font-bold text-muted hover:text-ink py-2">
          {forgot ? 'Back to log in' : 'Forgot password?'}
        </button>
      </form>
      <p className="text-center text-xs text-muted mt-6">Authorized access only</p>
    </Shell>
  );
}

export function CompleteProfile({ onDone }) {
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw, data: { first_name: first, last_name: last } });
    setBusy(false);
    if (error) setErr(error.message);
    else onDone();
  };

  return (
    <Shell title="Welcome, future Engineer!" sub="Set up your profile and a personal password to begin.">
      <form onSubmit={submit} className="flex flex-col gap-3">
        <input placeholder="First name" value={first} onChange={(e) => setFirst(e.target.value)} required className={inputCls} />
        <input placeholder="Last name (e.g. Dela Cruz)" value={last} onChange={(e) => setLast(e.target.value)} required className={inputCls} />
        <PasswordInput value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password (min. 6 characters)" minLength={6} />
        {err && <div className="text-sm font-semibold text-bad px-1">{err}</div>}
        <Btn type="submit" size="lg" disabled={busy} className="mt-1">
          {busy && <LoaderCircle className="w-5 h-5 animate-spin" />} Save & start studying
        </Btn>
      </form>
    </Shell>
  );
}
