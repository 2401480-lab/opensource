# Vercel 배포 안내

서버 없이 **Vercel(앱) + Neon(PostgreSQL)** 으로 배포하는 방법입니다.
비밀번호, DB 주소, 비밀 키는 이 저장소, 채팅, 노션에 적지 마세요.

## 1. 프로젝트 정리

같은 저장소에 연결된 Vercel 프로젝트가 여러 개면 1개만 남기고 나머지는 삭제합니다.
Vercel 프로젝트 → Settings → General → Delete Project

남긴 프로젝트는 다음과 같은지 확인합니다.

- Framework Preset: Next.js
- Build Command / Install Command / Output Directory: 기본값(Override 끔)
- Production Branch: `main`
- Node.js Version: 24.x

## 2. DB 연결

1. 프로젝트 → Storage → PostgreSQL(Neon 등)을 만들어 이 프로젝트에 연결합니다.
   **운영(Production)에만** 연결합니다. 설치할 때 마이그레이션이 실행되므로, 미리보기(Preview)에
   같은 DB를 연결하면 미리보기 빌드가 운영 DB의 구조를 바꿀 수 있습니다.
2. Settings → Environment Variables에 아래 값이 있는지 확인합니다.

| 이름 | 값 |
| --- | --- |
| `POSTGRES_PRISMA_URL` | Neon의 풀링(pooled) 연결 주소 |
| `POSTGRES_URL_NON_POOLING` | Neon의 직접(direct) 연결 주소. 마이그레이션에 사용 |
| `BETTER_AUTH_SECRET` | 32자 이상의 새 비밀 키. `openssl rand -base64 32`로 생성 |
| `DEFAULT_CURRENCY_CODE` | `KRW` |

앞의 두 개는 `DATABASE_URL`, `POSTGRES_URL`, `DATABASE_URL_POOLED`, `DATABASE_URL_UNPOOLED`로 들어와 있어도 됩니다.
(`prisma+postgres://`로 시작하는 주소는 쓸 수 없습니다.)
`BASE_URL`은 넣지 않아도 운영 주소(`○○.vercel.app` 또는 연결한 도메인)를 자동으로 씁니다.
운영 도메인이 여러 개면 사람들이 실제로 여는 주소를 `BASE_URL`에 넣습니다.
로그인은 이 주소에서만 됩니다.

3. Settings → Functions의 지역(Region)은 DB와 가까운 곳으로 고릅니다.

## 3. 배포

Deployments → 최신 커밋 → Redeploy. 설치 단계에서 DB 테이블이 자동으로 만들어집니다.

## 4. 확인

1. `/api/health/readiness`가 200인지
2. 회원가입 → 로그아웃 → 로그인
3. 그룹 만들기 → 초대 주소가 새 도메인인지
4. 지출 추가

## 자주 나는 오류

| 로그 | 원인 |
| --- | --- |
| `Connection url is empty` | 설치 단계에 DB 환경 변수가 없음 (2번) |
| `P1001: Can't reach database server` | DB 주소가 틀렸거나 외부에서 접속할 수 없는 DB |
| `BETTER_AUTH_SECRET must be set` | 비밀 키가 없거나 32자보다 짧음 |
| 로그인할 때 `Invalid origin` | 여는 주소와 `BASE_URL`이 다름 |
