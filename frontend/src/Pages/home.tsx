import { AccountMenu } from '../Components/accountMenu.tsx';
import Footer from '../Components/footer.tsx';
import type { User } from '../api.js';

/** Public marketing page at /home, and at / for visitors who are not signed in. It stands apart from the app, without the dashboard navbar or sidebar. */
export default function HomePage({ user, loading }: { user: User | null; loading: boolean }) {
    return <div className="home-page app-shell-no-sidebar">
        {/* Same structure as the dashboard navbar, so the brand and account menu line up with it. */}
        <header className="navbar navbar-expand-lg">
            <div className="container-fluid">
                <span><a className="navbar-brand" href="/home">Gabbai</a></span>
                <AccountMenu user={user} loading={loading} />
            </div>
        </header>
        <main className="home-content" aria-label="Home">
            {/* Marketing content goes here. */}
        </main>
        <Footer />
    </div>;
}
