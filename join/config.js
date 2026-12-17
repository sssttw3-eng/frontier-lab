// 入会導線とゲートの設定。数字・日付・行き先はここだけで直す
window.FL_JOIN = {
  WORKER_URL: '',                       // 決済worker（Cloudflare Workers）の接続先。実装とデプロイ手順は workspace/frontier-lab-growth/payments/ の設計書。未設定の間、確認画面は「受付準備中」を表示し、決済には進まない
  JOIN_URL: '/frontier-lab/mock-design/join.html',   // ゲートの「参加する」ボタンの行き先
  PAYMENT_LINK: '',                     // 未使用。初回請求日を2027年2月1日に固定する条件は決済リンクでは実現できないため、worker経由のCheckoutに統一した（2026-11-28）
  FREE_DEADLINE: '2027-01-31T23:59:59+09:00',   // これを過ぎるとゲートの「無料です」の文が消える
  CONTACT_CONFIRMED: false,      // frontierlab.jp@gmail.com の受信を柏原が確かめたら true
  PORTAL_LOGIN_CONFIRMED: false, // Stripe契約管理のログインリンクを有効にしたら true
  FREE_NOTE: '',                 // 無料期間は廃止（2026-12-17 柏原決定：入会日に即時課金）
  PRICE_YEN: 2980, FREE_UNTIL: '', FIRST_BILL: '入会日',           // 創設メンバー（累計10名・継続中は据え置き）
  NEXT_PRICE_YEN: 4980, NEXT_PRICE_FROM: '11人目から',               // 通常料金
  SALES_START: '2026-12-25T00:00:00+09:00',   // 受付開始。WORKER_URL を入れるのはこの日以降
  // 動画など、会員以外にはロック表示にするリンク
  LOCK_LINKS: 'a[href*="youtube.com/watch"],a[href*="youtu.be/"],[data-fl-lock]'
};
