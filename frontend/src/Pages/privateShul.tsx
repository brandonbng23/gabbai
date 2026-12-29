export default function PrivateShulPage({ signedIn }: { signedIn: boolean }) {
    const next = window.location.pathname + window.location.search;
    return <main className="shul-selector-page private-shul-page">
        <header className="shul-selector-heading">
            <h1>This Shul Is Private</h1>
            <p>Only approved members can view it. To join, enter the shul’s code and wait for an administrator to approve you.</p>
        </header>
        <div className="guest-browse-actions">
            {signedIn ? <a className="guest-browse-primary" href="/shuls">Go to Your Shuls</a> : <>
                <a className="guest-browse-primary" href={`/signin?${new URLSearchParams({ next })}`}>Sign In</a>
                <a className="guest-browse-secondary" href="/signup">Create an Account</a>
            </>}
        </div>
    </main>;
}
