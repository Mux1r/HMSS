-- 手術代碼輕量語意向量表（共用 qwen/qwen3-embedding-8b MRL 1536 維 + HNSW 索引）
-- 僅供 Edge Function surgery-search（service role）讀取。

create table if not exists surgery_vectors (
  code      text primary key,
  zh        text not null,
  dept      text not null,
  aliases   text[] not null default '{}',
  embedding vector(1536) not null
);

create index if not exists surgery_vectors_embedding_hnsw
  on surgery_vectors using hnsw (embedding vector_ip_ops);

alter table surgery_vectors enable row level security;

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
  where score >= greatest(0.28, (select max(score) from scored) - 0.30)
  order by score desc
  limit match_count
)
select jsonb_build_object(
  'hits', coalesce((select jsonb_agg(to_jsonb(t) order by t.score desc) from top_hits t), '[]'::jsonb)
);
$$;

revoke execute on function surgery_search(vector(1536), text, int) from public, anon, authenticated;
