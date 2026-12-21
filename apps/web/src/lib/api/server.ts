import 'server-only';
import { cache } from 'react';
import type { CategoryNode, CategoryTreeResponse, ProductListResponse } from '@cartizen/contracts';
import { headers } from 'next/headers';
import { connection } from 'next/server';
import { requestJson } from './error';

/** API_INTERNAL_URL lets the server skip the public address, e.g. inside a private network. */
const API_URL =
  process.env['API_INTERNAL_URL'] ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

/**
 * Reads public data while rendering on the server. Never cached, because stock and prices
 * must be current, and never carries the visitor's cookies. Passes on the visitor's address
 * (X-Forwarded-For), so the API's rate limits count visitors, not this server. The API trusts
 * it only as far as TRUST_PROXY_HOPS allows. Throws ApiError on failure.
 *
 * @param path - The path under /api/v1.
 * @returns The parsed answer.
 */
export async function serverGet<T>(path: string): Promise<T> {
  await connection();
  const forwardedFor = (await headers()).get('x-forwarded-for');
  return requestJson<T>(`${API_URL}/api/v1${path}`, {
    cache: 'no-store',
    ...(forwardedFor ? { headers: { 'x-forwarded-for': forwardedFor } } : {}),
  });
}

/**
 * Loads the category tree, once per page render.
 *
 * @returns The top-level categories with their subcategories.
 */
export const getCategories = cache(async (): Promise<CategoryNode[]> => {
  return (await serverGet<CategoryTreeResponse>('/categories')).items;
});

/**
 * Loads one page of products.
 *
 * @param query - Search, filter, sort and page parameters as the API names them.
 * @returns The products and the total count.
 */
export function getProducts(query: Record<string, string>): Promise<ProductListResponse> {
  return serverGet(`/products?${new URLSearchParams(query).toString()}`);
}
