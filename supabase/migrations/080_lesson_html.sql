-- 080 수업 HTML 30강을 Drive에 두고 자료실엔 주소만 (정서진 2026-12-18 "Html 나온거도 다 자료실에 올리렴", "둘 다 진행해")
-- 파일 자체는 DB에 넣지 않아요. 여기엔 '가져올 목록'만 적어요.
-- 1) ops.drive_files 종류에 'lesson'(수업 자료 HTML) 추가. api 서버가 /files/<id> 에서 이 HTML을 슬라이드로 보여 줘요.
-- 2) ops.lesson_import: Drive 'DB 파일/수업 자료/_올리기용'에 압축(brotli)해 올려 둔 30강 목록.
--    서버(LESSON_IMPORT_ON_START=1)가 받아 풀고 원본 SHA-256 과 대조한 뒤 'DB 파일/수업 자료/<과목>'에 .html 로 올리고,
--    다시 받아 대조가 맞으면 자료실(materials, '수업 자료')에 서버 주소로 한 줄 넣어요. 다시 돌려도 안전해요.
--    기존 68개 PPT 링크는 건드리지 않아요.
do $$
declare c text;
begin
  for c in select conname from pg_constraint where conrelid = 'ops.drive_files'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%kind%' loop
    execute format('alter table ops.drive_files drop constraint %I', c);
  end loop;
end $$;
alter table ops.drive_files add constraint drive_files_kind_check check (kind in ('bank', 'report', 'lesson'));

create table if not exists ops.lesson_import (
 code text primary key,
 subject text not null,
 title text not null,
 br_id text not null,
 br_bytes bigint not null,
 br_sha256 text not null,
 html_bytes bigint not null,
 html_sha256 text not null,
 drive_id text,
 material_id uuid,
 done_at timestamptz,
 error text
);
revoke all on ops.lesson_import from public, anon, authenticated;

