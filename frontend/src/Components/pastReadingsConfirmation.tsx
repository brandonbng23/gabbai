import { useEffect, useId, useRef } from 'react';

export function PastReadingsConfirmation({ onDecision }: { onDecision: (confirmed: boolean) => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const cancelButton = useRef<HTMLButtonElement>(null);
    const titleId = useId();
    const descriptionId = useId();

    useEffect(() => {
        const element = dialog.current;
        element?.showModal();
        cancelButton.current?.focus();
        return () => element?.close();
    }, []);

    return <dialog ref={dialog} className="confirmation-dialog" aria-labelledby={titleId} aria-describedby={descriptionId}
        onCancel={event => { event.preventDefault(); onDecision(false); }}>
        <h2 id={titleId}>Show past parshiyot?</h2>
        <p id={descriptionId}>Include readings that have already happened in the schedule and its search results?</p>
        <div className="confirmation-dialog-actions">
            <button ref={cancelButton} type="button" className="confirmation-dialog-cancel" onClick={() => onDecision(false)}>Cancel</button>
            <button type="button" className="schedule-past-confirm" onClick={() => onDecision(true)}>Show Past Parshiyot</button>
        </div>
    </dialog>;
}
