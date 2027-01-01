-- 110 강의별 수업 PPT 69개를 통합본 8차와 같은 내용으로 (정서진 2027-01-01 "수업 ppt에 반영이 최신으로 안된듯" → "바꿔")
--   · 통합본 8차(12-30, DB 104)를 강의마다 나눈 파일이에요. 슬라이드는 8차와 같고, 처음 화면에 그 과목만 나와요.
--   · 086·087·094 와 같은 방식: 서버가 압축본을 받아 SHA-256 대조 뒤 새 .html 을 올리고, 같은 자료실 줄이 새 파일을 가리켜요. 옛 파일은 Drive 에 남아요.
--   · 물질과 에너지 1-00, 화학 반응의 세계 1-00 은 8차에서 1-01 안으로 합쳐져 따로 없어요. 그 두 줄은 그대로 둬요.
--   · 109(조교 권한)와는 따로예요. 적용은 파일 이름마다 기록해서 110 이 먼저 들어가도 109 는 나중에 적용돼요.
create temp table _u(code text primary key, br_id text, br_bytes bigint, br_sha256 text, html_bytes bigint, html_sha256 text, slides int) on commit drop;
insert into _u values
('통합과학1 1-01', '1ojFRMQIDxie5UlVantyYIOF85IQhomcN', 1072463, 'ed4e8dbec29fcac49c7e7819ec355e8e5dea0fdc1fcfe36a4f543095dfd59370', 1572783, 'c08955626bec192da20fbceb4f968f4ed124268e6c120c478d6f7fb93c9741f5', 12),
('통합과학1 1-02', '1Ri--nGE-onvjotE82Bn6n9AAxJAcO-r-', 1148564, '215d3139f6a66796f227fde3755494b1198890212d12d9d7a8a77af250f2c6a5', 1683909, '4b39d9d5fcf367965380d9b3b42ead7fa69c581b109abef849f7d08c5bcfe893', 27),
('통합과학1 2-01', '1IlmQrZ-ou6BauwnXhkswQYvq8g9AsJQe', 1585550, 'dacf956f502c4f99bc8dadd628c9349a6e7408f7e7ed5f7e3939205a4af784fb', 2282965, '4fe191f584f0031b517bd29f1e4dd3c15e44d5052d55e17fc61f34c1dabfb69b', 39),
('통합과학1 2-02', '1sXxjeFWdbJRNnpHKBlG3Hz0naTMNfECd', 1532394, '3c14f6d450c0fb9e1ac73283adf299abaf4c15d73d89a1254fb1eaa6ee92d0d6', 2299632, 'ba2323ba717f05f61d678a209c46cfeeab33b84f5f8ae1e7cc4307c912352f90', 54),
('통합과학1 2-03', '1ccX3jJ0TKeuC4ImQ6AnulQCs-8QrHVQl', 1704538, '52d9ae70dedf81a904406d48cd0f699192b5957b714d70f7776471723a37bd5b', 2670241, '1526accb04d9423ba3191743333d4099c614511a4c462c957fe3300ce0b7a7cb', 56),
('통합과학1 2-04', '1vKghW9Mt9eD7g4wYQPBUbiGIbHA08C58', 778824, 'b14bb5709314c65b295d6655f13c33964363a50a9ef0476c56b7841b632c8f3b', 1431648, '7b184c1f19216c801801ddc6ff070a3b9a63ca5667b97a59f8e3b436e0300d41', 52),
('통합과학1 2-05', '11jxGfEmN3-DEcGxVjjteGz1VwHd-0GXm', 693501, '1653d1c26a102a02f09de8dd7199a4459ecbf3d1b08269853fa6205770c9991f', 1348413, '06f1d8fbd42d50d28db9607a5df159eaacc8d38df919a79d61fdf756fd07eb72', 32),
('통합과학1 2-06', '1TadahcR6f2TznZD_4LUyLr4g--IgRHoU', 586171, '9be8f6610fcdf9dc648908156d628b3fa70d911a434e0f8e20d27fe914f9d976', 1067628, 'b92c18fdcfcb0f94808f43b4f7fafd7b278fcb5857b9d76aa9ae5fc4eb876e55', 27),
('통합과학1 2-07', '1XsQOmPUOwJX7_TjD9_buIsf0iY1_0eyp', 1300381, '3b489967a68248423ae76b14eb3bfdbb0cf0dcc41ec163b8645396c42c2adc9d', 2030579, '0b6df8439a51a00fb8daf03a52f572c3195f7fcdda64f182cf4246b408f7c866', 37),
('통합과학1 3-01', '1BDTxsos58mHcWONpOUWv6adPdtWNGdSp', 2139899, 'ee57550369a12d3b5d986a006607533348667c262a0028ae5e2d7848bfa1a24d', 3095900, '495ddd8eea656e63f21f6755f27fdb1da8cb5d4177b62d63261da8f38b3e1d57', 49),
('통합과학1 3-02', '12MxiGDL61diA1TtyyevfOGrZMd1EwFNc', 2667345, 'e2cf53f644461521d892acdd02674dad6d70b4562d3014611573658eb2ff84a9', 3732264, 'dae2fb12fab5a60b7c4c8143f44cb5f3fa9dcab02b374db5775ee2d40c524811', 34),
('통합과학1 3-03', '1RCCB24MSVk4v_rJvRr9RzDZj8vrCCLD3', 1060126, '96aa937d287167b3d1a00a4f4c3e527fd7e14948fa4fcf2d30e62173647e8a89', 1599008, 'b17f80e5d5838132245172b4927242fcdcd40117d174c9bddb385253f6400308', 31),
('통합과학1 3-04', '1dxcRux5SY27kbntN8afL_6Zyy51GABZc', 1212079, '5d7052b3622b2da41b7a2dd694e4137cd6960b3f8a7738daac7af2eae5e5ad00', 1856307, 'fb165a52b5436b3182b07bd0bd3af041520913c4839860d46eb9d882bf32044c', 36),
('통합과학1 3-05', '1osBRPAoGG-tfntUmRYtWKmMSgr4UL7bW', 2464307, '735b69c7f31082015c535c5b55381050480b7432016c2bf0d5e516c3f8f908c4', 3686625, 'e33fadeddec2af2da730fc9329e2fded89a133f7ea920a1c1d23511312f5cecc', 51),
('통합과학1 3-06', '1_27rQMj1m9sTpOWw3RuE6qE71PqG2QiS', 694760, '8004c46cb8aa999edd8904445652ab940ea0ac20c6296931062c97991f4adb23', 1155149, 'a52ae9d4eb9cc0a365c82931a4f13505e64471d7da74b5530ea5ab74cfd285fb', 31),
('통합과학1 3-07', '1cZicvLM-QrtQ4OPFVZFmJuAev96J8Qiy', 1044310, '4db2dfa70550e01ce0f4b39d66654db9e0b1e736ba25cb56ab115f567e5b90e1', 1555466, '16fceb8c30e5a8f8d94f48f5d2d1052f6019239813dd0d440ce1b44cc5ee0e56', 30),
('화학 1-00', '1LrNKhbIr264gy5JiEkue7xVMRoGcx51p', 613640, '44eeb6c92b7db6d21dc7e8ec20c354a0ffb1ad079feaf407596b34cae8519288', 947732, '1446ceeb8ed1995aea913a2cc98a849435bcbf536de1255366fcdb7b90d4869c', 12),
('화학 1-01', '1IzgySx40AoDGWiEdm3evH5D6SL41Jz6k', 2734407, 'a9b7e3da8f2afd94525aba783fa668cd6362a42f08d984e6f26fa402056b483c', 3826883, 'b9e3f377ac6c1d5841e85dc348f4a132c80b33a62c7f0c7b70cee47fae62853a', 41),
('화학 1-02', '1R4yF6iOeCruymJmbXW6T9SOmD4oJh6by', 1082633, '87cc04d605bfacf15b909b013d02ba902f8c7bd113fa45c25b7954b910a1c876', 1691721, 'dfe07a9f0ccca35fbbbc7f1e7949a413cba5f94a472a150cc4ae377fb511e16e', 57),
('화학 1-03', '1WV6Voo3XYLIixAG9hoV2gJcCUXR1wCNO', 613006, '8779404e05c5041049085086a152f6ed0a6c044574eb093bbf373592ee61296a', 1044296, '3091ad5bbdf705a89627026ace5d1e8ecd358a90c800e54d6beb336565379a24', 55),
('화학 2-01', '1W8SnwoD1rAlNd4I8b6VqTZ7T22z6Ew6j', 1455439, '046121055dd19aa2d2993079f23a73575627edaae3d6d9db84d686b4a79096bc', 2131366, '57234693312bec01a604a2b6362c98c3d095fff921f7c313fc9cac058bdd0254', 45),
('화학 2-02', '10rkVrbCVUfU4ZXLeluMqQsa_QIYADN70', 2362361, 'dd6d732b14ab26714124da4dfca4f0e70fbf529676d095952bd656f663903cbd', 4542296, '711efbb09b998c72a2f2770b97bbdab7d6b0b15eb94618258b1dcd9ffabaa066', 53),
('화학 3-01', '1i9Uw3Dw5RB-d5834Di-nkG4E-GTql2M7', 1079332, '65c079d417dd81d8d252fde0d0b646e0ba3d00c6aeef03b12696f86c74150860', 1609935, '5508ecabddc394828f8c856a6fdae91fce19c2c74613dcaf1766aacd1901b160', 36),
('화학 3-02', '1JqvVxwXf46H-gDE6Rawuh8Qwx8VvF951', 753623, '1461f2c03615ada2e8042681df3178678fbec1bb9b0e9d05b3510f8a28612218', 1198706, '7ddc5966c4e17ae5bfd0e57ad949eb384097409d563b524d0177e56738c0779a', 45),
('화학 3-03', '1TmHQYwJDKMuuurEZ-YJ-tcsYDSPkgP0g', 1127465, 'b391e8d740c6d75df263528ce139c38f2b8382a739f75101f5c3932fb88b3681', 1839770, '6f45e4ea9478c31813d2e13eedd21edc25dc83947c7a7c0576307a4edda69693', 73),
('화학 4-01', '1aEniPQMyMGdQDzTli_IYg-5S5qp0KfA-', 679639, 'd1fd720781505e0a800841ac09f8f3870f18718538b5ae40b6c7939dea72a197', 1073955, '750786a8177a55727127dc9100eb0761c353b4777625a20a3e418649e68a3db0', 42),
('화학 4-02', '1I_Krh5O9gjEGprOS2DVDUsWrOOEw29pW', 605670, 'ba5a0c30b093b453602c18d9f37b6719cb55e1004e2f2956b958b0977b35a247', 977580, '03d3374d1a33009f4893358c100c0aefbd4c28ae83ac329ce847233b27cae7fb', 26),
('화학 4-03', '1Kai4_06zdJzyKx2ut8lPCfD_5unkKQfa', 769355, '561bef8ec27e9243bf60784267fa60b9cd0adfd3f8cb2e3936c94b8791730c23', 1253146, '4fdc6f6c0fdf10764ad269cfdccc14ada687a045e500ee767fc2bcb3807f8c22', 45),
('지구과학 1-00', '1DrVx2ghNQxSrYD9dRNsc36mQ98sxxgMw', 613351, '086547018f18d9d030fd7409e91aa484354697178e6d0eff9d277ceae1fbc337', 944787, '52e5c74ab520387300d3e27a8105fd0e4a4675f0b8fd767e957feebe136c49b5', 8),
('지구과학 1-01', '1cmOYyJPgxxxRxVo2d0gX9ZwS8-Z4BCIH', 2207985, '5d46860424967d39cbd4ef16571e08f0b83afc3c74b65f567ae5ce78991ac8b2', 3148942, 'deccd334017ccb519f5d2da6bb6af0b171160f35f0c1391c54cc9d7a6f428232', 42),
('지구과학 1-02', '1Tpf5Q0g85mVK2qKwC7OFHtQTLPLTRJKV', 2890454, '27e3120031d2a1feafada2397b238f9ac65092b0cf632611900895646a261e45', 4542883, '6f20745da459eb2673133abee0c4e9e483b405213a8c7cb38588f2de50d7ce94', 36),
('지구과학 1-03', '1e_MT9C1P8aFuN6Li1qOGPiAu5NTjeguo', 3808311, '50a50176e1c7b0ce588aa463e67ebc777c44a8d0ee77400a4dfb64f7886feb5a', 5304740, '6298b3bebc8f9fea6657b57e78a1cfca860ddc15aa7c9b0bc8f2effa644a98f4', 44),
('지구과학 1-04', '17DsO77C6Llu7hrot5Zs8gqSD59fnybu_', 2537752, '83364bdcdaf6dc9ce5b30ed4c64682f6695ddd9c4002c3c8651f7e6c3341cc8c', 4091456, 'a305106d3ed6f7fb96eedcc77aaf788d9bf3f5e976e158ddeae8ee03946f83fa', 34),
('지구과학 1-05', '1EjBRAMnMEj7EfyEcPAnAqbV02LpkRLUZ', 2237904, 'a029c5ff21f3d9f2552ca7d67384c0b91fcdb91824a023b7f8e7da2aab8787de', 3147743, '93ace9fcad4ce4dfd809aa8494e645dd62e054e351e298710795d0ce418b8c9c', 31),
('지구과학 1-06', '15hmvGSqTv6KZv5g8K0tsSpRRg4QQH0Xx', 1911085, 'ac575bf8be9078089d123e0fa2b9647365de0f42d8b81e5f73e53406f5b62e03', 2718663, '063cd796bcf8aed6c6b147a48323af0ba232e90079a0dd965b47dbe59f673ccb', 33),
('지구과학 2-01', '1PS7HhUx1-Sp1zuP7SaJdkVlOs9EsMhdo', 3192405, '1c9fdbb33253d48d3143c40d4965a63097f392fcda0d9f0ec8df26667b84bc93', 5007324, 'f352ec587fff5490148099cbd1937980ea480453343b6b08f7f1b787bf92308b', 41),
('지구과학 2-02', '1j_LIxch255nX6fzvc-otbz6Sr0IRzReB', 3265681, '9a4df810c8469fb3aae9d8245ce03079ebf9dbd934c5de6867a310c8f4ec486a', 4514771, '628d5afe0e8b425d3f9f2d9b27bc4376626210bcfd085a656076cf841acec677', 29),
('지구과학 2-03', '1plZXrTcObxKkFqxPQwyhzp3Evf3Qq3j-', 2504560, 'cb1d790dbd931819884badc0134b9c297be4a782b148e6f1a3a23a87e3678b70', 3561705, '0bcb71198a5a63bcff6beef974bf678162bd552fee8591acc84d436e09f8c444', 36),
('지구과학 2-04', '1qxRlBch4txwLNnJ0BLhdEYzm8FnQRSHE', 1710938, 'bc8bcf69b6babbdfec9903bf6ebbcb8ee6e61c980cb256361485fa91f57d6608', 2473705, 'ee0331aaeafb6cf14c356deff1496b73371899045578072bb3f5a35c13bba148', 32),
('지구과학 2-05', '1ZQxTbjFegKIibNLeip7rHOFrFzuivga-', 2667957, '7542138c2729c21198ecc90584937c735021e2c3a1701b26714c2b863acc4fff', 3726312, 'a7378a50b16f7fe718f064d7c06e2780f3e9b07e7e0480bb2307bdec7eee1a33', 30),
('지구과학 2-06', '1XfPK7h_zLuJwnJoSb0iFpCPL0xrqTyz0', 783628, '6ef794faee55ac08f70b2e76078ef8eaf2f2fd12aca6661ea9de4d1800ea0ca6', 1189743, '4d980464d2b4b9aec74908984ef509ab06f73059a3ff923c519b90aaa383b0e6', 27),
('지구과학 3-01', '1cIYqOmzJ0jrFKTwKNTbNFy8uMUItYYM4', 1282191, 'd5f7a64b2f2bacc839b469d0b3b7c6304d000b83cbe4fe48fed54ef8a05746b2', 1851358, 'f875e1127a3cd1b0baeb69a0059049d49a1af648002f95d4e91f3bec2afdc129', 25),
('지구과학 3-02', '1o9ocDVG5ewsPmRLEI7uV6uQu3xM_GgPh', 1290529, '28b9adfa23c7e0f0f85c337471c1c69896b103d7e459c67affdc9a76172b0073', 1874891, 'c085a992a3ff9f05f0e87616b42d71cdadbdcdbac8f53965b5a28eda070342c3', 26),
('지구과학 3-03', '16ET6bSz1ktmldzVvOYgqzcNCpukTW711', 885794, 'a676cb34ec9ae9471fc841718f024080210e28d406737d8c165d4b6908d46d5d', 1353974, '82d1a476c9f33b6c7673f716c554effdc9f4361a0bd606b566a3f5a1d4e23afa', 31),
('지구과학 3-04', '1VoqyyEylHvqAFsDMAobxZmjfjECHJdTy', 2356129, '45341a0495d77fc7c1e6a5725c38ed9fe78e91d2befad6c4af587c41ec72d864', 3345168, 'bd4572d4f3b0acf10ca62280ba28b8d66db78b95f94f702ed3415ad10a970af3', 42),
('지구과학 3-05', '1X4o4yQnd-o5hLG3UQ5uOFdjmkt6dbiVG', 1359509, 'b5e8e935fc97ecdb1c7263e10a40c2769c05c62c94a13f6ff0424bcce0481851', 1960961, '8dadf1980f15865cda4a4f2d8f4809dbf2fd1a453e89a0c75f80acbbff3f16c8', 23),
('지구과학 3-06', '19zW0H1NyeWa7I5AMaqcorRpSRN_HAeKB', 985682, 'c6eb2b0321e59c2a4897a9db9d2592d02ae9994ff42ee0227962731b76b041b4', 1513680, 'ffa07c7e4b909375d7eb0617e95d5fcd3d1a9d8148ed9aa2bb5173b5ddb102f5', 38),
('물질과 에너지 1-01', '1yRmSbTrSejvL-BLYUfnRQmGRxe2bM2dI', 649137, 'fdd1443af34c7b52a8044cf3ad3e7ea43cb5970d420802673cc33248bafc3431', 1115065, '43a423ed408ee1872fbe27755240259eae44cb9e783f3185bcbf283f6d991b03', 50),
('물질과 에너지 1-02', '1843TqPQ0WCElj6UxV3jhwYKg81x1XMjo', 659657, 'fa3e64d35e47137a9094e2c8c1df6faef94f4eaa1ab838c224ed9e610c14a1ea', 1116642, 'ce1b3c68be85b5b0a449fdc5c68f140f463fad7111e4c35fd006f5bbc9444c19', 29),
('물질과 에너지 1-03', '1ehTLOFjQjx38IRAQOH9bmXd0yzj6Xj_K', 940918, '7d5ea69aec464a22c0774e83826c3cdb70d0139fd636f99a0cb6b169e81f17e1', 1413199, '85aadb59bec86af49ab0cec8dd67a8cfc2ae2b526d25167e4f4b497e9d37767e', 23),
('물질과 에너지 2-01', '1D9SakVanQNZ2gQzBcOJvm24xcyG_T3kj', 759530, 'e5edc235073ba13659a4817f139b7cc1102c972b20af131e63d87ed86133f028', 1257552, '79f4cc10615c3ffb48c328b019f9cc78541191dfdb5c0d90429dfbef4b0b1ebe', 25),
('물질과 에너지 2-02', '1pvNPnpkrz7aQgsQ0EmWTVbaQBQgULn2Q', 718470, '67fb292be646732c7ce9d1e7b53b8bd89b183009b5fb360d102ee505657be701', 1164656, '800efe05fcb2fe41279c668c9827330429cd67c6ab257f6a125e06d1d9e8fa3c', 37),
('물질과 에너지 2-03', '1Mlj4pe15LqEUmhz6jA3JA8UfpPQElucg', 618272, '073494a52d3470685215328bac4aa3d407fdcc289149b0b430c03f3a9091ac75', 941715, 'f7092eb8d67a56cae83c9457f12411a5708ec357cbe899e4b960f94ea1432ee7', 9),
('물질과 에너지 3-01', '1ivMdLj18BkXUgj2KKhSDlLI3i3i9noTk', 756827, '6ecd371fb540922e21b2c2b097480f28ef7a6ff2341aca1aad71edba1c84d7e9', 1153363, '566e226982beb42d29438181fdc7d055ed7f9a1a16f98cdf2288cd07c5c6e2b7', 20),
('물질과 에너지 3-02', '1A1yzg2v3N0T4zsqzVegMli4h2Nx99LMK', 572825, 'f9c1429d9f5fce49f8323c71b612da390f3af4840d7f0a0578e322366de86d7e', 893794, 'ff83ed96cbe8a0e2970cd774d228c00c96bd6a4b00f6072371f8edf47fcbefe5', 13),
('물질과 에너지 3-03', '1Oc-5eRbkS4L-y1AE7DccQcS4WT_sC_Qs', 577198, '7c24a4448488aaff5d0ee37f2b23404df54df7b541d5f8434beda221dae22e46', 938821, '93139995ca61ecf3be110fd9141cf8d63558b86d1de556398d86a5452d4be39e', 20),
('물질과 에너지 4-01', '1p4TMeJvSVhStfMadXyyPiLfiOUZAwB1Q', 580018, '04f2c057813b78b1d4381a60b0ef6080bca4599790079652a1296888ad61140a', 942796, '837eca009596f7f0b1be87b06e82065feaa2220fc118f2c43efbc2f1d7d93274', 19),
('물질과 에너지 4-02', '1qG2tcAPKoZxzOIvoT79pROl5yWubYWg8', 574283, '810ff75cf3a9769c813d000c88c10aebbf17bfb7f48f5f75618fefbcdc19946b', 886710, '0c336ffffc6addea40b93b0283758a2f7c09736ab13e4fd9ba3ffdbfe231c214', 7),
('물질과 에너지 4-03', '1dooCxfSPtJaRmIYkhftWe8YkZM2sN9A1', 906457, '06ffa6710ba184a3f7ce33e00189cf520c9a80e2941aab1a20e0696671986ccd', 1385783, 'b86bdc535a996dc2e2e9a9fa9fe7699560d9b3680188681678c282b52ffbbde4', 19),
('화학 반응의 세계 1-01', '1GgYoGSZMHFUSLVVrH7mWGL5d2I4bqHAG', 610965, '322025fbae2da9eb10075297ff8dbbe3640f16399497c2fc9c16ebd64edf2d67', 1010530, '84cb291c00949b21a7e85a37dfc93e363a4bfd766104acd12c7bb59611cf53fc', 47),
('화학 반응의 세계 1-02', '1JhXRp1Aq_l6Ix3mJIdwbctkHsCQNJ14n', 645556, '61143d47fe223aaa5a3ec181d44fad307ffeb0a3a74ab5fc156f1ce730a0e08b', 980868, '24796dc23ecbbb5420e68f065c384f3556e10e2030468ef80f29c46191dd93a4', 9),
('화학 반응의 세계 1-03', '1OuO0qCNkpU1JG9pVVPGVBzvMFbFKAlEH', 563402, '4c6e1dd3074688c3f7bbf0bc2d8aeb46a1fa0ca8d9eeaa7dd5c581ac9efb7092', 886539, '37edd7d7cfa83883ea17f91ef62ec08b2da6bdacccc8628b95b22e464c5bbf42', 19),
('화학 반응의 세계 1-04', '1BURC0_MlLUzNQyd8zM5Si6Sh6oveLugp', 586523, '8624f9e2deee140e9adbf4f0642b0f7a15429880c3dcc1f7b651c6ee515928f0', 916336, 'b68217abde030c91c066a785e2a670bd79b43a3d89142404cce3bf7cd3d01cbb', 15),
('화학 반응의 세계 2-01', '1PfWA9ZnI9wZh3iUM9R4RiiWCUpfuPxgz', 617852, 'def3084bd294ed424c2fc12d099056d26d5d5ae96ffba2aea94a1dcc210b3ac4', 1032776, '297b2594f1f736fa1debdff221de810e61a284515c6d147b0633e7caf570cfef', 38),
('화학 반응의 세계 2-02', '1P-zI4QYhtS4n7r8HLnmkHvr3_oguqLV7', 626826, '8dfcc30c7497cba1a8ad16521cbf32ffd87e269d8fc4ba633028485818d398a7', 1047400, 'f423d74a7779736306117adeffcf4502b521e6aa85425523c222c82f84423d93', 26),
('화학 반응의 세계 2-03', '1pbLrexUQfACeeeGjhGRSmY4RFRbP2h3g', 570165, 'cc3fa7f5378ee755c10ccd0c28aae22dcf1cb7579c4358250021a830d8ee583e', 952058, '24a510ebaff80f231f06b4eb7903fff1374dd618c6cdda56468fe7c79c09817f', 23),
('화학 반응의 세계 3-01', '1BWoFNvoqp8NNvn5ElfzGn9qGPS8DL54y', 568016, '5059016af590e16fcf0d22a5469641d7c00bf27e0580596f242cf0611d322a78', 950808, 'e5e89a8246ed1e073e2bd928fb0bdc294b83fcd2f4bbfb7c12041e6274c6e222', 25),
('화학 반응의 세계 3-02', '1o8jpeMTf5wqGv-jzEnHtwOqDvXOntvEp', 1040468, 'f3fc1092a1c3938559c17b41d3d62efbd6ca9dc00bbff7257c5e96c08dc02329', 1650471, '4032125f6b3ffc104bdb71ad4c9bacf4615088ea2b64c0aa9b21a139286781b0', 51),
('화학 반응의 세계 3-03', '13DxAN3lncyOSgdwxsW6gdgKnY0Zj80IP', 567042, 'b41c6bce9aca9380fb91131cb307ef8876a853bdbff38b51fda2757c85e7f952', 906755, 'e76856f1497f2dc461f3ff63739a719acbd0ca4b01863cd4cb3d996dcdd51b1d', 27);
do $$ declare n int; begin
  select count(*) into n from _u join ops.lesson_import l using (code) where l.short is null;
  if n <> 69 then raise exception '바꿀 강의 69개 중 % 개만 찾았어요', n; end if;
