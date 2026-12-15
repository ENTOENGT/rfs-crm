-- 15 Dec: an email waiting on My Outlook can be marked read / unread; the Outlook button counts only the unread ones.
alter table outlook_inbox add column if not exists read_at timestamptz;
insert into schema_migrations (name) values ('071_inbox_read.sql') on conflict do nothing;
