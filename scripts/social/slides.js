import { productName } from './select.js';
// HTML for each slide of a post, in the site's look (black, white hairlines, sale red, Pretendard).
// One template for both sizes: feed 1080x1350 (4:5) and reels 1080x1920 (9:16).
export const SIZES = {
  feed: { width: 1080, height: 1350 },
  reel: { width: 1080, height: 1920 }
};

const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

function page(size, body, logoUrl, { ad = false } = {}) {
  const { width, height } = SIZES[size];
  const tall = size === 'reel';
  return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard/dist/web/static/pretendard.css">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: ${width}px; height: ${height}px; background: #000; color: #fff; overflow: hidden;
    font-family: 'Pretendard', -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif; }
  .frame { position: absolute; inset: ${tall ? '150px 56px 190px' : '56px'}; border: 1px solid rgba(255,255,255,0.22);
    display: flex; flex-direction: column; padding: 56px; }
  .top { display: flex; justify-content: space-between; align-items: center; }
  .logo { height: 64px; }
  .ad { font-size: 26px; color: #a3a3a3; border: 1px solid rgba(255,255,255,0.3); padding: 8px 16px; letter-spacing: 0.02em; }
  .foot { display: flex; justify-content: space-between; align-items: flex-end; font-size: 26px; color: #a3a3a3; }
  .foot b { color: #fff; font-weight: 600; letter-spacing: 0.02em; }
  /* cover */
  .cover { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 28px; }
  .kicker { font-size: 34px; color: #d96b6b; font-weight: 700; letter-spacing: 0.08em; }
  .headline { font-size: ${tall ? 108 : 96}px; font-weight: 800; line-height: 1.12; letter-spacing: -0.02em; }
  .date { font-size: 34px; color: #a3a3a3; }
  .list { margin-top: 18px; display: flex; flex-direction: column; gap: 14px; font-size: 32px; }
  .list div { display: flex; justify-content: space-between; border-top: 1px solid rgba(255,255,255,0.14); padding-top: 14px; }
  .list span:last-child { color: #d96b6b; font-weight: 700; }
  /* item */
  .imgbox { margin-top: 40px; flex: 1; min-height: 0; border: 1px solid rgba(255,255,255,0.14); background: #0a0a0a;
    display: flex; align-items: center; justify-content: center; padding: 108px 28px 28px; position: relative; }
  .imgbox img { max-width: 100%; max-height: 100%; object-fit: contain; }
  .fallback { display: none; font-size: 54px; font-weight: 700; text-align: center; line-height: 1.25; }
  .badge { position: absolute; top: 22px; left: 22px; z-index: 2; background: rgba(185,58,58,0.18); border: 1px solid rgba(217,107,107,0.6);
    color: #d96b6b; font-size: 40px; font-weight: 800; padding: 10px 20px; }
  .badge.free { background: rgba(255,255,255,0.08); border-color: rgba(255,255,255,0.5); color: #fff; }
  .meta { margin-top: 36px; font-size: 28px; color: #a3a3a3; letter-spacing: 0.04em; text-transform: uppercase; }
  .title { margin-top: 10px; font-size: ${tall ? 68 : 60}px; font-weight: 800; line-height: 1.15; letter-spacing: -0.01em;
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .price { margin-top: 22px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 22px; margin-bottom: 34px; }
  .sale { font-size: ${tall ? 92 : 84}px; font-weight: 800; color: #d96b6b; }
  .sale.free { color: #fff; }
  .orig { font-size: 40px; color: #a3a3a3; text-decoration: line-through; }
  .about { font-size: 0.5em; font-weight: 700; margin-right: 0.12em; }
  .usd { margin-top: -18px; margin-bottom: 30px; font-size: 34px; color: #d4d4d4; }
  .until { font-size: 32px; color: #fff; margin-left: auto; border: 1px solid rgba(255,255,255,0.3); padding: 8px 16px; }
  /* outro */
  .outro { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 34px; }
  .outro .big { font-size: ${tall ? 92 : 84}px; font-weight: 800; line-height: 1.15; }
  .outro .url { font-size: 64px; font-weight: 700; color: #d96b6b; }
  .outro .small { font-size: 30px; color: #a3a3a3; line-height: 1.5; word-break: keep-all; }
</style></head><body><div class="frame">
  <div class="top"><img class="logo" src="${esc(logoUrl)}" alt="PlugAzit">${ad ? '<span class="ad">광고 · 제휴 링크 포함</span>' : ''}</div>
  ${body}
</div></body></html>`;
}

export function coverSlide(size, { kind, cards, dateLabel, logoUrl, ad = true }) {
  const head = kind === 'free' ? '새로 나온<br>무료 플러그인' : `오늘의<br>플러그인 할인<br>TOP ${cards.length}`;
  const kicker = kind === 'free' ? 'FREE THIS WEEK' : 'TODAY’S DEALS';
  const list = cards.map(c => `<div><span>${esc(productName(c))}</span><span>${c.isFree ? 'FREE' : `−${c.rate}%`}</span></div>`).join('');
  return page(size, `<div class="cover"><div class="kicker">${kicker}</div><div class="headline">${head}</div>
    <div class="date">${esc(dateLabel)}</div><div class="list">${list}</div></div>
    <div class="foot"><span>밀어서 보기 →</span><b>plugazit.com</b></div>`, logoUrl, { ad }); // first slide: label seen before swiping
}

// "약 ₩50,700" with a smaller "약", so the number stays the first thing read.
const wonHtml = s => esc(s).replace(/^약 /, '<span class="about">약</span>');

export function itemSlide(size, card, { index, total, logoUrl }) {
  const badge = card.isFree ? '<span class="badge free">FREE</span>' : `<span class="badge">−${card.rate}%</span>`;
  const price = card.isFree
    ? '<span class="sale free">무료</span>'
    : (card.saleKrw
      ? `<span class="sale">${wonHtml(card.saleKrw)}</span><span class="orig">${esc(card.originalKrw.replace(/^약 /, ''))}</span>`
      : `<span class="sale">${esc(card.sale)}</span><span class="orig">${esc(card.original)}</span>`);
  const usdLine = !card.isFree && card.saleKrw ? `<div class="usd">스토어 가격 ${esc(card.sale)} (정가 ${esc(card.original)})</div>` : '';
  return page(size, `<div class="imgbox">${badge}
      <img src="${esc(card.image)}" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='block'">
      <div class="fallback">${esc(card.brand)}<br>${esc(card.title)}</div></div>
    <div class="meta">${esc(card.brand)}${card.sub ? ` · ${esc(card.sub)}` : ''}</div>
    <div class="title">${esc(card.title)}</div>
    <div class="price">${price}${card.until ? `<span class="until">${esc(card.until)}</span>` : ''}</div>${usdLine}
    <div class="foot"><span>${index} / ${total}</span><b>plugazit.com</b></div>`, logoUrl);
}

export function outroSlide(size, { kind, logoUrl, krwRate = null, ad = true }) {
  const note = kind === 'free'
    ? '공식 사이트에서 무료 배포를 확인한 제품입니다.<br>일부 제품은 무료 호스트(Kontakt Player 등)가 필요할 수 있어요.'
    : (krwRate
      ? `원화는 스토어 달러 가격을 환율(1$ = ₩${esc(Math.round(Number(krwRate)).toLocaleString('ko-KR'))})로 환산했어요.<br>카드사 환율·수수료·부가세에 따라 조금 달라질 수 있어요.`
      : '가격은 게시 시점 공식 스토어 기준(USD, 세금 별도)이며<br>스토어 사정에 따라 바뀔 수 있어요.');
  return page(size, `<div class="outro"><div class="big">전체 딜과<br>가격 추이는</div><div class="url">plugazit.com</div>
    <div class="small">프로필 링크에서 바로 이동할 수 있어요.<br><br>${note}</div></div>
    <div class="foot"><span>PlugAzit · 플러그인 할인 아지트</span><b>plugazit.com</b></div>`, logoUrl, { ad }); // the ad notice sits on the last slide, with the caption's
}
