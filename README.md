# たびのしおり

同行者と一緒に作れる、スマホ向けの旅行のしおりアプリです。1つの HTML ファイル（`index.html`）でできています。

## できること

- **旅行の一覧**：旅行ごとに色のついた表紙カード。出発までの日数も表示。
- **日程**：日付ごとのタイムライン。予定と移動（飛行機・電車など）を登録でき、海外旅行では現地時間と日本時間、時差、所要時間を自動で計算します。滞在都市のバーも表示。
- **予約**：航空券（乗り継ぎ対応）、ホテル、鉄道、バス、レストランなど。予約番号や住所のコピー、地図表示、大きく表示。予約を登録すると日程にも自動で入ります。「すべて／日付別／種類別」で切り替え。
- **持ち物**：スーツケース／手荷物／当日の朝（使ってから入れるもの）に分けたチェックリスト。国内・海外の定番セットあり。
- **支出**：外貨は入力したレートで円換算して合計。
- **文字・写真から入力**：予約確認メールや旅程表のスクリーンショット、文章から、予定や予約をまとめて読み取って登録（Claude 版は Claude、ウェブ版は Gemini を使用）。
- **見られる人の設定**：Claude 版は旅行ごとに「共有した全員」か「選んだ人だけ」かを選べます（画面上で隠す仕組み）。ウェブ版は旅行ごとの招待リンクで、メンバー以外は読めません。
- ライト／ダークモード。

## 2つの版

| 版 | 場所 | 保存・共有 | 読み取り | 音声入力 |
| --- | --- | --- | --- | --- |
| Claude 版 | `index.html`（Claude のアーティファクト） | Claude | Claude | Claude |
| ウェブアプリ版 | `docs/`（GitHub Pages で公開） | Firebase（Google ログイン） | Gemini / Claude / ChatGPT の API（任意） | ブラウザの音声認識 |

Claude 版は、Claude 上で開いたときに使える `window.claude` の機能で動きます。`index.html` を直接開いても保存はできません。

ウェブアプリ版は同じ画面を使い、`docs/shim.js` が `window.claude` の代わりに Firebase・Gemini・ブラウザの機能をつなぎます。違いは次のとおりです。

- 共有は**旅行ごとの招待リンク**です。招待された人には、その旅行だけが見えます（Firestore のルールで守られるので、ほかの旅行のデータは読めません）。
- 予定に画像を付ける機能はありません。
- 写真・文章からの読み取りは、設定で Gemini・Claude・ChatGPT のどれかの API キーを入れたときだけ使えます。

## ウェブアプリ版の準備

### 1. Firebase のプロジェクトを作る（無料）

1. https://console.firebase.google.com/ で「プロジェクトを追加」。
2. 「Authentication」→「始める」→ ログイン方法で **Google** を有効にする。
3. 「Authentication」→「設定」→「承認済みドメイン」に **`3chan9s.github.io`** を追加する。
4. 「Firestore Database」→「データベースを作成」（本番モード、場所は `asia-northeast1` など）。
5. Firestore の「ルール」タブに `web/firestore.rules` の中身を貼り付けて「公開」。
6. プロジェクトの設定（歯車）→「マイアプリ」でウェブアプリ（`</>`）を追加し、表示された `firebaseConfig` の `apiKey`・`authDomain`・`projectId`・`appId` を `docs/firebase-config.js` に書き写してコミットする。

`firebase-config.js` の値は公開されても問題ありません（データはルールで守られます）。

### 2. GitHub Pages を有効にする

リポジトリの Settings → Pages で、Source を「Deploy from a branch」、Branch を `main` / `/docs` にして保存。
数分後に https://3chan9s.github.io/schedule/ で開けます。スマホではブラウザの「ホーム画面に追加」でアプリのように使えます。

### 3. 読み取り機能（任意）

旅行一覧 → 右上の歯車 →「写真・文章の読み取り（AI）」で、使う AI を選んでキーを入れます。

| AI | キーの作成 | 料金 |
| --- | --- | --- |
| Gemini | https://aistudio.google.com/apikey | 無料枠あり（支払い情報を設定しなければ無料） |
| Claude | https://console.anthropic.com/settings/keys | 有料（使った分だけ） |
| ChatGPT | https://platform.openai.com/api-keys | 有料（使った分だけ） |

キーはその端末のブラウザにだけ保存されます。使う人がそれぞれ自分のキーを入れる形です。

### 使い方

- Google でログインして旅行を作ります。
- 旅行を開いて右上のメニュー →「旅行を編集」→「招待リンクをコピー」で、同行者に送ります。
- リンクを開いて Google でログインした人が、その旅行のメンバーになります。

## Claude 版を更新したとき

`index.html` を新しくしたら、次を実行してウェブ版を作り直し、コミットします。

```
python3 tools/build_web.py
```

## ファイル

| ファイル | 内容 |
| --- | --- |
| `index.html` | Claude 版のアプリ本体 |
| `docs/` | ウェブアプリ版（GitHub Pages で公開するフォルダ） |
| `docs/firebase-config.js` | Firebase の設定（自分の値に書き換える） |
| `web/shim.js` | ウェブ版で Claude の機能の代わりをするスクリプト（ビルドで `docs/` にコピー） |
| `web/firestore.rules` | Firestore のアクセスルール |
| `tools/build_web.py` | Claude 版からウェブ版を作るスクリプト |
| `README.md` | このファイル |
