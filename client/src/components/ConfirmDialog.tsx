import { useEffect, useState } from 'react';
import { Button, Field, inputClass } from './ui';
import { Modal } from './Modal';

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  requireReason = false,
  busy = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  requireReason?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) setReason('');
  }, [open]);

  return (
    <Modal open={open} title={title} onClose={onCancel}>
      <p className="text-sm leading-6 text-ink-700">{description}</p>

      {requireReason && (
        <div className="mt-4">
          <Field label="Reason for this change">
            <textarea
              className={inputClass}
              rows={3}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Explain why this change is being made"
            />
          </Field>
        </div>
      )}

      <div className="mt-6 flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button
          variant="danger"
          onClick={() => onConfirm(reason)}
          disabled={busy || (requireReason && reason.trim().length < 3)}
        >
          {busy ? 'Working…' : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
