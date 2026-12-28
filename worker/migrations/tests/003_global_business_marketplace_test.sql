-- Run only against a disposable PostgreSQL database after migrations 001 and 003.
-- All test rows are rolled back. Never point this script at production.

BEGIN;

DO $$
DECLARE
  test_user_id BIGINT;
  test_category_id BIGINT;
  test_business_id BIGINT;
  test_product_id BIGINT;
BEGIN
  INSERT INTO trapa_users (email)
  VALUES ('marketplace-schema-test@example.invalid')
  RETURNING id INTO test_user_id;

  INSERT INTO trapa_business_categories (slug, name)
  VALUES ('schema-test-retail', 'Schema Test Retail')
  RETURNING id INTO test_category_id;

  INSERT INTO trapa_businesses (
    owner_user_id, category_id, name, slug, description,
    country_code, city, website_url, listing_status
  ) VALUES (
    test_user_id, test_category_id, 'Schema Test Shop', 'schema-test-shop',
    'A test listing for leather bags', 'ZA', 'Durban',
    'https://example.invalid', 'draft'
  )
  RETURNING id INTO test_business_id;

  INSERT INTO trapa_business_products (
    business_id, name, slug, description, price_amount, price_currency,
    product_url, product_status
  ) VALUES (
    test_business_id, 'Leather Bag', 'leather-bag',
    'A sample product used only by this rollback test', 25.00, 'USD',
    'https://example.invalid/bag', 'draft'
  )
  RETURNING id INTO test_product_id;

  IF NOT EXISTS (
    SELECT 1 FROM trapa_businesses
    WHERE id = test_business_id
      AND search_document @@ plainto_tsquery('simple', 'leather bags')
  ) THEN
    RAISE EXCEPTION 'Business search vector did not index expected text';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM trapa_business_products
    WHERE id = test_product_id
      AND search_document @@ plainto_tsquery('simple', 'leather bag')
  ) THEN
    RAISE EXCEPTION 'Product search vector did not index expected text';
  END IF;

  -- Invalid country codes must be rejected.
  BEGIN
    INSERT INTO trapa_businesses (
      owner_user_id, name, slug, country_code
    ) VALUES (test_user_id, 'Invalid Country', 'invalid-country', 'ZZZ');
    RAISE EXCEPTION 'Expected invalid country code to fail';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- A product price must always include a valid ISO-style currency code.
  BEGIN
    INSERT INTO trapa_business_products (
      business_id, name, slug, price_amount, price_currency
    ) VALUES (test_business_id, 'Missing Currency', 'missing-currency', 10.00, NULL);
    RAISE EXCEPTION 'Expected missing price currency to fail';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- Business ownership must reference an existing TRAPA user.
  BEGIN
    INSERT INTO trapa_businesses (
      owner_user_id, name, slug, country_code
    ) VALUES (-999999, 'Orphan Business', 'orphan-business', 'ZA');
    RAISE EXCEPTION 'Expected unknown owner to fail';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
END
$$;

ROLLBACK;
