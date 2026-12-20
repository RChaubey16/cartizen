'use client';

import type {
  AdminCategory,
  AdminCategoryListResponse,
  AdminOrder,
  AdminOrderListResponse,
  AdminOrderPaymentResponse,
  AdminProduct,
  AdminProductListResponse,
  AdminVariantDetail,
  AuditLogListResponse,
  CategoryNode,
  CategoryTreeResponse,
  InventoryAdjustmentListResponse,
} from '@cartizen/contracts';
import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { api } from './client';

/** How many rows a page of an admin table holds. */
export const ROWS_PER_PAGE = 20;

/** The filters of an admin list; undefined ones are left out. */
export type ListQuery = Record<string, string | number | undefined>;

/**
 * Loads something from the admin API. Keys start with "admin" and the path's first part, so
 * a write can refresh everything of one kind.
 *
 * @param path - The path under /admin, e.g. "/orders".
 * @param query - The filters.
 * @returns The answer; the previous one stays visible while a filter or page changes.
 */
function useAdmin<T>(path: string, query: ListQuery = {}): UseQueryResult<T> {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined) params.set(name, String(value));
  }
  const search = params.size > 0 ? `?${params}` : '';
  const [, kind, ...rest] = path.split('/');
  return useQuery({
    queryKey: ['admin', kind, ...rest, search],
    queryFn: () => api<T>('GET', `/admin${path}${search}`),
    // One record must never show under another one's address.
    ...(rest.length === 0 || 'page' in query ? { placeholderData: keepPreviousData } : {}),
  });
}

/**
 * Loads products of every status.
 *
 * @param query - The filters and the page.
 * @returns The products.
 */
export function useAdminProducts(query: ListQuery): UseQueryResult<AdminProductListResponse> {
  return useAdmin('/products', query);
}

/**
 * Loads a product with all its variants and images.
 *
 * @param id - The product's id.
 * @returns The product.
 */
export function useAdminProduct(id: string): UseQueryResult<AdminProduct> {
  return useAdmin(`/products/${id}`);
}

/**
 * Loads a variant with the product it belongs to.
 *
 * @param id - The variant's id.
 * @returns The variant.
 */
export function useAdminVariant(id: string): UseQueryResult<AdminVariantDetail> {
  return useAdmin(`/variants/${id}`);
}

/**
 * Loads the stock history of a variant.
 *
 * @param id - The variant's id.
 * @param page - The page, from 1.
 * @returns The changes, newest first.
 */
export function useStockHistory(
  id: string,
  page: number,
): UseQueryResult<InventoryAdjustmentListResponse> {
  return useAdmin(`/variants/${id}/inventory-adjustments`, { page, pageSize: 10 });
}

/**
 * Loads all categories.
 *
 * @returns The categories as a flat list, in display order.
 */
export function useAdminCategories(): UseQueryResult<AdminCategory[]> {
  return useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: async () =>
      (await api<AdminCategoryListResponse>('GET', '/admin/categories')).items.toSorted(
        (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
      ),
  });
}

/**
 * Counts the products in the shop per category.
 *
 * @returns The number of active products, subcategories included, by category id.
 */
export function useCategoryCounts(): UseQueryResult<Map<string, number>> {
  return useQuery({
    queryKey: ['admin', 'categories', 'counts'],
    queryFn: async () => {
      const { items } = await api<CategoryTreeResponse>('GET', '/categories');
      const all = (nodes: CategoryNode[]): CategoryNode[] =>
        nodes.flatMap((node) => [node, ...all(node.children)]);
      return new Map(all(items).map((node) => [node.id, node.productCount]));
    },
  });
}

/**
 * Loads orders of all customers.
 *
 * @param query - The filters and the page.
 * @returns The orders, newest first.
 */
export function useAdminOrders(query: ListQuery): UseQueryResult<AdminOrderListResponse> {
  return useAdmin('/orders', query);
}

/**
 * Loads any customer's order.
 *
 * @param id - The order's id.
 * @returns The order with its customer.
 */
export function useAdminOrder(id: string): UseQueryResult<AdminOrder> {
  return useAdmin(`/orders/${id}`);
}

/**
 * Loads an order's payment, with Razorpay's ids.
 *
 * @param id - The order's id.
 * @returns The payment, or null when nobody started to pay.
 */
export function useAdminPayment(id: string): UseQueryResult<AdminOrderPaymentResponse> {
  return useAdmin(`/orders/${id}/payment`);
}

/**
 * Loads the audit log.
 *
 * @param query - The filters and the page.
 * @returns The entries, newest first.
 */
export function useAuditLog(query: ListQuery): UseQueryResult<AuditLogListResponse> {
  return useAdmin('/audit-logs', query);
}
