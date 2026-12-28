import type { ReactNode } from 'react';

export function AnalyticsEmptyState({ label = 'No data', children }: { label?: string; children: ReactNode }) {
    return <div className="analytics-empty-state">
        <span className="analytics-state-label">{label}</span>
        <span>{children}</span>
    </div>;
}

export function AnalyticsLoading({ children }: { children: ReactNode }) {
    return <div className="analytics-loading-state" role="status" aria-busy="true">
        <span className="analytics-state-label">Loading</span><span>{children}</span>
    </div>;
}

export function AnalyticsUnavailable() {
    return <span className="analytics-unavailable" title="No eligible readings to calculate coverage">Not available</span>;
}
