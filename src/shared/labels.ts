export const PAGE_STATUS = {
  draft: 'draft',
  published: 'published',
  unpublished: 'unpublished',
} as const;

export type PageStatus = (typeof PAGE_STATUS)[keyof typeof PAGE_STATUS];

export const PAGE_STATUS_LABEL: Record<PageStatus, string> = {
  draft: 'Черновик',
  published: 'Опубликована',
  unpublished: 'Снята с публикации',
};

export const WISH_STATUS = {
  pending: 'pending',
  approved: 'approved',
  rejected: 'rejected',
} as const;

export type WishStatus = (typeof WISH_STATUS)[keyof typeof WISH_STATUS];

// В базе хранится короткий код, на экране — русская подпись.
// pending специально называется «На модерации»: так статус видит организатор.
export const WISH_STATUS_LABEL: Record<WishStatus, string> = {
  pending: 'На модерации',
  approved: 'Одобрено',
  rejected: 'Отклонено',
};

export function isPageStatus(value: string): value is PageStatus {
  return value === 'draft' || value === 'published' || value === 'unpublished';
}

export function isWishStatus(value: string): value is WishStatus {
  return value === 'pending' || value === 'approved' || value === 'rejected';
}
