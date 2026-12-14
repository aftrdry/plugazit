-- 곡 피드백 posts: genre, BPM and the parts the writer wants feedback on.
-- Adds one nullable jsonb column; existing rows are unchanged (stays null).
alter table public.posts add column if not exists feedback_info jsonb;

alter table public.posts drop constraint if exists posts_feedback_info_shape;
alter table public.posts add constraint posts_feedback_info_shape check (
  feedback_info is null
  or (jsonb_typeof(feedback_info) = 'object' and pg_column_size(feedback_info) <= 1024)
);
