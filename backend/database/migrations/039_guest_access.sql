-- Shuls that were already private stay closed to guests, with their contact details hidden.
UPDATE shuls SET guest_contact_visible = 0 WHERE is_private = 1;
