import { isOccasion, type OccasionId } from './occasions';

export const greetings: Record<OccasionId, { title: string; text: string }> = {
  birthday: {
    title: 'С днём рождения!',
    text: 'Пусть за столом всегда будет тесно от друзей, а в календаре хватает места для приключений.',
  },
  wedding: {
    title: 'С днём свадьбы!',
    text: 'Пусть у вас появится тысяча маленьких традиций, понятных только вам двоим.',
  },
  jubilee: {
    title: 'С юбилеем!',
    text: 'Спасибо за истории, которые мы помним наизусть и всё равно просим рассказать ещё раз.',
  },
  anniversary: {
    title: 'С годовщиной!',
    text: 'Пусть даже в самый обычный вторник у вас находится повод позвать друг друга на свидание.',
  },
  newyear: {
    title: 'С Новым годом!',
    text: 'Пусть в новом году будет больше встреч, ради которых хочется накрыть большой стол.',
  },
  celebration: {
    title: 'Поздравляем!',
    text: 'Сегодня мы собрали для тебя слова, которые давно хотели сказать. Обнимаем всей компанией!',
  },
};

export function selectedOccasion(url: URL) {
  const value = url.searchParams.get('occasion') ?? '';
  return isOccasion(value) ? value : undefined;
}

export function editorPath(occasion?: OccasionId) {
  return occasion ? `/cabinet/new?occasion=${occasion}` : '/cabinet';
}
