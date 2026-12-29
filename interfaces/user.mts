import type { SignificantPortion } from './significantPortions.mts';

export interface UserReading {
    dateString: string;
    desc: string;
    aliyah: number;
    // Resolved dates and verse details are included by the user profile endpoint.
    gregDate?: string | null;
    hDate?: string | null;
    psukim?: string | null;
    verseCount?: number | null;
}

export interface StarredReading extends UserReading {
    shulId: string;
    shulName: string;
}

export interface ShulMembership {
    shulId: string;
    shulName: string;
    code: string;
    role: 'member' | 'admin' | 'guest';
    frozen: boolean;
    pictureUrl?: string;
}

export interface User {
    id: string;
    shulId: string | null;
    firstName: string;
    lastName: string;
    hebrewName: string;
    email: string;
    phone: string;
    role: 'member' | 'admin' | 'guest';
    frozen: boolean;
    title: string;
    pictureUrl?: string;
    settings: Record<string, unknown> & { significantPortions?: SignificantPortion[] };
    // Derived from saved assignments; never includes nested reader profiles.
    assignedReadings: UserReading[];
}

export type ShulUser = Pick<User, 'id' | 'firstName' | 'lastName' | 'email' | 'role' | 'title' | 'pictureUrl' | 'assignedReadings'> & {
    frozen?: boolean;
    // Guests of a private shul only learn that the aliyah is taken, not by whom.
    unavailable?: boolean;
};

export interface GuestReading extends UserReading {
    registrationType: 'guest';
    shulId: string;
    shulName: string;
    reader: Omit<ShulUser, 'email'>;
}

export type UserViewProfile = Pick<User, 'id' | 'firstName' | 'lastName' | 'hebrewName' | 'title' | 'pictureUrl' | 'role' | 'assignedReadings'> & {
    shulName: string;
    assignedReadingCount: number;
};
