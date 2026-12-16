import { useState, type FormEvent } from 'react';
import { useHydrated } from './useHydrated';

import type { OccasionId } from '../shared/occasions';
import { editorPath } from '../shared/greetings';

type Props = {
  occasion?: OccasionId;
  hasGuestPages: boolean;
  mode: 'login' | 'register';
};

export default function AuthForm({ mode, occasion, hasGuestPages }: Props) {
  const isLogin = mode === 'login';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const hydrated = useHydrated();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      name: String(form.get('name') ?? name),
      email: String(form.get('email') ?? email),
      password: String(form.get('password') ?? password),
      transferPages: form.has('transferPages'),
    };
    setName(payload.name);
    setEmail(payload.email);
    setPassword(payload.password);
    setPending(true);
    setError(null);
    try {
      const response = await fetch(isLogin ? '/api/auth/login' : '/api/auth/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? 'Не удалось войти.');
        return;
      }
      const { navigate } = await import('astro:transitions/client');
      await navigate(editorPath(occasion));
    } catch {
      setError('Нет связи с сервером.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form method="post" className="form" data-hydrated={hydrated ? 'yes' : 'no'} onSubmit={onSubmit}>
      {!isLogin && (
        <label className="field">
          <span>Имя</span>
          <input
            id="name"
            name="name"
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </label>
      )}
      <label className="field">
        <span>Email</span>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </label>
      <label className="field">
        <span>Пароль</span>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={isLogin ? 'current-password' : 'new-password'}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          minLength={8}
        />
      </label>
      {hasGuestPages && (
        <label className="transfer-choice">
          <input type="checkbox" name="transferPages" defaultChecked={!isLogin} />
          <span>Перенести все гостевые страницы из этого браузера в {isLogin ? 'мой' : 'новый'} аккаунт. Ссылки и пожелания сохранятся.</span>
        </label>
      )}
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn-primary" type="submit" disabled={pending || !hydrated}>
        {pending ? 'Секунду…' : isLogin ? 'Войти' : 'Создать аккаунт'}
      </button>
    </form>
  );
}
