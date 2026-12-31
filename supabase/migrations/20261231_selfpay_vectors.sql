-- 院內自費材料輕量語意向量表（共用 qwen/qwen3-embedding-8b MRL 1536 維 + HNSW 索引）
-- 僅供 Edge Function selfpay-search（service role）讀取。

create table if not exists selfpay_vectors (
  code      text primary key,
  name      text not null,
  grp       text not null,
  aliases   text[] not null default '{}',
  embedding vector(1536) not null
);

create index if not exists selfpay_vectors_embedding_hnsw
  on selfpay_vectors using hnsw (embedding vector_ip_ops);

alter table selfpay_vectors enable row level security;

create or replace function selfpay_search(query_embedding vector(1536), query_text text, match_count int default 25)
returns jsonb
language sql stable
set search_path = public, extensions
as $$
with scored as (
  select s.code, s.name, s.grp,
         -(s.embedding <#> query_embedding)
         + case when exists (select 1 from unnest(s.aliases) a
                             where length(a) >= 2 and strpos(lower(query_text), a) > 0) then 0.35 else 0 end as score
  from selfpay_vectors s
),
top_hits as (
  select code, name, grp, score
  from scored
  where score >= greatest(0.45, (select max(score) from scored) - 0.18)
  order by score desc
  limit match_count
)
select jsonb_build_object(
  'hits', coalesce((select jsonb_agg(to_jsonb(t) order by t.score desc) from top_hits t), '[]'::jsonb)
);
$$;

revoke execute on function selfpay_search(vector(1536), text, int) from public, anon, authenticated;
