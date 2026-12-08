-- Match notifications.ratio so an out-of-range event cannot block a whole claim batch.
alter table private.email_notification_deliveries
  alter column event_ratio type numeric;
