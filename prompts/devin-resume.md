継続作業です。前のセッションがVM再起動で中断されましたが、成果物は残っています。現状を確認してから仕上げてください。

現状（司令塔が確認済み）:
- コミット済み: 骨組み（index.html/style.css/game.js）とコアロジック。tests/run_tests.js は 7件全PASS。
- 未コミットの変更が game.js と style.css にあります（UI統合の途中、約+733行）。まず git diff で内容を確認し、壊れていない部分は活かしてください。最初から作り直さないこと。

残作業:
1. UI統合を完成させる：index.html から game.js/style.css が正しく読み込まれ、配置フェイズ→侵攻フェイズ→決算→次ウェーブ→3ウェーブでクリア/魔王HP0でゲームオーバー、までブラウザで一通り遊べること。実況ログ、咆哮ボタン、結果モーダル、リスタートを含む（docs/DESIGN.md 参照）。
2. `node tests/run_tests.js` を実行し全PASSを維持する。
3. 仕上げを git commit する（英語で簡潔に）。
4. docs/DEVIN_REPORT.md を書き、実装内容・テスト結果・未実装事項・詰まった点（VM再起動で中断され継続した旨も）を正直に記録し、それも commit する。
5. docs/DESIGN.md と docs/LEDGER.md は書き換えない。外部ライブラリ禁止は厳守。
