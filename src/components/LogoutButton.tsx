import { LogOut } from 'lucide-react';

export default function LogoutButton() {
  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    const { navigate } = await import('astro:transitions/client');
    await navigate('/');
  }

  return (
    <button className="btn btn-ghost side-logout" type="button" onClick={() => void logout()}>
      <LogOut size={16} aria-hidden="true" />
      Выйти
    </button>
  );
}
