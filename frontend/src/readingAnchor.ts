export function readingAnchor(reading: { dateString: string; desc: string }): string {
    return `reading-${reading.dateString}-${encodeURIComponent(reading.desc)}`;
}

export function scheduleHref(shulId?: string): string {
    return shulId ? `/schedule?${new URLSearchParams({ shul: shulId })}` : '/schedule';
}

export function readingScheduleHref(reading: { dateString: string; desc: string }, shulId?: string): string {
    return `${scheduleHref(shulId)}#${encodeURIComponent(readingAnchor(reading))}`;
}

export function readingAdjustmentAnchor(reading: { dateString: string; desc: string }): string {
    return `adjustment-${readingAnchor(reading)}`;
}
