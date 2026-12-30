import React from "react";


function Footer(): React.JSX.Element {
    return (
        <footer className="footer"> 
            <div className="footer-text">
                <span className="copyright">Copyright © 2026 Brandon N. Goldberg. All rights reserved.</span>
                <span className="footer-links-span">
                    <a className="footer-link" href="/home">About Gabbai</a>
                    <a className="footer-link" href="#">Version 0.0.0</a>
                    <a className="footer-link" href="#">Acknowledgments</a>
                    <a className="footer-link" href="#">Feedback</a>
                    <a className="footer-link" href="#">Privacy</a>
                </span>
            </div>
        </footer>
    )
}

export default Footer;