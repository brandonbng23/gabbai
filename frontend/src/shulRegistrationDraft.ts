export type ShulRegistrationDraft = { shulName: string; shulAddress: string };
const draftKey = 'gabbai-shul-registration';

export function saveShulRegistrationDraft(storage: Pick<Storage, 'setItem'>, input: ShulRegistrationDraft): void {
    // Carry only congregation details through sign-in; never store account credentials.
    storage.setItem(draftKey, JSON.stringify({ shulName: input.shulName.trim(), shulAddress: input.shulAddress.trim() }));
}

export function loadShulRegistrationDraft(storage: Pick<Storage, 'getItem'>): ShulRegistrationDraft | null {
    try {
        const value = JSON.parse(storage.getItem(draftKey) ?? 'null');
        if (!value || typeof value.shulName !== 'string' || !value.shulName.trim() || value.shulName.length > 254
            || typeof value.shulAddress !== 'string' || value.shulAddress.length > 254) return null;
        return { shulName: value.shulName.trim(), shulAddress: value.shulAddress.trim() };
    } catch { return null; }
}

export function clearShulRegistrationDraft(storage: Pick<Storage, 'removeItem'>): void {
    storage.removeItem(draftKey);
}
