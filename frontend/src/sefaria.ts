export interface SefariaLink {
    text: string;
    url: string;
}

/** Links each passage in a reference to Sefaria.
 * Passages are separated by semicolons, and may omit the book when it is the same as
 * the previous passage's: "Joshua 3:5-3:7; 5:2-6:1; 6:27".
 */
export function getSefariaLinks(psukim: string): SefariaLink[] {
    const links: SefariaLink[] = [];
    let currentBook = '';

    for (const passage of psukim.split(';')) {
        const text = passage.trim();
        // Books use Roman numerals ("I Samuel"), so the first digit begins the verses.
        const versesStart = text.search(/\d/);
        if (versesStart === -1) continue;

        const book = text.slice(0, versesStart).trim();
        const verses = text.slice(versesStart);
        if (book) currentBook = book;

        links.push({ text, url: buildSefariaUrl(currentBook, verses) });
    }

    return links;
}

/** ("I Samuel", "1:1-2:10") becomes https://www.sefaria.org/I_Samuel.1.1-2.10 */
function buildSefariaUrl(book: string, verses: string): string {
    const bookPath = book.replaceAll(' ', '_');
    const versesPath = verses.replaceAll(' ', '').replaceAll(':', '.');
    return `https://www.sefaria.org/${bookPath}.${versesPath}`;
}
