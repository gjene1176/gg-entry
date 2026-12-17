// 応募ページの設定（T600）。Google フォームを作ったら、ここだけ書き換える（手順は T600 の報告）。
//   formUrl  ：フォームの回答画面の URL（…/viewform まで。?以降は付けない）
//   entryCode：「編成コード」の設問の entry 番号（フォームの「事前入力した URL を取得」で出る entry.123456789 の形）
//   名前（編成名）は聞かない（T621）。フォームの設問は「編成コード」だけ
//   closeAt  ：受付の締切（日本時間なら +09:00 を付ける）。過ぎると送れなくなり「受付は終了しました」を出す。空なら締切なし
//   空のままだと、ページは編成コードを出してコピーするだけ（フォームを開くボタンは出ない）
window.ENTRY_CONFIG = {
  formUrl: 'https://docs.google.com/forms/d/e/1FAIpQLScAqoC4rvfATLTPPg0C56lzCXdvuxjBwBTx1SAoDH-fbfFI_Q/viewform',
  entryCode: 'entry.11854639',
  closeAt: '2026-12-18T00:00:00+09:00',
  closeLabel: '12月17日（木）24時',
  title: 'マスリ編成 応募ページ',
  note: '持っていないユニットでも応募できます。強化（レベル・凸・OPパーツ）は全員そろえて戦います。',
};
