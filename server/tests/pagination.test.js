const { ZodError } = require('zod');
const { parsePagination } = require('../src/lib/pagination');

describe('parsePagination', () => {
  test('uses defaults when query is empty', () => {
    expect(parsePagination({})).toEqual({ page: 1, limit: 10 });
    expect(parsePagination()).toEqual({ page: 1, limit: 10 });
  });

  test('parses valid positive integer strings', () => {
    expect(parsePagination({ page: '3', limit: '25' })).toEqual({ page: 3, limit: 25 });
  });

  test('clamps limit over 50 down to 50 and leaves page uncapped', () => {
    expect(parsePagination({ page: '120', limit: '500' })).toEqual({ page: 120, limit: 50 });
  });

  test('throws ZodError for non-numeric values', () => {
    expect(() => parsePagination({ page: 'abc' })).toThrow(ZodError);
    expect(() => parsePagination({ limit: 'xyz' })).toThrow(ZodError);
  });

  test('throws ZodError for zero, negative, or fractional values', () => {
    expect(() => parsePagination({ page: '0' })).toThrow(ZodError);
    expect(() => parsePagination({ page: '-2' })).toThrow(ZodError);
    expect(() => parsePagination({ limit: '0' })).toThrow(ZodError);
    expect(() => parsePagination({ limit: '-5' })).toThrow(ZodError);
    expect(() => parsePagination({ page: '1.5' })).toThrow(ZodError);
  });
});
