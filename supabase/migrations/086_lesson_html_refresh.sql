-- 086 자료실 수업 HTML 갱신 (정서진 2026-12-20 01:12 KST "업로드 끝나고 배포해")
--   · 3D·애니메이션을 넣은 기존 강의 14개: 새 압축본으로 바꿔요. 서버가 새 판을 Drive 'DB 파일/수업 자료/<과목>'에 올리고,
--     같은 자료실 줄(material_id)이 새 파일 주소를 가리키게 해요(줄 수는 그대로).
--   · 새 강의 13개(화학 1-00, 화학 반응의 세계 Ⅰ 1-00~1-04, 물질과 에너지 Ⅰ 1-00~1-03, 통합과학1 1-01·1-02·2-01): 080 과 같은 방식으로 새 줄.
--   · 압축본이 Drive 커넥터 한도(약 7MB)보다 커서 조각으로 나눠 올렸어요: br_id = 조각 id 를 쉼표로 이은 것(순서대로 이어 붙임).
--   서버(LESSON_IMPORT_ON_START=1)가 받아 SHA-256 대조 후 처리해요. 다시 돌려도 안전해요.
create temp table _u(code text, br_id text, br_bytes bigint, br_sha256 text, html_bytes bigint, html_sha256 text) on commit drop;
insert into _u values
('화학 1-01', '19Ju440w-Y9YqsdhUu3a4olm98Om0Fznq,1ViliFNIt872Vgaay75k08YPPOd0BzV2T', 8385668, 'cd35a510b07e955020f571ae93929b01ba05c65fdf5ebbcd320ab3742245d331', 17139744, 'a2d6a044e1741550497447b765f98f4e3e69ea8f515cd24b987bdbdd55b89c40'),
('화학 2-01', '1tTIb1fLm8KmpnznyPbJGCbQTp5xa8uhD,1jph4ihuQzWOXTSeG1ZkIOrgFpvZ1HC3u', 7514969, '2945ca3cab32deb7298aafd1320ec1109a341436b709e625668c44a72f78e3af', 14630459, 'ffa79610c5cd2588e8f2f3f1002b97b47dcffae3f900aa80ff06f388edc92762'),
('화학 2-02', '1_ga1lDGM8soIgi-zUJCzgnmAdKUoaUj3,11IC4GUUw8jCP7ofn_GfglRO_XDQskvt7', 7310101, '1a41016b45805ab7e932bbc3eb601ff5250765f9220502621816632080694967', 15117509, '128eb8ca10931605fb0bb6191514a25dacc35047e5cd1d4511b7a25c9e8dec88'),
('화학 3-01', '1z0BrQuur_bpG18uMU7BMHHPSOwQFGACQ,1pOm3NVvJOuAksRtg_B0vDdIgLC64p03P', 6232229, '00c0d8ef8777d21436c9824426a49079a3fcaf2673bbb0728a3fbcb9f9182a72', 11166532, '0ec42688131d2e5562d5c19e14712ebb7a32cd8ce4f25e096f2c88e761c28a46'),
('화학 3-03', '1EsJMjGVXkHtmi-4Xk5CjwkpzTcN2RfhP,1FYO3h72hwMe1vaU9njIGmJldzzi7pW8t', 6210342, 'ea7910490c132d8b958d68d59fcbccc20e7ac6fca6fc1d0c945a8bac47563e94', 13655881, '854a698bc2228d457d05525a8dfddd376c87aef95bf0290fc901535f97186670'),
('화학 4-03', '1e05oCRFKWHq_ns4gg_SBcA3ow5ZEEuD-', 5849715, 'd47f623823e6e21abca50cb8d831b14258e80ebcdbf608c35bc1a95dacf8437c', 11052669, '68307ea6848651a5ef527b94e92fd09d41d9c55224f6325345514b54599e0877'),
('지구과학 1-02', '1iZ9fzeouk45zGi3XdS4jklP9N-XKa5PI,1AVSHLt878eawiKfk4Hk-WEPI_Anaphrw', 9586193, 'de41ec1563347417fd79dd671d1583b167e00fde909481c94d861560e98b3197', 15549474, '61b8c01184baca247cea3473d06f85ea31343d1c4710ebaf1fbeeb84bc2e0d6f'),
('지구과학 1-04', '1YwIQDiPHu_fTn61JjnDn-jc09qtXCmWH,1T4XgsgbPPFvh0JKkdPAKxcNtTy0MUM5q', 8255939, 'ea96a9fbae73b887ec38242594de141fa39aa1c47a8256e95c15ede580ae4a65', 14048932, 'afab91c540a390e4a8b92c0aa5bcd52f4498aa2b05be09172f0cdd7bc337bb12'),
('지구과학 1-05', '1dj7PlKSCKdFlfPHLRRsaYpyE75zferiu,1GD_rWjqpqEQyAIihLYmqxPjolvanGZoo', 8350764, 'f7e90e557d284a4844bcbd8b49ac0b8ef79d620d92a625bf7f6afb383403b4a7', 13657519, '7b76769187aef5186b4d752d209526ac4862b0b0b5723c81116c1de167aa33e8'),
('지구과학 1-06', '1zaPlFIhpwoIdhpBdkaLbY4OmHuMAj4kw,1Ow4jIKcCTy8NosUzrWB4kBUo6X4sXh6H', 7342645, '0f33d275004f3d35106b3060829125da07b4e33981bbe8d8463f7e6a7f087766', 13452302, 'd87f4516818274367656d2a308495d37e99f1f8545e7affe2a2b2435513cae18'),
('지구과학 2-01', '10EB3YXTiW6HCCnibTu3-4a5nUKkVNkb6,1c-OvQGo5Jz-qCsdsBmCZgfS3stYa_zTy', 8671748, 'f55aecbd4e9d2c7b85a9baa74a44757b19eb18ba438a2eef4cd7db7dfb167284', 14505936, '43896bba90a746771059419049d7600bd33b7d124fa2f9899306734fe99bc267'),
('지구과학 2-05', '1t1peboyxUQYK-6v9phKlwXpykeomW2iO,1yAZupQ81R6-ZoGTeQQlCZLcMnQiWWZtj', 9675303, '9062d7d7e8dbbb9a354230c992b9b3703cb36cf8bc0a5ae36883b0a90101ce73', 16151785, 'ec83d57c7ae0e5f0827bae35a07bea4a8e4139e27a39d78d310f7fb40203de66'),
('지구과학 3-01', '1fw8CA12ygk4dSGiHzRVIO5LckcUqP_Ur,1-4Q9cd07eggyo1theyEB3iHMWL2vvy7c', 9852676, 'c62b0672fae1972b488cdd6219584c3914bbe37c616edf0a4d42d8f1d113af70', 15512850, 'f613d5a6096c079b5ba1a3b90e936141f05ef898216c7f5aa31fab3c4fd495ee'),
('지구과학 3-02', '1_VOIulqrBigSvah8snq5ZGK0Ogpu3dET,1fD4MLdvEeQ2CJumSsxf0B35E3Hr08yKw', 8218772, '5abbd76922b55079361fe0c7419e480ac2d81d67de22261208375c8549e134bc', 14188863, '7a450190a69970b33aea4fe7e607ee0a61b0c2ef375d49005e766788d1567344');
do $$ declare n int; begin
  select count(*) into n from _u join ops.lesson_import l using (code);
  if n <> 14 then raise exception '바꿀 강의 14개 중 % 개만 찾았어요', n; end if;
