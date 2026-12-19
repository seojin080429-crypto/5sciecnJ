-- 083 자료실에서 화학·지구과학 쌤 원본 PPT(.pptx) 47개 빼기 (정서진 2026-12-19 18:37 KST "47개 빼")
-- 같은 내용의 HTML 수업 자료(080, 화학 11강·지구과학 19강)가 자료실에 있어서 겹쳐요. 통합과학1 PPT 21개는 HTML이 생길 때까지 남겨요.
-- 076 으로 넣은 줄만, Drive 파일 id 로 골라요. Drive 원본 파일은 건드리지 않아요. 지운 줄은 ops.cleanup_backup_20261219 에 남겨요.
create temp table _f(fid text) on commit drop;
insert into _f values
  ('15mtbjGpR-NxLezYuDz5B-d2XvThOwN0T'),
  ('1VGiam9OHwPehwctMaJTtEKzGGNGnjNxH'),
  ('1eWP4TlKAmFpnoLyt2t0zQ6702HAHUgsE'),
  ('1B2ps-nztaW70xCGFjtshK36A1qWHXaeN'),
  ('12-XnlczlJLJdYRk1Wq9MhXhrCzXJ5i4H'),
  ('1Fs0xi5uj8qskGpTai2t-PpR5rB53anET'),
  ('1rgJmC05iZd53PQBisScL2Ee6hAaDdH7T'),
  ('1KsLFrU-w-jxShTZSKqKLBvjAEMHtFVMB'),
  ('10hm8IaB0nYb_M4Phm9vbAAM4fdKm9wys'),
  ('1guUzb0A8kR_LCSFubCWn9nKzx83BylUt'),
  ('13B_VHo6gyAy1G6On2ur8Mn8xkXqAIfRc'),
  ('1MKjUMP8FclJNUIkALdXE27eb-H5ZFf2v'),
  ('1Sgot72OjbVuSH1u7gTCuTpn040aEOo06'),
  ('1j_Ur-zd86LlpixuEfNKA6oBsA5u3JQeI'),
  ('1Q26erTyh44n3KFpXdwDSq8ysEmC_8pxC'),
  ('1apkFhh-I6WpoXUvoWNT0dInMnLzDMaJH'),
  ('1MqSQPOGeMAOVQOn6fFmTBO_49smrdquW'),
  ('1EfaykpiIUbMCujGRFs82nupJvVcdnOxH'),
  ('132oJH42hL7Maas6jcS-H7rK8JmaninHl'),
  ('1ALXeOCz5y0wHcB6lp5nnK6TSWPa0L_Xw'),
  ('1ZfSQd1iU7dC90LZwCqch286a2ESF5yxd'),
  ('1zw8a5kB-U7PBNTbbsEpofRPYxWTmJyhe'),
  ('1ZFIkPDjKmx8ftOxeUijkk6h4c7ZZ_ifG'),
  ('1oIZG_VkavaZat2W-Tw6seuynPJnAMVwv'),
  ('1OyMcB76Ti-6VWgvP3O_MJachZSlockYY'),
  ('1GH6evemD-XNGAFXkrWMeLPK5CAXmr8VM'),
  ('1XGCg8eZBhmGtVajlnZe3vr-EqM1Q1FcZ'),
  ('1IhUmp9A2JiIDWLrsRNiVU1GLWXAu6L0A'),
  ('1MXKipfS52oFX5L0HutFQ7U1-vfKUQzwV'),
  ('1odtkJ5PihdIEFoN7pakqgz77jdhJF8Z2'),
  ('1nTeksZbyGGR2LV-8JHpQ2xa1A92CovU8'),
  ('1RMom9ftv1PpVvhEodXt59kXQhen6sZEq'),
  ('1WfXwwrRvrf1edA3-a2zZwQsQPwbI98QQ'),
  ('197J4Yomi6SZicwKj9u5_QTVyVTQxa48v'),
  ('1w7hOZafbNaVpTIYx-rPoLVrkTBRYlxqj'),
  ('1MROKqFqigslC3BX5_dQiYsMeTd5-y59s'),
  ('1Jq8ats3ZkPr6rgwQJFp67-Kwc424mboe'),
  ('1qn393Cxhm8MLM1GZ2ORcwMTmH4bAxVHc'),
  ('1cxxbj72yAiGnODH5DLztFzpZMAxO-OEV'),
  ('1KQcoqq9h-C9A_oeaSQxtmBnuC73Xz5bx'),
  ('1m7NXdei7_Bhn3wtU-xkYhL7ZJS4H8Zf5'),
  ('102JDMwuYsRhWPmfBM39hRnYtKoAubeEx'),
  ('1iiseycKeWge0G5mBvs5r2aBPXE-EqYy7'),
  ('1GX6CGajfcoB6gAF_LBncIPD70lJTbq_D'),
  ('1R8d2Z4MUsmo7ciPsPF3Rat946MY91uCA'),
  ('1Uh9R0EziTu_MYMnZuykShv3Pve_iZWi-'),
  ('1O0EXyK4XCRgziT9akhu7RHvXYmq-38Cl');
create temp table _m on commit drop as
  select m.id from public.materials m join _f on m.url like '%' || _f.fid || '%'
  where m.file_name ilike '%.pptx' and m.subject in ('화학', '지구과학');
do $$ declare n int; begin
  select count(*) into n from _m;
  raise notice '뺄 PPT 줄: %', n;
  if n > 47 then raise exception 'PPT 줄이 47개보다 많아서 멈춰요 (%)', n; end if;
end $$;
create table if not exists ops.cleanup_backup_20261219 (tbl text not null, row jsonb not null, saved_at timestamptz not null default now());
revoke all on ops.cleanup_backup_20261219 from public, anon, authenticated;
insert into ops.cleanup_backup_20261219 (tbl, row) select 'materials', to_jsonb(m) from public.materials m where m.id in (select id from _m);
do $$ declare n int; begin
  delete from public.materials where id in (select id from _m); get diagnostics n = row_count;
  raise notice '자료실에서 뺀 PPT: %, 남은 PPT: % (통합과학1 %), 수업 HTML: %', n,
    (select count(*) from public.materials where file_name ilike '%.pptx'),
    (select count(*) from public.materials where file_name ilike '%.pptx' and subject = '통합과학1'),
    (select count(*) from public.materials where mime_type = 'text/html');
end $$;
