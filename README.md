# たびのしおり

同行者と一緒に作れる、スマホ向けの旅行のしおりアプリです。

## できること

- **旅行の一覧**：旅行ごとに色のついた表紙カード。出発までの日数も表示。
- **日程**：日付ごとのタイムライン。予定と移動（飛行機・電車など）を登録でき、海外旅行では現地時間と日本時間、時差、所要時間を自動で計算します。滞在都市のバーも表示。
- **予約**：航空券（乗り継ぎ対応）、ホテル、鉄道、バス、レストランなど。予約番号や住所のコピー、地図表示、大きく表示。予約を登録すると日程にも自動で入ります。「すべて／日付別／種類別」で切り替え。
- **持ち物**：スーツケース／手荷物／当日の朝（使ってから入れるもの）に分けたチェックリスト。国内・海外の定番セットあり。
- **支出**：外貨は入力したレートで円換算して合計。
- **文字・写真から入力**：予約確認メールや旅程表のスクリーンショット、文章から、予定や予約をまとめて読み取って登録。
- ライト／ダークモード。

## 2つの版

| | Claude 版 | ウェブアプリ版 |
| --- | --- | --- |
| 開き方 | Claude のアーティファクトとして開く | https://3chan9s.github.io/itinerary/ |
| 保存・共有 | Claude（しおり全体を共有） | Firebase（Google ログイン、旅行ごとの招待リンク） |
| 写真・文章の読み取り | Claude | Gemini / Claude / ChatGPT の API キー（任意） |
| 音声入力 | Claude | ブラウザの音声認識 |
| 予定への画像添付 | あり | なし |

画面とアプリの中身は共通です。ウェブアプリ版は、Claude 版の `index.html` に、Claude の機能の代わりをするスクリプト（`web/shim.js`）を足して作っています。

## フォルダの構成

```
claude/
  index.html            Claude 版のアプリ本体（画面と機能はここを直す）
web/                    ウェブアプリ版だけで使うもの
  shim.js               Claude の機能の代わり（Firebase・AI の API・音声認識）
  firebase-config.js    Firebase の設定
  firestore.rules       Firestore のアクセスルール（Firebase に貼るもの）
  static/               アイコンとホーム画面用の設定
docs/                   ウェブアプリ版の公開用（自動で作られる。直接直さない）
tools/
  build_web.py          claude/ と web/ から docs/ を作るスクリプト
```

### 直したあとの手順

`claude/` か `web/` を直したら、次を実行して `docs/` を作り直し、まとめてコミットします。

```
python3 tools/build_web.py
```

GitHub Pages には数分で反映されます。開いているアプリは、新しい版が出ると自動で読み込み直します。

## ウェブアプリ版の準備

### 1. Firebase（無料の Spark プラン）

1. https://console.firebase.google.com/ でプロジェクトを作る。
2. 「セキュリティ」→「Authentication」で **Google** ログインを有効にし、「設定」→「承認済みドメイン」に `3chan9s.github.io` を追加。
3. 「Database と Storage」→「Firestore」でデータベースを作成（本番環境モード、`asia-northeast1`）。
4. Firestore の「ルール」に `web/firestore.rules` の中身を貼って「公開」。
5. 「プロジェクトの設定」→「マイアプリ」でウェブアプリを登録し、`apiKey`・`authDomain`・`projectId`・`appId` を `web/firebase-config.js` に書いて、`docs/` を作り直す。

`firebase-config.js` の値は公開されても問題ありません（データはルールで守られます）。

### 2. GitHub Pages

Settings → Pages で、Source を「Deploy from a branch」、Branch を `main` / `/docs` にして保存。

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
- リンクを開いて Google でログインした人が、その旅行のメンバーになります。メンバー以外はその旅行を読めません。
