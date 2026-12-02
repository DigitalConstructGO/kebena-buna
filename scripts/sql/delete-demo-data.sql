-- Removes the demo data the seed left in the production database, so the site goes live empty of
-- fake orders, customers, tickets, events, products and stock.
--
-- KEPT: staff accounts, roles and permissions; settings, languages, locations, opening hours,
-- holidays, tax rates, audiences; site text, pages, posts, the assistant's knowledge entries,
-- media and message templates; the audit log; regions, stations, varieties, certifications;
-- catalog lookups (categories, bag sizes, roasts, grinds, packaging); delivery zones, areas and
-- couriers; wholesale tiers; bank accounts; membership and subscription plans; general ticket
-- types and their prices; slot templates; experiences (bookables) and their weekly schedules.
-- Future visit days and booking sessions stay, with their counters reset to zero.
--
-- Uploaded files (product photos, panoramas, receipts) are not touched; only the rows go.
--
-- Back up first:  mariadb-dump --single-transaction <db> > before-cleanup.sql
-- Then run:       mariadb <db> < delete-demo-data.sql
-- Foreign key checks stay on and it all runs in one transaction: if any statement fails, the
-- client stops and nothing is committed.

START TRANSACTION;

-- 360° tour
DELETE FROM tour_hotspot;
DELETE FROM tour_scene;

-- Site assistant chats, inbox messages, outgoing messages, payment webhooks
DELETE FROM ai_message;
DELETE FROM ai_conversation;
DELETE FROM workflow_history;
DELETE FROM staff_assignment;
DELETE FROM notification;
DELETE FROM webhook_event;

-- Tickets and bookings
DELETE FROM ticket_scan;
DELETE FROM ticket_change;
DELETE FROM booking;
DELETE FROM form_submission;
DELETE FROM ticket;

-- Payments, refunds, discounts
DELETE FROM refund_line;
DELETE FROM refund;
DELETE FROM discount_redemption;
DELETE FROM payment;

-- Subscriptions and memberships (orders and memberships point at each other)
DELETE FROM subscription_delivery;
DELETE FROM subscription_bundle;
DELETE FROM subscription;
UPDATE orders SET membership_id = NULL;
UPDATE membership SET renews_membership_id = NULL, order_line_id = NULL;
DELETE FROM membership_member;
DELETE FROM membership;

-- Orders and invoices
DELETE FROM invoice;
DELETE FROM order_status_history;
DELETE FROM order_line;
DELETE FROM orders;
DELETE FROM discount_code;

-- Stock: roasting, packing, counts
DELETE FROM stock_movement;
DELETE FROM packed_stock;
DELETE FROM packing_run_source;
DELETE FROM packing_run;
DELETE FROM roasted_stock;
DELETE FROM roast_batch_input;
DELETE FROM roast_batch;
DELETE FROM green_stock;
DELETE FROM stock_count;

-- Wholesale accounts
DELETE FROM business_member;
DELETE FROM business_address;
DELETE FROM business_account;

-- Customers, and the website logins they signed up with (staff have a role; customers don't)
DELETE FROM user
WHERE role_id IS NULL
  AND id IN (SELECT user_id FROM customer WHERE user_id IS NOT NULL);
DELETE FROM store_credit;
DELETE FROM marketing_consent;
DELETE FROM customer_address;
DELETE FROM customer;

-- Events, with the ticket types made for them
DELETE FROM ticket_price WHERE ticket_type_id IN (SELECT id FROM ticket_type WHERE event_id IS NOT NULL);
DELETE FROM ticket_type WHERE event_id IS NOT NULL;
DELETE FROM event;

-- Products, bundles, and the green coffee lots behind them
UPDATE membership_plan SET monthly_coffee_variant_id = NULL;
DELETE FROM bundle_item;
DELETE FROM bundle;
DELETE FROM product_image;
DELETE FROM product_origin;
DELETE FROM product_packaging;
DELETE FROM product_grind;
DELETE FROM product_roast_level;
DELETE FROM product_variant;
DELETE FROM product;
DELETE FROM lot_variety;
DELETE FROM lot_certification;
DELETE FROM lot;

-- Visit days and booking sessions: past ones go, future ones start with nothing sold
DELETE FROM visit_day WHERE date < CURDATE();
UPDATE visit_day SET sold = 0, held = 0;
UPDATE visit_slot SET sold = 0, held = 0;
DELETE FROM booking_session WHERE starts_at < NOW();
UPDATE booking_session SET booked = 0;

-- Order, invoice, membership and ticket numbers start again from 1
DELETE FROM document_sequence;

-- Optional: the demo staff logins the seed made (owner@kebena.coffee is kept). Uncomment if
-- production still has them and nobody real uses these addresses.
-- DELETE FROM user WHERE email IN (
--   'manager@kebena.coffee', 'shop@kebena.coffee', 'rider@kebena.coffee',
--   'roaster@kebena.coffee', 'guide1@kebena.coffee', 'guide2@kebena.coffee',
--   'desk@kebena.coffee', 'scanner@kebena.coffee', 'editor@kebena.coffee',
--   'accounts@kebena.coffee'
-- );

COMMIT;
