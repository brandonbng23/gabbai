import { ProfilePicture } from './profilePicture.tsx';

export function ShulIdentity({ name, pictureUrl, code, href }: {
    name: string;
    pictureUrl?: string;
    code?: string;
    href?: string;
}) {
    return <div className="my-shul-identity">
        <ProfilePicture src={pictureUrl} name={name} square />
        <div>
            <h1>{href ? <a className="shul-name-link" href={href}>{name}</a> : name}</h1>
            {code && <span className="my-shul-code">Shul code <strong>{code}</strong></span>}
        </div>
    </div>;
}
