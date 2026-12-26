-- 094 수업 PPT(HTML) 71개를 모두 자료실에 (정서진 2026-12-26 "운영실에 수업 ppt가 안 올라왔나봐,그거 업로드들 해줘")
--   · 12-25에 고친 24강: 새 압축본으로 바꿔요. 자료실 줄(material_id)은 그대로 두고 새 파일 주소만 가리키게 해요(086·087과 같은 방식).
--   · 자료실에 없던 28강(통합과학1 2-02~3-07, 물질과 에너지 2-01~4-03, 화학 반응의 세계 2-01~3-03): 새 줄.
--   · br_id = Drive에 나눠 올린 압축본 조각 id를 쉼표로 이은 것. 서버(LESSON_IMPORT_ON_START=1)가 받아 SHA-256 대조 후 처리해요. 다시 돌려도 안전해요.
--   · 수업 PPT 진도(089 lesson_units) 값은 지금 판과 같아서 안 바꿔요. 가져오기가 끝나면 089 트리거로 '자료실에 있음'이 돼요.
create temp table _u(code text, br_id text, br_bytes bigint, br_sha256 text, html_bytes bigint, html_sha256 text) on commit drop;
insert into _u values
('화학 1-02', '1_cV24WLr28bKmG-NN4pP4x_bA_hweuKX', 6542405, '19a180ecdc6b2bc8b7d95ee74de183739507da0e19d80ef138ae3f0f50a90d7e', 13178382, '4beab8bf5c3bb0f7329544ba63ef45426d2ec8fd751c3e0d188a344a882ed9af'),
('화학 1-03', '1Zcgc6-_--isHVI05MUvp0BEB16hNMTLG', 5681943, '18e4b2612c0c4836c93b6b8d441435236f4da8071c9876b876c7585fc87b46e4', 11598479, 'f400fbe754d1b8ede39d7a0282a7949e33c01895874496341a1984afa7b74c6c'),
('화학 2-02', '1SV3uWkwNT4VMJBDPAKucoZff5Q70bfrT,13YkO2YGAggi7ZTSD87UUl2ohFsYI89Tw', 7310643, 'd3b574993552560c395bde5275fc2e64887a5cb76ae2074edac7279fa1b3b993', 15118392, 'f84d0526e60683fed8fb8f2b129e588a8c67fd9694d7c77ea129d46c1dc749f6'),
('화학 3-02', '15eHOZDozA3Kh-Yv4-aZa9HuMqto7CZLc', 5848299, 'e5cc5d47bbaf6d07570adff92438e6f76672b9fca3fbc256388d4491a9b68fe8', 11072024, '3ba199fdc243c6a23581e0f6fc0cca72f5349264e9c7115febd5b8bb6e1a326c'),
('화학 3-03', '1s0cdf3qI9yOEzZKUR8v9dRoe-2vIajFy', 6210882, '53165dc760936066ed423004c9ea7b23302cc70eb5309d56e8ba3e8b58aaeaed', 13656060, 'dd9f92094b1b23e6618f56c54b679b3de4b35708e251464e0e464ee1779afee7'),
('화학 4-01', '1NhL1KJSisg2kJnvwVKa8y5Ron19ZxRNn', 3473905, 'e5ed57b0d898072099bf9e4e7ce20daa172a7bb50bf49a58026a6633fccee8c2', 8043761, '70b4a36d3e9b55f7d5218bafaa97860ef7cdf4a1c220825defc3a3fe19565406'),
('화학 4-02', '1OMkVXnrm2kKeFZ140ZEHrknK8AZvRjpF', 5643589, '4e303d2da747bfa450c6a737f57397ad751bc1d04737f853052fa1385bc0aa96', 9427105, '7ca6c38638a07de3719fdd0f232cc19e2a6b186939ba60bec3a5be6edb7e44a8'),
('화학 4-03', '13xq2jeWTl4Ad957zVjl_8wVX8MMUXU69', 5849616, '5b87dbccb870cd87a56492554ac72a00a5621868ca5a4808bb0f08b5492fc456', 11052893, '8c636dd4b7c01a45f487facab005c9171603446413489dbd109a53bedadc7c4b'),
('지구과학 1-00', '1mdEIeySrhD7UxGlNan9l-WPTQjbzLUlG', 5731851, 'c4b16af56d74d8593d694fbc113bf6f72cc62a30735ef3dae2e4f915aef7f56c', 8042494, 'eae7f9fcce1b35e02dfd3a96dcef071c4edc7e344ef850de81fd717344c30c63'),
('지구과학 1-01', '1d19lxML-peYEOks4mUTe2aAcoA3OJUEC,11w6tUQ6Qu1khPq3vUPsdVfo5wM3DO2Yg', 8232923, '6f2e389791733781230fb1f631803f79cd9da868611503dfb50810e22beea165', 13961558, 'd883e1ad9f664358d92f74858de3b244f968eea2cec60fb112eae355c0f2fea8'),
('지구과학 1-02', '1-g8nmGLLXPVL6LBggCiJeYDqMZXJa-Jd,1_Rr8aQ202NGnaqQBofjALQFMFnay1bfa', 9588656, '95eda02cdab5be063b989803da29231ebcd39e18e463757aef1e320bf657e970', 15549764, '2d4d179fee454bd9cffb727b7177a9360a82fa1d4c5f2985b45fc16eb30df9d4'),
('지구과학 1-03', '15Hmq8gylNRXzrbKBQEEGUB09roXolxxO,1fxG6z43_7BEe5aiiQATOb_TBqbuhOaTx', 9661023, 'b76b70a37202faf8a42cd1ec47b051a185b43e314a638223a2c9231bc14d87f1', 16011074, '49cb982167c7f557358226bfc83dbbb899fcc00d55f95df737326c92e620cbae'),
('지구과학 1-04', '1y9toE0CxU1pG0wiKAloXI5vh7_FgjE3A,1NiN5Gvoe8xzr-WEbD8pFVTx7HWG_38iz', 8255842, '98b12d659094f9340d66b4e9013eb7b77b7098197c4dcfa9dae7a3dc8b11aea0', 14049155, 'b2e578b9951ad909ca8b8d78e3750d6789d7a319a1175285fef3be2b73cfc813'),
('지구과학 2-01', '1DEGch54MMRZ08SFcfwN7Ayq5vwBcVk4g,1aVKIjy9R09L9313pQYMji0Yp5SUF0rpD', 8673946, 'f9cd4de9bb7c56f92d2aea3d808524046a2e8176e6e08f1bfb32f42eb6683258', 14506155, '0f6bfcb7357a55871a48293de624f18592c55b30887ada25832377a63bcef344'),
('지구과학 2-02', '1Vfx0EDgOfpaKPv4Ct4BxvJcFoXTNs-hH,1BNNAH1B-IAhOn26zqr1scBmUSfOWF3eA', 8437377, '44367dafd962280ef08f70da9f5ecd8ddd73b2b09d560b7690adc3daea6995f1', 12941606, '20639e88f345d09e58c52084710a3743f5dafb16f9727e0d649363ef1cebbce1'),
('지구과학 2-03', '1dHr4LJ8brZFS41rF-s6ICQPRbhBWlpYd,1plgZZ7wjp8zYY90TGZsu6YzRMwxv6ukv', 8061348, '91530a47f7988db5c615226de0686b515a9ca32e34553097a974fcaa644cb588', 13102787, 'fcf24f5fafddb7ef59978f139e6cd3d4f2ae7a4f5cffc247f9001ab19556d236'),
('지구과학 2-04', '18cTQdzTjtVtVi4PBqQfkOgyb19nwH352,1T7CXia94jDvmnhBMZKGoKsfmTfWPwhJO', 8073640, 'e718a45ef87b23b5af4df9d5f0dd942e82250ab0179c0ea615bda25a952e6e2f', 14152426, '36ac72ce25e3058c813062386e769dbb8cd9d20437f1d913855bdb4300ab0220'),
('지구과학 2-06', '1LqeIDChEm5rDYtscVQlAlRXiNx_c0qR6', 5776072, 'd98fb8c3dd011e91a1505208b9a15fc6b4b17f6ceca85d69bc4be52f216a697b', 9075215, '058f3f6d53381942f280ee4ce18794e3f1fdd17d36b00392e3f5ec209cd0589a'),
('지구과학 3-03', '1TrHMFttBnWnn_VOmqD-NdR-0dxcy9hso', 6226842, 'bdba95f0d67ce68fd482b78ce785dcb8ebfe4180e6b23ef2a6c302a3f350f296', 9993553, '29e4058d012fdc22a11a681018a0652b7de4a11789a2229be22adf999a9ad286'),
('지구과학 3-04', '1P4ZUSrPWdzSCRIcYUz7gAReXJnWBPcXg,1oEfkzworUEiuxusLhDuvU7IUhsTVCCN0', 9604820, '269aae14ae777b052368689f10cc11da97a0790b89a8b83ab055a6d9af2179c1', 15774661, '503304811ce9c9a54c749ab726c2a780e65637f39a9d98f27b53abe38b4b828d'),
('지구과학 3-05', '1W5vsKXsIW8JZZ9Z04EgAWKA_UOH_nn37,1R4V4-HekgF_IFV2m-8Ug8U-X5KJRhItl', 7881989, '1516a2fde78bcec9b21538364a10db0716cec8138c5f999eee787a63485c5f8c', 12028772, '3c3637b75373b01671ab61bb6cfc4ac9878e94f0a8e02c43c843457e361f438c'),
('지구과학 3-06', '1RUGk2UC3trLoZF8LPAk_c4o8xL7q68iJ', 6459842, '15215fa3fb2b43aed02f8449ec51990ace812c9a135a1f0b6f066601226dcef4', 10552284, '2d29229f9f7a89f99937247020cd1da6cd0924d8f61eae632dfce7d2b237b861'),
('통합과학1 1-02', '1kzs5QcJZKru95Z2YJtRq0Ofx3zBFs0wY,1tbeAh6DGdKrNIGajnd9T0pSGO-rt3SNs', 8077070, 'e85744eda7fba13c7b5a91f5bd63f22af130c891afca644fba34051b430c0c21', 12648414, '4f47131800583941ea9d3c39ffc5f31595f47d309261eb2aaa2499c5b5b6ca80'),
('화학 반응의 세계 1-03', '1xVo3Y2IQiV_QFtXLLpT1EEz7BoDh1ivK', 5551368, '25fda5ffb845c6b18d48a3417c9e18a95ae87aeb9a44b6c62dbdd4c77dca1346', 8705031, '73affa5355d7806b065178a5fcd55db736f36f0ac5fbbafc8a5d4888a6557332');
do $$ declare n int; begin
  select count(*) into n from _u join ops.lesson_import l using (code);
  if n <> 24 then raise exception '바꿀 강의 24개 중 % 개만 찾았어요', n; end if;
