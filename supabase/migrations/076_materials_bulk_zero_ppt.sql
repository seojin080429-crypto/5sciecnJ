-- 076 Drive 공유 폴더 '오준석T 수업 관련 자료 공유'의 ZERO 수업 PPT 68개와 ZERO 교재 PDF 6개를 자료실에 Drive 링크로 등록 (정서진 2026-12-18 "운영실에 쌤 자료실에 있는 자료들 다 올리자", 이 등록 "진행해")
-- 072에서 빠진 것만 더해요. 파일은 Drive에 그대로 두고 자료실에는 주소만 저장해요(파일을 DB나 서버에 올리지 않음). Drive 파일을 옮기거나 공유 설정을 바꾸지 않아요.
-- 같은 Drive 파일이 이미 등록돼 있으면 건너뛰어요(다시 돌려도 안전).
-- 종류는 072와 같이 '수업 자료'. 과목: Zero.지구 = 지구과학, Zero.통합과학 = 통합과학1, Zero.화학 = 화학. 단원은 '단원 없음'(앱에서 나중에 고를 수 있음).
-- 지구과학 정규 교재 342쪽은 'ZERO. 교재'와 '지구과학 ZERO.'에 같은 파일이 두 개 있어 '지구과학 ZERO.' 것 하나만 넣어요. 지구과학 정규 교재+교사용, 화학 수정본+수정내역은 한 묶음(bundle_id).
-- 뺀 것: 표지·목차, 휴지통 폴더 안 파일, 잠긴 완자 원본, 072에서 이미 등록한 파일.
create temp table _bulk(fid text, title text, file_name text, file_size bigint, mime_type text, category text, subject text, bundle_id uuid) on commit drop;
insert into _bulk values
('1TYbR77X2aIa5XmfAVwNe9Ctn52lucVFM', '[★] ZERO. 물질과 에너지 개념완성편 최종본 _ 201p', '[★] ZERO. 물질과 에너지 개념완성편 최종본 _ 201p.pdf', 190497348, 'application/pdf', '수업 자료', '물질과 에너지', null),
('1s9E7E8QLEyEBQtQ23uQqASViHLHEHWZH', '[★] ZERO 일반선택 지구과학 교사용 342쪽', '[★] ZERO 일반선택 지구과학 교사용 342쪽.pdf', 132856461, 'application/pdf', '수업 자료', '지구과학', 'f4ba0a45-8407-5d49-bc67-110fe580ff72'::uuid),
('1fuzbkOcaUFuuKXcLMSUJ8MtRoH8HhNLQ', '[★] ZERO 일반선택 지구과학 정규 교재 최종본 _ 342쪽', '[★] ZERO 일반선택 지구과학 정규 교재 최종본 _ 342쪽.pdf', 132274567, 'application/pdf', '수업 자료', '지구과학', 'f4ba0a45-8407-5d49-bc67-110fe580ff72'::uuid),
('1NjcRNnk3BNzYVyeYyw0TYUSlgSkoeYTk', '[★] ZERO_일반선택_화학_수정내역', '[★] ZERO_일반선택_화학_수정내역.pdf', 116570, 'application/pdf', '수업 자료', '화학', 'de7bfc14-7cda-5845-a65c-f9f847336560'::uuid),
('1rtFRGu-U6EjoXJmUXQG45RoNQJJmkyq_', '[★] ZERO_일반선택_화학_수정본 [최종 _ 검수 필요]', '[★] ZERO_일반선택_화학_수정본 [최종 _ 검수 필요].pdf', 66899161, 'application/pdf', '수업 자료', '화학', 'de7bfc14-7cda-5845-a65c-f9f847336560'::uuid),
('1nJFX3wW3fVbqoiyrICUuSM1Xzt9aVbz5', '일반선택_화학_ZERO_워크북_346제', '일반선택_화학_ZERO_워크북_346제.pdf', 12394640, 'application/pdf', '수업 자료', '화학', null),
('15mtbjGpR-NxLezYuDz5B-d2XvThOwN0T', 'Zero. 지구과학 1-01_ 해수의 성질 _01_20260110(완)', 'Zero. 지구과학 1-01_ 해수의 성질 _01_20260110(완).pptx', 5199372, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1VGiam9OHwPehwctMaJTtEKzGGNGnjNxH', 'Zero. 지구과학 1-04_태풍과 우리나라 주요 악기상_(완) 문제', 'Zero. 지구과학 1-04_태풍과 우리나라 주요 악기상_(완) 문제.pptx', 718313, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1eWP4TlKAmFpnoLyt2t0zQ6702HAHUgsE', 'Zero. 지구과학 1-5_엘니뇨와 남방진동_(완) 문제', 'Zero. 지구과학 1-5_엘니뇨와 남방진동_(완) 문제.pptx', 610692, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1B2ps-nztaW70xCGFjtshK36A1qWHXaeN', 'Zero. 지구과학 1._ 기압과 날씨의 변화 _03_20260110_(완)', 'Zero. 지구과학 1._ 기압과 날씨의 변화 _03_20260110_(완).pptx', 765806, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('12-XnlczlJLJdYRk1Wq9MhXhrCzXJ5i4H', 'Zero. 지구과학 _ 1-2._대기와 해양의 상호작용 _ 01_개념', 'Zero. 지구과학 _ 1-2._대기와 해양의 상호작용 _ 01_개념  .pptx', 4580318, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1Fs0xi5uj8qskGpTai2t-PpR5rB53anET', 'Zero. 지구과학 _ 1-2._지구의 기후 변화 _ 02_개념', 'Zero. 지구과학 _ 1-2._지구의 기후 변화 _ 02_개념  .pptx', 3569717, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1rgJmC05iZd53PQBisScL2Ee6hAaDdH7T', 'Zero. 지구과학 _ 1._기압과 날씨 변화 _ 03_개념_(완)', 'Zero. 지구과학 _ 1._기압과 날씨 변화 _ 03_개념_(완).pptx', 8599779, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1KsLFrU-w-jxShTZSKqKLBvjAEMHtFVMB', 'Zero. 지구과학 _ 1._태풍과 우리나라 주요 악기상 _ 04_개념_(완)', 'Zero. 지구과학 _ 1._태풍과 우리나라 주요 악기상 _ 04_개념_(완) .pptx', 4121410, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('10hm8IaB0nYb_M4Phm9vbAAM4fdKm9wys', 'Zero. 지구과학 _ 2-1._지층의 형성 순서와 나이 _ 01_개념', 'Zero. 지구과학 _ 2-1._지층의 형성 순서와 나이 _ 01_개념 .pptx', 6049041, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1guUzb0A8kR_LCSFubCWn9nKzx83BylUt', 'Zero. 지구과학 _ 2-1._퇴적암과 퇴적 구조 _ 02_개념', 'Zero. 지구과학 _ 2-1._퇴적암과 퇴적 구조 _ 02_개념 .pptx', 6750430, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('13B_VHo6gyAy1G6On2ur8Mn8xkXqAIfRc', 'Zero. 지구과학 _ 2-1.지질 시대의 환경과 생물 _ 03_개념  -', 'Zero. 지구과학 _ 2-1.지질 시대의 환경과 생물 _ 03_개념  -.pptx', 4152420, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1MKjUMP8FclJNUIkALdXE27eb-H5ZFf2v', 'Zero. 지구과학 _ 2-1_지층의 형성 순서와 나이_(완) 문제', 'Zero. 지구과학 _ 2-1_지층의 형성 순서와 나이_(완) 문제.pptx', 1009311, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1Sgot72OjbVuSH1u7gTCuTpn040aEOo06', 'Zero. 지구과학 _ 2-2.마그마로부터 생성되는 화성암 _ 01_개념', 'Zero. 지구과학 _ 2-2.마그마로부터 생성되는 화성암 _ 01_개념 .pptx', 3561456, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1j_Ur-zd86LlpixuEfNKA6oBsA5u3JQeI', 'Zero. 지구과학 _ 2-2.변성 작용으로부터 생성되는 변성암 _ 02_개념', 'Zero. 지구과학 _ 2-2.변성 작용으로부터 생성되는 변성암 _ 02_개념  .pptx', 6265987, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1Q26erTyh44n3KFpXdwDSq8ysEmC_8pxC', 'Zero. 지구과학 _ 2-4_  마그마로부터 생성되는 화성암_(완) 문제', 'Zero. 지구과학 _ 2-4_  마그마로부터 생성되는 화성암_(완) 문제.pptx', 862672, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1apkFhh-I6WpoXUvoWNT0dInMnLzDMaJH', 'Zero. 지구과학 _ 2-5_ 변성작용으로 생성되는 변성암_(완) 문제', 'Zero. 지구과학 _ 2-5_ 변성작용으로 생성되는 변성암_(완) 문제 .pptx', 847438, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1MqSQPOGeMAOVQOn6fFmTBO_49smrdquW', 'Zero. 지구과학 _ 3-1.태양, 지구, 달 시스쳄에서의 식현상 _ 02_개념', 'Zero. 지구과학 _ 3-1.태양, 지구, 달 시스쳄에서의 식현상 _ 02_개념 .pptx', 3383437, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1EfaykpiIUbMCujGRFs82nupJvVcdnOxH', 'Zero. 지구과학 _ 3-1.태양계 행성의 겉보기 운동 _ 01_개념', 'Zero. 지구과학 _ 3-1.태양계 행성의 겉보기 운동 _ 01_개념.pptx', 2425207, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('132oJH42hL7Maas6jcS-H7rK8JmaninHl', 'Zero. 지구과학 _ 3-2. 우주의 진화 _ 04_개념', 'Zero. 지구과학 _ 3-2. 우주의 진화 _ 04_개념  .pptx', 2572352, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1ALXeOCz5y0wHcB6lp5nnK6TSWPa0L_Xw', 'Zero. 지구과학 _ 3-2.H-R도와 별의 진화 _ 02_개념', 'Zero. 지구과학 _ 3-2.H-R도와 별의 진화 _ 02_개념.pptx', 3163207, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1ZfSQd1iU7dC90LZwCqch286a2ESF5yxd', 'Zero. 지구과학 _ 3-2.별의 물리량 _ 01_개념', 'Zero. 지구과학 _ 3-2.별의 물리량 _ 01_개념 .pptx', 1439507, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1zw8a5kB-U7PBNTbbsEpofRPYxWTmJyhe', 'Zero. 지구과학 _ 3-2.은하의 분류와 특징 _ 03_개념', 'Zero. 지구과학 _ 3-2.은하의 분류와 특징 _ 03_개념 .pptx', 3527049, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1ZFIkPDjKmx8ftOxeUijkk6h4c7ZZ_ifG', 'Zero. 지구과학 _2-3_ 지질 시대의 생물과 환경_(완) 문제', 'Zero. 지구과학 _2-3_ 지질 시대의 생물과 환경_(완) 문제 .pptx', 511424, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1oIZG_VkavaZat2W-Tw6seuynPJnAMVwv', 'Zero. 지구과학 _____  1-00 개념', 'Zero. 지구과학 _____  1-00 개념.pptx', 580512, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1OyMcB76Ti-6VWgvP3O_MJachZSlockYY', 'Zero. 지구과학_ 1-6_지구 기후 변화_(완) 문제까지 완료', 'Zero. 지구과학_ 1-6_지구 기후 변화_(완) 문제까지 완료.pptx', 929118, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1GH6evemD-XNGAFXkrWMeLPK5CAXmr8VM', 'Zero. 지구과학_ 2-2_퇴적암과 퇴적 구조_(완) 문제 .', 'Zero. 지구과학_ 2-2_퇴적암과 퇴적 구조_(완) 문제 ..pptx', 584148, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1XGCg8eZBhmGtVajlnZe3vr-EqM1Q1FcZ', 'Zero. 지구과학_1-01._해수의 순환_02 _20260110(완)', 'Zero. 지구과학_1-01._해수의 순환_02 _20260110(완).pptx', 4739082, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '지구과학', null),
('1mDN_yZoMe3rElDsmE7ByO1CXxhCaNPFQ', 'Zero. 통합과학 2_ 물질의 전기적 성질_ 04 _개념 -', 'Zero. 통합과학 2_ 물질의 전기적 성질_ 04 _개념 -.pptx', 4209562, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1Vs0e-PtLtT1PEqjlVme5Vu6gUCkzpQnS', 'Zero. 통합과학 2_ 원소의 주기성 _ 01_(완) _개념', 'Zero. 통합과학 2_ 원소의 주기성 _ 01_(완) _개념.pptx', 6551175, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1icyuFa9Gdetfk4IVqUFwO0SrvM3i45sf', 'Zero. 통합과학 2_ 지각과 생물 구성 물질의 규칙성(1)_ 03 _개념 -', 'Zero. 통합과학 2_ 지각과 생물 구성 물질의 규칙성(1)_ 03 _개념 -.pptx', 3124308, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('10tQABe5Af6kcrGyNiDLOBxnJ4gWcHl3w', 'Zero. 통합과학 2_ 지각과 생물 구성 물질의 규칙성(2)_ 03 _개념 -', 'Zero. 통합과학 2_ 지각과 생물 구성 물질의 규칙성(2)_ 03 _개념 -.pptx', 2650162, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1YGrwectOXmpFgYgvFcFP4Iq7zRynDIFQ', 'Zero. 통합과학 2_ 화학 결합과 물질의 성질_ 02 _개념', 'Zero. 통합과학 2_ 화학 결합과 물질의 성질_ 02 _개념.pptx', 5599120, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1bhvEe5shjbF6vCIQzYnRbcbOKa2V_Yym', 'Zero. 통합과학 3-2_ 운동과 충돌 _ 02 _개념', 'Zero. 통합과학 3-2_ 운동과 충돌 _ 02 _개념 .pptx', 3633574, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1eS6cgBPBftyS_BnJBppd8aV92jJSSTSD', 'Zero. 통합과학 3-2_ 중력을 받는 물체의 운동 _ 01 _개념', 'Zero. 통합과학 3-2_ 중력을 받는 물체의 운동 _ 01 _개념 .pptx', 3577225, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1n4zK9oql91HgjXb612PDQpoq2GRAz5TF', 'Zero. 통합과학 3-3_ 생명 시스템에서의 정보의 흐름 - _ 03 _개념', 'Zero. 통합과학 3-3_ 생명 시스템에서의 정보의 흐름 - _ 03 _개념.pptx', 4523716, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1s_IJ4V-suMMdcU_mNRFuKx3xo2SO5Pb-', 'Zero. 통합과학 3-3_ 생명 시스템에서의 화학 반응 _ 02 _개념', 'Zero. 통합과학 3-3_ 생명 시스템에서의 화학 반응 _ 02 _개념 .pptx', 4398361, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1AuFuUcYF93C6Qa1ohHwbwOms4wXY6kQ2', 'Zero. 통합과학 3-3_ 생명 시스템의 기본 단위 _ 01 _개념', 'Zero. 통합과학 3-3_ 생명 시스템의 기본 단위 _ 01 _개념  .pptx', 6700326, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1eWnqWVvf50wn4ZE0BOlBeZcV9z_s7h9K', 'Zero. 통합과학 3_ 지구 시스템의 구성과 상호작용_ 01 _개념 -', 'Zero. 통합과학 3_ 지구 시스템의 구성과 상호작용_ 01 _개념 - .pptx', 3903813, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1CjZZCEB-rAQ9cFk3vvw0giwzV9lUXxVZ', 'Zero. 통합과학 3_ 지권의 변화와 영향 _ 02 _개념 -', 'Zero. 통합과학 3_ 지권의 변화와 영향 _ 02 _개념 -.pptx', 4237722, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1w6-t_NksxLVEttfekgR49GsgD3L-sHcz', 'Zero. 통합과학_ 2. 물질의 전기적 성질 _04  _ 20260108', 'Zero. 통합과학_ 2. 물질의 전기적 성질 _04  _ 20260108.pptx', 1263574, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1baBNyaP7mDwSiJ6hbsi3k5OyxEZ3wtiY', 'Zero. 통합과학_ 2. 지각과 생명체 구성 물질의 규칙성(1) _03_20260104', 'Zero. 통합과학_ 2. 지각과 생명체 구성 물질의 규칙성(1) _03_20260104 .pptx', 1375845, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1A9TCSK_xDyJNuyGCi8Zn93IejWw_yNwB', 'Zero. 통합과학_ 2. 지각과 생명체 구성 물질의 규칙성(2) _03_20260104', 'Zero. 통합과학_ 2. 지각과 생명체 구성 물질의 규칙성(2) _03_20260104  .pptx', 2062334, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1LifqzYe1LWYxuKQ5fTtvOS9L18RjxHWw', 'Zero. 통합과학_ 2. 화학 결합과 물질의 성질_ 02_ 20260104', 'Zero. 통합과학_ 2. 화학 결합과 물질의 성질_ 02_ 20260104 .pptx', 1130758, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1V6Nws2Dv1YKytUNCiKR0NzxZ1IeaZtMP', 'Zero. 통합과학_ 2.원소의 주기성_ 01_ 20260104', 'Zero. 통합과학_ 2.원소의 주기성_ 01_ 20260104 .pptx', 1365622, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1AKj55HqXBJxeTZCPA7hz9xxnUkIjnT_C', 'Zero. 통합과학_ 3-3. 생명 시스템에서의 정보의 흐름 _ 03 _ 문제', 'Zero. 통합과학_ 3-3. 생명 시스템에서의 정보의 흐름 _ 03 _ 문제  .pptx', 1514073, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1SwQSavKHyvABEffl9HyphCOZFqC1OaYA', 'Zero. 통합과학_ 3-3. 생명 시스템에서의 화학 반응 _ 01 _ 문제', 'Zero. 통합과학_ 3-3. 생명 시스템에서의 화학 반응 _ 01 _ 문제.pptx', 2674741, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1thBmG6HwNM2QxQ5wMoBjmGlpvk1Mo52x', 'Zero. 통합과학_ 3-3. 생명 시스템에서의 화학 반응 _ 02 _ 문제', 'Zero. 통합과학_ 3-3. 생명 시스템에서의 화학 반응 _ 02 _ 문제 .pptx', 2127316, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1JV3vNY77eY6LXNBfRZEjt8PNjXH2r_jH', 'Zero. 통합과학_ 지구와 생명체를 구성하는 원소의 생성_ 02_20260103', 'Zero. 통합과학_ 지구와 생명체를 구성하는 원소의 생성_ 02_20260103 .pptx', 2124562, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '통합과학1', null),
('1IhUmp9A2JiIDWLrsRNiVU1GLWXAu6L0A', 'Zero. 화학 _ 1.몰 _ 02_20251222', 'Zero. 화학 _ 1.몰 _ 02_20251222 .pptx', 1555962, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('1MXKipfS52oFX5L0HutFQ7U1-vfKUQzwV', 'Zero. 화학 _ 1.화학 반응식과 양적 관계_ 03_20251228', 'Zero. 화학 _ 1.화학 반응식과 양적 관계_ 03_20251228 .pptx', 2663424, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('1odtkJ5PihdIEFoN7pakqgz77jdhJF8Z2', 'Zero. 화학 _ 1.화학과 우리 생활 _ 01_20251221', 'Zero. 화학 _ 1.화학과 우리 생활 _ 01_20251221.pptx', 6462879, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('1nTeksZbyGGR2LV-8JHpQ2xa1A92CovU8', 'Zero. 화학 _ 2단원_ 분자 구조와 성질_ 03 _ 20260125', 'Zero. 화학 _ 2단원_ 분자 구조와 성질_ 03 _ 20260125.pptx', 1481508, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('1RMom9ftv1PpVvhEodXt59kXQhen6sZEq', 'Zero. 화학 _1. 화학 반응식과 양적 관계_개념_ 03_20260111 (완)', 'Zero. 화학 _1. 화학 반응식과 양적 관계_개념_ 03_20260111 (완).pptx', 1517690, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('1WfXwwrRvrf1edA3-a2zZwQsQPwbI98QQ', 'Zero. 화학 _2. 결합의 극성 _개념_ 02_(완)', 'Zero. 화학 _2. 결합의 극성 _개념_ 02_(완) .pptx', 1946287, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('197J4Yomi6SZicwKj9u5_QTVyVTQxa48v', 'Zero. 화학 _2. 분자 구조의 성질_ 03_(완)', 'Zero. 화학 _2. 분자 구조의 성질_ 03_(완)  .pptx', 2960534, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('1w7hOZafbNaVpTIYx-rPoLVrkTBRYlxqj', 'Zero. 화학 _2. 화학 결합의 전기적 특성 _개념_ 01_(완)', 'Zero. 화학 _2. 화학 결합의 전기적 특성 _개념_ 01_(완) .pptx', 3548258, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('1MROKqFqigslC3BX5_dQiYsMeTd5-y59s', 'Zero. 화학 _3. 평형 상수 및 반응의 진행 방향 예측_ 02_20251228', 'Zero. 화학 _3. 평형 상수 및 반응의 진행 방향 예측_ 02_20251228  .pptx', 1183445, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('1Jq8ats3ZkPr6rgwQJFp67-Kwc424mboe', 'Zero. 화학 _3. 평형 상수 및 반응의 진행 방향 예측_ 02_개념 (완)', 'Zero. 화학 _3. 평형 상수 및 반응의 진행 방향 예측_ 02_개념 (완).pptx', 1217572, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('1qn393Cxhm8MLM1GZ2ORcwMTmH4bAxVHc', 'Zero. 화학 _3. 평형 상수 및 반응의 진행 방향 예측_ 02_개념 - (미완)', 'Zero. 화학 _3. 평형 상수 및 반응의 진행 방향 예측_ 02_개념 - (미완).pptx', 2143222, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('1cxxbj72yAiGnODH5DLztFzpZMAxO-OEV', 'Zero. 화학 _3. 화학 평형 이동_ 03_20251230', 'Zero. 화학 _3. 화학 평형 이동_ 03_20251230 .pptx', 1530130, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('1KQcoqq9h-C9A_oeaSQxtmBnuC73Xz5bx', 'Zero. 화학 _3. 화학 평형 이동_ 03_개념', 'Zero. 화학 _3. 화학 평형 이동_ 03_개념 .pptx', 2783979, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('1m7NXdei7_Bhn3wtU-xkYhL7ZJS4H8Zf5', 'Zero. 화학 _3. 화학 평형_ 01_20251228', 'Zero. 화학 _3. 화학 평형_ 01_20251228 .pptx', 1049610, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('102JDMwuYsRhWPmfBM39hRnYtKoAubeEx', 'Zero. 화학 _3. 화학 평형_ 01_개념', 'Zero. 화학 _3. 화학 평형_ 01_개념.pptx', 2040398, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('1iiseycKeWge0G5mBvs5r2aBPXE-EqYy7', 'Zero. 화학 _4. 물의 자동 이온화와 pH_ 02_ 개념', 'Zero. 화학 _4. 물의 자동 이온화와 pH_ 02_ 개념 .pptx', 2188429, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('1GX6CGajfcoB6gAF_LBncIPD70lJTbq_D', 'Zero. 화학 _4. 믈의 자동 이온화와 pH_ 02_20260103', 'Zero. 화학 _4. 믈의 자동 이온화와 pH_ 02_20260103 .pptx', 697280, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('1R8d2Z4MUsmo7ciPsPF3Rat946MY91uCA', 'Zero. 화학 _4. 용액의 농도_ 01_20260103', 'Zero. 화학 _4. 용액의 농도_ 01_20260103 .pptx', 871554, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('1Uh9R0EziTu_MYMnZuykShv3Pve_iZWi-', 'Zero. 화학 _4. 용액의 농도_ 01_개념', 'Zero. 화학 _4. 용액의 농도_ 01_개념 .pptx', 2764178, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null),
('1O0EXyK4XCRgziT9akhu7RHvXYmq-38Cl', 'Zero. 화학 _4. 중화 반응_ 03_ 개념', 'Zero. 화학 _4. 중화 반응_ 03_ 개념 .pptx', 3416455, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '수업 자료', '화학', null);

insert into public.materials (title, category, class_id, url, note, subject, unit, units, unit_order, week, file_name, file_size, mime_type, bundle_id, created_by)
select b.title, b.category, null, 'https://drive.google.com/file/d/' || b.fid || '/view', 'Drive 공유 폴더에서 한꺼번에 등록', b.subject, '단원 없음', '{}'::text[], 999, null,
       b.file_name, b.file_size, b.mime_type, b.bundle_id,
       (select p.id from public.profiles p where p.name = '정서진' and p.role = 'admin' and p.active limit 1)
from _bulk b
where not exists (select 1 from public.materials m where m.url like '%' || b.fid || '%');

do $$
declare n int;
begin
  select count(*) into n from public.materials m join _bulk b on m.url like '%' || b.fid || '%';
  raise notice '076: 자료실에 있는 이번 목록 파일 % / %개', n, (select count(*) from _bulk);
end $$;
