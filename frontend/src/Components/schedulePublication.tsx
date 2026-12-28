import { useId, useRef, useState } from 'react';
import type { SubmitEvent } from 'react';
import { updateSchedulePublication } from '../api.ts';
import type { ScheduleCalendar } from '../api.ts';

export function SchedulePublication({ shulId, calendar, year, disabled, onSaved }: {
    shulId: string; calendar: ScheduleCalendar; year: number; disabled: boolean;
    onSaved: (calendar: ScheduleCalendar) => void;
}) {
    const id = useId();
    const editor = useRef<HTMLDetailsElement>(null);
    const entry = calendar.years.find(value => value.year === year);
    const [draft, setDraft] = useState<{ original: string; value: string } | null>(null);
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState<{ error: boolean; text: string } | null>(null);
    if (!entry) return null;
    const date = draft?.original === entry.congregationDate ? draft.value : entry.congregationDate;
    const changed = date !== entry.congregationDate;
    const earliestDate = `${entry.previewDate.slice(0, 4)}-07-01`;
    const formattedDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
        .format(new Date(`${entry.congregationDate}T12:00:00Z`));
    function closeEditor() {
        editor.current?.removeAttribute('open');
        editor.current?.querySelector('summary')?.focus();
    }
    async function save(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (saving || disabled || !changed || !date || date < earliestDate) return;
        setSaving(true);
        setFeedback(null);
        try {
            const updated = await updateSchedulePublication(shulId, year, date);
            onSaved(updated);
            setDraft(null);
            setFeedback({ error: false, text: 'Publication date saved.' });
            closeEditor();
        } catch (error) {
            setFeedback({ error: true, text: error instanceof Error ? error.message : 'Unable to save the publication date.' });
        } finally { setSaving(false); }
    }
    return <div className="schedule-publication">
        <details ref={editor} onKeyDown={event => {
            if (event.key === 'Escape' && !saving) { event.preventDefault(); setDraft(null); closeEditor(); }
        }}>
            <summary aria-disabled={disabled || saving} onClick={event => {
                if (disabled || saving) event.preventDefault();
            }}>
                <span>{year} congregation release: <time dateTime={entry.congregationDate}>{formattedDate}</time></span>
                <span className="schedule-publication-change">Change date</span>
            </summary>
            <form className="schedule-publication-editor" onSubmit={save} aria-busy={saving}>
                <div className="schedule-publication-heading">
                    <label htmlFor={id}>Publish {year} to congregation</label>
                    <button type="button" className="schedule-publication-reset" aria-label="Reset publication date to July 1"
                        title="Reset to July 1" disabled={disabled || saving || date === earliestDate}
                        onClick={() => { setDraft({ original: entry.congregationDate, value: earliestDate }); setFeedback(null); }}>Reset</button>
                </div>
                <input id={id} type="date" required min={earliestDate} value={date} disabled={disabled || saving} aria-describedby={`${id}-help`}
                    onChange={event => { setDraft({ original: entry.congregationDate, value: event.target.value }); setFeedback(null); }} />
                <span id={`${id}-help`} className="schedule-publication-help">July 1 is the earliest publication date. Viewing and registration open at midnight ({calendar.timezone}).
                    {changed && date && date <= calendar.day && ' Saving this date publishes the schedule immediately.'}</span>
                {feedback?.error && <span className="schedule-publication-error" role="alert">{feedback.text}</span>}
                <div className="schedule-publication-actions">
                    <button type="button" className="settings-reset-btn" disabled={saving} onClick={() => { setDraft(null); setFeedback(null); closeEditor(); }}>Cancel</button>
                    <button type="submit" className="submit-btn" disabled={disabled || saving || !changed || !date || date < earliestDate}>{saving ? 'Saving…' : 'Save date'}</button>
                </div>
            </form>
        </details>
        {feedback && !feedback.error && <span className="visually-hidden" role="status">{feedback.text}</span>}
    </div>;
}