end $$;
-- 바꾸기 전 목록 줄과 자료실 줄을 남겨 둬요
create table if not exists ops.cleanup_backup_20261219 (tbl text not null, row jsonb not null, saved_at timestamptz not null default now());
insert into ops.cleanup_backup_20261219 (tbl, row)
  select 'lesson_import', to_jsonb(l) from ops.lesson_import l join _u using (code) where l.html_sha256 <> _u.html_sha256
  union all
  select 'materials', to_jsonb(m) from public.materials m join ops.lesson_import l on l.material_id = m.id join _u using (code) where l.html_sha256 <> _u.html_sha256;
update ops.lesson_import l set br_id = u.br_id, br_bytes = u.br_bytes, br_sha256 = u.br_sha256,
       html_bytes = u.html_bytes, html_sha256 = u.html_sha256, done_at = null, error = null
from _u u where l.code = u.code and l.html_sha256 <> u.html_sha256;

insert into ops.lesson_import (code, subject, title, br_id, br_bytes, br_sha256, html_bytes, html_sha256) values
('통합과학1 2-02', '통합과학1', 'Zero. 통합과학 _ 2-02. 지구와 생명체를 구성하는 원소의 생성', '18UaTiNsg9wcs65DPFwxDS5XT2S-3R7hb', 6810713, '17a53f6cf81740f69bf28ff44dcb672dc337699e2f1082d44d13c340c227a89b', 16789055, '0c93002641e8960515e7b169445b74a806d5ff0752aa1f089c241a7f0dcea592'),
('통합과학1 2-03', '통합과학1', 'Zero. 통합과학 _ 2-03. 원소의 주기성', '1s4OFStiB_6AsxTJrbG5C_e_iAmTz3OJF,1OJivmlbMnG8Y1y2CuBQ-wqVyb8-8iVg5', 7909241, '2c2bde04742938fb77414cb774464df780b454f2aaa13ef56dbc0380c094b034', 17477547, '0818e24586ff56bc8b3ed42fb728cf91f48d90e763e72658f8f0484b68d3a008'),
('통합과학1 2-04', '통합과학1', 'Zero. 통합과학 _ 2-04. 화학 결합과 물질의 성질', '1XB-wmoB8l6Dw6xX8vAjT12LKXe5SjfL7', 2806105, '876c8f17c757942b7d2b250cc07028f6c62422c2057bd6b08fb48bd77157cdf1', 10156833, '5578d181def8283101bd01b3c37d916291065aa5690b980960bba4e2575e3c03'),
('통합과학1 2-05', '통합과학1', 'Zero. 통합과학 _ 2-05. 지각과 생명체 구성 물질의 규칙성 (1)', '1PSDw6lEVsu8xFuVPBFBE7fz0VXHkHR_v', 3137321, '139f4ede25ba0c829488146a2dfa0c7f07081679adcc3c5617cba5d5b8230ab0', 9757026, '0989c99c000f8377a834f2a1db6f2ee590dc215572b0e48f190d0148679a3a02'),
('통합과학1 2-06', '통합과학1', 'Zero. 통합과학 _ 2-06. 지각과 생명체 구성 물질의 규칙성 (2)', '1Xwt2Bw1D8SXW0S8u6eLwwdjPoW7TzqgC', 2471279, '9a7634e76cd1176ea19cba9fd48412561a049361010474bcc2b3ff541572c95f', 8398157, 'b84114e9781655318625793399d7213881ffb59f8c18141b927857c482de7aab'),
('통합과학1 2-07', '통합과학1', 'Zero. 통합과학 _ 2-07. 물질의 전기적 성질', '1FF_GC1DRdbMPMnE0T4c2_Jw8szIXkAGU', 4663128, '803c640350fae83f5987ec2cc52575d22856fd398901c872f2761fd82c1fd03d', 11694964, '3f0bff22f183d6d5c8be1bb67bf9525d07e6a840d5f9040b2c174941e6299c18'),
('통합과학1 3-01', '통합과학1', 'Zero. 통합과학 _ 3-01. 지구시스템의 구성과 상호작용', '1MHqLtMmSfj4fwyAFko4Am8uSryGqU9qs,1ZqJPAK0YslQdsXzK2GOCTGsP32LErxz3', 9557655, 'c3a59ec7e523b7b3406616d4bc8ea356cb1a79aaecabb4843e941eac0fe85efd', 19711185, 'd07898d5bb8d82e5c418d53e6103496ab12da3cf80cd2f7a08176d6ab6953f0c'),
('통합과학1 3-02', '통합과학1', 'Zero. 통합과학 _ 3-02. 지권의 변화와 영향', '1IYlLqWgSrEVezaK6J3I9GO3I6i02HhVl,1T4ejw4ARMH41486WE7wPzMS8AFMws2Iy,1uX4b4JPdcg-JEMY-Ly84y52Hk01LWozQ', 18007120, '4fe7733ac2963a79348899cca00c61a9f7ad25c8b9fbcc6c441facf806899eef', 27083655, '9f316c4aea9951f9fa222f390d765b3a0039f9051f456cb80eebf746fa7a56eb'),
('통합과학1 3-03', '통합과학1', 'Zero. 통합과학 _ 3-03. 중력을 받는 물체의 운동', '1klls5dAy08oXjLxEas9S3li7pyF0Tp03', 3004398, '44a59fa12bf59c15b1955e28922daf91df28a0f95f0c918377f750fc4be12fe9', 9713423, 'aad3ca1ea31b8f47b1091da85399946ac5e20c2c2c9d631e003fc0edc4efa2c6'),
('통합과학1 3-04', '통합과학1', 'Zero. 통합과학 _ 3-04. 운동과 충돌', '1UkBPtWxEbo1Z6knefJ-FYLL0irNbOldt', 5210194, '3df8c74d7f524dc75bec2f9cabf0ab30789e6efa3d75cbdf49c2f11f6ceee27a', 12535999, '1382b8aef1852b318f0424633496ce2546f99e2cdcef3d374f5bcdd2abec3b71'),
('통합과학1 3-05', '통합과학1', 'Zero. 통합과학 _ 3-05. 생명 시스템의 기본 단위', '1zxAqwd_HvWXGfHO1cKRPIvX-O5wr7Cq4,1SzHXYZ6DuSGID-NVyN2jvaKXmeTFapJd,1cSrJU7qbYO1duoivWMvcSql9lrKRGuIF', 16790016, 'bebbed13ffbe4adfe21d93f95398eac16f34f06eba273a31f6acf938ae8720a4', 26732356, '9d68cfa4958905a3b5c45e1f7a522afab14df7f9eff19116ef2fa2455f8fcfcc'),
('통합과학1 3-06', '통합과학1', 'Zero. 통합과학 _ 3-06. 생명 시스템에서의 화학 반응', '100QS4UvcvsE4jEmYgUKmOOw1qWryyQrN', 2685196, '7d3004284a0379fa34cee422f2518c5f6e1d94a04b4cddeaffb89b698f553788', 8820109, 'a41e13f9ae177b7b871b2a4f1fd15155645c32f44ed3cfc36d85528ac8bb53a9'),
('통합과학1 3-07', '통합과학1', 'Zero. 통합과학 _ 3-07. 생명 시스템에서 정보의 흐름', '1fNxP71sshj0NKIKreo28Ak5aknK6mkiu,1_P04Po7a1miqRIkLHE_YeH8SACMMQaCC', 13113146, '5a227cfdc46a98677bf855c8e40027d3923db79e90ffca1a039fc1bc079b5a0b', 20024970, '7df1e5fd71b0e37654523032ae52e5159c4e18e7fd63b6d1001c2ca0b850b14b'),
('물질과 에너지 2-01', '물질과 에너지', 'Zero. 물질과 에너지 _ 2-01. 물의 성질', '1e69TyeQXWGOerDN8Z59-HHmKLfwNlfzn', 3439230, '4553e66cc42caa498c586605826cdea8e76e8f91f42b96bf86e30cd363eea1d8', 10175620, 'a02acfc48b9bda8decda916febed551fac598973da1c3af59caafb632c603981'),
('물질과 에너지 2-02', '물질과 에너지', 'Zero. 물질과 에너지 _ 2-02. 용액의 끓는점과 어는점', '1clvk9wKL220MHyYnJQWps_QP_L7jsbrd', 3284199, '8601927f39bd639fb3b38efb2a8716ff8da4bd78f7b75852d3342dd9838318d9', 10753304, 'e4ff7a9a179254fc1c2aa0aa39da9f69f48cf5eaed1f0870bb0758a75da83142'),
('물질과 에너지 2-03', '물질과 에너지', 'Zero. 물질과 에너지 _ 2-03. 삼투 현상', '1iLOe5LMZeNhIfAeEgR6ZNYj9tkF5zgy2', 3055175, '48b6096f8a379092aef7804a52d812cbbf93f422c006729a44ebffde64f404a3', 8262846, '4bf80beac0d9cd0961316b0cd34f6722e12c71a06a63911a73f1c4854b192123'),
('물질과 에너지 3-01', '물질과 에너지', 'Zero. 물질과 에너지 _ 3-01. 반응 엔탈피와 열화학 반응식', '1vkNzNpXfmIUEjYiWZcJT1KGkIZq5hHNM', 3630776, 'fbf3f1a4786bb018a50087360bc7deaa0808890071f9507af802bd312e15e22c', 10142900, 'cbe5dbd8def45e1d8188376c3209a36bfcf84126ed00844478a32643de1bc5d1'),
('물질과 에너지 3-02', '물질과 에너지', 'Zero. 물질과 에너지 _ 3-02. 헤스 법칙', '1ClSuMe9RTO5wfkSCQE2FOLRI6rKZseeR', 2812270, 'c20e598d6296b7ba21f2af7cd737280cb1575b78d79506b5522f378c8ac5dab3', 8326780, 'fbff968fd84bc966428a6fbf3fbdeb3cccd9fa5385cc4426cf0b28034db28100'),
('물질과 에너지 3-03', '물질과 에너지', 'Zero. 물질과 에너지 _ 3-03. 화학 변화의 자발성', '1Zk_tGR1kG3POxzDS50QDaXn8rWTah6HD', 2817013, '0c54ca39a79bccc20ed984bb795f9d8227e163c5d1725d9099daa3cb5908ed4e', 8971492, 'eb0703feee9bd3cbd74132056619c3b9f1dfade2a12c512bb869fbd7484b89f2'),
('물질과 에너지 4-01', '물질과 에너지', 'Zero. 물질과 에너지 _ 4-01. 반응 속도', '1fTznAmxsfYHG0tT9uCgIdKp5bHFGNHkr', 2821173, '5d80b3eeb059f1af8992ba14cb2d2db41463827a407a96bc646fc86855e51379', 9059460, '7146b88382b13600a866db9e7af8adfd4b483404a35040b4660443e9d34199c1'),
('물질과 에너지 4-02', '물질과 에너지', 'Zero. 물질과 에너지 _ 4-02. 유효 충돌과 활성화 에너지', '1OjI0G02Y401oQmQirczJZeO6Oss9wVv6', 2813095, '73ec972a9e02796bfcad20cbd8d05727cd5061233b81466b21fdcdae0537c104', 7719641, '318e3171abf6bf05bfa2a46741dd3fba559a3591e9b42ada2f778a4b14cc69c4'),
('물질과 에너지 4-03', '물질과 에너지', 'Zero. 물질과 에너지 _ 4-03. 반응 속도에 영향을 주는 요인', '1O3dpupeu7ZgubVOodyo_KzFgeyQDnFZc', 6049952, 'ebfe8e76b20c12bef6092d1cb696ecb56039f2b7d38063ad5c565433829e621b', 13251448, '960d81d6f1203706242f6bf355b29dc0c6e8a5f3de5813df10a337387d8c2fc8'),
('화학 반응의 세계 2-01', '화학 반응의 세계', 'Zero. 화학 반응의 세계 _ 2-01. 산화 환원 반응', '184XtI1jJSSF_8QH_QOJCJ-7M7ZJmwKvk', 3128261, '2e7875a61cad425b9c5f979ab6aa5f9b275fd1e586547ac1bd87a0a2faed2bd3', 10627797, '9c393aac4e03fbba660704fe0a38473c9c92b82c33f037f763501881ad910fe2'),
('화학 반응의 세계 2-02', '화학 반응의 세계', 'Zero. 화학 반응의 세계 _ 2-02. 화학 전지', '1iRZuflmzQ1TBr_YbX5HBj0L2tQGPqpHP', 2823460, '7ab58ea80f4c8fd4fcd7294872c3a3a57601a7972a376cfd0b3876060da35d0c', 9640533, 'cd41793ddd6c84acf373ce9e0c2b1c72f6750037c1f78d58066c7a91c17398ce'),
('화학 반응의 세계 2-03', '화학 반응의 세계', 'Zero. 화학 반응의 세계 _ 2-03. 전기 분해', '1D0caiFwrRCkxFNG9EBIaz5LH0p40iW29', 2817954, 'c53f39fe6614880ce8589c3d0382804f31598d48adc6baa10b6a0bf2d20eade2', 8682324, '9e8063ffe520fb02ba6ae1f442dd48a67bb794f66e3dd0e697599b13a7f4a45b'),
('화학 반응의 세계 3-01', '화학 반응의 세계', 'Zero. 화학 반응의 세계 _ 3-01. 탄소 화합물', '1YBrKTUNU2yuEF1ZVwhsEHKKp8ulHhXIG', 3377412, 'a2c5a31f57a2cc33b8c121f6d8d314f54517ab86fdb25be29f0562a057aad71d', 10359250, 'c95d9d78dc63963c8b2a07db31f326d412afc3d71b08f1a52c0c257ea53a71c7'),
('화학 반응의 세계 3-02', '화학 반응의 세계', 'Zero. 화학 반응의 세계 _ 3-02. 고분자 화합물', '18xNVB2FZrACLn8tvynozNSj-hLPVUlHS', 3686014, '74a910fbc133f7444c71308116a7501fbb24b6a60f16c4da601c44b7b51d6cb7', 12589099, '7bc4d432eb878a08494a969966b3c60899bed046518108532d24ebcf550ec0c5'),
('화학 반응의 세계 3-03', '화학 반응의 세계', 'Zero. 화학 반응의 세계 _ 3-03. 탄소 화합물의 유용성', '1Agxr5m5_IC7bLLAskECEED2B4DtI_DG2', 2816444, '81c55cf442c897cef589cd8011f941fe03e17ebd77173d80ce03e8a04566c8c8', 9403767, '8b9f10e1a40497dca123ed4de78fc44f0aca9cbb6333da82e4451474d0cc9e2f')
on conflict (code) do nothing;
do $$ declare n int; w int; begin
  select count(*), count(*) filter (where done_at is null) into n, w from ops.lesson_import;
  raise notice '094: 수업 PPT 목록 %개 · 가져올 것 %개', n, w;
end $$;
