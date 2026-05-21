# ReportKit

Next.js + TypeScript + Tailwind 기반의 PPT 유틸리티/DART 조회 MVP입니다.

## 시작 방법

1. `.env.local.example` 파일을 복사해 `.env.local`을 만듭니다.
2. `.env.local`에 `DART_API_KEY` 값을 채웁니다.
3. Next.js 의존성을 설치한 뒤 앱을 실행합니다.

## 환경 변수 예시

```bash
cp .env.local.example .env.local
```

`.env.local` 안에는 아래 키를 설정하면 됩니다.

```bash
DART_API_KEY=your_open_dart_api_key
OPENAI_API_KEY=your_openai_api_key
NEXT_PUBLIC_PPT_API_BASE_URL=https://your-ppt-api.onrender.com
```

`NEXT_PUBLIC_PPT_API_BASE_URL`은 PPT 정렬 기능을 처리하는 별도 FastAPI 서버 주소입니다. Next.js/Vercel 배포본은 이 외부 Python 서버로 PPT 파일을 전송하고, 더 이상 로컬 `python3` 실행에 의존하지 않습니다.

선택적으로 자체 LanguageTool 서버로 바꿀 때는 `.env.local`에 아래 값을 추가해서 Public API 대신 내부 서버를 바라보게 할 수 있습니다.

```bash
LANGUAGETOOL_BASE_URL=http://localhost:8081/v2
SPELLCHECK_PROVIDER=languagetool
```

## FastAPI PPT 서버

별도 Python 서버는 예를 들어 아래처럼 실행합니다.

```bash
pip install -r requirements.txt
uvicorn python_api.main:app --host 0.0.0.0 --port 8000
```

엔드포인트:

- `POST /ppt/align`
- `multipart/form-data`
  - `file`: `.pptx`
  - `margins`: JSON 문자열
  - `mode`: `preview` 또는 `apply`
브라우저에서 직접 호출하므로 FastAPI 서버는 CORS를 허용해야 합니다. 현재 구현은 기본적으로 모든 origin을 허용합니다.

## 개발 서버

```bash
npm install
npm run dev
```
