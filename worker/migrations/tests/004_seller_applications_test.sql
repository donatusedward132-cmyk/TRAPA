-- Isolated smoke test for seller-application intake schema.
BEGIN;
INSERT INTO trapa_seller_applications
  (business_name, contact_email, country_code, city, category, description)
VALUES
  ('TRAPA Schema Test', 'schema-test@example.invalid', 'ZA', 'Durban', 'Retail',
   'A test business description long enough for schema validation.');
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM trapa_seller_applications
    WHERE contact_email = 'schema-test@example.invalid'
      AND application_status = 'pending_review'
  ) THEN RAISE EXCEPTION 'seller application was not stored in pending review'; END IF;
  BEGIN
    INSERT INTO trapa_seller_applications
      (business_name, contact_email, country_code, city, category, description)
    VALUES ('Bad', 'bad@example.invalid', 'ZAF', 'X', 'A', 'too short');
    RAISE EXCEPTION 'invalid seller application unexpectedly passed constraints';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END $$;
DELETE FROM trapa_seller_applications WHERE contact_email = 'schema-test@example.invalid';
ROLLBACK;
