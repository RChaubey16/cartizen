'use client';

import { type AdminCategory, CreateCategoryRequestSchema } from '@cartizen/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field, TextArea } from '@/components/ui/field';
import { LoadState } from '@/components/ui/load-state';
import { Select } from '@/components/ui/select';
import { toastError } from '@/components/ui/toast';
import { useAdminCategories, useCategoryCounts } from '@/lib/api/admin';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import { count } from '@/lib/format';
import { AdminPage, Card, SMALL_FIELD } from './parts';

const TOP = 'top';
const FormSchema = z.object({
  name: CreateCategoryRequestSchema.shape.name,
  parentId: z.string(),
  description: z.string().max(10_000),
});
const ICON_BUTTON =
  'flex size-11 items-center justify-center rounded-full hover:bg-accent disabled:cursor-not-allowed disabled:bg-transparent disabled:opacity-30 lg:size-8';

/**
 * Creates or changes a category.
 *
 * @param props - The category to change, if any, all categories, and what to do when done.
 * @returns The form.
 */
function CategoryForm({
  category,
  categories,
  onDone,
}: {
  category: AdminCategory | undefined;
  categories: AdminCategory[];
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(FormSchema),
    defaultValues: {
      name: category?.name ?? '',
      parentId: category?.parentId ?? TOP,
      description: category?.description ?? '',
    },
  });
  // The shop shows two levels, so only a category without subcategories can move below another.
  const isParent = categories.some(({ parentId }) => parentId === category?.id);

  /**
   * Saves the category.
   *
   * @param values - The checked values.
   * @returns Resolves once it is saved, or once the failure is shown.
   */
  async function save(values: z.output<typeof FormSchema>): Promise<void> {
    const parentId = values.parentId === TOP ? null : values.parentId;
    const siblings = categories.filter((other) => other.parentId === parentId);
    const body = {
      name: values.name,
      parentId,
      description: values.description.trim() || null,
      // New and moved categories come last.
      ...(category?.parentId === parentId && category
        ? {}
        : { sortOrder: Math.max(-1, ...siblings.map((other) => other.sortOrder)) + 1 }),
    };
    try {
      await (category
        ? api('PATCH', `/admin/categories/${category.id}`, body)
        : api('POST', '/admin/categories', body));
      await queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
      onDone();
    } catch (error) {
      toastError('Couldn’t save the category', error);
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(save)(event)}
      className="flex flex-col gap-4"
    >
      <Field
        label="Name"
        className={SMALL_FIELD}
        error={errors.name && 'Enter a name, up to 200 characters.'}
        {...register('name')}
      />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="parent" className="font-semibold">
          Parent
        </label>
        <Controller
          control={control}
          name="parentId"
          render={({ field }) => (
            <Select
              id="parent"
              className={SMALL_FIELD}
              value={field.value}
              onChange={field.onChange}
              disabled={isParent}
              options={[
                { value: TOP, label: 'None (top level)' },
                ...categories
                  .filter(({ id, parentId }) => parentId === null && id !== category?.id)
                  .map(({ id, name }) => ({ value: id, label: name })),
              ]}
            />
          )}
        />
        {isParent && (
          <p className="text-[13px] text-muted-foreground">
            It has subcategories, so it stays at the top level.
          </p>
        )}
      </div>
      <TextArea
        label="Description (optional)"
        className="text-sm"
        error={errors.description && 'Use at most 10,000 characters.'}
        {...register('description')}
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm" className="flex-1" loading={isSubmitting && 'Saving…'}>
          Save
        </Button>
        <Button variant="outline" size="sm" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/**
 * The category tree, beside a form for the chosen category.
 *
 * @returns The page.
 */
export function CategoriesView() {
  const queryClient = useQueryClient();
  const { data: categories, error, refetch } = useAdminCategories();
  const { data: counts } = useCategoryCounts();
  /** A category's id, "new" for the empty form, or undefined for no form. */
  const [editing, setEditing] = useState<string>();

  const move = useMutation({
    mutationFn: async ({
      siblings,
      from,
      to,
    }: {
      siblings: AdminCategory[];
      from: number;
      to: number;
    }) => {
      const order = [...siblings];
      order.splice(to, 0, ...order.splice(from, 1));
      // Numbers everything anew, because siblings can share a number.
      for (const [sortOrder, category] of order.entries()) {
        if (category.sortOrder !== sortOrder) {
          await api('PATCH', `/admin/categories/${category.id}`, { sortOrder });
        }
      }
    },
    onError: (failure) => toastError('Couldn’t reorder the categories', failure),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api('DELETE', `/admin/categories/${id}`),
    onSuccess: () => {
      setEditing(undefined);
      return queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
    },
    onError: (failure) => toastError('Couldn’t delete the category', failure),
  });

  /**
   * Draws the categories below a parent, and theirs.
   *
   * @param all - Every category.
   * @param parentId - The parent; null for the top level.
   * @returns The rows.
   */
  function rows(all: AdminCategory[], parentId: string | null): React.ReactNode[] {
    const siblings = all.filter((category) => category.parentId === parentId);
    return siblings.flatMap((category, index) => {
      const products = counts?.get(category.id) ?? 0;
      const empty = products === 0 && !all.some((other) => other.parentId === category.id);
      return [
        <li
          key={category.id}
          className={cn(
            'flex min-h-12 items-center gap-1 border-b pr-1',
            category.id === editing && 'bg-secondary shadow-[inset_3px_0_0_var(--foreground)]',
          )}
        >
          <button
            type="button"
            aria-label={`Edit ${category.name}`}
            aria-pressed={category.id === editing}
            onClick={() => setEditing(category.id)}
            className={cn(
              'min-h-11 min-w-0 flex-1 truncate px-4 text-left underline-offset-4 hover:underline',
              parentId ? 'pl-10 font-medium' : 'font-bold',
            )}
          >
            {category.name}
          </button>
          <span className="num hidden pr-3 text-muted-foreground md:inline">
            {counts && count(products, 'product')}
          </span>
          <button
            type="button"
            aria-label={`Move ${category.name} up`}
            disabled={index === 0 || move.isPending}
            onClick={() => move.mutate({ siblings, from: index, to: index - 1 })}
            className={ICON_BUTTON}
          >
            <ChevronUp className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label={`Move ${category.name} down`}
            disabled={index === siblings.length - 1 || move.isPending}
            onClick={() => move.mutate({ siblings, from: index, to: index + 1 })}
            className={ICON_BUTTON}
          >
            <ChevronDown className="size-4" aria-hidden />
          </button>
          <ConfirmDialog
            trigger={
              <button
                type="button"
                aria-label={`Delete ${category.name}`}
                disabled={!empty}
                className={ICON_BUTTON}
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            }
            title={`Delete “${category.name}”?`}
            description="Only empty categories can be deleted, also without drafts or archived products. This can’t be undone."
            cancelLabel="Keep category"
            confirmLabel="Delete category"
            busyLabel="Deleting…"
            onConfirm={() => remove.mutateAsync(category.id)}
          />
        </li>,
        ...rows(all, category.id),
      ];
    });
  }

  const tops = categories?.filter(({ parentId }) => parentId === null).length ?? 0;
  return (
    <AdminPage
      title="Categories"
      action={
        <Button size="sm" onClick={() => setEditing('new')}>
          <Plus className="size-4" aria-hidden />
          New category
        </Button>
      }
    >
      {!categories ? (
        <LoadState what="The categories" error={error} onRetry={refetch} rows="h-12" />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[1fr_340px] lg:gap-6">
          <div className="order-2 min-w-0 lg:order-1">
            <Card
              title="Tree"
              aside={
                <span className="num text-muted-foreground">
                  {count(tops, 'category', 'categories')} ·{' '}
                  {count(categories.length - tops, 'subcategory', 'subcategories')}
                </span>
              }
            >
              <ul className="border-t border-foreground">{rows(categories, null)}</ul>
              <p className="text-[13px] text-muted-foreground">
                Use the arrows to reorder. Two levels only. Delete works only for empty categories.
              </p>
            </Card>
          </div>
          {editing && (
            <div className="order-1 min-w-0 lg:sticky lg:top-6 lg:order-2">
              <Card title={editing === 'new' ? 'New category' : 'Edit category'}>
                <CategoryForm
                  key={editing}
                  category={categories.find(({ id }) => id === editing)}
                  categories={categories}
                  onDone={() => setEditing(undefined)}
                />
              </Card>
            </div>
          )}
        </div>
      )}
    </AdminPage>
  );
}
