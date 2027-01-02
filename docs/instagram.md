# 인스타그램 자동 게시 설정

매일 저녁 21:00(KST)에 GitHub Actions(`.github/workflows/social-post.yml`)가 게시물 초안을 만듭니다. 아래 설정을 마치면 승인 후 인스타그램에 올라갑니다.

## 무엇을 올리나
| 항목 | 내용 |
| --- | --- |
| 종류 | 매일 **오늘의 할인 TOP 5**(유료만). 잘 알려진 브랜드나 정가 $99 이상 제품의 50% 이상 할인을 먼저 고르고, 3개가 안 되면 다른 할인으로 채웁니다. 무료 모음은 수동 실행에서 `kind`를 `free`로 골랐을 때만 만듭니다 |
| 딜 고르는 기준 | 할인율 30% 이상, 한 게시물에 브랜드당 1개, 잘 알려진 브랜드 가산점, 14일 안에 올린 딜은 제외, 하루 안에 끝나는 딜은 제외 |
| 이미지 | 제품 이미지가 신뢰 규칙을 통과하고 실제로 열리는 것만 사용 |
| 형식 | 매일 캐러셀(카드뉴스, 4:5, 표지 + 제품 + 마무리)과 밈 릴스(9:16, 8~10초)가 함께 올라갑니다(`format=auto` = both). 카드뉴스만 올리려면 수동 실행에서 `format=carousel`을 고릅니다. |
| 캡션 | 첫 줄 `[광고] 🔥 이번 주 할인 중인 플러그인 N종, 최대 X% OFF` (광고 표시는 '더 보기' 없이 보이는 첫 줄에 둡니다. 추천·보증 심사지침). 둘째 줄은 링크 안내 `스토어 바로가기와 가격 추이는 프로필 링크에서 확인하세요`(무료 게시물은 `공식 다운로드 페이지는 프로필 링크에서 바로 갈 수 있어요`)로, '더 보기' 전에 보입니다. 캡션 안의 링크는 눌리지 않아 URL은 넣지 않습니다. 직접 만든 릴스에 인트로를 넣으면 인트로가 그 자리를 쓰고, 링크 안내는 끝에만 둡니다. 상품마다 가격 줄과 쉬운 설명 한 줄, 상품 사이 빈 줄. 5개 이상이고 종류가 둘 이상이면 `[믹싱·마스터링]` 같은 파트 제목. 해시태그 5개. 마지막 줄 광고 고지. 이모지는 승인된 🔥만 씁니다. |
| 광고 표시 | 제휴 링크가 있는 게시물에만 붙습니다(`scripts/social/affiliate.js`가 사이트 `app.js`의 제휴 설정을 읽어 판단). 게시물 상품의 스토어 링크에 제휴 태그가 붙거나, 상세 팝업의 스토어 비교 검색 버튼에 제휴 ID가 붙어 있으면 표시합니다. 지금은 비교 검색의 ADSR 버튼에 `a_aid`가 붙어 있어 모든 게시물에 표시됩니다. `app.js`를 못 읽으면 표시를 유지합니다. 표시가 없는 날은 첫 줄 `[광고]`, 첫·마지막 슬라이드 라벨, 캡션 끝 고지가 모두 빠집니다. |
| 상품 설명 | `scripts/social/descriptions.json`. 제조사나 공식 스토어 상품 페이지(`source`)를 근거로 쓴 한 문장만 넣습니다. 항목이 없는 상품은 종류만 표시합니다(예: `리버브·딜레이 플러그인이에요.`). |
| 가격 | 동기화가 저장하고 6시간마다 가격 감사가 확인한 공식 스토어 USD 가격을, 게시물을 만드는 날의 환율(사이트와 같은 open.er-api.com)로 원화 환산해 `약 ₩50,700`처럼 100원 단위로 크게 보여주고 달러 가격을 함께 적습니다. 캡션 끝과 마지막 슬라이드에 적용 환율과 "카드사 환율·수수료·부가세에 따라 달라질 수 있음"을 밝힙니다. 환율을 못 받으면 지난 환율을 쓰지 않고 그날은 달러로만 올립니다. 스토어가 직접 밝힌 종료일만 마감일로 표시합니다. |

## 설정 순서

### 1. 인스타그램 계정을 프로페셔널 계정으로 전환
인스타그램 앱 → 설정 → 계정 유형 및 도구 → **프로페셔널 계정으로 전환** (비즈니스 또는 크리에이터).

"Instagram 로그인 방식" API를 쓰므로 페이스북 페이지 연결은 필요 없습니다.

