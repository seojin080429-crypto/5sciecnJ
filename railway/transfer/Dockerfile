# Railway 에서 한 번만 돌리는 이관 작업용 (pg_dump·psql 18, Railway Postgres 템플릿이 18)
# Railway 서비스: Root Directory = railway/transfer, 변수 SOURCE_DATABASE_URL·TARGET_DATABASE_URL, Restart Policy = Never
FROM postgres:18
COPY transfer.sh verify.sh /work/
WORKDIR /work
CMD ["bash", "/work/transfer.sh"]
