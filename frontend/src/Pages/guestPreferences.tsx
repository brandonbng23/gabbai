import { AccessibilitySettings } from '../Components/accessibilitySettings.tsx';
import { LocalMemorySettings } from '../Components/localMemorySettings.tsx';

// Account holders have these same sections in their own preferences, at /userSettings.
export default function GuestPreferencesPage() {
    return <main className="account-page user-page">
        <header className="account-page-header"><div>
            <h1>My Preferences</h1>
            <p>Saved on this browser. <a href={`/signin?${new URLSearchParams({ next: '/userSettings' })}`}>Sign in</a> to manage your account.</p>
        </div></header>
        <div className="account-page-content">
            <div className="account-page-sections">
                <AccessibilitySettings />
                <LocalMemorySettings />
            </div>
        </div>
    </main>;
}
