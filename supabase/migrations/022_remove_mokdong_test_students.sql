-- 목동(러셀 목동) 반에 들어 있던 테스트 학생 41명 삭제 (정서진 확인, 2026-12-09)
-- 성적·출결·발송 기록은 없음. 반(md-ch, md-cr)과 지점은 남김.
-- 지우기 전 데이터 백업: /mnt/project-files/backups/2026-12-09_mokdong_test_students.sql
-- enrollments, student_contacts 는 students 삭제 시 cascade 로 같이 지워짐.
delete from public.students
where id in (
  'df783030-730d-4879-95a8-aad70843f161','d860c76e-514a-4157-b1cc-9e5aabe6e485','f2eda63a-d929-4ec9-9fb1-8e4fb35fbe2d',
  'a76e988f-23b3-4da2-abf1-4bfa4a5d5dfb','c7fd42cc-e0dc-4734-8339-45b47bfa5d15','0830ae56-ce88-460e-a11c-c3da8fdf67d1',
  '515d1497-bc35-4afa-868b-f612cafbd560','651a61d6-71fe-453c-b582-dec484f832d8','a47a49ea-aaeb-47ff-b611-a26b75f0ab62',
  'e3e808b2-106e-4210-bfdc-814aa1d6c674','89b6180c-9cf1-4eb9-8a2d-b147b4bb5de4','bd85352d-d85e-4270-bd6b-e15f0ecd49de',
  'f5550037-8bbc-463c-94fa-ea45eedd25e8','848de5e4-a9d4-46d3-9e8d-2f1ae41644b2','ed451e82-fa56-4b80-a07f-a1c6b59e8db1',
  'e46b9717-14e7-471b-a6aa-1933d67eefc9','6b0370b6-67dc-4e2c-aa77-db706081eaa2','c92a7b9e-2dd7-4cc7-b83c-d9a59125735b',
  '1525def1-d3a3-4316-b54e-a0f50b9c965f','c62a1449-bb46-41c6-8641-e3ea8a7fd75f','33ade3b8-2a65-4be0-8f9e-3fc1a9e88de7',
  '5dfea335-6283-4b9f-8abe-f513d4428ddd','5ba06b8b-361d-47f9-ad91-a3918fd3c175','51dd89b8-4b6e-48e0-8b86-c4a5ae733bc8',
  'fae0581c-a699-4a2f-8ba7-1d1150019c71','a32e660a-1197-4fa4-8690-aed3ef67fd41','1258bcbc-72de-4e84-88f9-ea2eb69ee41f',
  'e707c6e4-f7c0-40d6-a0f6-07a1bb2210a1','3509a1ac-ac4b-456f-917a-7f8e9abfaf38','13cba32e-7623-4cfb-919f-aa563408da75',
  '89ab2b9e-8f32-4a92-954f-ca23389709f2','2889f6f4-9e5d-4cc9-b1ed-b47024390528','5d1c202e-661c-4483-9cbd-ab93c6499954',
  '65c3fde2-e4db-4099-8f28-1c716107fdac','a4398ea9-592e-4733-8525-ccaffb3a9585','134c914e-2f29-4d86-8709-1d638b0cbc71',
  'd347338b-0596-44e4-a02a-8ff38e43a1e2','06229b6c-c319-42ec-9600-270f38123771','57948a10-f53a-4bb3-902f-f90a52eef9df',
  'b2c4dc88-6a0e-4a64-b517-b60b2aa1695a','b7bbfd0e-096d-4b85-9173-3166a20c90c9'
)
and (name like '테스트%');
