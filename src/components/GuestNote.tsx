import { Monitor } from 'lucide-react';
import { GUEST_DAYS } from '../shared/guest';

export default function GuestNote({ saved }: { saved: boolean }) {
  return (
    <aside className="guest-note">
      <Monitor size={20} aria-hidden="true" />
      <div>
        <strong>Без регистрации</strong>
        <p>Управление доступно в этом браузере {GUEST_DAYS} дней с первого сохранения. Если очистить cookie, доступ пропадёт.</p>
        {saved && <a href="/register">Сохранить доступ в аккаунте</a>}
      </div>
    </aside>
  );
}