### 2. Meta 앱과 액세스 토큰
1. https://developers.facebook.com 에 로그인합니다.
2. **앱 만들기**에서 사용 사례로 **Instagram에서 메시지 및 콘텐츠 관리**를 고릅니다.
3. **Instagram 로그인을 통한 API 설정**에서 **계정 추가**를 누르고 플러그아지트 계정으로 로그인합니다.
4. 권한 `instagram_business_basic`, `instagram_business_content_publish`를 허용합니다.
5. **토큰 생성**을 누르면 아래 두 값이 나옵니다.
   - **액세스 토큰**: 장기 토큰이며 60일 동안 유효합니다.
   - **Instagram 사용자 ID**: 숫자로 된 ID입니다.
6. 앱은 개발 모드로 둬도 됩니다. 앱 역할이 있는 본인 계정에 올리는 데는 보통 앱 검수가 필요 없습니다. Meta 화면에서 검수를 요구하면 그 안내를 따르세요.

토큰은 채팅이나 코드에 붙여넣지 말고 다음 단계의 GitHub Secrets에만 넣으세요.

### 3. GitHub 설정 (저장소 Settings)
1. **Environments → New environment** 에서 이름을 `instagram`으로 만듭니다.
   - **Required reviewers**에 본인을 넣습니다. 매 게시 전에 실행 화면에서 **Approve**를 눌러야 올라갑니다(반자동).
   - **Environment secrets**에 `IG_USER_ID`(사용자 ID)와 `IG_ACCESS_TOKEN`(토큰)을 넣습니다.
2. **Secrets and variables → Actions → Variables** 에 `SOCIAL_PUBLISH_ENABLED` = `true`를 추가합니다.
3. `IG_GRAPH_HOST`는 넣지 않아도 됩니다. 토큰 종류를 보고 자동으로 고릅니다(`EAA`로 시작하면 graph.facebook.com, 그 외는 graph.instagram.com).

#### 그래프 API 탐색기(페이스북 로그인) 토큰을 쓰는 경우
- 토큰이 `EAA`로 시작합니다. 탐색기에서 바로 받은 토큰은 1~2시간 뒤 만료되므로, **액세스 토큰 디버거**에서 **액세스 토큰 연장**을 눌러 60일짜리 장기 토큰으로 바꿔 넣으세요.
- 필요한 권한: `instagram_basic`, `instagram_content_publish`, `pages_show_list`, `pages_read_engagement`, `business_management`.
- `IG_USER_ID`에는 페이스북 사용자 ID가 아니라 **인스타그램 비즈니스 계정 ID**(보통 `17841`로 시작)를 넣습니다. 탐색기에서 `me/accounts?fields=name,instagram_business_account`를 조회하면 나옵니다. 인스타그램 계정이 페이스북 페이지에 연결돼 있어야 합니다.
- 시크릿 값에 따옴표, `Bearer `, 줄바꿈이 섞여 들어가도 자동으로 제거합니다.

`SUPABASE_URL`과 `SUPABASE_SERVICE_ROLE_KEY`는 동기화에서 이미 쓰는 저장소 Secrets를 그대로 씁니다.

### 4. 첫 실행
1. **Actions → Instagram Post → Run workflow**를 누릅니다.
2. `build` 작업이 끝나면 실행 화면 요약에서 초안(제품, 가격, 캡션)을 확인합니다. 이미지와 영상은 Artifacts의 `social-draft`에서 내려받을 수 있습니다.
3. 문제가 없으면 `publish` 작업에서 **Review deployments → Approve**를 누릅니다.

첫 게시 때 Supabase Storage에 공개 버킷 `social`이 자동으로 만들어집니다. 인스타그램 API는 공개 URL로만 미디어를 가져가기 때문에 필요하고, 버킷에는 게시물 이미지·영상과 게시 기록(`history.json`)만 들어갑니다.

## 운영
- **게시 시각:** 국내 인스타그램 이용이 가장 몰리는 저녁 21~22시를 노립니다. GitHub 예약 실행은 정각에 특히 늦거나 빠지는 일이 있어서, 20:43부터 23:19(KST)까지 정각을 피한 7개 시각에 예약해 두었습니다. 그날 처음 성공한 실행이 게시하고, 나머지는 history.json에서 오늘(KST) 게시 기록을 보고 바로 멈춥니다. GitHub가 예약 실행을 몇 시간 늦게 시작해 20:00~24:00(KST)을 벗어나면 그 실행은 게시하지 않고 건너뜁니다. 한 번 실패해도 다음 예약이 다시 시도하므로 하루를 놓치지 않습니다. 수동 실행(Run workflow)은 이 검사 없이 항상 게시합니다. 팔로워가 늘면 인스타그램 앱의 **인사이트 → 팔로워 활동 시간**을 보고 `social-post.yml`의 cron(UTC)을 조정하세요.
- **완전 자동으로 바꾸기:** `instagram` 환경의 Required reviewers를 빼면 승인 없이 매일 올라갑니다. 초안 품질이 안정적인 것을 확인한 뒤에 바꾸길 권합니다.
- **멈추기:** Variables의 `SOCIAL_PUBLISH_ENABLED`를 `false`로 바꾸면 초안만 만들어집니다.
- **`API access blocked` (code 200):** 토큰 형식 문제가 아니라 Meta가 앱이나 계정의 API 접근을 막은 상태입니다. developers.facebook.com의 앱 대시보드 알림(App Review·Alerts), 페이스북 계정 보안 확인, 인스타그램 앱의 **설정 → 계정 상태**를 확인한 뒤 새 토큰을 발급해 `IG_ACCESS_TOKEN`을 바꾸세요.
- **토큰 갱신(60일):** 만료 전에 아래 주소를 열면 새 토큰이 나오고, `IG_ACCESS_TOKEN`을 그 값으로 바꾸면 됩니다.
  `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=<현재 토큰>`
