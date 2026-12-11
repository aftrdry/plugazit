# 인스타그램 자동 게시 설정

매일 저녁 21:00(KST)에 GitHub Actions(`.github/workflows/social-post.yml`)가 게시물 초안을 만듭니다. 아래 설정을 마치면 승인 후 인스타그램에 올라갑니다.

## 무엇을 올리나
| 항목 | 내용 |
| --- | --- |
| 종류 | 매일 **오늘의 할인 TOP 5**(유료만). 잘 알려진 브랜드나 정가 $99 이상 제품의 50% 이상 할인을 먼저 고르고, 3개가 안 되면 다른 할인으로 채웁니다. 무료 모음은 수동 실행에서 `kind`를 `free`로 골랐을 때만 만듭니다 |
| 딜 고르는 기준 | 할인율 30% 이상, 한 게시물에 브랜드당 1개, 잘 알려진 브랜드 가산점, 14일 안에 올린 딜은 제외, 하루 안에 끝나는 딜은 제외 |
| 이미지 | 제품 이미지가 신뢰 규칙을 통과하고 실제로 열리는 것만 사용 |
| 형식 | 매일 캐러셀(카드뉴스, 4:5, 표지 + 제품 + 마무리). 릴스(9:16)는 수동 실행에서 format=reel 또는 both를 고를 때만 올라갑니다. |
| 캡션 | 첫 줄 `🔥 이번 주 할인 중인 플러그인 N종, 최대 X% OFF`. 상품마다 가격 줄과 쉬운 설명 한 줄, 상품 사이 빈 줄. 5개 이상이고 종류가 둘 이상이면 `[믹싱·마스터링]` 같은 파트 제목. 해시태그 5개. 마지막 줄 광고 고지. 이모지는 승인된 🔥만 씁니다. |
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
- **음악:** 릴스는 무음 트랙으로 올라갑니다. 저작권 문제가 없는 음원만 앱에서 직접 추가하세요.
- **게시 한도:** 인스타그램 게시 API에는 24시간당 게시 수 제한이 있지만, 이 워크플로는 하루 1건만 올리므로 걸리지 않습니다.
