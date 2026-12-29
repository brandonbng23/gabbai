import SidebarItem from "./sidebar-item.jsx";
import React from "react";
import { SidebarSkeleton } from "./loadingSkeleton.tsx";
import type { User } from '../api.js';
import { scheduleHref } from '../readingAnchor.ts';

function Aside({ user, pending, selectedShulId, collapsed, onToggle }: {
    user: User | null;
    /** The account is still loading, so a missing user does not mean a guest. */
    pending: boolean;
    selectedShulId?: string;
    collapsed: boolean;
    onToggle: () => void;
}): React.JSX.Element {
    const role = !selectedShulId || selectedShulId === user?.shulId ? user?.role : undefined;
    const preferencesLabel = user ? 'Preferences' : 'My Preferences';
    const withoutShul = Boolean(user && !user.shulId && !selectedShulId);
    const shulId = selectedShulId ?? user?.shulId ?? new URLSearchParams(window.location.search).get('shul') ?? undefined;

    const items = [
        {text: "Launchpad",
         icon: <svg className="sidebar-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" aria-hidden="true">
            {/* Font Awesome Free v7.3.1 by @fontawesome - https://fontawesome.com License - https://fontawesome.com/license/free Copyright 2026 Fonticons, Inc. */}
            <path d="M192 384L88.5 384C63.6 384 48.3 356.9 61.1 335.5L114 247.3C122.7 232.8 138.3 224 155.2 224L250.2 224C326.3 95.1 439.8 88.6 515.7 99.7C528.5 101.6 538.5 111.6 540.3 124.3C551.4 200.2 544.9 313.7 416 389.8L416 484.8C416 501.7 407.2 517.3 392.7 526L304.5 578.9C283.2 591.7 256 576.3 256 551.5L256 448C256 412.7 227.3 384 192 384L191.9 384zM464 224C464 197.5 442.5 176 416 176C389.5 176 368 197.5 368 224C368 250.5 389.5 272 416 272C442.5 272 464 250.5 464 224z" />
         </svg>,
         link: shulId ? `/?${new URLSearchParams({ shul: shulId })}` : '/',
         active: ['', '/index.html'].includes(window.location.pathname.replace(/\/$/, '')),
        },
        {text: "Schedule",
         icon: (
            <svg className="sidebar-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M224 64C241.7 64 256 78.3 256 96L256 128L384 128L384 96C384 78.3 398.3 64 416 64C433.7 64 448 78.3 448 96L448 128L480 128C515.3 128 544 156.7 544 192L544 480C544 515.3 515.3 544 480 544L160 544C124.7 544 96 515.3 96 480L96 192C96 156.7 124.7 128 160 128L192 128L192 96C192 78.3 206.3 64 224 64zM224 320C206.3 320 192 334.3 192 352L192 416C192 433.7 206.3 448 224 448L288 448C305.7 448 320 433.7 320 416L320 352C320 334.3 305.7 320 288 320L224 320z"/></svg>
         ),
         link: scheduleHref(shulId),
         active: window.location.pathname.replace(/\/$/, '') === '/schedule',
        },
        {text: user && (!selectedShulId || selectedShulId === user.shulId) ? "My Shul" : "Shul",
         icon: (
            <svg className="sidebar-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 576 512"><path d="M16 80c0-35.3 28.7-64 64-64s64 28.7 64 64l0 32-128 0 0-32zm0 368l0-288 128 0 126.2-84.2c10.7-7.2 24.8-7.2 35.5 0l126.2 84.2 128 0 0 288c0 35.3-28.7 64-64 64L80 512c-35.3 0-64-28.7-64-64zM560 112l-128 0 0-32c0-35.3 28.7-64 64-64s64 28.7 64 64l0 32zM224 384l0 80 128 0 0-80c0-35.3-28.7-64-64-64s-64 28.7-64 64zm64-152a40 40 0 1 0 0-80 40 40 0 1 0 0 80z"/></svg>
         ),
         link: shulId ? `/shul?${new URLSearchParams({ shul: shulId })}` : '/shul',
         active: window.location.pathname.replace(/\/$/, '') === '/shul',
        },
        {text: "My Readings",
         icon: (
            <svg className="sidebar-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512"><path d="M352 512L32 512c-17.7 0-32-14.3-32-32s14.3-32 32-32l0-66.7C13.4 374.7 0 356.9 0 336L0 48C0 21.5 21.5 0 48 0L352 0c53 0 96 43 96 96l0 320c0 53-43 96-96 96zm32-96c0-17.7-14.3-32-32-32l-256 0 0 64 256 0c17.7 0 32-14.3 32-32zM113.9 229c-1.2 2-1.9 4.2-1.9 6.6 0 6.9 5.6 12.5 12.5 12.5l56.9 0 30.5 49.2c2.6 4.2 7.2 6.8 12.2 6.8s9.6-2.6 12.2-6.8l30.5-49.2 56.9 0c6.9 0 12.5-5.6 12.5-12.5 0-2.3-.6-4.6-1.9-6.6l-27.8-45 27.8-45c1.2-2 1.9-4.2 1.9-6.6 0-6.9-5.6-12.5-12.5-12.5l-56.9 0-30.5-49.2C233.6 66.6 229 64 224 64s-9.6 2.6-12.2 6.8l-30.5 49.2-56.9 0c-6.9 0-12.5 5.6-12.5 12.5 0 2.3 .6 4.6 1.9 6.6l27.8 45-27.8 45z"/></svg>
         ),
         link: user ? '/userReadings' : '/guest-readings',
         active: window.location.pathname.replace(/\/$/, '') === (user ? '/userReadings' : '/guest-readings'),
        },
        {text: "My Messages",
         icon: (
            <svg className="sidebar-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M112 128C85.5 128 64 149.5 64 176C64 191.1 71.1 205.3 83.2 214.4L291.2 370.4C308.3 383.2 331.7 383.2 348.8 370.4L556.8 214.4C568.9 205.3 576 191.1 576 176C576 149.5 554.5 128 528 128L112 128zM64 260L64 448C64 483.3 92.7 512 128 512L512 512C547.3 512 576 483.3 576 448L576 260L377.6 408.8C343.5 434.4 296.5 434.4 262.4 408.8L64 260z"/></svg>
         ),
         link: "/messages",
         active: window.location.pathname.replace(/\/$/, '') === '/messages',
        }
    ]
    if (!user?.shulId) items.push({ text: user ? 'Browse Shuls' : 'Find a Shul', link: '/browse',
        active: window.location.pathname.replace(/\/$/, '') === '/browse',
        icon: <svg className="sidebar-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" aria-hidden="true">
            {/* Font Awesome Free v7.3.1 by @fontawesome - https://fontawesome.com License - https://fontawesome.com/license/free Copyright 2026 Fonticons, Inc. */}
            <path d="M480 272C480 317.9 465.1 360.3 440 394.7L566.6 521.4C579.1 533.9 579.1 554.2 566.6 566.7C554.1 579.2 533.8 579.2 521.3 566.7L394.7 440C360.3 465.1 317.9 480 272 480C157.1 480 64 386.9 64 272C64 157.1 157.1 64 272 64C386.9 64 480 157.1 480 272zM272 416C351.5 416 416 351.5 416 272C416 192.5 351.5 128 272 128C192.5 128 128 192.5 128 272C128 351.5 192.5 416 272 416z" />
        </svg> });

    return (
            <aside className="sidebar" id="app-sidebar" aria-label="Main navigation" aria-busy={pending}>
                <button type="button" className="sidebar-toggle" onClick={onToggle}
                    aria-expanded={!collapsed} aria-controls="app-sidebar"
                    aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
                    <svg width="16" height="16" viewBox="0 0 640 640" fill="currentColor" aria-hidden="true">
                        <path d="M297.4 169.4C309.9 156.9 330.2 156.9 342.7 169.4L534.7 361.4C547.2 373.9 547.2 394.2 534.7 406.7C522.2 419.2 501.9 419.2 489.4 406.7L320 237.3L150.6 406.6C138.1 419.1 117.8 419.1 105.3 406.6C92.8 394.1 92.8 373.8 105.3 361.3L297.3 169.3z" />
                    </svg>
                    <span className="sidebar-text">Collapse</span>
                </button>
                <div className="sidebar-top">
                        {pending ? <SidebarSkeleton count={5} /> : items.filter(i => (!withoutShul || !['My Shul', 'Schedule'].includes(i.text))
                            && (Boolean(user) || !['/userReadings', '/messages'].includes(i.link))).map(i => (
                            <SidebarItem key={i.text} text={i.text} icon={i.icon} link={i.link} active={i.active} />
                        ))}
                </div>

                <div className="sidebar-bottom">
                    <>
                        <div className="divider"></div>

                        {role === "admin" && user?.shulId ? <div className="sidebar-item mx-2">
                            <a className="icon-link sidebar-bottom-link" href="/shulManagement"
                                aria-label="Manage Shul" title="Manage Shul"
                                aria-current={['/shulManagement', '/shulSettings'].includes(window.location.pathname.replace(/\/$/, '')) ? 'page' : undefined}>
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M102.8 57.3C108.2 51.9 116.6 51.1 123 55.3L241.9 134.5C250.8 140.4 256.1 150.4 256.1 161.1L256.1 210.7L346.9 301.5C380.2 286.5 420.8 292.6 448.1 320L574.2 446.1C592.9 464.8 592.9 495.2 574.2 514L514.1 574.1C495.4 592.8 465 592.8 446.2 574.1L320.1 448C292.7 420.6 286.6 380.1 301.6 346.8L210.8 256L161.2 256C150.5 256 140.5 250.7 134.6 241.8L55.4 122.9C51.2 116.6 52 108.1 57.4 102.7L102.8 57.3zM247.8 360.8C241.5 397.7 250.1 436.7 274 468L179.1 563C151 591.1 105.4 591.1 77.3 563C49.2 534.9 49.2 489.3 77.3 461.2L212.7 325.7L247.9 360.8zM416.1 64C436.2 64 455.5 67.7 473.2 74.5C483.2 78.3 485 91 477.5 98.6L420.8 155.3C417.8 158.3 416.1 162.4 416.1 166.6L416.1 208C416.1 216.8 423.3 224 432.1 224L473.5 224C477.7 224 481.8 222.3 484.8 219.3L541.5 162.6C549.1 155.1 561.8 156.9 565.6 166.9C572.4 184.6 576.1 203.9 576.1 224C576.1 267.2 558.9 306.3 531.1 335.1L482 286C448.9 253 403.5 240.3 360.9 247.6L304.1 190.8L304.1 161.1L303.9 156.1C303.1 143.7 299.5 131.8 293.4 121.2C322.8 86.2 366.8 64 416.1 63.9z"/></svg>
                                <span className="sidebar-text">Manage Shul</span>
                            </a>
                        </div> : null}

                        {pending ? <SidebarSkeleton count={1} /> : <div className="sidebar-item mx-2">
                            <a className="icon-link sidebar-bottom-link" href={user ? '/userSettings' : '/guest-preferences'}
                                aria-label={preferencesLabel} title={preferencesLabel}
                                aria-current={['/userSettings', '/guest-preferences'].includes(window.location.pathname.replace(/\/$/, '')) ? 'page' : undefined}>
                                <svg className="sidebar-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M256.5 72C322.8 72 376.5 125.7 376.5 192C376.5 258.3 322.8 312 256.5 312C190.2 312 136.5 258.3 136.5 192C136.5 125.7 190.2 72 256.5 72zM226.7 368L286.1 368L287.6 368C274.7 394.8 279.8 426.2 299.1 447.5C278.9 469.8 274.3 503.3 289.7 530.9L312.2 571.3C313.1 572.9 314.1 574.5 315.1 576L78.1 576C61.7 576 48.4 562.7 48.4 546.3C48.4 447.8 128.2 368 226.7 368zM432.6 311.6C432.6 298.3 443.3 287.6 456.6 287.6L504.6 287.6C517.9 287.6 528.6 298.3 528.6 311.6L528.6 317.7C528.6 336.6 552.7 350.5 569.1 341.1L574.1 338.2C585.7 331.5 600.6 335.6 607.1 347.3L629.5 387.5C635.7 398.7 632.1 412.7 621.3 419.5L616.6 422.4C600.4 432.5 600.4 462.3 616.6 472.5L621.2 475.4C632 482.2 635.7 496.2 629.5 507.4L607 547.8C600.5 559.5 585.6 563.7 574 556.9L569.1 554C552.7 544.5 528.6 558.5 528.6 577.4L528.6 583.5C528.6 596.8 517.9 607.5 504.6 607.5L456.6 607.5C443.3 607.5 432.6 596.8 432.6 583.5L432.6 577.6C432.6 558.6 408.4 544.6 391.9 554.1L387.1 556.9C375.5 563.6 360.7 559.5 354.1 547.8L331.5 507.4C325.3 496.2 328.9 482.1 339.8 475.3L344.2 472.6C360.5 462.5 360.5 432.5 344.2 422.4L339.7 419.6C328.8 412.8 325.2 398.7 331.4 387.5L353.9 347.2C360.4 335.5 375.3 331.4 386.8 338.1L391.6 340.9C408.1 350.4 432.3 336.4 432.3 317.4L432.3 311.5zM532.5 447.8C532.5 419.1 509.2 395.8 480.5 395.8C451.8 395.8 428.5 419.1 428.5 447.8C428.5 476.5 451.8 499.8 480.5 499.8C509.2 499.8 532.5 476.5 532.5 447.8z"/></svg>
                                <span className="sidebar-text">{preferencesLabel}</span>
                            </a>
                        </div>}
                    </>
                </div>
            </aside> 
    )
}

export default Aside;
