-- 擴充 medications 表欄位：對接院內 O:\runtime\EXE\os99_* 靜態藥典快取（免 DCOM）
-- 執行方式：貼到 Supabase Dashboard → SQL Editor 執行，或使用 supabase db push

alter table medications
  -- A 組：核心狀態與臨床查詢
  add column if not exists status             text not null default 'active',
  add column if not exists status_code        text,
  add column if not exists substitute_code    text,
  add column if not exists appearance         text,
  add column if not exists change_note        text,
  add column if not exists his_updated_at     date,
  -- B 組：進階臨床安全與藥廠資訊
  add column if not exists renal_dosing       jsonb,
  add column if not exists tdm_required       boolean not null default false,
  add column if not exists skin_test_required boolean not null default false,
  add column if not exists manufacturer       text,
  add column if not exists license_no         text;

-- 狀態值約束（僅允許合法語意狀態）
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'medications_status_check'
  ) then
    alter table medications
      add constraint medications_status_check
      check (status in ('active', 'discontinued', 'suspended', 'archived'));
  end if;
end $$;

create index if not exists medications_status_idx on medications (status);
create index if not exists medications_his_updated_at_idx on medications (his_updated_at desc);

comment on column medications.status             is '啟用狀態：active / discontinued / suspended / archived';
comment on column medications.status_code        is '院內原始 tc 碼與特殊標籤（U/I/R/H/N/L/D/S/A，如 [臨]/[釋出]/[公]/[旅]）';
comment on column medications.substitute_code    is '院內官方替代藥品編碼（os99_dgdesc.sub_cod）';
comment on column medications.appearance         is '藥品外觀文字描述（os99_Dgnam seq_no=O）';
comment on column medications.change_note        is '近期換廠／包裝異動紀錄（os99_Dgnam seq_no=D）';
comment on column medications.his_updated_at     is '院內藥品主檔最新異動日期（os99_dgdesc.rtd）';
comment on column medications.renal_dosing       is '腎功能劑量調整倍率表（os99_Dgdbd3 H1~HD）';
comment on column medications.tdm_required       is '是否需血中濃度監測 TDM（os99_Dgdbd3 typ=TD）';
comment on column medications.skin_test_required is '施打前是否需皮膚試驗（os99_Dgdbd3 typ=ST）';
comment on column medications.manufacturer       is '製造商／藥廠（os99_dgdesc.orig_place）';
comment on column medications.license_no         is '衛署藥品許可證字號（os99_dgdesc.license_no）';
