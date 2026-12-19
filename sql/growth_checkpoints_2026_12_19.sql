-- growth_checkpoints_2026_12_19.sql · run once in the Supabase SQL editor (shared hub project), only with Samantha's yes.
-- The team hours bonus (Samantha 2026-12-19): the nightly growth-week job (Staffing repo) keeps each checkpoint decision,
-- with the emails and the payroll card it sent, in one new app_data key, and the Growth tab reads it to show the ladder.
-- The database refuses any app_data key with no row in app_data_key_hub_map, so it needs a row.
--   growth_checkpoints  one item per checkpoint decided: week, hours, total, reached, earned, amount, catch_up, emails, card
-- Safe to run again. Undo: delete this row.
insert into app_data_key_hub_map (data_key, hub_slug) values
  ('growth_checkpoints', 'care_coordinator')
on conflict do nothing;