end $$;
-- 바꾸기 전 줄을 남겨 둬요. 되돌리기: 이 표의 lesson_import·materials(url, file_size)·lesson_units 값을 다시 넣고 drive_files 의 src_* 를 옛 줄로 옮기면 돼요. 순서는 tools/test-lesson-v8.mjs 끝부분(옛 파일과 ops.drive_files 줄은 안 지워요)
create table if not exists ops.lesson_backup_20270101 (tbl text not null, row jsonb not null, saved_at timestamptz not null default now());
revoke all on ops.lesson_backup_20270101 from public, anon, authenticated;
insert into ops.lesson_backup_20270101 (tbl, row)
  select 'lesson_import', to_jsonb(l) from ops.lesson_import l join _u using (code) where l.html_sha256 <> _u.html_sha256
  union all
  select 'materials', to_jsonb(m) from public.materials m join ops.lesson_import l on l.material_id = m.id join _u using (code) where l.html_sha256 <> _u.html_sha256
  union all
  select 'drive_files', to_jsonb(d) from ops.drive_files d join ops.lesson_import l on l.drive_id = d.drive_id join _u using (code) where l.html_sha256 <> _u.html_sha256
  union all
  select 'lesson_units', to_jsonb(u) from public.lesson_units u join _u on _u.code = u.subject || ' ' || u.code join ops.lesson_import l on l.code = _u.code where l.html_sha256 <> _u.html_sha256;
update ops.lesson_import l set br_id = u.br_id, br_bytes = u.br_bytes, br_sha256 = u.br_sha256,
       html_bytes = u.html_bytes, html_sha256 = u.html_sha256, done_at = null, error = null
from _u u where l.code = u.code and l.html_sha256 <> u.html_sha256;
-- 진도 화면: 장 수와 지금 판. 가져오기가 끝날 때까지는 '옛 판 올라가 있음'으로 보여요
update public.lesson_units l set slides = u.slides, html_sha256 = u.html_sha256 from _u u where u.code = l.subject || ' ' || l.code;
do $$ declare w int; begin
  select count(*) filter (where done_at is null) into w from ops.lesson_import where short is null;
  raise notice '110: 8차로 바꿀 강의 %개', w;
end $$;