insert into ops.lesson_import (code, subject, title, br_id, br_bytes, br_sha256, html_bytes, html_sha256) values
('지구과학 1-00', '지구과학', 'Zero. 지구과학 _ 1-00. 지구과학의 기초', '1QNZO6Z50mUIWO6Wveirx7z5due0axcFf', 3035691, '10860d4910d78cda8feb6cedffcb8cb06ad5124304a508800d1bf53db7cbec06', 8042494, '23d01c373d0eb4fa54e88393cf3f948197b36c677d02d9045e6727ed579f26a1'),
('지구과학 1-01', '지구과학', 'Zero. 지구과학 _ 1-01. 해수의 성질', '1UPkfk_iNIDDNiDnKxm9WeZhY1V5cf5TO', 5539894, '0cf1c8b0d5f38f9ea6e4ff1d5ab2aac82b0bcd02884e505cbc9f7a5536268f76', 13960911, '61014f638fdda1b1acfc40f5c7001f1f215c5e55f3e04f888204a81a7423f3e6'),
('지구과학 1-02', '지구과학', 'Zero. 지구과학 _ 1-02. 해수의 순환', '1gA0eCXOZhjNPqh5jl-_0JE38LSoOFB7J', 6603349, '705024279936179fe0654e936202f5ed8356e86280197784da290c3f2ee15a73', 14626842, 'dfb224edd5677e0261f27c095a8762f9de16df345aef02bfde8240644572f406'),
('지구과학 1-03', '지구과학', 'Zero. 지구과학 _ 1-03. 기압과 날씨 변화', '1S99GQOgWnnddjNoxK53RLgfQYw7uxfPy', 6930289, 'b45c37c6c12081de17c967e33452732d92b0d754d9d1c94af525ac6088bf0964', 16011009, '6cb67c734588b9019534192f6faed325aec915736242b432ebe63b19d55dd6bb'),
('지구과학 1-04', '지구과학', 'Zero. 지구과학 _ 1-04. 태풍과 우리나라 주요 악기상', '1ct9Z5ttEmgZc0NOhkj-hJ_jp0nVMOPGN', 5313213, '2045d77eab1aed0ae8cccdba4c41e1320ab2bacb33e6fb5d4246eedad253a563', 13144163, '7c86204ce545928986410a7efce13722af87e7e434ed1d761f78d42c3265d689'),
('지구과학 1-05', '지구과학', 'Zero. 지구과학 _ 1-05. 엘니뇨와 라니냐', '1J67OD0-0SkgBVt3HUHsFyutvQ0-r4J2a', 5645438, '609cff6ae20351a840d13dd2df6ab432779693021b7166a1d17d165b3d9c5a0f', 13586884, '7d0537c6320f10d5ac677bbbc671ebf950f808432770a72e0b80bf05597ccecb'),
('지구과학 1-06', '지구과학', 'Zero. 지구과학 _ 1-06. 지구 기후 변화', '1jMJtSwoGExGWNpfaAfLvLvZzRfeY2bqW', 4390994, '06205f08665feffc25ce2e54d604329f1e686487c49c5ae67ca32e69a21d4eae', 12512223, '6b045032746b3f28b064bc4b12241e5813f273a6fcc907de00330e642bdb168f'),
('지구과학 2-01', '지구과학', 'Zero. 지구과학 _ 2-01. 지층의 형성 순서와 나이', '1shjygnKBBPAXo0Ddn3p4p4JOS2geQvJm', 5723828, '3246344c0fc7aa8d93a1fafc6e60f955e32794a0c1eb7a3eea35508eea9d2b44', 13603729, '13a45d13d4b3f24fc9461dc2c32416a20d9caa090404a1ff00ab1382ca375698'),
('지구과학 2-02', '지구과학', 'Zero. 지구과학 _ 2-02. 퇴적암과 퇴적 구조', '1VVU1JcB0Ok7FWryKvJcLRs1YBQCIUrnu', 5747441, '99a625c7a28a755afbaa4eb9d8eb9db7bf0508b51f3ea542fd1a32426eb49ea4', 12941606, 'fe9739449bbb627d560c0ff1734b0dacc9996afa4e001565da8ddbe10c04a144'),
('지구과학 2-03', '지구과학', 'Zero. 지구과학 _ 2-03. 지질 시대의 환경과 생물', '1YKAAt9rrTk8Ew_X3Qiy5NjRulbvJS-mn', 5368984, '116f2acf90d006ef7f219aa656867493f2e98dec40c2f2e6f89b6ffa7c1653cb', 13102694, '36cc47e2c10920a2ea59ac93d59459f1770e355e074d998a2e7981954c3a6e1a'),
('지구과학 2-04', '지구과학', 'Zero. 지구과학 _ 2-04. 마그마와 화성암', '109fUCrXyhULw3uBRdGe9GgWO4Uh4IKST', 5383298, '654e93208ceaab7116ea4f41f186efc25549f0d3603e388dd6a9d66372632041', 14152466, 'bcc29f32e72bf2995d7ea2c5891ca603f96adf46023596b5b772864b742af1d2'),
('지구과학 2-05', '지구과학', 'Zero. 지구과학 _ 2-05. 변성 작용과 변성암', '1hW0maf2QyKb06_z5Qsxd86pdk7Ujq1nM', 6696419, '21a568e5889d39122440f0ae907a8bdbe706a4d731f9a3f6ad35718d7bd8afda', 15244703, '5a38b24aa8742de35b938971a1d17b0d543d67a9349bba2c2164de7111ec96cb'),
('지구과학 2-06', '지구과학', 'Zero. 지구과학 _ 2-06. 우리나라의 국가지질공원', '1AFQN2t5QfoqT9c3CWppsi6jMQ1EUKDHn', 3082062, 'dc3e02944872853dc56da9f1b965e4a4bf27c8b3bc76d658ef1036dfdb575fe0', 9075095, '0268be1728be1a25a80a2e481a0109d16c3e2ecb98ab4813aef704aa2ef6f5c5'),
('지구과학 3-01', '지구과학', 'Zero. 지구과학 _ 3-01. 태양계 행성의 겉보기 운동', '1mPbf-lJcio59sjMdOaUj69EXW2tmgr4E', 6871825, '150e15a80069610de78afe37e2fcfb55666594548980e5768618f42b5f096618', 14582197, 'c735699d64b42774330268f8b33dda300685a0519809cec01bf09c26cdb6b283'),
('지구과학 3-02', '지구과학', 'Zero. 지구과학 _ 3-02. 식현상', '1wrhTVa2v0bbZSDUllIho8S0dR0bguoXI', 5281751, '91c37b7252903b2b89fa9c617803bfad34969e67ab533807fd37fdea441a448f', 13292772, 'd3f18ce152dd37f4af2e7fc603982bf8ab3d75309f997b5f4c0f2737628a6ecc'),
('지구과학 3-03', '지구과학', 'Zero. 지구과학 _ 3-03. 별의 분광형과 물리량', '12BavHUlJsxA-YxO7jmNQFGeI_CcNS6qE', 3535201, '3354d99c64ef7192fd6407f47bb1748422f9ca85cebeaf519f1c8697276abbe2', 9993553, '30edcf8463207ae7fb888f18678083dde19d20f8750d4d1c827803112f1b0709'),
('지구과학 3-04', '지구과학', 'Zero. 지구과학 _ 3-04. H-R도와 별의 진화', '1PHKXNGKupJERG4dstND1HYwecaRrGD0s', 6873951, 'c0ad5a4cd69675701b09858b11c9572d65f46b66341b5722c91ec3476b9df39c', 15774486, '56476b006b719c359be95668c59165cd8ffec48bef562f9a2330748f78cd5bf6'),
('지구과학 3-05', '지구과학', 'Zero. 지구과학 _ 3-05. 외부 은하', '1K8rTSbOxV7rcNHcBQ-bc5nv2AsvS4Xp6', 5187428, '354091d771ce968c70165a531d5c1d8cefdb900a34ee1da62b5745b16b74da5d', 12028773, '4353c05b8692af0113c9e4a7e4c1d606ec0fa96be011116507db1839805b5ef7'),
('지구과학 3-06', '지구과학', 'Zero. 지구과학 _ 3-06. 우주의 팽창과 진화', '11Clz9jlb2IqOkAYZDQBcZL2YLJ6qtqPE', 3763532, '2252950546afdc42fc020afe7d0e6004cc2e272e533147fff261248017c1a66d', 10552053, 'f6f1e5708e450d86a709b94beabc64c0de5a1be5f3eb9a52cb4d89ca41254968'),
('화학 1-01', '화학', 'Zero. 화학 _ 1-01. 화학의 유용성', '1eZGMznXMcZY8UkRBCQLSSOkMhiXnVDVl', 5631472, '0171ca0ae020204d88d7d093c51eb3564dd4832e24f4026b5bd2c7d00248f03e', 17035012, '39fa94b1ec35c559cd07434bb0c493d67202b1949622ffb004bd16822b7e1981'),
('화학 1-02', '화학', 'Zero. 화학 _ 1-02. 몰과 화학식량', '11ar_En_XG3TGdd7fjjga9NS0BNYEYeQy', 3800506, 'd1556afe7ad1ce456cb8be08130f1c5b0571ba69500e60a978d7f1c171d95e28', 13177614, '0ff5fb26f7848886de7b77ad7245a3bd1ac8aff1bba85b90934dca6030755bab'),
('화학 1-03', '화학', 'Zero. 화학 _ 1-03. 화학 반응식과 양적 관계', '1ixT145GqZH1e7xDtTWaTiSulgqL8vL1h', 2941720, 'a353cd0ad389927b57057952adb4b847aea3b39b93d9d5d8f0ed1b9a0f46df4e', 11598271, 'aeb2373acc0759b3c083da92e54f90bf6cb525ae219e07158651281cec52b79f'),
('화학 2-01', '화학', 'Zero. 화학 _ 2-01. 화학 결합과 결합의 극성', '1kgrKsBeMM9pxukxWAkcDZB9hp0fpeKfc', 4758228, '2c78090f41316db151a4b5d91f0a40c85e56402764e587f36375df328f0700ce', 14520134, '731a1c2d4d0c470c2b8588dbb2a642e4005f473c38fac5104dcc159e892e0c3a'),
('화학 2-02', '화학', 'Zero. 화학 _ 2-02. 분자의 구조와 성질', '13UOdoYhXgI1S5f-2Br6TY99spimoA5_D', 4175849, '5cda4f08e7947636cf319f5e8f8774c2a8d410ea66c08f31dcca72eb95b34f18', 13337800, '9ec58f28ff99099fd4fb59504638f21b0c380c74c3dab9b673a7d42bfbd84884'),
('화학 3-01', '화학', 'Zero. 화학 _ 3-01. 화학 평형', '1n6z08KQ_F-18gDVvf2HvLIMZ9Vx9acim', 3479816, 'b5cd583192cfbd4c1beb9ead87ada1b3499c95a2c1b124d9d6ab38b392dad2ee', 11065858, '0a6bb61d17dd1a1f5a092430a9bf8f23a83230a39558ab21d15351d47fa2f0f4'),
('화학 3-02', '화학', 'Zero. 화학 _ 3-02. 평형 상수', '1AjTB3LTpKlsGAG6SdSSSlnH4k_wpS1w6', 3104083, '573068ff3de0f9d993e08db1d18af96b27539e588be02971a3e02f81ffefcd62', 11071725, 'a4a2e41f31a664ee5cc546f41058ed4ae39fc0e6bfcd6b2f02526f1b2f796fd3'),
('화학 3-03', '화학', 'Zero. 화학 _ 3-03. 평형 이동', '1uGCIKgUP48CihrIKlKCnll7_F93CkaW4', 3453726, 'c6f377b10d893a891194975a3940fd80a2f1ea47654b9d389308f337ac346980', 13544910, 'dca32d944e45a04c742f55bcb32f201b2eb171718ea70a60734eb1b5d3d39a90'),
('화학 4-01', '화학', 'Zero. 화학 _ 4-01. 용액의 농도', '1DjAGVeY32E2hyRLC7BISEc5eyA8kvbyP', 3440301, '1ec6184774bc5561fcf91d90cafd7d2a8891a7cbc2cde5622b4b870d6ae4999d', 8043761, '1feb84090011e81d7f38c0e3d7592bc7eafae4c7d3278db41f60301b16b22352'),
('화학 4-02', '화학', 'Zero. 화학 _ 4-02. 물의 자동 이온화와 pH', '1QlJV7q6HZ0ce9NGM4JM2_jqQQvZlkHnQ', 2901321, 'd40376b0a4c46d63b444acfec3eb3c3ff0e8ad2eea09e969bbbeb62647641fc7', 9426995, '3c3885f45cd71334cf4267a305c38f5817b598bc57f8a84162dec4dc8934482d'),
('화학 4-03', '화학', 'Zero. 화학 _ 4-03. 중화 반응', '1teNvw-ls8gpHJ4b4C2abpHT_fz6jhRqw', 3096459, 'ecf7a47ad51fedbc7dc2f0e81613c995313995c6516695387e6078785f378c3d', 10950243, 'f2415571c3e28455369f0238c6050a874fcb25841f9a521f395795beec57fbdf')
on conflict (code) do nothing;