- **음악:** 밈 릴스의 배경음악은 `scripts/social/beat.js`가 코드로 만든 비트입니다(날마다 템포와 코드 진행이 바뀜). 샘플이나 내려받은 음원이 없어서 저작권 신고(Content ID)에 걸리지 않습니다. 인기 음원은 API로 붙일 수 없으니, 원하는 날만 앱에서 직접 바꾸세요.
- **게시 한도:** 인스타그램 게시 API에는 24시간당 게시 수 제한이 있지만, 이 워크플로는 하루 1건만 올리므로 걸리지 않습니다.

## 밈 릴스 (자동)

2027-01-02에 승인받은 밈 템플릿 10개를 날마다 돌려 씁니다(`scripts/social/memes.js`). 밈은 포맷만 따오고, 남의 영상·이미지·음원은 쓰지 않습니다.

| 템플릿 | 구성 |
| --- | --- |
| pov-cart | POV: 장바구니 담을 때 나 → 결제할 때 나 → 할인가 공개 |
| payday | 월급날 나 / 3일 후 나 → 그래도 이건 산다 |
| nobody-asked | 아무도 안 물어봤지만, 오늘 제일 많이 깎인 플러그인 |
| price-react | 정가 보고 🫥 → 할인가 보고 🫨 |
| guess-who | 누가 돌아왔게? → ○○ 할인이 돌아왔다 |
| dont-miss | 이거 모르면 손해 → 할인 TOP 3 |
| group-chat | 프로듀서 단톡방에 지금 돌고 있는 링크 |
| mix-senior | 믹싱 선배가 몰래 쓰는 거 (믹싱 상품이 있을 때) |
| free-secret | 나만 알고 싶은 무료 플러그인 (무료 게시물) |
| countdown | 이 가격이면 그냥 사 (스토어가 밝힌 마감일이 있을 때) |

- **상품 정확도:** 이미지·이름·가격은 그날 카드뉴스와 같은 딜 행에서 가져옵니다. 주인공은 할인율이 가장 큰 딜입니다. 원화 가격은 정가에서 할인가로 숫자가 내려가며 바뀝니다.
- **이모지:** 밈 릴스에는 승인된 😳 🤫 💸 👀 😭 ✅ 🎧 🎹 🫥 🫨만 씁니다. 캡션은 그대로 🔥만 씁니다.
- **캡션:** 릴스에 나온 상품만 나열합니다. 상품이 하나면 `🔥 오늘의 할인 (제품명) N% OFF`로 시작합니다.
- **광고 표시:** 카드뉴스와 같은 규칙(`affiliate.js`)입니다.
- **특정 템플릿으로 만들기:** `node scripts/social/build-post.js --meme price-react ...`
- **실패할 때:** 밈 릴스를 못 만들면 경고만 남기고 카드뉴스는 그대로 올라갑니다.

## 직접 만든 릴스 올리기

CapCut, Vrew 등으로 직접 편집한 릴스를 매일 게시물과 같은 캡션으로 올립니다. 캡션은 `[광고]` 첫 줄, 원화 가격과 달러 가격, 출처 있는 설명, 해시태그, 광고 고지로 구성됩니다.

1. **영상 내보내기:** MP4(H.264, AAC 오디오), 세로 1080×1920, 30fps로 내보냅니다.
   - Supabase 무료 플랜은 파일 하나에 **50MB까지** 올릴 수 있어서, 1분 안팎 영상은 내보내기 화질을 '권장'이나 '중간'으로 맞춥니다.
   - 인스타 권장 길이는 90초 이내입니다.
