-- Optional phone number a user can set on their profile (SP-27).
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(20);
