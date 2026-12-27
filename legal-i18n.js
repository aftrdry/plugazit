/* ============================================================================
   PlugAzit terms of service and privacy policy in English, Japanese and Chinese.
   The Korean text in index.html (#legalTermsContent, #legalPrivacyContent) is the
   original and stays there; app.js swaps these in when the site language changes.
   When the Korean text changes, update these three translations with it.
   ============================================================================ */
(function (root) {
  'use strict';

  var LEGAL = {
    en: {
      legalTermsHtml:
        '<p class="legal-translation-note">This translation is provided for convenience. If it differs from the Korean original, the Korean version applies.</p>' +
        '<h4>Article 1 (Purpose)</h4>' +
        '<p>These terms set out the conditions and procedures for using the VST plugin deal curation and producer community services provided by PlugAzit (the "Service"), and the rights, duties and responsibilities of members and the Service.</p>' +
        '<h4>Article 2 (Deal information and affiliate links)</h4>' +
        '<p>1. Plugin prices, discount rates and yearly price history shown on the Service are curated for information only and may change at any time according to each brand\'s official store.<br>' +
        '2. Some links to outside stores may be affiliate marketing links, and a purchase made through them may earn the Service a small commission to help run it. This adds no cost for the buyer.</p>' +
        '<h4>Article 3 (Member duties and community policy)</h4>' +
        '<p>Members must not share pirated software (cracks and the like), infringe copyright, defame others, flood the board or post commercial spam. Posts that break these rules may be deleted and the account restricted without prior notice.</p>' +
        '<h4>Article 4 (Disclaimer)</h4>' +
        '<p>Payment and license issuance take place at each outside official store, so legal responsibility for payment errors, refunds and product defects lies with that store and the maker.</p>',
      legalPrivacyHtml:
        '<p class="legal-translation-note">This translation is provided for convenience. If it differs from the Korean original, the Korean version applies.</p>' +
        '<h4>1. Personal information we collect and how</h4>' +
        '<p>PlugAzit collects only the minimum personal information needed for sign-up, community activity and account management.<br>' +
        '- Required: e-mail address, password (stored encrypted), producer nickname<br>' +
        '- Optional: main DAW, the music genres you make<br>' +
        '- Saved while you use the site: your saved deals and bookmarked posts (synced to your account when signed in)</p>' +
        '<h4>2. Why we collect and use it</h4>' +
        '<p>- To identify members, verify sign-ins and prevent misuse (via Supabase Auth)<br>' +
        '- To show who wrote community posts and comments, and to check permission to edit or delete your own posts<br>' +
        '- To reset passwords and send account-related notices<br>' +
        '- To recommend products for the genres you chose, and to count how genres are spread across all members (used only as totals that cannot identify anyone)</p>' +
        '<h4>3. How long we keep it</h4>' +
        '<p>As a rule, we keep members\' personal information <b>until the member leaves or the purpose of collection has been met</b>, and destroy it without delay when a member asks to leave. Where the law requires us to keep it, we keep it for the period the law sets.<br>' +
        '- Deleted as soon as you leave: your sign-in account, e-mail address, nickname, main DAW, music genres, saved deals and bookmarks, the likes you gave, the reports you sent and the inquiries you sent while signed in<br>' +
        '- What stays after you leave: the posts and comments you wrote in the community and the files attached to them. The author details (nickname, DAW, link to your account) are removed and the author is shown as "Deleted member". After leaving, you can no longer edit or delete them yourself, so delete any posts you want removed before you leave.</p>' +
        '<h4>4. Sharing with third parties and processors</h4>' +
        '<p>The Service does not sell or freely hand over users\' personal information, and uses the following companies to process it.<br>' +
        '- Supabase Inc.: member authentication, database storage (managed with encryption) and storage of anonymous usage records<br>' +
        '- Vercel Inc.: website hosting and visit statistics</p>' +
        '<h4>5. Cookies and other automatic collection</h4>' +
        '<p>- The Service does not use cookies.<br>' +
        '- We use your browser\'s storage (local storage) to remember dark mode, language and currency settings, saved deals, the cart, exchange rates and your sign-in. This stays on your device; only signed-in members\' saved deals and bookmarks are synced to their account.<br>' +
        '- Visit statistics are counted anonymously by Vercel Web Analytics as page views without cookies, and do not identify anyone.<br>' +
        '- To improve the Service, we anonymously record page views, opened deal details, clicks to stores and category choices, together with where the visit came from (e.g. instagram), the device type (mobile/PC) and the language setting. We do not store IP addresses, cookies or account information, and the random value that groups one visit disappears when you close the browser tab (session storage). These records are deleted automatically after one year.<br>' +
        '- When we look up exchange rates, preview links or load fonts and scripts, technical information such as your IP address may reach those outside services (open.er-api.com, microlink.io, jsDelivr).<br>' +
        '- If you follow an affiliate link to an outside store, that store may set its own cookies under its own policy.<br>' +
        '- You can delete site data (local storage) or block it in your browser settings. Some features, such as settings and saved deals, may then not be kept.</p>' +
        '<h4>6. Your rights and how to contact us</h4>' +
        '<p>Members can view or change their information at any time from My Page, and can leave (and have their personal information destroyed) themselves with [Delete Account] at the bottom of My Page.<br>' +
        '- Privacy officer and contact: aftrdry@outlook.kr</p>'
    },
    ja: {
      legalTermsHtml:
        '<p class="legal-translation-note">この翻訳は参考用です。韓国語の原文と内容が異なる場合は、韓国語版が優先されます。</p>' +
        '<h4>第1条 (目的)</h4>' +
        '<p>本規約は、PlugAzit(以下「本サービス」)が提供するVSTプラグインのセール情報キュレーションおよびプロデューサーコミュニティサービスの利用条件と手続き、会員と本サービスの権利・義務・責任事項を定めることを目的とします。</p>' +
        '<h4>第2条 (セール情報およびアフィリエイトリンクの告知)</h4>' +
        '<p>1. 本サービスに掲載されるプラグインの価格、割引率および年ごとの価格推移データは情報提供を目的としてキュレーションされたもので、各ブランド公式ストアの事情によりリアルタイムで変動することがあります。<br>' +
        '2. 一部の外部ストアへのリンクにはアフィリエイト(Affiliate)リンクが含まれる場合があり、そのリンクから購入すると本サービスの運営のための少額の手数料が発生することがあります。ただし、購入者に追加の費用は発生しません。</p>' +
        '<h4>第3条 (会員の義務およびコミュニティ運営方針)</h4>' +
        '<p>会員は、違法コピーソフトウェア(クラックなど)の共有、著作権侵害、他者への誹謗中傷、連続投稿、営利目的のスパム投稿を行ってはならず、違反した場合は事前の通知なく投稿の削除およびアカウントの利用制限を行うことがあります。</p>' +
        '<h4>第4条 (免責事項)</h4>' +
        '<p>最終的な決済およびライセンスの発行は各外部公式ストアで行われるため、決済エラー・返金・製品の欠陥に関する法的責任は当該ストアおよびメーカーにあります。</p>',
      legalPrivacyHtml:
        '<p class="legal-translation-note">この翻訳は参考用です。韓国語の原文と内容が異なる場合は、韓国語版が優先されます。</p>' +
        '<h4>1. 収集する個人情報の項目と収集方法</h4>' +
        '<p>PlugAzitは、会員登録、コミュニティ活動およびアカウント管理のために必要最小限の個人情報のみを収集します。<br>' +
        '- 必須項目: メールアドレス、パスワード(暗号化して保存)、プロデューサーネーム<br>' +
        '- 任意項目: メインで使うDAW、制作している音楽ジャンル<br>' +
        '- 利用中に保存される項目: お気に入りのセール・ブックマークした投稿の一覧(ログイン時はアカウントに同期)</p>' +
        '<h4>2. 個人情報の収集・利用目的</h4>' +
        '<p>- 会員の識別、ログイン認証および不正利用の防止 (Supabase Authを利用)<br>' +
        '- コミュニティの投稿・コメントの投稿者表示、および自分の投稿を編集・削除する権限の確認<br>' +
        '- パスワードの再設定およびアカウントに関するお知らせの送付<br>' +
        '- 選んだ音楽ジャンルに合わせた商品のおすすめ、および会員全体のジャンル分布の統計(個人を特定できない合計としてのみ利用)</p>' +
        '<h4>3. 個人情報の保有・利用期間</h4>' +
        '<p>会員の個人情報は、原則として<b>退会時または収集・利用目的が達成された時点まで</b>保有し、退会の申し出があった場合は遅滞なく破棄します。ただし、関係法令により保存が必要な場合は、当該法令で定められた期間保管します。<br>' +
        '- 退会後すぐに削除: ログインアカウント、メールアドレス、ニックネーム、メインで使うDAW、音楽ジャンル、お気に入り・ブックマークの一覧、押したいいね、送信した通報、ログイン中に送信したお問い合わせ<br>' +
        '- 退会後も残るもの: コミュニティに投稿した投稿・コメントと、そこに添付したファイル。投稿者情報(ニックネーム、DAW、アカウントとの紐付け)は削除され、投稿者は「退会したメンバー」と表示されます。退会後は本人も編集・削除できないため、削除したい投稿は退会前にご自身で削除してください。</p>' +
        '<h4>4. 第三者への提供および処理の委託</h4>' +
        '<p>本サービスは利用者の個人情報を外部に販売したり、任意に提供したりすることはなく、以下の事業者に処理を委託しています。<br>' +
        '- Supabase Inc.: 会員認証、データベースの保管(暗号化して管理)および匿名の利用記録の保存<br>' +
        '- Vercel Inc.: ウェブサイトのホスティングおよびアクセス統計の集計</p>' +
        '<h4>5. Cookieなど自動収集の仕組みの設置・運用および拒否</h4>' +
        '<p>- 本サービスはCookieを使用しません。<br>' +
        '- ダークモード、言語・通貨の設定、お気に入りのセール、カート、為替レート、ログイン状態を記憶するため、ブラウザのストレージ(ローカルストレージ)を使用します。この情報は利用者の端末にのみ保存され、ログインした会員のお気に入り・ブックマークの一覧のみアカウントに同期されます。<br>' +
        '- アクセス統計はVercel Web AnalyticsによりCookieを使わずにページビューを匿名で集計しており、個人を特定することはありません。<br>' +
        '- サービス改善のため、ページの閲覧、セール詳細の表示、ストアへの移動のクリック、カテゴリーの選択の記録を、流入元(例: instagram)・端末の種類(モバイル/PC)・言語設定とともに匿名で保存します。IPアドレス、Cookie、アカウント情報は保存せず、1回の訪問をまとめるためのランダムな値はブラウザのタブを閉じると消えます(セッションストレージ)。この記録は1年を過ぎると自動的に削除されます。<br>' +
        '- 為替レートの取得、リンクのプレビュー、フォント・スクリプトの読み込みの際に、接続IPなどの技術情報が該当する外部サービス(open.er-api.com、microlink.io、jsDelivr)に送られることがあります。<br>' +
        '- アフィリエイトリンクから外部ストアへ移動すると、そのストアが独自のCookieを設置することがあり、これは各ストアのポリシーに従います。<br>' +
        '- 利用者はブラウザの設定でサイトデータ(ローカルストレージ)を削除したり、保存をブロックしたりできます。その場合、設定やお気に入りの一覧など一部の機能が保持されないことがあります。</p>' +
        '<h4>6. 利用者の権利とその行使方法およびお問い合わせ先</h4>' +
        '<p>会員はいつでもマイページから自分の情報を閲覧・修正でき、マイページ最下部の[退会する]から自分で退会(個人情報の破棄)できます。<br>' +
        '- 個人情報保護責任者およびお問い合わせ: aftrdry@outlook.kr</p>'
    },
    zh: {
      legalTermsHtml:
        '<p class="legal-translation-note">本譯文僅供參考。若與韓文原文有出入，以韓文版本為準。</p>' +
        '<h4>第1條 (目的)</h4>' +
        '<p>本條款旨在規範 PlugAzit(以下稱「本服務」)所提供之 VST 外掛折扣資訊整理及製作人社群服務的使用條件與程序，以及會員與本服務之間的權利、義務與責任。</p>' +
        '<h4>第2條 (折扣資訊與聯盟連結聲明)</h4>' +
        '<p>1. 本服務刊登的外掛價格、折扣率及歷年價格走勢資料僅供參考，可能因各品牌官方商店的情況而隨時變動。<br>' +
        '2. 部分外部商店連結可能包含聯盟行銷(Affiliate)連結，透過這些連結購買時，本服務可能獲得少許佣金以維持營運。購買者不需支付任何額外費用。</p>' +
        '<h4>第3條 (會員義務與社群營運政策)</h4>' +
        '<p>會員不得分享盜版軟體(破解等)、侵害著作權、毀謗他人、洗版或張貼營利目的之垃圾訊息。違反者，本服務得不經事先通知刪除其文章並限制帳號使用。</p>' +
        '<h4>第4條 (免責聲明)</h4>' +
        '<p>最終付款與授權發放均於各外部官方商店進行，因此付款錯誤、退款及產品瑕疵之法律責任由該商店及製造商承擔。</p>',
      legalPrivacyHtml:
        '<p class="legal-translation-note">本譯文僅供參考。若與韓文原文有出入，以韓文版本為準。</p>' +
        '<h4>1. 蒐集的個人資料項目與蒐集方式</h4>' +
        '<p>PlugAzit 僅為會員註冊、社群活動及帳號管理蒐集最低限度的個人資料。<br>' +
        '- 必填項目：電子郵件地址、密碼(加密儲存)、製作人暱稱<br>' +
        '- 選填項目：主要使用的 DAW、你創作的音樂類型<br>' +
        '- 使用過程中儲存的項目：收藏的折扣、收藏的文章清單(登入時同步至帳號)</p>' +
        '<h4>2. 個人資料的蒐集與使用目的</h4>' +
        '<p>- 識別會員、登入驗證及防止不當使用 (透過 Supabase Auth)<br>' +
        '- 顯示社群文章與留言的作者，並確認編輯、刪除本人文章的權限<br>' +
        '- 重設密碼及寄送帳號相關通知<br>' +
        '- 依所選音樂類型推薦商品，以及統計全體會員的類型分布(僅以無法識別個人的總數使用)</p>' +
        '<h4>3. 個人資料的保存與使用期間</h4>' +
        '<p>會員的個人資料原則上<b>保存至會員退出或蒐集、使用目的達成為止</b>，會員申請退出時將立即銷毀。但依相關法令須保存者，將於該法令規定的期間內保存。<br>' +
        '- 退出後立即刪除：登入帳號、電子郵件地址、暱稱、主要使用的 DAW、音樂類型、收藏清單、按過的讚、送出的檢舉，以及登入狀態下送出的詢問<br>' +
        '- 退出後仍會保留：在社群發表的文章、留言及其中附加的檔案。作者資訊(暱稱、DAW、帳號連結)會被清除，作者顯示為「已退出的會員」。退出後本人也無法修改或刪除，因此想刪除的文章請在退出前自行刪除。</p>' +
        '<h4>4. 提供第三方及委託處理</h4>' +
        '<p>本服務不會出售或任意提供使用者的個人資料，並委託下列業者處理。<br>' +
        '- Supabase Inc.：會員驗證、資料庫保存(加密管理)及匿名使用紀錄儲存<br>' +
        '- Vercel Inc.：網站代管及瀏覽統計</p>' +
        '<h4>5. Cookie 等自動蒐集機制的設置、運作與拒絕</h4>' +
        '<p>- 本服務不使用 Cookie。<br>' +
        '- 為記住深色模式、語言與幣別設定、收藏的折扣、購物車、匯率資訊及登入狀態，本服務會使用瀏覽器的儲存空間(本機儲存空間)。這些資訊只會存在使用者的裝置上，僅登入會員的收藏清單會同步至帳號。<br>' +
        '- 瀏覽統計由 Vercel Web Analytics 在不使用 Cookie 的情況下匿名統計頁面瀏覽量，不會識別個人。<br>' +
        '- 為改善服務，我們會將頁面瀏覽、開啟折扣詳情、點擊前往商店及選擇類別的紀錄，連同來源管道(例如：instagram)、裝置類型(手機/電腦)及語言設定匿名儲存。我們不儲存 IP 位址、Cookie 或帳號資訊，用來歸併單次造訪的隨機值會在關閉瀏覽器分頁時消失(工作階段儲存空間)。這些紀錄滿一年後會自動刪除。<br>' +
        '- 在查詢匯率、預覽連結、載入字型與指令碼的過程中，連線 IP 等技術資訊可能會傳送至相關外部服務(open.er-api.com、microlink.io、jsDelivr)。<br>' +
        '- 點擊聯盟連結前往外部商店時，該商店可能設置自己的 Cookie，並依各商店的政策處理。<br>' +
        '- 使用者可在瀏覽器設定中刪除網站資料(本機儲存空間)或封鎖儲存。在此情況下，設定、收藏清單等部分功能可能無法保留。</p>' +
        '<h4>6. 使用者的權利、行使方式及聯絡窗口</h4>' +
        '<p>會員可隨時透過「個人中心」查看、修改本人資料，也可透過「個人中心」最下方的［刪除帳號］自行退出會員(銷毀個人資料)。<br>' +
        '- 個人資料保護負責人及聯絡方式：aftrdry@outlook.kr</p>'
    }
  };

  root.PLUGAZIT_LEGAL_I18N = LEGAL;
})(typeof window !== 'undefined' ? window : globalThis);
