-- TRAPA Digital Entrepreneurs category family.
-- Additive seed data only: no businesses, users, fees, subscriptions or payments are created.
-- Apply only after migration 003_global_business_marketplace.sql has been reviewed and applied.

BEGIN;

WITH parent AS (
  INSERT INTO trapa_business_categories
    (parent_id, slug, name, description, is_active, sort_order)
  VALUES
    (NULL, 'digital-entrepreneurs', 'Digital Entrepreneurs',
     'A global directory for people and businesses offering legitimate digital skills and technology services.',
     TRUE, 80)
  ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    is_active = TRUE,
    sort_order = EXCLUDED.sort_order
  RETURNING id
)
INSERT INTO trapa_business_categories
  (parent_id, slug, name, description, is_active, sort_order)
SELECT parent.id, category.slug, category.name, category.description, TRUE, category.sort_order
FROM parent
CROSS JOIN (VALUES
  ('web-development', 'Web Development', 'Websites, web applications and e-commerce development.', 1),
  ('software-development', 'Software Development', 'Custom software, mobile apps and business tools.', 2),
  ('graphic-design', 'Graphic Design', 'Brand identity, logos, layouts and digital design services.', 3),
  ('digital-marketing', 'Digital Marketing', 'Search, social media, content promotion and campaign services.', 4),
  ('video-editing', 'Video Editing', 'Editing, motion graphics and post-production services.', 5),
  ('data-analysis', 'Data Analysis', 'Data cleaning, reporting, dashboards and analytics services.', 6),
  ('it-support', 'IT Support', 'Legitimate technical support, setup and maintenance services.', 7),
  ('content-creation', 'Content Creation', 'Writing, photography, audio and other original digital content.', 8),
  ('virtual-assistance', 'Virtual Assistance', 'Remote administrative and business support services.', 9),
  ('online-tutoring', 'Online Tutoring', 'Remote teaching, skills training and educational services.', 10)
) AS category(slug, name, description, sort_order)
ON CONFLICT (slug) DO UPDATE SET
  parent_id = EXCLUDED.parent_id,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  is_active = TRUE,
  sort_order = EXCLUDED.sort_order;

COMMIT;
