import { prefersReducedMotion } from '../accessibility.ts';
import { TrashIcon } from './trashIcon.tsx';
import { readingNoteKey, reorderManualOccasions } from '../readingAdjustments.ts';
import type { NoteApplication, NoteScope } from '../readingAdjustments.ts';
import type { Aliyah, ParshaObj } from "./parsha.tsx";
import React, { useEffect, useId, useRef, useState } from "react";
import { UserDropDown } from "./dropdown.tsx";
import { GuestReaderEditor } from './guestReaderEditor.tsx';
import { readingAdjustmentAnchor } from '../readingAnchor.ts';
import type { UserProfile } from '../api.ts';
import { ReaderCard } from "./userCard.tsx";
import type { ShulUser } from "../api.ts";
import { ALIYAH_NOTE_MAX_LENGTH } from '../../../interfaces/readingNote.mts';

function AdminAliyah(props: Omit<Aliyah, 'verseCount'> & {
    readingName: string;
    verseCount: number | null;
    disabled: boolean;
    readerDisabled: boolean;
    noteDisabled: boolean;
    onToggleLock: () => void;
    users: ShulUser[];
    onAssignReader: (reader: ShulUser | null) => void;
    onAssignGuest: (guest: UserProfile) => void;
    onNoteChange: (note: string) => void;
    noteScope?: NoteScope;
    onApplyNote: (note: string, scope: NoteScope) => void;
}): React.JSX.Element {
    const readerCardId = useId();
    const noteId = useId();
    const noteCountId = useId();
    const noteEditorId = useId();
    const noteInput = useRef<HTMLInputElement>(null);
    const noteButton = useRef<HTMLButtonElement>(null);
    const [noteEditorOpen, setNoteEditorOpen] = useState(false);
    const [readerCardOpen, setReaderCardOpen] = useState(false);
    const [guestEditorOpen, setGuestEditorOpen] = useState(false);
    const [hovered, setHovered] = useState<boolean>(false);
    const hasReader = props.reader != null;
    const pendingGuest = props.reader?.id.startsWith('pending-guest:') ?? false;
    const readerName = props.reader ? `${props.reader.firstName} ${props.reader.lastName}`.trim() : '';

    useEffect(() => {
        if (noteEditorOpen) noteInput.current?.focus();
    }, [noteEditorOpen]);

    function closeNoteEditor(): void {
        setNoteEditorOpen(false);
        noteButton.current?.focus();
    }

    const aliyahLabels: string[] = ["Rishon", "Sheni", "Shlishi", "Revi'i", "Chamishi", "Shishi", "Shvi'i", "Maftir", "Haftarah"];
    const aliyahLabel = (
        <div className={`aliyah-label${hovered ? "-hover" : ""}`}>
            {aliyahLabels[props.a-1]}
        </div>
    );

    return (
        <><div className={`admin-aliyah${hovered ? "-hover" : ""}`} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
            <div style={{ width: "7%"}}>
                <div className="aliyah-status-icon">
                    {!hasReader ?
                        <button 
                            type="button" 
                            className="aliyah-lock-btn"
                            disabled={props.disabled} 
                            aria-label={`${props.locked ? 'Unlock' : 'Lock'} ${aliyahLabels[props.a - 1]}`}
                            aria-pressed={props.locked} onClick={props.onToggleLock}
                        >
                            {props.locked ? <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M256 160L256 224L384 224L384 160C384 124.7 355.3 96 320 96C284.7 96 256 124.7 256 160zM192 224L192 160C192 89.3 249.3 32 320 32C390.7 32 448 89.3 448 160L448 224C483.3 224 512 252.7 512 288L512 512C512 547.3 483.3 576 448 576L192 576C156.7 576 128 547.3 128 512L128 288C128 252.7 156.7 224 192 224z"/></svg>
                                : <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M416 160C416 124.7 444.7 96 480 96C515.3 96 544 124.7 544 160L544 192C544 209.7 558.3 224 576 224C593.7 224 608 209.7 608 192L608 160C608 89.3 550.7 32 480 32C409.3 32 352 89.3 352 160L352 224L192 224C156.7 224 128 252.7 128 288L128 512C128 547.3 156.7 576 192 576L448 576C483.3 576 512 547.3 512 512L512 288C512 252.7 483.3 224 448 224L416 224L416 160z"/></svg>
                            }
                        </button>
                        : <svg role="img" aria-label={`Assigned to ${readerName}`} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M286 368C384.5 368 464.3 447.8 464.3 546.3C464.3 562.7 451 576 434.6 576L78 576C61.6 576 48.3 562.7 48.3 546.3C48.3 447.8 128.1 368 226.6 368L286 368zM585.7 169.9C593.5 159.2 608.5 156.8 619.2 164.6C629.9 172.4 632.3 187.4 624.5 198.1L522.1 338.9C517.9 344.6 511.4 348.3 504.4 348.7C497.4 349.1 490.4 346.5 485.5 341.4L439.1 293.4C429.9 283.9 430.1 268.7 439.7 259.5C449.2 250.3 464.4 250.6 473.6 260.1L500.1 287.5L585.7 169.8zM256.3 312C190 312 136.3 258.3 136.3 192C136.3 125.7 190 72 256.3 72C322.6 72 376.3 125.7 376.3 192C376.3 258.3 322.6 312 256.3 312z"/></svg>
                    }
                </div>
            </div>

            <div style={{ width: "15%" }}>{aliyahLabel}</div>

            <div style={{ width: "20%" }}>
                {hasReader ? <div className="assigned-reader">
                    <div className="assigned-reader-name"
                        onMouseEnter={() => setReaderCardOpen(true)}
                        onMouseLeave={() => setReaderCardOpen(false)}
                        onFocus={event => {
                            if (event.target.matches(':focus-visible')) setReaderCardOpen(true);
                        }}
                        onBlur={event => {
                            if (!event.currentTarget.contains(event.relatedTarget)) setReaderCardOpen(false);
                        }}
                        onKeyDown={event => {
                            if (event.key === 'Escape') {
                                event.stopPropagation();
                                event.currentTarget.querySelector<HTMLButtonElement>('.assigned-reader-trigger')?.focus();
                                setReaderCardOpen(false);
                            }
                        }}>
                        {pendingGuest ? <span>{readerName} (guest)</span> : <button type="button" className="assigned-reader-trigger"
                            aria-expanded={readerCardOpen} aria-controls={readerCardId}
                            onClick={() => setReaderCardOpen(true)}>{readerName}</button>}
                        <div id={readerCardId} role="group" aria-label={`Details for ${readerName}`}
                            className="assigned-reader-preview" hidden={!readerCardOpen || pendingGuest}>
                            {props.reader && <ReaderCard user={props.reader} />}
                        </div>
                    </div>
                    <button type="button" className="reading-assignment-remove-button"
                        aria-label={`Remove ${readerName} from ${aliyahLabels[props.a - 1]}`}
                        title="Remove reader"
                        disabled={props.readerDisabled}
                        onClick={event => {
                            event.stopPropagation();
                            props.onAssignReader(null);
                        }}>
                        <TrashIcon />
                    </button>
                </div>
                : <UserDropDown options={props.users}
                    onGuest={() => setGuestEditorOpen(true)}
                    selected={props.reader} onSelect={reader => {
                        setGuestEditorOpen(false);
                        props.onAssignReader(reader);
                    }} disabled={props.readerDisabled} />}
            </div>

            <div className="admin-aliyah-verse-count">
                {props.verseCount != null && `${props.verseCount} ${props.verseCount === 1 ? 'verse' : 'verses'}`}
            </div>

            <div className="admin-aliyah-verse-range">
                {props.psukim}
            </div>
            <div className="admin-aliyah-note-actions">
                {props.note && <span className="admin-aliyah-note-preview" title={props.note}>{props.note}</span>}
                <button ref={noteButton} type="button" className="admin-aliyah-note-toggle"
                    disabled={props.noteDisabled} aria-expanded={noteEditorOpen} aria-controls={noteEditorId}
                    aria-label={`${noteEditorOpen ? 'Close note editor' : props.note ? 'Edit note' : 'Add note'} for ${props.readingName} ${aliyahLabels[props.a - 1]}`}
                    onClick={() => setNoteEditorOpen(open => !open)}>
                    {noteEditorOpen ? 'Close editor' : props.note ? 'Edit note' : 'Add note'}
                </button>
            </div>
            {noteEditorOpen && <div id={noteEditorId} className="admin-aliyah-note-editor">
                <label htmlFor={noteId}>Note for {props.readingName} {aliyahLabels[props.a - 1]}</label>
                <input ref={noteInput} id={noteId} type="text" value={props.note ?? ''}
                    maxLength={ALIYAH_NOTE_MAX_LENGTH} disabled={props.noteDisabled}
                    aria-describedby={noteCountId} placeholder="Add a public note…"
                    title={`Shown on the schedule. Maximum ${ALIYAH_NOTE_MAX_LENGTH} characters.`}
                    onChange={event => props.onNoteChange(event.target.value)}
                    onKeyDown={event => {
                        if (event.key === 'Enter' || event.key === 'Escape') {
                            event.preventDefault();
                            event.stopPropagation();
                            closeNoteEditor();
                        }
                    }} />
                <div className="admin-aliyah-note-footer">
                    <span>Shown on the public schedule when section changes are published.</span>
                    <span id={noteCountId} className="admin-aliyah-note-count">{(props.note ?? '').length}/{ALIYAH_NOTE_MAX_LENGTH}</span>
                    <button type="button" className="admin-aliyah-note-apply"
                        disabled={props.noteDisabled || !props.note?.trim()}
                        aria-pressed={props.noteScope === 'aliyah'}
                        title={props.noteScope === 'aliyah' ? 'Restore the other notes and keep this note on this aliyah only.'
                            : `Replace the note for ${aliyahLabels[props.a - 1]} across the current schedule. Publish Changes to save.`}
                        onClick={() => props.onApplyNote(props.note ?? '', 'aliyah')}>
                        {props.noteScope === 'aliyah' ? 'Apply only to this aliyah' : `Apply note to all ${aliyahLabels[props.a - 1]}`}
                    </button>
                    <span aria-hidden="true">•</span>
                    <button type="button" className="admin-aliyah-note-apply"
                        disabled={props.noteDisabled || !props.note?.trim()}
                        aria-pressed={props.noteScope === 'parsha'}
                        title={props.noteScope === 'parsha' ? 'Restore the other notes and keep this note on this aliyah only.'
                            : `Replace notes for all aliyot of this reading. Publish Changes to save.`}
                        onClick={() => props.onApplyNote(props.note ?? '', 'parsha')}>
                        {props.noteScope === 'parsha' ? 'Apply only to this aliyah' : `Apply note to all ${props.readingName} aliyot`}
                    </button>
                    {props.note && <>
                        <span aria-hidden="true">•</span>
                        <button type="button" className="admin-aliyah-note-remove" disabled={props.noteDisabled}
                            onClick={() => { props.onNoteChange(''); closeNoteEditor(); }}>Remove note</button>
                    </>}
                </div>
            </div>}
        </div>
        {guestEditorOpen && <GuestReaderEditor readingName={props.readingName} aliyah={aliyahLabels[props.a - 1]}
            disabled={props.readerDisabled} onClose={() => setGuestEditorOpen(false)} onAssign={guest => {
                props.onAssignGuest(guest);
                setGuestEditorOpen(false);
            }} />}
        </>
    )
}