end $$;
-- 바꾸기 전 목록 줄과 자료실 줄을 남겨 둬요(볼륨 수동 백업이 한도 10개로 꽉 차 있어서 대신)
create table if not exists ops.cleanup_backup_20261219 (tbl text not null, row jsonb not null, saved_at timestamptz not null default now());
insert into ops.cleanup_backup_20261219 (tbl, row)
  select 'lesson_import', to_jsonb(l) from ops.lesson_import l join _u using (code) where l.html_sha256 <> _u.html_sha256
  union all
  select 'materials', to_jsonb(m) from public.materials m join ops.lesson_import l on l.material_id = m.id join _u using (code) where l.html_sha256 <> _u.html_sha256;

update ops.lesson_import l set br_id = u.br_id, br_bytes = u.br_bytes, br_sha256 = u.br_sha256,
       html_bytes = u.html_bytes, html_sha256 = u.html_sha256, done_at = null, error = null
from _u u where l.code = u.code and l.html_sha256 <> u.html_sha256;

insert into ops.lesson_import (code, subject, title, br_id, br_bytes, br_sha256, html_bytes, html_sha256) values
('화학 1-00', '화학', 'Zero. 화학 _ 1-00. 화학의 기초', '15zEvL4O3YU3eEJ8i7S_MWa9xytpo74j2,13gTgPU6C6DrQ4z1DwfqCF1FJF-7wKEhH', 6053733, '2868c7d452e091e4aafcb6b1a6bed75742af046f3c0d06154f6c6cfff8ef7e4b', 9013194, 'b0a2fc3c229cc5f8328b5639dcc153909171647feb390b3e4b377eb1e2bc57f1'),
('화학 반응의 세계 1-00', '화학 반응의 세계', 'Zero. 화학 반응의 세계 _ 1-00. 화학 기본 개념 정리', '1Pf3IP8gifOpHU8a_v_NsWm-oos9IXDL7', 5973693, '2e2bac08aeb31addb023a29e7cf29bafdf9a119693d876295744b6028c8699b6', 9765917, 'a11982d3ddeb810bb8a5c77ae29a11e737515ef660d41291ae4ca05c144480f0'),
('화학 반응의 세계 1-01', '화학 반응의 세계', 'Zero. 화학 반응의 세계 _ 1-01. 산과 염기', '1RlS_irhd8HhfQYDoWXIRwFCU9ZQjVOen,1Arq5y15NCtlLVjQB_hIALPtNnbqKrlF5', 6682989, '0b84d50014bf2c7756bee3ca3c24054e04513690286a1b6930f9da09494e718a', 12738512, '180e3473ca7103c88a99f21ee5899c536a8574c8b699c5db69aa13b4a8d6a47a'),
('화학 반응의 세계 1-02', '화학 반응의 세계', 'Zero. 화학 반응의 세계 _ 1-02. 중화 적정 곡선', '1cNOZyQ1j2Vzkx1jXKFLRXSdnLUGduYko', 5559932, '34f20c78af67e47c0b42932ffc8f8ab378c7e4fda77481effb7cf24f913e7c0d', 8294646, '4885040a6910d9283e336dcba1f2a6e8f9925901fca81201a6c32572d8a4c835'),
('화학 반응의 세계 1-03', '화학 반응의 세계', 'Zero. 화학 반응의 세계 _ 1-03. 염의 가수 분해', '1F7IDL33IbWFT7pPjR3ViIP1AnjMs7myk', 5551436, 'f1d8bf8b607163e18a1082797fb1b89743aea6192512d472e669485be3f29064', 8704794, '95b6c5956f705dc9d3e8be20386d02fccd54295357ea1088304d87f2e0fb427b'),
('화학 반응의 세계 1-04', '화학 반응의 세계', 'Zero. 화학 반응의 세계 _ 1-04. 완충 작용', '1bjUJ8pXxnxqF6h2BbGx-n6IlvwpYtnJm,1jiv44Y5bFEHrU2sct9RuI2E9WfvSwCoI', 6362021, 'c71b9b7b2480452c7aea115ffe6bdf0a5ea204d6b49e64e5077776e324e0b236', 9658772, '96cab69dc997544b726df17dc00c34fbd684ba2b724d5892d4f4e0860d29902e'),
('물질과 에너지 1-00', '물질과 에너지', 'Zero. 물질과 에너지 _ 1-00. 화학 기본 개념 정리', '1u6MUApH_E4BPe25hL4B8ajnvUQZd6Ana', 5806097, 'bce6d38a86d1a5e9eae7e6cb65a18aea7f7e788b257218e2edd48be39b491aed', 8701464, '926c65977f7a68df28e198b0489bee45e913b1e8c24cee0bd36eab1f642692bb'),
('물질과 에너지 1-01', '물질과 에너지', 'Zero. 물질과 에너지 _ 1-01. 기체', '1RNanKyQetf1cs_Uj0yO1gkARuHEhGrIi,1lSEBJwMEgCJAdYLYtKWze5qqXIL6BzcD', 8500283, '87112d3109ccbc168a19edf1f698827a76c1f581ef66721ef9b794621e694b4b', 14991147, '96c4369dd87d0fb51d00bffb5dedac350c692ca607515e4343a45b019fdee212'),
('물질과 에너지 1-02', '물질과 에너지', 'Zero. 물질과 에너지 _ 1-02. 액체', '19cE2VY3t3CmadVSUaMPhneJkeM0d9Uqi,1ASG0aK8P8aA467xbQeZYNWIvIkgCskHg', 7623277, '4947aa8ce460fefadb538b5678bae008c1192fa22154c627d1d1698e9d784457', 12580483, '480b994d4a6ceda9e72caf77c9d533850f636eee216aaf8c3934e61017034762'),
('물질과 에너지 1-03', '물질과 에너지', 'Zero. 물질과 에너지 _ 1-03. 고체', '1hgam0ksmqtPJMZSvONDI6YuFpMivV8fY,1xqE57mmjT-Q--kpnpCFKXDemBYzBUlaK', 7728501, '4bfcd980c3aaaf4dddedd3b515d8b2207014ed61afecf2589ea0e39b1ed3aa83', 12335123, '6ecb257fdcde150c67d74d71dc2b786adc24ee4118482fbd5abc49c3598cdaae'),
('통합과학1 1-01', '통합과학1', 'Zero. 통합과학 _ 1-01. 과학의 기본량', '1X5S0W9xmYzdm31XQxI93yFdfUlMGPSqd,1PneKSS3uPWAtgeWo12L8v_wydNePWJTx', 7561384, 'bef2a424f5c92b593221b5db440f3682b10f1139ae0af1c3b36254c4b24d36cf', 11386141, '84d0e6f879391290a355c51f5546d84cc6a27ba5384eb6c24526d0cee25da923'),
('통합과학1 1-02', '통합과학1', 'Zero. 통합과학 _ 1-02. 측정 표준과 정보', '1kJ5U8XDBPCN1T6PW7Zevz3UhXV6jWFK7,1eoiP7SLWfwcsNgq7DimeJvPkVZjryIPe', 8074448, '2f64b50ac88a09313eaebe503d7aa2ab6458d10d3ffcaa98e70c73ef0cf3b9aa', 12647860, 'dc7b088f7944bc097f3b06292ec936aa51b2097135c2b9a51235194267c797f5'),
('통합과학1 2-01', '통합과학1', 'Zero. 통합과학 _ 2-01. 우주 초기 원소의 생성', '1szGsCyYVvs_tjj-ghpuJ33oCmYJWX9bb,1hGNSlxeCltpztdpE5Le3GKZ7wNqpBtX5', 10079619, 'a603f5043c6904aa736ee4bcd6ad47a0a571a6af74dccd687970cc242478896f', 19253388, '28333c4b0810d82a1dda2c217be57c330843fbf38528969e29ed1b4506258549')
on conflict (code) do update set br_id = excluded.br_id, br_bytes = excluded.br_bytes, br_sha256 = excluded.br_sha256,
  html_bytes = excluded.html_bytes, html_sha256 = excluded.html_sha256, title = excluded.title, done_at = null, error = null
  where ops.lesson_import.html_sha256 <> excluded.html_sha256;

do $$ begin raise notice '086: 수업 HTML 목록 %개 (가져올 것 %개)', (select count(*) from ops.lesson_import), (select count(*) from ops.lesson_import where done_at is null); end $$;
