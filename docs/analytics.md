# 방문·인스타 데이터 (분석용)

Vercel Web Analytics는 대시보드에서만 볼 수 있고 데이터를 꺼낼 API가 없어서, 분석에 쓸 데이터를 Supabase에 직접 모읍니다.

## 1. 사이트 이용 기록 `site_events`

사이트(`app.js`의 `logSiteEvent`)가 공개 키로 한 줄씩 넣습니다. 읽기는 서비스 키와 관리자 계정만 할 수 있습니다.

| event | 언제 | 함께 남는 값 |
|---|---|---|
| `page_view` | 사이트를 처음 열 때 | 유입 경로, 기기, 언어 |
| `category_view` | 상단 카테고리를 누를 때 | `category` (all, mixing, synth, fx, samples, free, saved) |
| `deal_open` | 딜 상세 팝업을 열 때 | `deal_id`, `category` |
| `store_click` | 스토어 이동·공식 스토어·타 스토어 비교 버튼을 누를 때 | `deal_id`, `store`(이동한 사이트), `category` |

- **source:** 주소의 `utm_source`, 없으면 들어온 사이트 주소, 둘 다 없으면 `direct`입니다. 탭이 열려 있는 동안 유지됩니다.
- **인스타 프로필 링크:** `https://www.plugazit.com/?utm_source=instagram&utm_medium=profile`로 걸어 두면 인스타에서 온 방문이 `instagram`으로 잡힙니다.
- **session:** 한 방문을 묶는 임의 값으로, 탭의 sessionStorage에만 있고 탭을 닫으면 사라집니다.
- **남기지 않는 것:** IP, 쿠키, 계정 정보는 저장하지 않습니다. 개인정보 처리방침 5번에 적혀 있습니다.
- **기록하지 않는 주소:** `plugazit.com`과 `plugazit.vercel.app`에서만 기록합니다. 로컬이나 미리보기 주소에서는 남기지 않습니다.
- **보관 기간:** 1년이 지난 기록은 `Instagram Insights` 워크플로가 매일 지웁니다.

자주 쓰는 질의는 아래와 같습니다.

```sql
-- 최근 7일 유입 경로별 방문 수와 스토어 클릭 수
select source,
       count(distinct session) filter (where event = 'page_view') as visits,
       count(*) filter (where event = 'store_click') as store_clicks
from site_events where created_at > now() - interval '7 days'
group by 1 order by 2 desc;

-- 최근 7일 많이 열어 본 딜과 스토어 클릭
select d.brand, d.title,
       count(*) filter (where e.event = 'deal_open') as opens,
       count(*) filter (where e.event = 'store_click') as clicks
from site_events e join deals d on d.id = e.deal_id
where e.created_at > now() - interval '7 days'
group by 1, 2 order by clicks desc, opens desc limit 20;
```

## 2. 인스타 인사이트 `instagram_insights`

`Instagram Insights` 워크플로(`.github/workflows/instagram-insights.yml`)가 매일 10:17 KST에 `scripts/social/insights.js`를 실행합니다.

- **account 행:** 팔로워 수, 게시물 수, 하루 도달·프로필 방문·링크 탭·반응 수
- **media 행:** 최근 게시물 30개의 도달·조회·저장·공유·좋아요·댓글·전체 반응

인사이트에는 토큰의 `instagram_manage_insights` 권한이 필요합니다. API가 거절한 지표는 `metrics.errors`에 남고, 나머지 지표는 그대로 저장됩니다. 실행 로그 첫 줄에서 팔로워 수와 거절된 지표를 바로 볼 수 있습니다.

## 3. 주간 점검

매주 월요일에 위 두 테이블을 분석해 유입·클릭·인스타 반응 요약과 개선안을 정리합니다. 바꿀 것이 있으면 PR로 올리고, 머지는 운영자가 합니다. DB를 바꾸는 작업은 바뀌는 행을 먼저 보여 드린 뒤에 진행합니다.
