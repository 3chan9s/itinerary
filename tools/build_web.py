"""Claude 版（claude/index.html）から、ウェブアプリ版（docs/）を作ります。

docs/ はこのスクリプトが作るフォルダです。直接書き換えず、
claude/ か web/ を直してから実行してください。

使い方（リポジトリの一番上で）:
    python3 tools/build_web.py

Claude 版を更新したら、これを実行し直すとウェブ版にも反映されます。
"""
import hashlib
import pathlib
import shutil

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "claude" / "index.html"
WEB = ROOT / "web"
OUT = ROOT / "docs"

HEAD_ADD = """<title>たびのしおり</title>
<link rel="manifest" href="manifest.webmanifest?v=2">
<meta name="theme-color" content="#3d6fcc">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="たびのしおり">
<link rel="icon" type="image/png" sizes="192x192" href="icon-192.png?v=2">
<link rel="apple-touch-icon" href="apple-touch-icon.png?v=2">"""

PATCHES = [
    # ヘッド：ホーム画面に追加できるように
    ("<title>たびのしおり</title>", HEAD_ADD),
    # Claude の代わりになるスクリプトを、アプリ本体より前に読み込む
    ('<div class="toast" id="toast" role="status"></div>\n<script>',
     '<div class="toast" id="toast" role="status"></div>\n'
     '<script>window.__BUILD="@V@"</script>\n<script src="firebase-config.js?v=@V@"></script>\n<script src="shim.js?v=@V@"></script>\n<script>'),
    # 「見られる人」→ 招待リンク（ウェブ版は旅行ごとに本当にメンバーだけが見られる）
    ("function visBox(v,it){", "function visBox(v,it){if(window.__WEB)return window.__inviteBox(v,it);"),
    # 設定メニューに Gemini キーとログアウト
    ("""<button type="button" class="btn wide ghost" data-a="close">閉じる</button></div>`;$('scrim').classList.add('on')}""",
     """${window.__WEB?window.__webMenu():''}<button type="button" class="btn wide ghost" data-a="close">閉じる</button></div>`;$('scrim').classList.add('on')}"""),
    # 文言
    ("保存と共有にはClaudeへのサインインが必要です。Claudeでこのページを開くと、同行者と一緒に編集できます。",
     "Firebaseの設定がまだです。firebase-config.js を設定してください（READMEを参照）。"),
    ("画像を追加できるのは編集者だけです。", "画像の追加はClaude版だけの機能です。"),
    # 読み取り用の写真を少し小さくして速く送る
    ("k=Math.min(1,1800/Math.max(W,H))", "k=Math.min(1,1400/Math.max(W,H))"),
    # 読み取りに失敗したとき、原因を表示する
    ("'読み取りに失敗しました。もう一度お試しください。'}",
     "'読み取りに失敗しました。もう一度お試しください。'+(e&&e.message&&e.code==='error'?'（'+e.message+'）':'')}"),
    ("閲覧のみで開いています。編集するには、作成者に「編集者」として招待してもらってください。",
     "このしおりは編集できません。"),
]


def main():
    html = SRC.read_text(encoding="utf-8")
    # 更新したときに古いファイルが使われないよう、中身に合わせた番号を付ける
    v = hashlib.sha1((WEB / "shim.js").read_bytes() + (WEB / "firebase-config.js").read_bytes()).hexdigest()[:10]
    for old, new in PATCHES:
        n = html.count(old)
        if n != 1:
            raise SystemExit(f"置き換え対象が {n} 件見つかりました（1件のはず）: {old[:60]!r}")
        html = html.replace(old, new.replace("@V@", v))
    OUT.mkdir(exist_ok=True)
    (OUT / "index.html").write_text(html, encoding="utf-8")
    shutil.copy(WEB / "shim.js", OUT / "shim.js")
    shutil.copy(WEB / "firebase-config.js", OUT / "firebase-config.js")
    for f in (WEB / "static").iterdir():
        shutil.copy(f, OUT / f.name)
    (OUT / "version.json").write_text('{"v":"%s"}\n' % v, encoding="utf-8")
    print("docs/ を作りました")


if __name__ == "__main__":
    main()
