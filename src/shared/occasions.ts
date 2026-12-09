// Поводы задают и подпись в форме, и цветовую тему страницы.
export const OCCASIONS = [
  { id: 'birthday', label: 'День рождения', hint: 'Тёплый свет' },
  { id: 'wedding', label: 'Свадьба', hint: 'Тихий торжественный тон' },
  { id: 'jubilee', label: 'Юбилей', hint: 'Бордо и золото' },
  { id: 'anniversary', label: 'Годовщина', hint: 'Мягкая роза' },
  { id: 'newyear', label: 'Новый год', hint: 'Ночь и огни' },
  { id: 'celebration', label: 'Праздник', hint: 'Универсальная тема' },
] as const;

export type OccasionId = (typeof OCCASIONS)[number]['id'];

export function isOccasion(value: string): value is OccasionId {
  return OCCASIONS.some((item) => item.id === value);
}

export function occasionLabel(value: string): string {
  return OCCASIONS.find((item) => item.id === value)?.label ?? 'Праздник';
}
