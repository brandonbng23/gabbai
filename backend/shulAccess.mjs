// What someone may see and do at a shul. Guest-role profiles come from the guest form, so they count as guests.
export function shulAccess(database, shul, userId) {
    const membership = userId ? database.getUser(userId, shul.id) : null;
    if (membership && ['member', 'admin'].includes(membership.role)) return 'member';
    return shul.isPrivate ? shul.guestAccess : 'register';
}

// Private shuls keep their events and donation links to members.
export function showsEventsAndDonations(shul, access) {
    return access === 'member' || !shul.isPrivate;
}

// The website is included because it usually repeats the address and phone number.
export function shulForViewer(shul, access) {
    if (access === 'member') return shul;
    return { ...shul,
        ...(shul.guestContactVisible ? {} : { address: '', phone: '', email: '', websiteUrl: '', contactHidden: true }),
        // The code is what lets someone ask to join, so visiting a private shul must not reveal it.
        ...(shul.isPrivate ? { code: '', donationUrl: '', viewerAccess: access } : {}) };
}

export function eventsForViewer(events, shul, access) {
    if (!showsEventsAndDonations(shul, access)) return [];
    return access === 'member' || shul.guestContactVisible ? events : events.map(event => ({ ...event, location: '' }));
}

const unavailable = { id: '', firstName: 'Unavailable', lastName: '', role: 'member', title: '', assignedReadings: [], unavailable: true };

export function scheduleForViewer(readings, shul, access) {
    if (access === 'member') return readings;
    return readings.map(reading => ({ ...reading, readers: reading.readers.map(reader => {
        if (!reader) return reader;
        if (shul.isPrivate) return unavailable;
        const { email, ...visible } = reader;
        return visible;
    }) }));
}
