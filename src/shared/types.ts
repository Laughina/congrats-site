import type { OccasionId } from './occasions';
import type { PageStatus, WishStatus } from './labels';

export type PageDto = {
  id: string;
  slug: string;
  occasion: OccasionId;
  recipientName: string;
  title: string;
  greeting: string;
  eventAt: string | null;
  gallery: string[];
  status: PageStatus;
  statusLabel: string;
  coverUrl: string | null;
  coverSrcSet: string | null;
  publicPath: string;
  screenPath: string;
  createdAt: string;
  updatedAt: string;
  pendingCount: number;
};

export type WishDto = {
  id: string;
  authorName: string;
  text: string;
  status: WishStatus;
  statusLabel: string;
  createdAt: string;
};

/** То, что можно отдать гостю и получателю. Чужих статусов здесь нет. */
export type PublicPageDto = {
  slug: string;
  occasion: OccasionId;
  occasionLabel: string;
  recipientName: string;
  title: string;
  greeting: string;
  eventAt: string | null;
  gallery: string[];
  coverUrl: string | null;
  coverSrcSet: string | null;
  screenPath: string;
  wishes: WishDto[];
};
