import React from 'react';
import { LinkIcon } from './linkIcon.tsx';
import { getSefariaLinks } from '../sefaria.ts';

/** Shows psukim as links to Sefaria, one for each passage. */
export function SefariaLinks({ psukim }: { psukim: string }): React.JSX.Element {
    return (
        <>
            {getSefariaLinks(psukim).map((link, index) => (
                <React.Fragment key={link.url}>
                    {index > 0 && '; '}
                    <a className="sefaria-link" href={link.url} target="_blank" rel="noopener noreferrer"><LinkIcon />{link.text}</a>
                </React.Fragment>
            ))}
        </>
    );
}
