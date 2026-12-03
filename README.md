# 면접 스터디 (woninterview)

교원임용 **2차 면접** 준비를 위한 스터디 웹앱입니다.

타이머 · 문제 은행 · 답변 연습 · 템플릿 · AI 첨삭 · 연습 기록을  
로컬에서 바로 쓰고, 로그인하면 클라우드에 동기화할 수 있습니다.

![면접 스터디 미리보기](assets/og-preview.png)

## 대상

- 교원임용 2차 대비 수험생
- 시험 유형: **수업실연 / 심층면접 / 영어**

## 주요 기능

| 메뉴 | 내용 |
| --- | --- |
| **대시보드** | 시험별 타이머, 발표 순서 랜덤 추천, 캘린더 |
| **문제 은행** | 기출·예상·자체 문제 등록/조회, 필터, 시드 문제 55개 내장 |
| **답변 연습** | 랜덤 출제, 음성 녹음·텍스트 변환, 연습 기록·AI 첨삭 연동 |
| **답변 템플릿** | 유형별 템플릿 저장, 즉답형 체크리스트, AI 첨삭으로 보내기 |
| **AI 첨삭** | Gemini 기반 총평·개선점·예시 답변 피드백 |
| **기록 관리** | 연습 기록 작성·필터·캘린더 연동 |
| **개발자 응원** | 토스 QR 후원, 응원·피드백 게시판 |

로그인 없이도 `localStorage`로 사용 가능하고,  
이메일 로그인(Supabase Auth) 시 데이터가 동기화됩니다.

## 기술 스택

| 구분 | 기술 |
| --- | --- |
| Frontend | HTML / CSS / Vanilla JS |
| Backend | Node.js, Express |
| AI | Google Gemini (`gemini-3.5-flash-lite`) |
| Auth / DB | Supabase (Auth + Postgres + RLS) |
| Deploy | Vercel (Express serverless, `maxDuration` 60초) |

## 빠른 시작

### 요구 사항

- Node.js LTS
- (선택) [Gemini API 키](https://aistudio.google.com/apikey) — AI 첨삭·음성 변환
- (선택) [Supabase](https://supabase.com) 프로젝트 — 로그인·동기화

### 실행

```bash
npm install
copy .env.example .env   # macOS/Linux: cp .env.example .env
```

`.env`를 채운 뒤:

```bash
npm start
```

Windows는 `start.bat`으로도 실행할 수 있습니다.

→ [http://localhost:3000](http://localhost:3000)

## 환경 변수

| 변수 | 필수 | 설명 |
| --- | --- | --- |
| `gemini_api_key` | AI 사용 시 | Google AI Studio API 키 |
| `GEMINI_MODEL` | 선택 | 기본 `gemini-3.5-flash-lite` |
| `GEMINI_TRANSCRIBE_MODEL` | 선택 | 기본은 `GEMINI_MODEL`과 동일 |
| `AI_TIMEOUT_MS` | 선택 | 기본 `45000` |
| `SUPABASE_URL` | 동기화 시 | Supabase Project URL |
| `SUPABASE_PUBLISHABLE_KEY` | 동기화 시 | Publishable / anon 키 |
| `SITE_URL` | 선택 | 링크 공유(OG)용 절대 URL |
| `PORT` | 선택 | 기본 `3000` |

`service_role` / secret 키는 사용하지 마세요.  
서버·브라우저는 publishable(anon) 키만 사용합니다.

## API

| Method | Path | 설명 |
| --- | --- | --- |
| `GET` | `/api/health` | 서버·AI·Supabase 상태 |
| `GET` | `/api/config` | 프론트용 공개 설정 (키 비밀값 제외) |
| `POST` | `/api/ai/feedback` | AI 첨삭 |
| `POST` | `/api/ai/transcribe` | 음성 → 텍스트 |
| `GET` / `POST` | `/api/support/feedback` | 응원·피드백 게시판 |
| `GET` | `/` | 앱 + OG 미리보기 메타 주입 |

## Supabase 설정

1. Dashboard → **SQL Editor**에서 `supabase/schema.sql` 실행
2. 필요 시 패치 적용

| 파일 | 용도 |
| --- | --- |
| `patch-questions-public-read.sql` | 비로그인 포함 문제 은행 공개 조회 |
| `patch-support-feedback.sql` | 응원·피드백 테이블 (공개 읽기/쓰기) |
| `patch-table-grants.sql` | 기존 DB 권한 보완 |
| `patch-questions-shared.sql` | 공유 문제 정책 보완 |

주요 테이블: `user_settings`, `practice_records`, `questions`, `answer_templates`, `voice_notes`, `user_app_data` 등 (RLS 적용)

## 배포 (Vercel)

1. GitHub 저장소 연결 후 Import
2. Environment Variables에 `.env`와 동일한 값 등록
3. (권장) `SITE_URL`에 배포 주소 설정 → 카톡 등 링크 미리보기 안정화

`vercel.json`에서 `server.js`에 프로젝트 파일을 포함하고, AI 요청을 위해 `maxDuration: 60`을 설정합니다.

응원 게시판은 Vercel에서는 로컬 파일 대신 **Supabase `support_feedback`** 사용을 권장합니다. (`patch-support-feedback.sql` 실행)

## 프로젝트 구조

```
├── index.html / style.css / script.js   # UI · 메인 로직
├── server.js                            # Express API · 정적 서빙 · OG
├── start.bat                            # Windows 원클릭 실행
├── lib/
│   ├── ai.js                            # Gemini 첨삭 · 음성 변환
│   ├── supabase.js                      # 서버 Supabase 클라이언트
│   └── support-feedback.js              # 응원 게시판 저장
├── js/
│   ├── question-bank.js / question-seed*.js
│   ├── voice-recorder.js / ai-feedback.js
│   ├── answer-templates.js
│   └── supabase-client.js / supabase-sync.js
├── assets/                              # 배경, 후원 QR, OG 이미지
└── supabase/                            # schema · patch SQL
```

## 참고

- Gemini API는 **일일·분당 한도**가 있습니다. ([Rate limits](https://aistudio.google.com/rate-limit))
- 링크 공유 미리보기 이미지는 `assets/og-preview.png` 입니다.
- 카톡에 예전 이미지가 남으면 [카카오 공유 디버거](https://developers.kakao.com/tool/debugger/sharing)에서 스크랩을 갱신하세요.

## 라이선스

개인·스터디용 프로젝트입니다.
