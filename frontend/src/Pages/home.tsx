import Footer from '../Components/footer.tsx';
import type { User } from '../api.js';

/** Public marketing page at /home. It stands apart from the app, without the dashboard navbar or sidebar. */
export default function HomePage({ user, loading }: { user: User | null; loading: boolean }) {
    return <div className="home-page app-shell-no-sidebar">
        <header className="navbar home-header">
            <a className="navbar-brand" href="/home">Gabbai</a>
            {/* A missing user may still turn out to be signed in. */}
            {!loading && <a className="home-header-link" href={user ? '/' : '/signin'}>{user ? 'Dashboard' : 'Sign in'}</a>}
        </header>
        <main className="home-content" aria-label="Home">
            {/* Marketing content goes here. */}
        </main>
        <Footer />
    </div>;
}
