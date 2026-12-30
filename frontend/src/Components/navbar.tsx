import React from "react";
import type { User } from "../api.js";
import { AccountMenu } from "./accountMenu.tsx";

function Navbar({ user, loading, selectedShulId }: { user: User | null; loading: boolean; selectedShulId?: string }): React.JSX.Element {
    const shulId = selectedShulId ?? user?.shulId ?? new URLSearchParams(window.location.search).get('shul');
    const homeUrl = shulId ? `/?${new URLSearchParams({ shul: shulId })}` : '/';
    return (
        <nav className="navbar navbar-expand-lg">
            <div className="container-fluid">
                <span>
                    <a className="navbar-brand" href={homeUrl}>Gabbai</a>
                    <span className="vert-divider"></span>
                    <span className="dashboard-label">{user && !user.shulId ? 'My Account' : 'Dashboard'}</span>
                </span>

                <button type="button" className="alpha-btn">Alpha</button>
                <button className="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-tager="#nabarNavAltMarkup" aria-controls="navbarNavAltMarkup" aria-label="Toggle navigation">
                    <span className="navbar-toggler-icon"></span>
                </button>

                <div className="collapse navbar-collapse" id="navbarNavAltMarkup">
                </div>

                <AccountMenu user={user} loading={loading} />
            </div>
        </nav>
    );
}

export default Navbar;
