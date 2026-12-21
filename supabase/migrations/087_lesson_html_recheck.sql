-- 087 자료실 수업 HTML 27강을 재검수판으로 다시 갱신 (12-21, 정서진 12-20 "업로드 끝나고 배포해"의 이어짐)
-- 086 과 같은 방식: 조각 압축본(br_id 쉼표) → 서버가 새 판을 Drive 'DB 파일/수업 자료/<과목>'에 올리고 같은 자료실 줄이 새 파일을 가리키게 해요.
create temp table _u(code text, br_id text, br_bytes bigint, br_sha256 text, html_bytes bigint, html_sha256 text) on commit drop;
insert into _u values
('화학 1-01', '1gli9ul5lGI4meDO0MvnRsrXzySoJ2pe7,1JHyRFDkIb98uWSAWwABzJi5KnkKF2CB8', 8385654, '7ec7ec4bdfb40442a94eb2cdb1356ad6837f6603146d307e5d408eeeaa21f06c', 17139744, '26ec79a4f901b2034ebfad66b615608dad00aae9ecce16a3f963671269fe4495'),
('화학 2-01', '1EtAqeAH9PC3YO1-g_lKj48C2a8-Rdh16,1wuw36xmSctb0uchFH7988U-Mc6v1E-uJ', 7514975, '4b2b723b9e43dbdb0d2b76b2cb7c7a98571ae0ab0a58473f138411b093f68145', 14630459, 'baad4f22837da5d597e294f632f99df55ec46c0d1f4be9a2202944e0883a81bb'),
('화학 2-02', '15ALmyb501mvqvERrPae8xRS-ihHETVu6,1cCrBxdFrjwOy7N8nRXF7W6lBNcIXQfs5', 7310474, '2a2200b324ed2a7f09c75d2d48ef06f47fc9ec1cf689a9e5020786c473171d43', 15117975, '4d3100623e492a9dbf9267a34da24ed4c4e741017e9349afcfc4c362c35535a9'),
('화학 3-01', '1-3VCjX800YYFrfPgfF6qhLhIwj1U6aOU,1TM6evO4EYmWhCONWC4auHSy2Im7JDEjE', 6232256, '1f34ad6af28e0957323ca1029f942b61b0254f4f86c1309a486a49914a2bca6d', 11166532, 'cef4dbe3640b7755cf6f1e30a302800d1f0b5fa1d7d311c507d488705df7327b'),
('화학 3-03', '1XyocBo96CI_KXvB9_HeZJY3LDpalIbpv,1hgkvEmuJmq6FwzHmhMGVqqFJVmjXQDqa', 6210626, '6d429bbda382831b089c9542e2ac522a6320cc853f225012864c8b2d0e6b7709', 13655881, '0b542796e7b0983e28a0b6a4bfbfdf6a189aaeb113a9c26f82ad5423aa7ce6e5'),
('화학 4-03', '1Q126Mbno5taOqb8coeA331ZTPIkC2QdZ', 5849554, '5b2bcc0643baa8a96b3eef04f9ef23b553b9481364c6ed024a7ba009ef18300c', 11052669, '1adfa5cc51dca048ada7b4dc772264cd98ba40bbea4ef3669a631c3b9ef3d318'),
('지구과학 1-02', '1ymd8J85rJ6FhweKDYQGlG6JRJn-t75qN,1QT3Aa-QUJDUF6aaiZcGExBd0WzinzBZ2', 9588508, '1c4a406ddb958324b0df44f2e7eb7017a93b20d3dd42504b80e80d4e580c19d2', 15549540, '2829787495e9f33faf0dc8d5774de9cfbedba15fed42aa3cafda2fe84c0ce4fc'),
('지구과학 1-04', '10xmWYtKhL5PccvYuSp0AiSDO7M33aPK_,1zpzuiXNKMVMOAXmc2yBpx2Ig3yVJ3XKl', 8255820, 'a88264745463f875f9cfe40ef4b19c0f41d71540b5ef728732ec357ebc2ccdc9', 14048932, '033013edeacea928e0f592423f2a5a2db899bfe5ce829260e576d9da04de30a5'),
('지구과학 1-05', '1RLyzfUlu9Z1btpznavHResI_bJBlwpds,1eFb3Y3a7iEPl2-XIomwQ8W7EjR9p3vAg', 8350808, '9b97fe4776fea59f8f335b3ff88f325c50880cdbe157d2ab3cc52db51e07222d', 13657519, '5779b92d931e915a7b0477efb76f75942eaa2fcbc8db9fb688ff0aa690ecf2cb'),
('지구과학 1-06', '10Wz5jFCjXu1rrlErBitO6JpRcGw36ajx,1u94mDZT7w8zWelrlDHqJj4Irksjhic0q', 7342601, '88037c9cceaaf8f40e7a6826d57dedc048b7d31db9384fd87f69c7b69a26b4fa', 13452306, 'd33693ac9f2abec2a8590a4d022d7edcc9821b361245678ea80c90eadfb9ba0d'),
('지구과학 2-01', '1h4VPMAGbiNBckTwXMg85quSC0wzbTVeO,1H5XociX26hpEoaexVhQ5zWqWKQEd-9S6', 8673421, '30e42d5caac9887e9969182e95e6e36350076f1d85ed0f4a2ebea5c9d7ad766a', 14505936, '9c63b0593c23f24cea0a3302863f78b0135f25eef1db66cad1a85e512946ab8e'),
('지구과학 2-05', '18XSf19ChwM7seaG_uxXme1294kh3ahEQ,1R5QqS9JOZllbcP5atVXOoVbpReN5ke6c', 9675385, 'd20f8c136f6dd0fd0b0553b8c8128d63a2d5359293476518aa1819e8ea2dcbce', 16151785, 'fe4644e9ff4df1d808ffb5347e4197d58520aaaaa1ea7285d5f8cb5039bb76d3'),
('지구과학 3-01', '1irfz28rdHfOb1ckK5cqjynpl7lQMjVH6,1SQzf00B909MYQmkTDfN1Vg6iqsyK4yvM', 9852617, 'd5b661dd092f382c4b083d677763f124b3dc8927e9bf8a32c4c5a837fa5cfb2d', 15512850, 'f16fcabdaf7e92a182ac906929f30cd3ac73077ef2347767b49b4599e496b171'),
('지구과학 3-02', '1yoKaORIgafhGiQOgZU_xrIWOR6jqMHFW,1X_wWO24PLLOlwanFkKcHVfZyAv7jF8Rs', 8218671, '7a19c81d2d07db80af77a61d0df09612d830ba1a6f25020d07982daa87710f62', 14188863, 'ff04b35fb06bbf421a5287422f8c6dfe3a45bd7cc9e6308531c9f24315258fd8'),
('화학 1-00', '1eyJKxvUk4yowGF8-wUTs1UgI0Wcs4NqF,1CpghFMehmD0GSfB-rvBRrJTbf-toO403', 6054010, 'b4fa7c21242941c4ea983c389e2dc96c66017e013ab1f62b8ef95a4a8c05379e', 9013440, 'ed7f5cef4f7bf9d9f8cf2de5b5a32b6009bf9e6c5a02b6fc93a72860100935b7'),
('화학 반응의 세계 1-00', '1kDUs1oBX9FEePa2KRA_DSC-K_S7Z6_AB', 5874462, 'a063cf8983d42695048975bc0530fbdb6ad2acc4483c4f5be683806979f3e712', 9627289, '088f556bc884ba308903e707e5d9bd9aa57c2f053adcb7463d9ea9e54be5c2fa'),
('화학 반응의 세계 1-01', '1M8jq73sx2nsxJujDFkG5h1-RQIBPnxf4,1d7mtcqwD5sYN9xd9AhqZ2ndxGMPUJmgr', 6683850, '7858b705c08f5d9b8c8f3bd4227548afa99393a0469bdd8c3d0083363e7b238c', 12739989, '70e4c0989311c4226acce15465b0f2b8fd2ff88817017ad6f413d9459cf8b302'),
('화학 반응의 세계 1-02', '1X4ASnCq7e_wpoXPjdA9eS3Te8E7IKm6i', 5560031, '34b8cb98de9d826abc2e133242878d113b0348194d4b2228d8d28f839880e48d', 8294628, '7168e39e63ca68044a42baadfb0a384d7a7a2092223dd1955bc58cd43fe26435'),
('화학 반응의 세계 1-03', '1A25f_Tn7sQKR4uIaXbSbLt8C-_1RY8bf', 5551402, '9506d526e24e0c415918a249e1cddf58c79970b2887df8be6a0139969dcd05c1', 8704808, '031e1a576e60d47e150e407c32c4cc9bbee773e24653fc2e91f7c217a97c5330'),
('화학 반응의 세계 1-04', '1KIzuVAkGiNe3MsGccX6bRCzESKIKiOgO,1hlYbcKtu8F-LasifYoX9CRbdT-Qq5TQU', 6362223, '494fc7f969cee3c2129fc6b3b607f95a325416654083503b9b8c62c333db97e6', 9658773, 'ad5c427b1750ae774e81f158f3dd6e971ce863c5c4f9ef0878622f5861f812f4'),
('물질과 에너지 1-00', '1KnQGc7Nz7sNaHsGwsQ7vmz8qfAA48jIM', 5803982, 'bb7d5cb02a3b38d7ae30ae643da5552abf302693129b16741e86398611f89ab9', 8701459, 'c588a5364b35c4071ba5a4238fcd545efaabf8f7d96073f9781b6ceeab39e530'),
('물질과 에너지 1-01', '1AuD19CECQSAvmijgOonh6DAVpqZ6B_GE,1g-RAxWp-mnVEJ8UEODk_vjCX3t6dzHYc', 8547863, '1519c1089358bdcd4504559083e324be11a69b14bf2200aed495dc935f2b8053', 14981682, 'a65551fe66b46c3d25ad6cef49b4d8cb1a9b91c1778c956c7d38306b811f1190'),
('물질과 에너지 1-02', '1lWt8Os-10VwUoauawlXf4tgold-3_jJ6,1OfHhMbqMDaLVIj-Z5DUXD2KrVBT6i9P3', 7625411, 'd9d3b78a9639321735b6a3f2be584bc65f2a417261abb02ca250ddf6d0ce3c6c', 12580609, 'd071d4816c74090870b59e283e34c5bf066d454ab443e9a03c39124584e3514f'),
('물질과 에너지 1-03', '1Qh529u_VV9CwPykQc-e0DZUssiDfueqO,14kirqnuH6MfsammBCtAuzYX77lQLCN7P', 7728596, 'b970f2faad1f085edc1e2632c9ad7198e98f3228575b8c8e72ffe44421fe7dee', 12335122, 'd9b306e4b1e7710fab0a800629e2f60112eab6397dcf2ece148ea9bb592729a0'),
('통합과학1 1-01', '1MPyusZqRe9D4FixQdHxYCnBB0Ad0t5G3,1qFV9PEtNlA6SlVvI2ZUZOg2wCDbLM2jP', 7561362, '76a064f357ebe745b57b65210bed31c952aaacadf7db5974eedbd35c81ef051d', 11386273, 'f9c8c63c4b3d96842fe976dfd965a5d8ed9b5e7e690cba9baaea6b1509030d71'),
('통합과학1 1-02', '1D0SResUF2dWV_eulCYZRtElguH8TQ3X-,1zU5oVmFW8UVRXlH263EXXv2GUS69FGk-', 8074541, '01f126cee520ea0f318dbf6ab921e9617c4400d6a5df540f4b6c0dab4f966097', 12648191, '88b9bb3a12cbecbea498828d664db41715637290d366db8c5b65520027f6ba31'),
('통합과학1 2-01', '1b_rZ7ke3d3TTnQoDEckq_p9VCrX2p4Ue,14cOjTiLZhPXssmiMPHRREnVzspXwwLLk', 10077591, 'cad9b37ded9d8eeec085e38b4ca4553d9c1406bb9ece9cc265add35f59c5a4e9', 19253771, '8f32fe3b8832341815304f46ba147a9c90f9f17ffea20ba320f1a15a65c3e5e6');
do $$ declare n int; begin
  select count(*) into n from _u join ops.lesson_import l using (code);
  if n <> 27 then raise exception '바꿀 강의 27개 중 % 개만 찾았어요', n; end if;
end $$;
create table if not exists ops.cleanup_backup_20261219 (tbl text not null, row jsonb not null, saved_at timestamptz not null default now());
insert into ops.cleanup_backup_20261219 (tbl, row)
  select 'lesson_import', to_jsonb(l) from ops.lesson_import l join _u using (code) where l.html_sha256 <> _u.html_sha256
  union all
  select 'materials', to_jsonb(m) from public.materials m join ops.lesson_import l on l.material_id = m.id join _u using (code) where l.html_sha256 <> _u.html_sha256;
update ops.lesson_import l set br_id = u.br_id, br_bytes = u.br_bytes, br_sha256 = u.br_sha256,
       html_bytes = u.html_bytes, html_sha256 = u.html_sha256, done_at = null, error = null
from _u u where l.code = u.code and l.html_sha256 <> u.html_sha256;
do $$ begin raise notice '087: 가져올 강의 %개', (select count(*) from ops.lesson_import where done_at is null); end $$;