export function SearchResult({ reading, savedOccasions, disabled, users, onLockChange, onOccasionsChange, onReaderChange, onGuestChange, onCountChange, onNoteChange, noteApplications, onApplyNoteScope, revealRequest }: {
    reading: ParshaObj;
    revealRequest?: number;
    savedOccasions: string[];
    disabled: boolean;
    users: ShulUser[];
    onLockChange: (reading: ParshaObj, locked: boolean, aliyah?: number) => void;
    onOccasionsChange: (reading: ParshaObj, labels: string[]) => void;
    onCountChange: (reading: ParshaObj, count: number | null) => void;
    onReaderChange: (reading: ParshaObj, aliyah: number, reader: ShulUser | null) => void;
    onGuestChange: (reading: ParshaObj, aliyah: number, guest: UserProfile) => void;
    onNoteChange: (reading: ParshaObj, aliyah: number, note: string) => void;
    noteApplications: Record<string, NoteApplication>;
    onApplyNoteScope: (reading: ParshaObj, aliyah: number, note: string, scope: NoteScope) => void;
}): React.JSX.Element {
        const countInputId = useId();
        const maxAliyot = reading.aliyahOptions?.reduce((max, verses, index) =>
            verses.slice(0, 7).filter(value => value && value !== 'null').length === index + 1 ? index + 1 : max, 1) ?? 7;
        function updateAliyot(count: number): void {
            if (!Number.isInteger(count)) return;
            const nextCount = Math.max(1, Math.min(maxAliyot, count));
            onCountChange(reading, nextCount === reading.defaultAliyahCount ? null : nextCount);
        }
        const [expanded, setExpanded] = useState<boolean>(false);
        const result = useRef<HTMLDivElement>(null);
        useEffect(() => {
            if (!revealRequest) return;
            setExpanded(true);
            const frame = requestAnimationFrame(() => {
                result.current?.scrollIntoView({ behavior: prefersReducedMotion() ? 'instant' : 'smooth', block: 'start' });
                result.current?.focus({ preventScroll: true });
            });
            return () => cancelAnimationFrame(frame);
        }, [revealRequest]);
        const [newOccasion, setNewOccasion] = useState<string>("");
        const [draggedOccasion, setDraggedOccasion] = useState<string | null>(null);
        const [dropTarget, setDropTarget] = useState<string | null>(null);
        const manualOccasions = reading.manualOccasions ?? [];
        const occasionsChanged = JSON.stringify(manualOccasions) !== JSON.stringify(savedOccasions);
        const canReorderOccasions = expanded && !disabled && manualOccasions.length > 1;
        function moveOccasion(source: string, target: string): void {
            if (!canReorderOccasions) return;
            const next = reorderManualOccasions(manualOccasions, source, target);
            if (next !== manualOccasions) onOccasionsChange(reading, next);
        }
        function addOccasion(): void {
            const label = newOccasion.trim();
            if (disabled || !label || label.length > 120 || manualOccasions.length >= 100
                || [...reading.occassions, ...manualOccasions].some(item => item.toLowerCase() === label.toLowerCase())) return;
            onOccasionsChange(reading, [...manualOccasions, label]);
            setNewOccasion('');
        }
        const locked = reading.locked;

        return (
            <div ref={result} id={readingAdjustmentAnchor(reading)} className="reading-result" tabIndex={-1}>
                <div className="reading-result-head">
                        <div
                            className="result-heading"
                            onClick={() => setExpanded((previous) => !previous)}
                        >
                            <div className="result-info">
                                <div className="result-title-row">
                                    <button type="button" className="parsha-lock-btn"
                                        aria-label={`${locked ? 'Unlock' : 'Lock'} ${reading.desc}`}
                                        aria-pressed={locked}
                                        disabled={disabled}
                                        onClick={(event) => {
                                            event.stopPropagation();
                                            onLockChange(reading, !locked);
                                        }}>
                                        {locked ? <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M256 160L256 224L384 224L384 160C384 124.7 355.3 96 320 96C284.7 96 256 124.7 256 160zM192 224L192 160C192 89.3 249.3 32 320 32C390.7 32 448 89.3 448 160L448 224C483.3 224 512 252.7 512 288L512 512C512 547.3 483.3 576 448 576L192 576C156.7 576 128 547.3 128 512L128 288C128 252.7 156.7 224 192 224z"/></svg>
                                        : <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M416 160C416 124.7 444.7 96 480 96C515.3 96 544 124.7 544 160L544 192C544 209.7 558.3 224 576 224C593.7 224 608 209.7 608 192L608 160C608 89.3 550.7 32 480 32C409.3 32 352 89.3 352 160L352 224L192 224C156.7 224 128 252.7 128 288L128 512C128 547.3 156.7 576 192 576L448 576C483.3 576 512 547.3 512 512L512 288C512 252.7 483.3 224 448 224L416 224L416 160z"/></svg>
                                        }
                                    </button>

                                    <span className="result-name">{reading.desc}</span>
                                    
                                </div>

                                <div style={{ display: "flex", flexDirection: "row"}}>
                                    <span className="result-greg-date">{reading.gregDate}</span>
                                    <span className="result-heb-date">{reading.hDate}</span>
                                </div>

                                <span className="result-occassions">
                                    {reading.occassions.map((o: string, index) => <span key={index} className="result-occassion">{o}</span>)}
                                    {manualOccasions.map(label => (
                                        <span key={label}
                                            className={`result-occassion manual-occasion-tag${draggedOccasion === label ? ' is-dragging' : ''}${dropTarget === label ? ' is-drop-target' : ''}`}
                                            draggable={canReorderOccasions}
                                            tabIndex={canReorderOccasions ? 0 : undefined}
                                            title={canReorderOccasions ? 'Drag to reorder, or use Alt + Left/Right Arrow' : undefined}
                                            onDragStart={event => {
                                                if (!canReorderOccasions || (event.target instanceof Element && event.target.closest('button'))) {
                                                    event.preventDefault();
                                                    return;
                                                }
                                                event.stopPropagation();
                                                event.dataTransfer.effectAllowed = 'move';
                                                event.dataTransfer.setData('text/plain', label);
                                                setDraggedOccasion(label);
                                            }}
                                            onDragOver={event => {
                                                if (!canReorderOccasions || draggedOccasion === null || draggedOccasion === label) return;
                                                event.preventDefault();
                                                event.stopPropagation();
                                                event.dataTransfer.dropEffect = 'move';
                                                setDropTarget(label);
                                            }}
                                            onDragLeave={event => {
                                                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null);
                                            }}
                                            onDrop={event => {
                                                if (!canReorderOccasions || draggedOccasion === null) return;
                                                event.preventDefault();
                                                event.stopPropagation();
                                                moveOccasion(draggedOccasion, label);
                                                setDraggedOccasion(null);
                                                setDropTarget(null);
                                            }}
                                            onDragEnd={() => { setDraggedOccasion(null); setDropTarget(null); }}
                                            onKeyDown={event => {
                                                if (event.target !== event.currentTarget || !canReorderOccasions || !event.altKey
                                                    || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
                                                event.preventDefault();
                                                event.stopPropagation();
                                                const index = manualOccasions.indexOf(label);
                                                const target = manualOccasions[index + (event.key === 'ArrowLeft' ? -1 : 1)];
                                                if (target !== undefined) moveOccasion(label, target);
                                            }}>

                                            {canReorderOccasions && <svg className="occasion-drag-icon" aria-hidden="true" viewBox="0 0 10 16">
                                                <circle cx="2" cy="2" r="1.5" />
                                                <circle cx="8" cy="2" r="1.5" />
                                                <circle cx="2" cy="8" r="1.5" />
                                                <circle cx="8" cy="8" r="1.5" />
                                                <circle cx="2" cy="14" r="1.5" />
                                                <circle cx="8" cy="14" r="1.5" />
                                            </svg>}
                                            {label}
                                            {expanded && <button type="button" className="occasion-add-btn occasion-remove-btn"
                                                aria-label={`Remove ${label}`} disabled={disabled}
                                                onClick={event => {
                                                    event.stopPropagation();
                                                    onOccasionsChange(reading, manualOccasions.filter(item => item !== label));
                                                }}>
                                                <svg aria-hidden="true" viewBox="0 0 640 640">
                                                    <path d="M232.7 69.9C237.1 56.8 249.3 48 263.1 48L377 48C390.8 48 403 56.8 407.4 69.9L416 96L512 96C529.7 96 544 110.3 544 128C544 145.7 529.7 160 512 160L128 160C110.3 160 96 145.7 96 128C96 110.3 110.3 96 128 96L224 96L232.7 69.9zM128 208L512 208L512 512C512 547.3 483.3 576 448 576L192 576C156.7 576 128 547.3 128 512L128 208zM216 272C202.7 272 192 282.7 192 296L192 488C192 501.3 202.7 512 216 512C229.3 512 240 501.3 240 488L240 296C240 282.7 229.3 272 216 272zM320 272C306.7 272 296 282.7 296 296L296 488C296 501.3 306.7 512 320 512C333.3 512 344 501.3 344 488L344 296C344 282.7 333.3 272 320 272zM424 272C410.7 272 400 282.7 400 296L400 488C400 501.3 410.7 512 424 512C437.3 512 448 501.3 448 488L448 296C448 282.7 437.3 272 424 272z" />
                                                </svg>
                                            </button>}
                                        </span>
                                    ))}
                                </span>
                            </div>

                            <span className="result-readers">
                                <span className="result-available-total">{reading.readers.filter((r, index) => !r && Boolean(reading.psukim[index]) && reading.psukim[index] !== "null" && !locked && !reading.lockedArr[index]).length}</span>
                                Aliyot<br></br>available
                            </span>

                            <span className="result-readers">
                                <span className="result-reader-total">{reading.readers.filter((r, index) => r != null && Boolean(reading.psukim[index]) && reading.psukim[index] !== "null").length}</span>
                                Registered<br></br>readers
                            </span>

                            <button type="button" className="result-toggle-icon"
                                aria-expanded={expanded}
                                aria-label={`${expanded ? 'Collapse' : 'Expand'} ${reading.desc}`}>
                                { !expanded ? <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    viewBox="0 0 640 640">
                                    <path d="M297.4 470.6C309.9 483.1 330.2 483.1 342.7 470.6L534.7 278.6C547.2 266.1 547.2 245.8 534.7 233.3C522.2 220.8 501.9 220.8 489.4 233.3L320 402.7L150.6 233.4C138.1 220.9 117.8 220.9 105.3 233.4C92.8 245.9 92.8 266.2 105.3 278.7L297.3 470.7z"/></svg>
                                : <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    viewBox="0 0 640 640">
                                    <path d="M297.4 169.4C309.9 156.9 330.2 156.9 342.7 169.4L534.7 361.4C547.2 373.9 547.2 394.2 534.7 406.7C522.2 419.2 501.9 419.2 489.4 406.7L320 237.3L150.6 406.6C138.1 419.1 117.8 419.1 105.3 406.6C92.8 394.1 92.8 373.8 105.3 361.3L297.3 169.3z"/></svg>
                                }
                            </button>
                        </div>

                        {expanded ? <>
                            <div className="divider" style={{ width: "97%", margin: "10px"}}></div>
                            <div className="reading-adjustment-controls">
                                <div className="add-occassions">
                                    <span>Add an Occassion:</span>
                                    <div className="result-occassion occasion-input-tag">
                                        <input
                                            type="text"
                                            aria-label="Add an occasion"
                                            placeholder="e.g. Josh Cohen's Bar Mitzvah"
                                            value={newOccasion}
                                            maxLength={120}
                                            disabled={disabled}
                                            onKeyDown={event => {
                                                if (event.key === 'Enter') {
                                                    event.preventDefault();
                                                    event.stopPropagation();
                                                    if (!event.nativeEvent.isComposing) addOccasion();
                                                }
                                            }}
                                            onChange={(event) => setNewOccasion(event.currentTarget.value)}
                                        />
                                        <button
                                            type="button"
                                            className="occasion-add-btn"
                                            aria-label="Add occasion"
                                            disabled={disabled || !newOccasion.trim()}
                                            onClick={addOccasion}>
                                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M352 128C352 110.3 337.7 96 320 96C302.3 96 288 110.3 288 128L288 288L128 288C110.3 288 96 302.3 96 320C96 337.7 110.3 352 128 352L288 352L288 512C288 529.7 302.3 544 320 544C337.7 544 352 529.7 352 512L352 352L512 352C529.7 352 544 337.7 544 320C544 302.3 529.7 288 512 288L352 288L352 128z"/></svg>
                                        </button>
                                    </div>
                                    <button type="button" className="settings-field-reset" tabIndex={-1}
                                        aria-label="Reset occasions to last saved value" disabled={disabled || (!newOccasion && !occasionsChanged)}
                                        onClick={() => {
                                            setNewOccasion('');
                                            onOccasionsChange(reading, [...savedOccasions]);
                                        }}>Reset</button>
                                </div>
                                {reading.aliyahOptions && <div className="reading-aliyot-control">
                                    <label htmlFor={countInputId}>Adjust Aliyot:</label>
                                    <div className="settings-aliyot-control">
                                        <input id={countInputId} type="number" min="1" max={maxAliyot} step="1"
                                            value={reading.aliyahCount} disabled={disabled}
                                            onChange={event => updateAliyot(Number(event.currentTarget.value))} />
                                        <div className="slide-container">
                                            <input type="range" min="1" max={maxAliyot} step="1"
                                                value={reading.aliyahCount} className="slider" disabled={disabled}
                                                aria-label={`Aliyot for ${reading.desc} (${reading.gregDate})`}
                                                onChange={event => updateAliyot(Number(event.currentTarget.value))} />
                                            <div className="slider-labels" aria-hidden="true">
                                                {Array.from({ length: maxAliyot }, (_, index) => index + 1).map(value =>
                                                    <span className="slider-tick" key={value}><span>{value}</span></span>)}
                                            </div>
                                        </div>
                                    </div>
                                    <button type="button" className="settings-field-reset" tabIndex={-1}
                                        aria-label="Reset aliyot to schedule rule"
                                        disabled={disabled || reading.aliyahCount === reading.defaultAliyahCount}
                                        onClick={() => onCountChange(reading, null)}>Reset</button>
                                </div>}
                            </div>
                            <div className="parsha">
                                {reading.psukim.map((p: string, index) =>
                                        p && p !== "null" ?
                                            <AdminAliyah
                                                key={index}
                                                parshaId={reading.id}
                                                readingName={reading.desc}
                                                a={index+1}
                                                psukim={p}
                                                verseCount={reading.verseCounts[index]}
                                                note={reading.aliyahNotes?.[index] ?? ''}
                                                noteDisabled={disabled}
                                                onNoteChange={note => onNoteChange(reading, index + 1, note)}
                                                noteScope={noteApplications[readingNoteKey(reading, index + 1)]?.scope}
                                                onApplyNote={(note, scope) => onApplyNoteScope(reading, index + 1, note, scope)}
                                                locked={locked || reading.lockedArr[index]}
                                                disabled={disabled || locked}
                                                readerDisabled={disabled}
                                                users={users}
                                                onAssignReader={reader => onReaderChange(reading, index + 1, reader)}
                                                onAssignGuest={guest => onGuestChange(reading, index + 1, guest)}
                                                onToggleLock={() => onLockChange(reading, !reading.lockedArr[index], index + 1)}
                                                available={!(reading.readers[index] || locked || reading.lockedArr[index])}
                                                reader={reading.readers[index]}
                                            ></AdminAliyah> : null
                                    )}
                            </div>

                            </> : null}
            </div>
        </div>
    )
}
