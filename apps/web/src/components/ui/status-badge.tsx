import type { AgentCheckoutStatus, OrderStatus, ProductStatus } from '@cartizen/contracts';
import {
  Archive,
  ArrowRight,
  Check,
  Clock,
  FileText,
  type LucideIcon,
  Package,
  RotateCcw,
  X,
} from 'lucide-react';
import { cn } from '@/lib/cn';

type Look = { label: string; icon: LucideIcon; tone: 'plain' | 'good' | 'wait' | 'strong' };

const ORDER: Record<OrderStatus, Look> = {
  PENDING_PAYMENT: { label: 'Awaiting payment', icon: Clock, tone: 'wait' },
  PAID: { label: 'Paid', icon: Check, tone: 'good' },
  FULFILLED: { label: 'Fulfilled', icon: Package, tone: 'strong' },
  CANCELLED: { label: 'Cancelled', icon: X, tone: 'plain' },
  EXPIRED: { label: 'Expired', icon: Clock, tone: 'plain' },
  REFUNDED: { label: 'Refunded', icon: RotateCcw, tone: 'plain' },
};
const AGENT_CHECKOUT: Record<AgentCheckoutStatus, Look> = {
  PENDING: { label: 'Waiting for you', icon: Clock, tone: 'wait' },
  CONFIRMED: { label: 'Confirmed', icon: Check, tone: 'good' },
  REJECTED: { label: 'Rejected', icon: X, tone: 'plain' },
  EXPIRED: { label: 'Expired', icon: Clock, tone: 'plain' },
  SUPERSEDED: { label: 'Replaced', icon: ArrowRight, tone: 'plain' },
};
const PRODUCT: Record<ProductStatus, Look> = {
  DRAFT: { label: 'Draft', icon: FileText, tone: 'plain' },
  ACTIVE: { label: 'Active', icon: Check, tone: 'good' },
  ARCHIVED: { label: 'Archived', icon: Archive, tone: 'plain' },
};
const TOKEN = {
  ACTIVE: { label: 'Active', icon: Check, tone: 'good' },
  EXPIRED: { label: 'Expired', icon: Clock, tone: 'plain' },
  REVOKED: { label: 'Revoked', icon: X, tone: 'plain' },
} satisfies Record<string, Look>;

const TONES = {
  plain: 'bg-secondary text-secondary-foreground',
  good: 'bg-success-surface text-success',
  wait: 'bg-warning-surface text-warning',
  strong: 'bg-primary text-primary-foreground',
};

type StatusBadgeProps =
  | { order: OrderStatus }
  | { agentCheckout: AgentCheckoutStatus }
  | { product: ProductStatus }
  | { token: keyof typeof TOKEN };

/**
 * Finds how a status is shown.
 *
 * @param props - One status, named by what it belongs to.
 * @returns Its label, icon and tone.
 */
function lookOf(props: StatusBadgeProps): Look {
  if ('order' in props) return ORDER[props.order];
  if ('agentCheckout' in props) return AGENT_CHECKOUT[props.agentCheckout];
  if ('product' in props) return PRODUCT[props.product];
  return TOKEN[props.token];
}

/**
 * Any status in the shop, always as an icon with a word.
 *
 * @param props - One status, named by what it belongs to.
 * @returns The badge.
 */
export function StatusBadge(props: StatusBadgeProps) {
  const { label, icon: Icon, tone } = lookOf(props);
  return (
    <span
      className={cn(
        'inline-flex h-6 w-fit shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold whitespace-nowrap',
        TONES[tone],
      )}
    >
      <Icon className="size-3.5" strokeWidth={2.25} aria-hidden />
      {label}
    </span>
  );
}

/**
 * Names an order status in words.
 *
 * @param status - The status.
 * @returns E.g. "Awaiting payment".
 */
export function orderStatusLabel(status: OrderStatus): string {
  return ORDER[status].label;
}
