-- 知識圖 v2：向量改為 MRL 1536 維（qwen/qwen3-embedding-8b 截斷正規化），
-- 可原生建立 pgvector HNSW 索引、節省 62% 儲存與傳輸，並在 kg_search 加入多路徑微量決勝加成。
-- 注意：此 migration 會清空舊 4096 維資料，套用後請立即執行 helper/kg/upload_supabase.py 寫入新版 1536 維圖譜。

drop function if exists kg_search(vector(4096), text, int);

truncate table kg_edges, kg_nodes;

alter table kg_nodes
  alter column embedding type vector(1536);

create index if not exists kg_nodes_embedding_hnsw
  on kg_nodes using hnsw (embedding vector_ip_ops);

create or replace function kg_search(query_embedding vector(1536), query_text text, match_count int default 12)
returns jsonb
language sql stable
set search_path = public, extensions
as $$
with scored as materialized (
  select n.id, n.kind, n.label, n.type, n.code,
         -(n.embedding <#> query_embedding)   -- 向量已正規化，內積 = cosine
         + case when exists (select 1 from unnest(n.aliases) a
                             where strpos(lower(query_text), a) > 0) then 0.35 else 0 end as score
  from kg_nodes n
),
hits as (
  -- 只收跟「最高分且有接藥（含 managed_as）的概念」差距 0.35 以內的；完全沒有接藥的概念時 greatest 忽略 null，退回 0.25
  select id, label, type, score from scored
  where kind = 'concept'
    and score >= greatest(0.25, (
      select max(s.score) - 0.35 from scored s
      where s.kind = 'concept'
        and exists (select 1 from kg_edges e
                    where (e.target = s.id and e.relation in ('treats', 'in_class'))
                       or (e.source = s.id and e.relation = 'managed_as'))
    ))
  order by score desc limit match_count
),
kin as (
  select distinct on (o.id) o.id, o.label, o.type, h.score * 0.85 as score, h.label as via
  from hits h
  cross join lateral (
    select case when e.source = h.id then e.target else e.source end as other
    from kg_edges e
    where (e.relation = 'is_a' and (e.source = h.id or e.target = h.id))
       or (e.relation = 'managed_as' and e.source = h.id)
    order by e.relation = 'managed_as' desc
    limit 6
  ) x
  join kg_nodes o on o.id = x.other and o.kind = 'concept'
  where o.id not in (select id from hits)
  order by o.id, h.score desc
),
concepts as (
  select id, label, type, score, null::text as via from hits
  union all
  select id, label, type, score, via from kin
),
raw_links as (
  select d.code, c.label as concept, c.score * 0.8 as score
  from concepts c
  join kg_edges e on e.target = c.id and e.relation in ('treats', 'in_class')
  join kg_nodes d on d.id = e.source and d.kind = 'drug'
),
-- 多路徑微量決勝：同一顆藥若由多個不同命中概念共同支持，最高分額外加 0.02（上限 0.06），不影響單一精準命中排名
links as (
  select code,
         (array_agg(concept order by score desc))[1] as concept,
         max(score) + least(0.06, 0.02 * greatest(count(distinct concept) - 1, 0)) as score
  from raw_links
  group by code
),
direct as (
  select code, score from scored
  where kind = 'drug' and score >= 0.25
  order by score desc limit match_count
)
select jsonb_build_object(
  'concepts', coalesce((select jsonb_agg(to_jsonb(c) order by c.score desc) from concepts c), '[]'::jsonb),
  'links',    coalesce((select jsonb_agg(to_jsonb(l) order by l.score desc) from links l), '[]'::jsonb),
  'drugs',    coalesce((select jsonb_agg(to_jsonb(d) order by d.score desc) from direct d), '[]'::jsonb)
);
$$;

revoke execute on function kg_search(vector(1536), text, int) from public, anon, authenticated;
