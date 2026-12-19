-- growth_keys_2026_12_18.sql · run once in the Supabase SQL editor (shared hub project), only with Samantha's yes.
-- The Growth Scoreboard (growth.html) reads two new app_data keys, and the nightly growth-week job (Staffing repo)
-- writes them. The database refuses any app_data key with no row in app_data_key_hub_map, so both need a row.
--   growth_weeks       one item per Monday-to-Sunday week: hourly hours, live-in days and hours, each client's hours
--   growth_lost_hours  the Lost Hours alerts raised for Mary (one per drop), with task_made_at once her AxisCare Task exists
-- Safe to run again. Undo: delete these two rows.
insert into app_data_key_hub_map (data_key, hub_slug) values
  ('growth_weeks', 'care_coordinator'),
  ('growth_lost_hours', 'care_coordinator')
on conflict do nothing;