2. **업로드:** Supabase 대시보드에서 Storage → `social` 버킷 → `manual` 폴더에 영상을 올립니다. 파일 이름은 영문과 숫자로 씁니다(예: `1215-decapitator.mp4`).
   - 표지 이미지를 따로 쓰려면 같은 폴더에 JPG를 올립니다.
3. **미리보기:** GitHub → Actions → **Instagram Manual Reel** → Run workflow에서 아래 칸을 채웁니다.
   - `video`: `manual/1215-decapitator.mp4`
   - `deals`: 영상에 나온 딜 id를 영상 순서대로 씁니다(예: `203,154`). 비우면 그날 딜을 자동으로 고릅니다. id는 관리자 화면이나 DB에서 확인합니다.
   - `intro`: 첫 줄 아래에 넣을 내 문장입니다(선택). 줄바꿈은 `\n`으로 씁니다.
   - `cover` 또는 `thumb_ms`: 표지 이미지 경로, 또는 영상에서 표지로 쓸 시점(밀리초)입니다.
   - `preview`는 체크한 채 실행합니다. 실행 화면 요약에 캡션이 나오고, 게시는 되지 않습니다.
4. **게시:** 캡션이 괜찮으면 같은 값으로 `preview` 체크를 풀고 다시 실행합니다.
   - `counts_as_today`가 켜져 있으면 그날 저녁 카드뉴스는 건너뜁니다. 하루 한 게시물이 유지됩니다.
   - 영상에 쓴 딜은 14일 동안 자동 게시물에 다시 나오지 않습니다.

딜 id가 활성 딜이 아니면 게시하지 않고 멈춥니다. 잘못된 가격이 올라가지 않게 하려는 장치입니다.

## Reliable schedule (Supabase pg_cron)

GitHub's own cron dropped or delayed this workflow and the deal sync by up to 17 hours (12/10–12/12).
Supabase now starts both through GitHub's `workflow_dispatch` API
(`supabase/migrations/20261213000000_github_dispatch_schedule.sql`):

| Job | When (KST) | Starts |
|---|---|---|
| `plugazit-social-post-2107` | 21:07 daily | `social-post.yml` with `once_per_day=true` |
| `plugazit-social-post-2207` | 22:07 daily (second try) | same |
| `plugazit-sync-deals` | every 6 h at :17 | `sync-deals.yml` |
| `plugazit-social-post-check` | 23:37 daily | `social-post-check.yml`: fails, so GitHub e-mails you, when no post went out tonight |
| `plugazit-instagram-insights` | 10:21 daily | `instagram-insights.yml` (`20261217000000_post_check_schedule.sql`) |

The post check looks at the last evening whose posting tries are over: from 23:30 KST that is tonight,
before 23:30 the evening before. A check GitHub starts late (14:18 on 12/14) no longer fails on an
evening that has not started yet.

The GitHub schedules stay as a backup. `once_per_day=true` applies the same rules as a scheduled run:
post only between 20:00 and 24:00 KST and only once per KST day, so a second start does not post twice.
The sync workflow has a concurrency group, so two syncs never overlap.

**One-time setup (owner only, never paste the token in chat):**
1. GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.
   Repository access: only `aftrdry/plugazit`. Permissions → Repository → **Actions: Read and write**. Nothing else.
2. Supabase dashboard → Project Settings → Vault → Add new secret. Name `github_dispatch_token`, value = the token.

Without the secret the jobs only log a notice. Check the result after the next run:
`select * from cron.job_run_details order by start_time desc limit 5;` and
`select status_code, content from net._http_response order by created desc limit 5;` (204 = started).

## Missed nights, re-posts and the token

- **Catch-up post:** a missed night can be posted by hand any time ("Run workflow", no inputs). Only posts made
  in the 20:00–24:00 KST window count as that day's post, so a catch-up at 01:00 does not stop the evening post.
- **Re-post exact deals:** "Run workflow" → `deal_ids` = `384,219,195,284,372` (in order) rebuilds a post with
  exactly those active deals, without the 14-day rule (e.g. after deleting a post that had a mistake).
- **Token expiry:** every publish logs `[SOCIAL] token: …, expires YYYY-MM-DD (N days left)` and puts a warning on
  the run page from 14 days before. A plain long-lived Facebook user token lasts 60 days. A **Page access token**
  made from a long-lived user token does not expire, so it never needs replacing:
  1. Graph API Explorer → your app → User token with `instagram_basic`, `instagram_content_publish`,
     `pages_show_list`, `pages_read_engagement` → **Generate Access Token**.
  2. Access Token Debugger → **Extend Access Token** (long-lived user token).
  3. Explorer with that token: `GET me/accounts` → copy the `access_token` of the PlugAzit Facebook Page.
  4. Debugger on that Page token should say **Expires: Never** → put it in `IG_ACCESS_TOKEN` (environment `instagram`).
