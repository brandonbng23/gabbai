import { ProfilePicture } from './profilePicture.tsx';

export function ShulIdentity({ name, pictureUrl, code, href, tags = [] }: {
    name: string;
    pictureUrl?: string;
    code?: string;
    href?: string;
    tags?: string[];
}) {
    return <div className="my-shul-identity">
        <ProfilePicture src={pictureUrl} name={name} square />
        <div>
            <div className="shul-name-row">
                <h1>{href ? <a className="shul-name-link" href={href}>{name}</a> : name}</h1>
                {tags.length > 0 && <ul className="shul-schedule-tags" aria-label="Schedule details">
                    {tags.map(tag => <li key={tag}>{tag}</li>)}
                </ul>}
            </div>
            {code && <span className="my-shul-code">Shul code <strong>{code}</strong></span>}
        </div>
    </div>;
}
