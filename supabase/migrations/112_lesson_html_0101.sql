-- 112 수업 PPT 통합본과 강의별 69개를 '수정0101' 판으로 (정서진 2027-01-02 "운영실 자료실의 수업 PPT도 수정0101로 바꾸고 서버에 반영할까요?" → "ㅇㅇ")
--   · 밝은 면 위 글자를 검은 글자+흰 테두리로, 화학 줄바꿈·가운데 정렬, NOF 모형, 1-00 다음에 1-02 로(통합본), OT 의 1타 문구 빼기(통합본).
--   · 110 과 같은 방식이에요. 장 수와 강의 목록은 그대로. 옛 파일은 Drive 에 남아요. 되돌리기 순서는 tools/test-lesson-v8.mjs.
create temp table _u(code text primary key, br_id text, br_bytes bigint, br_sha256 text, html_bytes bigint, html_sha256 text, slides int) on commit drop;
insert into _u values
('통합과학1 1-01', '1LC7DnSV19x6RMHRM8oRGGbK8sQ8QM_nQ', 1081259, '70ccc256cca88606e3e57e9ef1f6d2c2a46f02512366bdcc1aca3b4dc524377a', 1582910, '06bfdde6224b5c12caea30aac29fea44541d94b26eee83de443aeccfe4d40399', 12),
('통합과학1 1-02', '1v_l5SL70_KbE2ByjITrHzJ_xsN_6oI-k', 1148588, '664f412e7723a04d8040ba98cb3fcffc82c8a1e0bd3aca9660c1591fd5ef4fed', 1683956, 'b480c1a8ce8d71a2c6a72ed84b6b0f525af98f1c5f8cb22c0f0a05d1daa47794', 27),
('통합과학1 2-01', '1hZP7oDWvKozPs5mQuuz6bT4JWguVvZ6D', 1585574, '4d3c29bfa297ff2e4741b8e2557cd6c4650b7119ddeebe4811d2c8f731c5601a', 2283012, '39915e514c8c4dd78bb76533986b451883717436ecfbe63cd66a406aa831e408', 39),
('통합과학1 2-02', '1XNWf9lFvgGQ1fOUbpL3h96l0GY7Tsi52', 1532419, 'ad6fe391b78be8cb9ae2904e7c17d913305d2edea18c9eb99f44a9581ce7f936', 2299679, '7b97840ef351e440f82660d729e586e0a200c41fcddac30df4363498a6dacb59', 54),
('통합과학1 2-03', '1BEzKIno_NsLk_OiYbqcQSX4jqb015wSV', 1704560, '759e74dab7ed47dfd7fedf6e51d7285134338f32b04ece6c5cdb82dad8a53f8c', 2670288, 'bb65fb90fb7b67a0f33eaddf8c29950f1d9b35f118159586234b909383a88919', 56),
('통합과학1 2-04', '1fxhNKBm6MPij_0FtlzmnZSyaxJ1Ow8__', 778847, '71be9bf27e30dec243035cdcac635eea49f8afa82c0a2ef3b9c1eddcf03ed37c', 1431695, 'ed86150d1c144e47278079c43922c340cd09d18e4478160e29620c5a640e5248', 52),
('통합과학1 2-05', '1Gg4PjmTlLWXvEABK35RTyqBEtqIbSu5M', 693525, 'ac38595207bcc417f8e4284af161a2dad2b3d8a12d218c775160afa7cabc8944', 1348460, '5021190693b7aadfc52cd687d2a75fbbb7e9a6415cbd4330bcfa651277ae468f', 32),
('통합과학1 2-06', '1nMcgHNO9i6KgJEr1XorXUH4nDSGmVyBr', 586240, '2c0351c92a4065d9f2392c186e4481b28eeff61f7d9bd88a6b6140fbe03e301f', 1067951, '9c80ac0c098876445602609d1c59d3285f8d50bb3a625415161fe9ac9d9b0b20', 27),
('통합과학1 2-07', '1SN9c1HHYWeccftT0cZhwxrxejtGC7W7x', 1300402, 'b9cfa7440ac37c8dc4379abb2c18d441161e59317f76c6046e064c079460ba4e', 2030626, '7066084cc38d4dcd975dbb62de99046abc4ccbd23eef1bc4dbef61f8bb9d68a4', 37),
('통합과학1 3-01', '1FfJS2-nniY2500uD9_I-ZJABHgJmQIN3', 2193665, '3145b68a359689189b636b5b33bf8e53513108bd6af490f74458c4e7558c305d', 3163903, 'bc5d37ead0c68ff67bcb8125a7f2112b2c226f6018b3e2fc720ded8bad468eb0', 49),
('통합과학1 3-02', '1MqTPICzwj5oGo25Ak5SfGvL6R30r0qjh', 2739967, '5d6883beda098556e7e82f56aa485190906a51aa79af422ecaa2775d6730bee8', 3828083, '3f9b02ee27b358748bbdaec19502bb6d41186c442ebdc33737a88d6a6408b74e', 34),
('통합과학1 3-03', '1OEAuwMXoMNqI_j6BER-L2cwDKiGEU9QO', 1085722, '7c22ad8681938126724370c44b467c9bb74f095ae1811ec3b942d6098d10ea7d', 1630735, 'c83e13a11585d882b97e27dbe5bcdd8ced6a2ddb1715d44f251aa91aae717960', 31),
('통합과학1 3-04', '1NsgOf5f5YNYbGTHJQO-i7zCReSbBthWm', 1212151, '51fe334d96a8bea09e938878ff960f3d1223c4451a5e6f4d6add818139f1ce4f', 1856538, '076c81a04877446d9ca960982ec0f4659ced7abf982a05b268cb2e19de722117', 36),
('통합과학1 3-05', '1Z_bPxtwVIx-YkTlUqv1cu7GIT6MUhvSN', 2464324, '6bdce85abbb2c8ade02038b54ee181eb703e36dd961cad975a1b0a8a3213a7db', 3686672, '1c481af406791d4f94baf934b02e9d2d30946a25b25395151e7830de9a0cf9fb', 51),
('통합과학1 3-06', '1wnzt86IxHwDB0cyIg0_7crEXqGVupA5e', 694833, 'de0e3cade77256fc6139fcb738564b1e0aead456e6668bc29aa03c7daad9e26b', 1155288, '9b86459037ec308678fb140dc19958dc54d5187424b60ebd734c5511acdfc60b', 31),
('통합과학1 3-07', '12KVryhLNuyNlxcE9tkUPmYblvNN5FtWi', 1053443, '580b4b4b365bb5e87ccb5f3e2432b55ab557764c9e1fd114635336defcb98c33', 1567693, '6ba2237128fef8c5f7d9ab0add64233b9917463374c2d79d4d9644aa1903222a', 30),
('화학 1-00', '1VZL7zk3G2XggdIUROwbn4xwOCB-L4SPQ', 613663, '09334c5e0340efb1f018f1c63050795215170ae751c94d7e365920ee691a4c71', 947800, '88bc2fee671328cae34d4cdd869bb2c78c47d83c6b26f9fedf35d3b7db13aae2', 12),
('화학 1-01', '1G2LaU_dV9e_0PkOfe0TLYJyYBZQ8pape', 2734437, '4def9bb1cc634aa41ebb4e4c0e812b919c30811910b2b1406a4e8290942da100', 3827666, '9aed8c427c3abeee7d622fa3cec7f4725cdd44ca1cca0f90c2812469e46134e4', 41),
('화학 1-02', '1-FRnJat5ohqAoXGh8A2zcqC70WLJMWPm', 1098597, 'fa250ddf88dea081cca0c158a53200f11fe5b5c8e9bd8ee59c687266fb2ccf69', 1713152, '9f1753d85bdfe9b6bf772e3d6d2c718a3d49ce170933b6bea74376c921f7b250', 57),
('화학 1-03', '1qOiRC5UcYMXXNuP2CzTNKXwwVofIE3nA', 615318, '71f968360db486d0b08f9dea11969078f5c98e8f06fb8a6bd054c36fa1cf932c', 1044547, '7a6765dedc6f954d455bfd40d3d4c6cb244a01fa65e7416245b3e133948bca21', 55),
('화학 2-01', '1bPbIc7tVgRZEpmmxq8JOWmjpCPSdGUCu', 1455522, 'e58668254c27439d7b5f430f3302927c06d81d655f3ada32dd6a56451585e6b6', 2131528, '0dd3de0efd9e2e39352319934abe6f2b6a8c80c3c310647075411f8856b67895', 45),
('화학 2-02', '1kAr_HVKNWGC_j_ZUERhAsmwaU0-bGY_U', 2460527, '5727cc307dcf532128f3418a6c31e7ed6123023200f70f1eff6c900f71984691', 4673150, 'c671e5a6d54a35b4382635f97c5333d7c6f2a6c69b9c5da745804cb3b40c1063', 53),
('화학 3-01', '1xpVA42q4LRaiPT7m6hDMUGdjhih6qHKu', 1079352, '7e60dff128e676df583221b5e0d5e3d05af9ec29ff061f75a7fd5bf994467d2f', 1609982, 'c0c9608794bf159e3228ccc1011869d31c6d20fc5cfb177236be921c74885b76', 36),
('화학 3-02', '1yWkw45oC6fEq7u5kK6qY9daJzzc7DNbx', 753693, 'b91ca476a0d2e2c273b25fedf8593ae8316d34bbc81919d5a514c832f3c772dc', 1198937, '31bbca36b159e60f93502f6336389cc12aab33703000ffba06b387a83972903c', 45),
('화학 3-03', '19o1KmU_eZTob76Fthy_Mpomsx-aXwAeQ', 1127482, '626ab520167672f78ae7e0f3f2c63838d8fc95932b40640a5ac35c24b9191847', 1839817, 'ca1660d729de6321f7e458231eb97bf889cba11cc84206966455e0c719d81661', 73),
('화학 4-01', '1HH1Y6cBLh7RL-O7vV18hrZyS-p6ksLuv', 679704, '27f33522441355f90645d61bad12cd078151935f90103164ff7af3050da33d05', 1074186, 'f841d3497bb9db64bad4f7f84a80c8d566666b85cfd559b2fa5717a4fa904c4f', 42),
('화학 4-02', '1hyCfzup9r5nYJcAq5CWAa5Fg1C-NAi86', 619981, '38b9574c935b2b8c9b1afd56c5b97d67762190b8f468175a758e23de17f207ec', 1002547, '2b93cc8809d48932cfe55a7f5a2d87ad0a5e43cc07f30b3872e428f308de3177', 26),
('화학 4-03', '1wFCDDW4wiOYh9gsxAShfBqjxzah7XRCy', 769371, '5662928529a14fb1a6b949febe428828b069f24943e0573f36eb9f9c0ac599c6', 1253377, '65dc994426980717ce29182045e818cafa655d5d9c9f55ea6d34d32d3ac3f418', 45),
('지구과학 1-00', '1rIn3v_xKgV5AKfdwyqPbCdRJOqMDy6hW', 613371, '604865db4079565a536e9de199fd411e24969082249792df865161840dac3dda', 944834, '4db5bd51419ab3a14607e147822a5bd0dd268108ff8c378d715db64938ebf7b4', 8),
('지구과학 1-01', '1yr9TVyEj00xAGtumvFE6EjX74Va9E1o3', 2208015, '823a304fe0230ae46f568cb18f4aa38c84db0da54c924ea6723c3549d68e6b6d', 3148989, '1c555e1afc773412eb3a5a62f324347b46086434352f8d1a856c628be2863c96', 42),
('지구과학 1-02', '13fIrXV7AJ2KGNbXaMRGcyBSt7N8cO2F5', 2915466, '99fc777b322ace08ffb73e6ff7714fd2a088b522be2c63701451c033b508a3fe', 4574774, 'dd99d2d38b01489df94ec961035869c27c8ade260f917227b4e56e831db04931', 36),
('지구과학 1-03', '1I-qtHrlnMyl9LRF9M7IKe0SObRmS2O_1', 3878180, '226957ee40822006d57021c0c57a2e9aa973234a91bab179bd0d79ac53c9c0e6', 5395055, '6a797f499c27852d11f123ad6549a6e0a0581f447975eba2480e20a47939baee', 44),
('지구과학 1-04', '1cM3GeKqCEdEYypTnbSLFIs4VDwQK1p8_', 2601007, '570827de74d78598566acf384f94fc72af39a884972cf555e4be643c96b71326', 4173979, 'a7eecdfc94df5db6456ad010d3846213ae567b0fe41141ed7dc3a2994e91985e', 34),
('지구과학 1-05', '1pAgjIdDjtN3PN8gvBwKI4iZOKocNE9a_', 2237931, 'ff34e94b82ceb7224a50d36d08adee82dc78dc64a514094a0e061c5834a4adfe', 3147790, '3a9bb30507e33f42ecc016895393ad4c2e0988867de2c6b6eeaa635c08355e2f', 31),
('지구과학 1-06', '1oxwqzkTAJqAy0HqfmWpX5xnWsM-GdNOf', 1923226, '6d44738c8c7d5fa320fed4b4ae48cf1709d8efed52d72c502286b6fc23e60472', 2735886, '227490ecaa907bb6165dee2b88002ad67c5c23d64c1be42ef055f32ca41aeabd', 33),
('지구과학 2-01', '1k71WJLSXbZNQ4GDRxsvaZhAl8plGwCLS', 3223927, '2a6d89d2e21a9e1ada28e77ed85fb9b1b482b703eb1dcfe8f04a5890f57cd692', 5048699, '6fbb393de7a7a56e0cfe61cf052f3212d0e3e54e00d94ccaf2c0857f67bf095b', 41),
('지구과학 2-02', '16nZSPT8DRKZnMCEQoocG8yE11at9OhLC', 3265753, '2a8a1b23b0c6926ed2fc440fc7cfbde736ded1b08065567f63cd434b5e9c1204', 4515002, 'a543d8e5b0a901191af8ddce5a66a738ded8661c15e58c52dfbaea080f70a014', 29),
('지구과학 2-03', '1_3MvjIdvUrbKvoQwB_6pj4ufAgfIGXxP', 2504585, 'f0b5881dce3067453659e7ddfb1d3b1bf905cad0bcd019cfb7c5e00f3293f584', 3561752, '56bfa0e6b8597580b45f3e39d8997d1efd940c11d0f31eb5874a4d90efe6f01d', 36),
('지구과학 2-04', '1ZYobQIhUVq56nRqfBaDibmw2s4Ex9rtb', 1734081, '4ec0aef0f8f5201e6b00243b6dce191eb43fd221632be737945d0a26e48c7e47', 2504264, 'b9d729e1c30c6e003f6ff1da50e5c288bc974b63fc6df624aaa2903caf0131b3', 32),
('지구과학 2-05', '1oHH63XMTXOkgLq6Z3hQorkR72HoFt23h', 2710898, 'acc6f15a0e6b69fecdea3d9138469fa35d15a2ea7dc08190453875d98bead340', 3780951, '1cffa92fc187234d0756d07f30bafa89515690523e4fc6a3c12215c8103cf816', 30),
('지구과학 2-06', '1sHJ07GDqfuOCfAaGxkSqQbyplA_fPgXl', 783651, '845a134d5708c2445ec986dbd8416308a839e9db21cb32ea0f261013df5a3221', 1189790, '692e4f0cf77ecebbeb494be27fe44c7f433b4f694e5f99871d115534d4e051c3', 27),
('지구과학 3-01', '1v_8manz_ofODdRvjxIaCuvfguEvJBrJC', 1298620, '5aae32f74ec79742dd29edb01b5f702b95ceafa4d7836eb5eefecfe7f4f128da', 1870901, '9131809c040ce7dcb5c4f641c81315589270eae922e85769075cc40f75a19020', 25),
('지구과학 3-02', '1nfcsRZiE87CEQGV9c97W4AiGjJaLjX-q', 1331437, 'fdf691d3422f3df470af949b3bc65acf9fc2ae9621a4ff393c4b37e616bc2cbc', 1928702, '68f75591d98d84d2bf2c21baec9de1f3d8bdb4235f260f10277ba582569834fe', 26),
('지구과학 3-03', '1kAiTu05m_zpA5Vy-v1vG7dQtsTm3r1y6', 885828, '76f65c1ba1a2cefbc639649a424cc848df1229206e2de14baf83974f9f80221f', 1354021, '8e9c2b77ffacde415f8951a5483fa4a40c897ccc23ced945729886df6e83e9c9', 31),
('지구과학 3-04', '1PBjzsiTJqK5n0Q22gh9CPow76ZA1B6_y', 2387696, 'da74bf8a5271528ed0e91cd451139128896140378d4c632507d138f96949c5e5', 3389159, '7d88fed18e70034111784048e613ba703778bf8c554566e4f2a5398061f86eb9', 42),
('지구과학 3-05', '1e1ks3z_sPmgrmCuWMOAWnrZogG28fMG9', 1359528, 'c3e25a9247f123b5479f59ad52680c95926e305a152bc3d94a806cf9d1c2893a', 1961008, 'e53b7037bde8f29c6ae793695b1b060d01ffc2d511631b9815ae96a6ac73c34e', 23),
('지구과학 3-06', '1IAyGlrnyUmr7Z-u3TxghzRPsNt0Wn8_8', 985706, '950e8d554f2a98ed00ac7a16bb8cd01e6c88870dd029baca7610592b2a8621c7', 1513727, '4b143baf0fc9e74c731dcc3eed9153b4c1b26b882e061407da3e69df652a4fdb', 38),
('물질과 에너지 1-01', '1m1TfYRq9vUOC2ci4DtXgq7NSL50FtTr3', 649156, 'd0606dd579cb59caf709526bfad7e9b32ac961d0e5b3e4d6b5cf3d832fe32c9a', 1115112, 'ebe4a9539b7c9d34edac46a509d6b89dabe26df4567188f1a3ae049f63d1c1ed', 50),
('물질과 에너지 1-02', '1qbuhv4T400RJDkvtzH-oFV23ZZhOj6Jg', 659765, '0cd493a97cb0e1565e21f6df81f84aa9134ee5235a4542abe850d655cae535a7', 1122209, '4f3e5cbe055835a57ea9c029d673f084c2dd45d8bd3950eddba5efc4e183102f', 29),
('물질과 에너지 1-03', '1kRAcAbr4DaODwNsU2qsTDYeJsp3hWPWA', 940935, '3afd62936d9974e9b2d1adf68beb554e38a7cf55feb1ba1dbd27b7494fefd26b', 1413246, '4db632f266387944b233dd85fe09df16fd98c69e839fef4941419c2784536d24', 23),
('물질과 에너지 2-01', '1dqVXd3O0mDAwxCwPmR73Dd8Y437MslGQ', 759603, '51942bd823070b407d6829663c7d29f6b4f5b711287e072dba0328fd34a45382', 1257691, '6398347e1a09413938cbf85e92c9d7e48be596ee3c1dcfdd45c64ab413e5a2d4', 25),
('물질과 에너지 2-02', '1htzi6HEw5C1rCLJaq1cEfbJsLiZodqKW', 718496, '1a28a4b308cba9fc151938a8183975aa37484352f8e06ebc67d35a6f175eb1df', 1164703, '904d0349ee4fa3d19e7a9c6b26c7e161a3440deeadf1b3a7f75301fe2f65f304', 37),
('물질과 에너지 2-03', '1FnJ2mMjOSQkpmFYtHUyB6-ZJCRGhRTut', 618294, 'c64c6fa8d2ff827f40f3a379924747530579e76784c1b5b561293a347762ddd2', 941762, '954cbc380307113360dfc827f389f5b34128a8c3d499f7180fe84b1ee5e92bbe', 9),
('물질과 에너지 3-01', '1ogXNrkNobHZIlOPO7xSj6B25H1dk9ORR', 756859, '0f2a41ae5bab949382903215b22c2ff19594a9075025419b757e3b94e9fb5820', 1153410, '273630a0d830fe0d6cc696dc6658b61cf33f956a35dc54301458445a23217a81', 20),
('물질과 에너지 3-02', '1RWCMIS_nxW5LEyu2KJ8kfHBCi3Osb89N', 572845, 'b94b6a5b91ef99a4999e7fdb2e1e8b3736c1e54686a4b54b44ae1a67e78afedb', 893841, '08f4acc4cead4e42728ab43815099642fd28d29fe59596fc735c2e92c2917c2d', 13),
('물질과 에너지 3-03', '1ydUipygwIJsU335fQNzT69L0f7okB8ua', 577218, 'a3713865b8fd0993bb41a3e77e509e6e4f50e5df3cddcc6ac561d19a83f076db', 938868, '5972a6ad5c4736573db0147c2578b2a30764e8492087470b77b28bf2be3101d2', 20),
('물질과 에너지 4-01', '1DKmcSC-7AL8Vl7PyrfNjgeIyTSC4heCL', 580040, '1395f8358dd86414757446a2c534b03cc9573b45effc852786db8170e7272547', 942843, '16eedc11a679e584007e900a1abe4f9ec392068a8153da12c9c8826c3e18ae86', 19),
('물질과 에너지 4-02', '1jxaFX8GkgawHNgpw8lOqQxdkPoWBBKsd', 574306, '89889a52f2cb394edc42403197648ece0fd4a4f3b291d7a82e79fada9242d0a5', 886757, '9c8c41d90d8c7e99a435e57559390f18af9a58ae8979d9d40283027af9437e51', 7),
('물질과 에너지 4-03', '1gVfbb__7D92CPmjhtrx8z4TqHf_dX00d', 906363, 'b6c52db40ebea66b7b072a167ae7c24d8febe9f4545e20615dd1663d5b9c4fc3', 1385830, 'bf4e1362548807f8128c2f7db8acdea5624660618423e82e2f624187dd93a9f7', 19),
('화학 반응의 세계 1-01', '1DwbZ1xpkwsQqRu1ZUEPNInDRj8F0Jn8u', 610984, 'efd3f6959a7c43e8c2aa21055558f7db4aa9140c495d8601834c7381bf46c62a', 1010577, 'ed2605a66c5f56ced16f8a733a26f1e0bb939b7118b6e6bb413e2121f082e47f', 47),
('화학 반응의 세계 1-02', '1XNI4K3WvzAAwdIBP0KcG2YFcLW4Eyr1X', 645576, '2a6a8dcc853baf78729b98402a2eaeca33af6ed23bdf6dabcb35f85b107eb4ee', 980915, 'a8ea40a03f8598ee1509ab72535a83cabea59c2684a8385fc90bd0f12ef39b08', 9),
('화학 반응의 세계 1-03', '1FeL_MMQHPq2KGhTuVDhUMG4fywNVm1Ez', 563462, '877a4206ad530530c49f10b8c53f496c8786b584079e9daa52044abb4da078b0', 886954, 'db6378f30d48b755c566324a995295baecbe7cd7373b8f0255ca37d3c8ba87b7', 19),
('화학 반응의 세계 1-04', '1RfB8hRJC2TAnuR88t_dWFjPraHYhgk19', 586540, '13bb61ee27cc3d5c258b71a5df5b4be4627fc9fdc77e81bba149825ad140d75a', 916383, 'fccadee9f935834bf4fa42811ad45367615b2ee69cd0880f1a0a793eb51488ea', 15),
('화학 반응의 세계 2-01', '1bsQUZaud-yPyDyjrrXnmQJN6pqQWjN3v', 617870, 'cf538a1a7184de4f13d5dfad0330e74883d40f0f0ce582ec683adb9ea20c89c4', 1032823, '9d2be5832f6f9dbb00b75ad997fd8d41516ccdd334b4d28db3b8c4d306b6c1fa', 38),
('화학 반응의 세계 2-02', '1ICw0ekSocHtxtU_DUKD7QYWuxOQ889zh', 626845, '8cb3296343e1ea8b6c7c3faadef33193583240dd58897c1aa34985354d12262f', 1047447, 'eee8d77e0b268cc8b71be52e4599da62b22161469155038dd96df8eee9935c75', 26),
('화학 반응의 세계 2-03', '1_jfULDbVz5WtqENnLEFRSpZ6U2uiFShz', 570189, '82448a443a6fe6674474d53e44d9f7c319b4c886624e5d179d7dabcb05ae25a5', 952105, '11f9a67b54d1bcd7dc02a30d26214778ad92d2c2e43bb390b0db391558a21990', 23),
('화학 반응의 세계 3-01', '1uhCa1TJVsucmc0sY_I3EMXbjl_aSd1A1', 568039, 'df07cc66805740771b6f4c7f27cc0fbfb3b3c8e9474407797dd76a156ff905ca', 950855, 'e5cbd47447c7b55538958684f0d70aedfc6f1fcaedaa473b1780d37c568246cc', 25),
('화학 반응의 세계 3-02', '1VV5xo-4RXkfIyWbbniHz2ianq80T_RKm', 1040492, 'ff9dcbf2c0ade9cef99bbc289c570459836e1f92e74aa94976c66ac2e72965e4', 1650518, '6a92ea706b729953adb3a1802c82d7b1f070e00c92987a3bdc9dd6a79282ba65', 51),
('화학 반응의 세계 3-03', '127EK_aQKt0m46Imsb6WJxgL9SRu9lyHD', 567061, '212a075e8447706fdbb704b49739ecd174d5f91fdd514e5687d1d557b7da25a1', 906802, '3f31be6b9522bdbff4b96ae65cf22071110cc67aa1cf6085b1e8c7c7128533ef', 27);
do $$ declare n int; begin
  select count(*) into n from _u join ops.lesson_import l using (code) where l.short is null;
  if n <> 69 then raise exception '바꿀 강의 69개 중 % 개만 찾았어요', n; end if;
  if not exists (select 1 from ops.lesson_import where code = '통합본' and short is not null) then raise exception '통합본 줄이 없어요'; end if;
