# 한국어 제품 가이드

상세 팝업에 붙는 "한국어 가이드" 카드의 데이터와 빌드 도구예요.

## 원칙

- 가이드는 제조사 공식 자료(제품 페이지, 매뉴얼)를 읽고 PlugAzit이 직접 쓴 요약이에요. 매뉴얼을 번역하거나 복사하지 않아요.
- 공식 매뉴얼은 링크로만 걸어요. 제조사 PDF를 우리 서버에 올리지 않아요(브랜드 허락 전까지).
- 제품 페이지에 없는 사양은 쓰지 않아요. 모든 가이드에는 출처가 하나 이상 있어야 해요.

## 파일

| 경로 | 내용 |
| --- | --- |
| `guides/src/<brand>.json` | 사람이 쓰는 원본. 브랜드별 파일 하나 |
| `guides/data/<key>.json` | 빌드 결과. 가이드 하나당 파일 하나 |
| `guides/index.json` | `byId`(deals.id → key), `byName`(`brand|title` → key) |
| `guides/pdf/<key>.pdf` | 같은 가이드의 인쇄용 PDF |

## 원본 형식

```json
{
  "brand": "Soundtoys",
  "common": { "start": { "heading": "시작하기", "items": ["..."] }, "commonSource": { "label": "...", "url": "https://..." } },
  "guides": [
    {
      "key": "soundtoys-decapitator",
      "ids": [123],
      "title": "Decapitator",
      "summary": "20자 이상 한국어 요약",
      "sections": [{ "heading": "주요 기능", "items": ["..."] }],
      "manuals": [{ "label": "User Manual", "url": "https://...pdf", "lang": "en", "pages": 20, "format": "pdf" }],
      "sources": [{ "label": "제품 페이지", "url": "https://..." }],
      "skipCommon": false
    }
  ]
}
```

- `key`는 소문자·숫자·하이픈만 써요.
- `format`은 `pdf`, `web`, `zip` 중 하나예요. `pdf`면 URL에 `.pdf`, `zip`이면 `.zip`이 있어야 해요.
- `lang`은 en, ko, ja, de, fr, es, zh, ru, it 중 하나예요. `pages`는 양의 정수예요.
- `ids`는 Supabase `deals` 테이블의 id예요.

## 빌드

```sh
npm run guides:build -- --font-dir <Pretendard woff2 폴더>   # data + index + PDF
npm run guides:build -- --no-pdf                             # data + index만
npm run guides:build -- --only soundtoys-decapitator         # 가이드 하나만
```

PDF는 Playwright(Chromium)로 만들고 Pretendard 폰트를 파일 안에 넣어요. 빌드가 끝나면 `npm run test:guides`로 링크와 파일을 확인해요.
