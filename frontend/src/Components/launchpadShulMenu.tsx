import { useEffect, useId, useRef, useState } from 'react';
import { ProfilePicture } from './profilePicture.tsx';

export function LaunchpadShulMenu({ shulId, name, pictureUrl, signedIn = false }: { shulId: string; name: string; pictureUrl?: string; signedIn?: boolean }) {
    const [open, setOpen] = useState(false);
    const container = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const menu = useRef<HTMLDivElement>(null);
    const id = useId();

    useEffect(() => {
        if (!open) return;
        menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
        function closeOutside(event: PointerEvent) {
            if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false);
        }
        document.addEventListener('pointerdown', closeOutside);
        return () => document.removeEventListener('pointerdown', closeOutside);
    }, [open]);

    return <div ref={container} className="launchpad-shul-menu"
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
        onKeyDown={event => {
            if (event.key === 'Escape') { event.preventDefault(); setOpen(false); trigger.current?.focus(); }
            if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
                event.preventDefault();
                if (!open) { setOpen(true); return; }
                const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
                const current = items.indexOf(document.activeElement as HTMLElement);
                const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
                    : (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
                items[next]?.focus();
            }
        }}>
        <button ref={trigger} type="button" className="launchpad-shul-trigger" title={name}
            aria-label={`${name}: shul menu`} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
            onClick={() => setOpen(value => !value)}>
            <ProfilePicture src={pictureUrl} name={name} square />
        </button>
        {open && <div ref={menu} id={id} className="launchpad-shul-dropdown" role="menu" aria-label={name}>
            <a role="menuitem" href={`/shul?${new URLSearchParams({ shul: shulId })}`}>View Shul</a>
            <a role="menuitem" href={signedIn ? '/shuls' : '/browse'}>Switch Shuls</a>
        </div>}
    </div>;
}
