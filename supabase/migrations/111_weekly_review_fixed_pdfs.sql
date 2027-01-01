-- 111 WINTER 주간지·복습Test 글자가 깨진 PDF 22개를 고친 판으로 (정서진 2027-01-01 "새 파일로 올리고 반영해")
--   · 겹친 분수, 끊긴 지수, 깨진 해설, 겹친 그래프 글자, 지구과학 복습Test 6주차 9번 보기 ②를 고쳤어요. 정답은 하나도 안 바뀌어요(084 시험지 정답 그대로).
--   · 자료실 줄은 그대로 두고 url·file_size 만 새 Drive 파일로 바꿔요. 시험지(tests.material_id)와 묶음도 그대로 이어져요. 옛 파일은 Drive 에 남아요.
--   · 쌤이 확인한 자료는 095 트리거가 '다시 확인 필요'로 돌려요.
--   · 109·110 과는 따로예요. 다시 돌려도 안전해요.
create temp table _f(title text primary key, old_id text unique, new_id text unique, old_bytes bigint, new_bytes bigint, sha256 text) on commit drop;
insert into _f values
('물질과 에너지_WINTER 복습Test_2주차', '1Gt0XXkKQJHbVZowOav3cM766yh3TE1Ln', '1gRtRJuyFC4PepYkX_9DAgfMB-6iKNLcX', 331949, 349690, '2e56599fc888d9ef48956bd3b65fc00ca2fffa32c0818f0d4c60794c3a1bf874'),
('물질과 에너지_WINTER 복습Test_3주차', '1cNfbtdpsxh_lqDfp6wgtO4nkPa8ffFWu', '1fxCgTnRPSUiEYXE5-rNF8FmuzH9Squov', 312210, 320642, 'a65272a802dc73d67313f40a989d817789f2079750d5b874b9eaaa0d82e27d2b'),
('물질과 에너지_WINTER 주간지_1주차', '1A_S6K00atu79-fWbMhoFXyE5vbHyzQ1T', '19Ay0lMO5CBTuZNLILET6aOmUSOQEZygb', 648412, 688341, '53525660b999fbf6d9f7866c04f2ce65c19937e6dc3cc431873757a972ee1485'),
('물질과 에너지_WINTER 주간지_2주차', '1VYJXQ_OCYS2bYaIeEXXQGl5LexJ7qv8R', '1iG0mQSjQfGjxhGgn3ivRRc70cdHdUYOm', 560843, 588808, 'f77d0e5c39eddb9275ff1735f8931261d22eb70da832e6912493a8ade49c7a53'),
('지구과학_WINTER 복습Test_4주차', '1jF_XVqWl1Qh_wTgrc4pr5F7Lw-g9Y4wE', '1SsYXTP7Oi3g8GFOgiSSn2TF5-N0e-xbs', 414301, 416638, 'b0c127d64b6ce6da62bf1e11b2233c54dbf85058d1ba851bc4f4b2ccea422395'),
('지구과학_WINTER 복습Test_6주차', '1iZLyN6YnngSFesPXfASv_kdIaX7qxImK', '1xnJffJ738rSJ9PGPM6Jc1-MnlxkLkFJZ', 374361, 424702, '02d88bcf62acfabf41e2e7b858f2700827edc824f0fcccb9a9dffe4e929cf1cc'),
('지구과학_WINTER 복습Test_6주차_정답과해설', '1Hkpkw8UylNpNDMCiU8TZ4h3IcSo5Qsg4', '1gt3_Q9HtRENpwPoRKkDFBtsBBctxQQ6U', 302554, 496152, '9e8ff955a8efc3122f845a0de89ea38543470d251e818330907628d78f87ff77'),
('지구과학_WINTER 주간지_5주차', '1hveR8C9fLvPKPoFrscILxzNXpoXoPstZ', '1wZ6P4BRSu37g6IqRMNjzg90CH7F3rsnA', 677884, 902531, '26b455463f4cba4febdcf0e81e10edc20dbeae08463f756b02c26b4f8f613313'),
('통합과학1_WINTER 복습Test_4주차', '1dDXdRpgW-ais5lk_jrCMuDKhcjhEIorv', '1WuTVZZD0IpIIQofQb7IBEOS1IWX7ohAJ', 394778, 404481, '2365d9eafb7e34284b5b5ba7957eb8386c31805cd8a1b41788ea0879d7292bf7'),
('통합과학1_WINTER 복습Test_6주차', '1goIBtKaJaWukEn9COMZAXuV6fXFnTFyd', '1aEfBvThGdHfOEwlAbr6pTBjRkfjAhG-u', 409925, 423287, 'b69715adc0a5b5fb71584d0f022f12524c9fe2f73c1cc524add55f2703e4f9b2'),
('통합과학1_WINTER 복습Test_7주차', '1AGL3-pV5nyGctnw1oP3VFe8gQ3lgpVh7', '1MKE4JSBZOSFJwXHAjkqYJhmQSissJtB3', 363915, 382266, '7ede28f0c23ca1a3954c0780d5e494aaa270f7a3aa1c6c62e61442df7d713c3e'),
('통합과학1_WINTER 주간지_3주차', '157g7rLeVJlTlcQ_cT8b2jYIzHgZyO9G7', '1pbjicHIiwYqa1lRIJuYVXVK8Ixl2L-Hr', 738544, 750805, 'c4a3f15adc28e6a186307a1baa7447232615f2c9042d04fb113d988465ef544a'),
('화학 반응의 세계_WINTER 주간지_1주차', '14-eIf4CnomWkivddmFg1hfASxFEeN37G', '1sRro76k67S-ytZ9RjYNjyN4JZmflUc8V', 666327, 693924, '758237748a003aeef9c3dda1eaf1993c5493533d65cb3d26b10bdbb1ba34916a'),
('화학 반응의 세계_WINTER 주간지_2주차', '1dymbwZ0v2SYWL3e5Ju4MeOFd8U7X5cnU', '1Xh62AvX8yeNXvJQ9WrVAdnf_a2BC_x9K', 822449, 842508, '2cb7962343d96be42031508c99f681813bc442e4a4ea9a67e27c559f37f30620'),
('화학_WINTER 복습Test_2주차_정답과해설', '1C1aiDZMmhYyBLnRQq55hCKQMJBA3oXTa', '1_B_Zg4MqL2x5fArvRV6-WmEwjBwdFwnB', 246731, 293590, '2e9538682de9d7c36c565b3c3dc1fad7713093f8c9d682783d5c1f5511ae99dc'),
('화학_WINTER 복습Test_8주차', '1H_7a_47NgOQPi5qSe83wRmoVOjRKRJrv', '1uT4R5-ctiZ2vsUq1CWLaNPZzVvjxldbs', 279531, 288287, '81139a6f755480ec163df9a3d2d2ccf826fd828e4661df3f98fa4360c11ea1e7'),
('화학_WINTER 주간지_2주차', '1_zGVGJv9oyNxkkukEal2OZDivdZ4viXI', '1UXyLPkkfHXh4mHMXQh-4bMe8O6SEau31', 690897, 720382, '4154854abc2976acedd0e844849629caf78b8cfd0d79af5d29eaf56f73377fda'),
('화학_WINTER 주간지_3주차', '18lmZvwDEBHHcLUIxyPR6k0YFJo-83uTL', '1xFQVrgSy1TozRL4G1-dznO-yHAqbPAIJ', 833101, 858178, '8d86e53ba91047c4b02393fb2227f0258473f824cd989eae6a9b2c703cd5a87c'),
('화학_WINTER 주간지_5주차', '12KRycrlgfu0b-lsjSy2Rn4cU3GShj5Fp', '1lcaNlfgqtK6CeQliJ1rHZP-LMTL_EhF8', 849087, 873485, 'ed5eb37e45dcf303aeb875e7271a7e66a10d788efa6843e21c575cf9268c349c'),
('화학_WINTER 주간지_6주차', '1pOY-GYGQ49S21U2LalhlnrbH5NDRLeIF', '1FosAARBn7aJKJUy5RuB9DiJ_kBCpPXVj', 819305, 906334, '8adcebb38367f0c0b1b94c553fe13d54378f779a8d57a8371a53cee938094570'),
('화학_WINTER 주간지_7주차', '1EtgJC0ckO6Y1Z9Cc9RTfIdq5Qe-UXgJ5', '1xyh1Pd3oMdWQG2ddrooj0gV4Z_EPuGN5', 609229, 621224, '75e109d75b3dbb5eff002bcdc34d494662ff32c611fef221dc492c0c7046ba98'),
('화학_WINTER 주간지_8주차', '1-aixxKoDr_79zjuehnXVrgP494hHd_S-', '1yGWlgPUo_2HANp0LkT-4Gz_ZWyAD3vA_', 723129, 734509, '3610e144a41889b97dc8cadcd34d1ef94b054943ed21300b224bfa4f7e7ad70e');
do $$ declare miss text; begin
  select string_agg(title, ', ') into miss from _f
  where not exists (select 1 from public.materials m where strpos(m.url, _f.old_id) > 0 or strpos(m.url, _f.new_id) > 0);
  if miss is not null then raise exception '자료실에서 못 찾은 자료: %', miss; end if;
end $$;
-- 바꾸기 전 줄. 되돌리기: update public.materials m set url = b.row->>'url', file_size = (b.row->>'file_size')::bigint from ops.materials_backup_20270101 b where m.id = (b.row->>'id')::uuid;
create table if not exists ops.materials_backup_20270101 (row jsonb not null, saved_at timestamptz not null default now());
revoke all on ops.materials_backup_20270101 from public, anon, authenticated;
insert into ops.materials_backup_20270101 (row)
  select to_jsonb(m) from public.materials m join _f on strpos(m.url, _f.old_id) > 0;
do $$ declare n int; k int; begin
  update public.materials m set url = 'https://drive.google.com/file/d/' || _f.new_id || '/view', file_size = _f.new_bytes
    from _f where strpos(m.url, _f.old_id) > 0;
  get diagnostics n = row_count;
  select count(distinct _f.title) into k from _f join public.materials m on m.url = 'https://drive.google.com/file/d/' || _f.new_id || '/view';
  if k <> 22 then raise exception '바꾼 자료가 22개가 아니에요: %', k; end if;
  raise notice '111: 자료실 줄 %개를 고친 판으로 바꿨어요 (자료 %개)', n, k;
end $$;