end $$;
-- 바꾸기 전 줄을 남겨 둬요. 되돌리기: 이 표의 lesson_import·materials(url, file_size)·lesson_units 값을 다시 넣고 drive_files 의 src_* 를 옛 줄로 옮기면 돼요. 순서는 tools/test-lesson-v8.mjs 끝부분(옛 파일과 ops.drive_files 줄은 안 지워요)
create table if not exists ops.lesson_backup_20270102 (tbl text not null, row jsonb not null, saved_at timestamptz not null default now());
revoke all on ops.lesson_backup_20270102 from public, anon, authenticated;
insert into ops.lesson_backup_20270102 (tbl, row)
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
-- 통합본: 짧은 주소는 그대로, 파일만 새 판. 자료실 줄의 ?v= 와 크기는 서버가 켜질 때 맞춰요(files.mjs linkPpt)
insert into ops.lesson_backup_20270102 (tbl, row)
  select 'lesson_import', to_jsonb(l) from ops.lesson_import l where l.code = '통합본' and l.html_sha256 <> '6f4c77880dbe4e51bd1d3ecba173d54bec3cec895131feff091a243d1b5a7686'
  union all
  select 'materials', to_jsonb(m) from public.materials m join ops.lesson_import l on l.material_id = m.id where l.code = '통합본' and l.html_sha256 <> '6f4c77880dbe4e51bd1d3ecba173d54bec3cec895131feff091a243d1b5a7686';
update ops.lesson_import set br_id = '1D4SxGKG6cGAks0gAd1N9cNpjfPDWRPaZ', br_bytes = 52884258, br_sha256 = '6185c4487a974114fc1ec3e28bf8a4722bccc17012d797a90175a7b6e86583ef',
       html_bytes = 82902919, html_sha256 = '6f4c77880dbe4e51bd1d3ecba173d54bec3cec895131feff091a243d1b5a7686', error = null
 where code = '통합본' and html_sha256 <> '6f4c77880dbe4e51bd1d3ecba173d54bec3cec895131feff091a243d1b5a7686';
do $$ declare w int; begin
  select count(*) filter (where done_at is null) into w from ops.lesson_import where short is null;
  raise notice '112: 수정0101로 바꿀 강의 %개', w;
end $$;
