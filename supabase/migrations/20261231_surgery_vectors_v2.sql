-- 調高 surgery_search 最低語意門檻（0.28 -> 0.45，相對差距 0.30 -> 0.18），
-- 避免查詢無關字串時吐出大量低分雜訊。
create or replace function surgery_search(query_embedding vector(1536), query_text text, match_count int default 20)
returns jsonb
language sql stable
set search_path = public, extensions
as $$
with scored as (
  select s.code, s.zh, s.dept,
         -(s.embedding <#> query_embedding)
         + case when exists (select 1 from unnest(s.aliases) a
                             where strpos(lower(query_text), a) > 0) then 0.35 else 0 end as score
  from surgery_vectors s
),
top_hits as (
  select code, zh, dept, score
  from scored
  where score >= greatest(0.45, (select max(score) from scored) - 0.18)
  order by score desc
  limit match_count
)
select jsonb_build_object(
  'hits', coalesce((select jsonb_agg(to_jsonb(t) order by t.score desc) from top_hits t), '[]'::jsonb)
);
$$;

revoke execute on function surgery_search(vector(1536), text, int) from public, anon, authenticated;
