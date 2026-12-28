import { describe, expect, it } from 'vitest';
import { flattenPages } from './queries';

const page = (items: string[], pageNo: number, total: number) => ({ items, total, page: pageNo, perPage: 2, totalPages: Math.ceil(total / 2) });

describe('flattenPages', () => {
  it('joins the loaded pages in order, with the latest total from the server', () => {
    expect(flattenPages({ pages: [page(['a', 'b'], 1, 5), page(['c', 'd'], 2, 6)] })).toEqual({ items: ['a', 'b', 'c', 'd'], total: 6 });
  });

  it('is empty before the first page arrives', () => {
    expect(flattenPages(undefined)).toEqual({ items: [], total: 0 });
    expect(flattenPages({ pages: [] })).toEqual({ items: [], total: 0 });
  });
});
