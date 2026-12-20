import type { LucideIcon } from 'lucide-react';

export const AGENT_CAN = [
  'See and change your cart',
  'See the status of your orders',
  'Prepare a checkout for you to confirm',
];
export const AGENT_NEVER = ['Place an order', 'See your addresses', 'Pay for anything'];

/**
 * What an agent may or may never do.
 *
 * @param props - The heading, the list and its icon.
 * @returns The list.
 */
export function Abilities({
  title,
  items,
  icon: Icon,
}: {
  title: string;
  items: string[];
  icon: LucideIcon;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="flex flex-col gap-2.5 text-[15px] leading-[1.45] text-[#D4D4D4]">
        {items.map((item) => (
          <li key={item} className="flex gap-2">
            <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
