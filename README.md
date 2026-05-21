# ReportKit

Next.js + TypeScript + Tailwind 기반의 PPT 유틸리티/DART 조회 MVP입니다.

## 시작 방법

1. `.env.local.example` 파일을 복사해 `.env.local`을 만듭니다.
2. `.env.local`에 `DART_API_KEY` 값을 채웁니다.
3. Node.js 의존성과 Python 의존성을 설치한 뒤 앱을 실행합니다.

## 환경 변수 예시

```bash
cp .env.local.example .env.local
```

`.env.local` 안에는 아래 키를 설정하면 됩니다.

```bash
DART_API_KEY=your_open_dart_api_key
OPENAI_API_KEY=your_openai_api_key
```

선택적으로 자체 LanguageTool 서버로 바꿀 때는 `.env.local`에 아래 값을 추가해서 Public API 대신 내부 서버를 바라보게 할 수 있습니다.

```bash
LANGUAGETOOL_BASE_URL=http://localhost:8081/v2
SPELLCHECK_PROVIDER=languagetool
```

## Python 의존성

```bash
pip install -r requirements.txt
```

## 개발 서버

```bash
npm install
npm run dev
```
