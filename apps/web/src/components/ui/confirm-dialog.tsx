'use client';

import { type ReactNode, useState } from 'react';
import { Button } from './button';
import { Overlay, OverlayClose } from './overlay';

type ConfirmDialogProps = {
  trigger: ReactNode;
  title: string;
  description: ReactNode;
  /** The safe choice, e.g. "Keep token". */
  cancelLabel: string;
  confirmLabel: string;
  /** Shown while it runs, e.g. "Revoking…". */
  busyLabel: string;
  /** Does it. The dialog closes when it succeeds, and stays open when it throws. */
  onConfirm: () => Promise<unknown>;
  /** False for actions that can be undone. */
  destructive?: boolean;
  children?: ReactNode;
};

/**
 * Asks before something happens that is hard to undo. The safe choice comes first.
 *
 * @param props - The question, both answers and what to do.
 * @returns The trigger with its dialog.
 */
export function ConfirmDialog({
  trigger,
  title,
  description,
  cancelLabel,
  confirmLabel,
  busyLabel,
  onConfirm,
  destructive = true,
  children,
}: ConfirmDialogProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  /**
   * Runs the action and closes the dialog. Whoever passed the action reports its failure.
   *
   * @returns Resolves once the action has finished.
   */
  async function confirm(): Promise<void> {
    setBusy(true);
    try {
      await onConfirm();
      setOpen(false);
    } catch {
      // The caller has shown what went wrong; stay open so it can be tried again.
    } finally {
      setBusy(false);
    }
  }

  return (
    <Overlay
      side="center"
      title={title}
      description={description}
      trigger={trigger}
      open={open}
      onOpenChange={setOpen}
    >
      {children}
      <div className="flex flex-wrap justify-end gap-2 pt-4">
        <OverlayClose asChild>
          <Button variant="outline">{cancelLabel}</Button>
        </OverlayClose>
        <Button
          variant={destructive ? 'destructive' : 'primary'}
          loading={busy && busyLabel}
          onClick={() => void confirm()}
        >
          {confirmLabel}
        </Button>
      </div>
    </Overlay>
  );
}
