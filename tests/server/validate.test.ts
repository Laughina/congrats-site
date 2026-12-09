import { describe, expect, it } from 'vitest';
import { validatePageInput, validateWishInput, validateCoverFile, COVER_TOO_BIG, COVER_TYPE } from '../../src/shared/validate';
import { planWidths, sniffImage } from '../../src/server/covers';

describe('поля страницы и пожелания', () => {
  it('не принимает пустое пожелание и пустые обязательные поля', () => {
    const page = validatePageInput({ occasion: '', recipientName: '  ', title: '', greeting: '' });
    expect(page.ok).toBe(false);

    const wish = validateWishInput({ authorName: '   ', text: '  \n ' });
    expect(wish.ok).toBe(false);
    if (!wish.ok) expect(wish.error).toMatch(/имя|пожелани/i);
  });

  it('принимает нормальную страницу и обрезает пробелы', () => {
    const page = validatePageInput({
      occasion: 'wedding',
      recipientName: '  Анна  ',
      title: ' С днём свадьбы ',
      greeting: ' Будьте счастливы ',
    });
    expect(page.ok).toBe(true);
    if (page.ok) {
      expect(page.value.recipientName).toBe('Анна');
      expect(page.value.greeting).toBe('Будьте счастливы');
    }
  });

  it('отсекает слишком большой и чужой тип обложки ещё в браузере', () => {
    expect(validateCoverFile({ size: 5 * 1024 * 1024 + 1, type: 'image/jpeg', name: 'a.jpg' })).toBe(COVER_TOO_BIG);
    expect(validateCoverFile({ size: 100, type: 'text/plain', name: 'note.txt' })).toBe(COVER_TYPE);
    expect(validateCoverFile({ size: 100, type: 'image/png', name: 'a.png' })).toBeNull();
  });
});

describe('обложка', () => {
  it('узнаёт jpeg, png и webp по байтам, а не по имени', () => {
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0x00]))).toBe('jpeg');
    expect(
      sniffImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])),
    ).toBe('png');
    const webp = Buffer.alloc(12);
    webp.write('RIFF', 0);
    webp.write('WEBP', 8);
    expect(sniffImage(webp)).toBe('webp');
    expect(sniffImage(Buffer.from('привет'))).toBeNull();
  });

  it('не планирует ширину больше 1600 и не растягивает маленькое фото', () => {
    expect(planWidths(2400)).toEqual([480, 960, 1600]);
    expect(planWidths(700)).toEqual([480, 700]);
    expect(planWidths(400)).toEqual([400]);
    expect(Math.max(...planWidths(4000))).toBeLessThanOrEqual(1600);
  });
});
