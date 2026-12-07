begin;

alter table posts drop column search_vector;
alter table posts add column search_vector tsvector generated always as (
  setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
  setweight(to_tsvector('english', coalesce(content, '')), 'B')
) stored;
create index idx_posts_search_vector on posts using gin (search_vector);

alter table debates drop column search_vector;
alter table debates add column search_vector tsvector generated always as (
  setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
  setweight(to_tsvector('english', coalesce(description, '')), 'B')
) stored;
create index idx_debates_search_vector on debates using gin (search_vector);

commit;
