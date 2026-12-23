-- Balances could go below zero through concurrent spends. Reset those to zero,
-- then make the database refuse a negative balance.
UPDATE users SET coins_balance = 0 WHERE coins_balance IS NULL OR coins_balance < 0;
ALTER TABLE users ALTER COLUMN coins_balance SET NOT NULL;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_coins_balance_non_negative;
ALTER TABLE users ADD CONSTRAINT users_coins_balance_non_negative CHECK (coins_balance >= 0);
