# Kakeibo - 家計簿アプリ

個人の収支管理を目的としたサーバーレス Web アプリケーション。AWS の無料枠を最大限活用し、月額 $0〜$2 で運用可能。

## デモ

デプロイ後の URL は `.env.local` の `APP_URL` を参照（リポジトリには含めません）。

## 機能

### 収支管理
- 収入・支出・財布移動の記録
- **通常入力**と**一括入力**（複数行をまとめて登録）
- 科目別・財布別の管理（支出/収入科目の種別分類）
- 単価×数量による金額自動計算
- 当月の記録一覧（科目・財布・収支区分でのフィルター、列ソート対応）
- 記録の編集・削除（財布移動はペアで削除）
- 金額上限: 999,999,999 円（10億未満）

### 残高管理
- 財布別の現在残高表示
- 月初残高の自動引き継ぎ（前月末残高から自動計算）
- 初期残高の設定

### 予算管理
- 科目別・財布別の月次予算設定
- 前月予算の自動適用（デフォルト値）
- 予実比較（予算超過時のハイライト表示）
- 支出科目・収入科目を分けた予実表示

### グラフ分析
- 科目別支出割合（円グラフ）
- 日別支出推移（棒グラフ）
- 科目別集計テーブル

### 認証
- ユーザー名/パスワード認証
- Google アカウント連携（Cognito Federation）
- セルフサインアップ（メール確認コード方式、再送60秒クールタイム）
- パスワードリセット・変更
- プロフィール（表示名変更、Google 連携状態表示）
- 30日間のセッション維持（リフレッシュトークン）

### UI/UX
- レスポンシブデザイン（モバイル対応）
- テーマ切替（ライト / ダーク / ブラック）
- ページ遷移・API通信時のローディングバー
- 登録成功時のトースト通知
- ユーザーメニュー（プロフィール・設定・パスワード変更・ログアウト）
- 一覧行の編集・削除メニュー（✎ アイコン）
- 科目・財布のカスタム並び順（設定画面の ↑↓ ボタン）
- 科目・財布のアイコン・色カスタマイズ
- 初回アクセス時のデフォルトデータ自動生成（支出科目12 + 収入科目2 + 財布「現金」）

## 画面構成

| 画面 | ファイル | 説明 |
|------|---------|------|
| ログイン | `login.html` | ユーザー名/パスワード + Google ログイン |
| サインアップ | `signup.html` | メール確認コードによるアカウント作成 |
| コールバック | `callback.html` | Google OAuth コールバック |
| メイン | `index.html` | 記録入力（通常/一括）+ 当月一覧 |
| 残高 | `balance.html` | 財布別残高 + 財布別予実 |
| 予実 | `budget.html` | 科目別・財布別予実 + 予算編集 |
| グラフ | `chart.html` | 科目別円グラフ・日別棒グラフ |
| 設定 | `settings.html` | 科目・財布・予算管理 |
| プロフィール | `profile.html` | 表示名・テーマ・Google 連携 |
| パスワード変更 | `change-password.html` | ログイン中のパスワード変更 |
| パスワードリセット | `forgot-password.html` | 確認コード方式のリセット |

ナビゲーション: `[メイン] [残高] [予実] [グラフ]` + 右上ユーザーメニュー

## アーキテクチャ

```
ブラウザ → CloudFront → S3（静的ファイル）
    ↓
API Gateway (HTTP API) → Lambda (Python 3.14) → DynamoDB
    ↓
Amazon Cognito（認証 + Google Federation）
```

### 使用 AWS サービス

| サービス | 用途 |
|---------|------|
| S3 | フロントエンド静的ファイルホスティング |
| CloudFront | HTTPS 配信、キャッシュ |
| API Gateway (HTTP API) | REST API エンドポイント |
| Lambda | バックエンドロジック（Python 3.14） |
| DynamoDB | データ永続化（6テーブル） |
| Cognito | ユーザー認証、Google Federation |

### コスト

| 構成要素 | 月額 |
|----------|------|
| Cognito | MAU 50,000 まで無料 |
| DynamoDB オンデマンド | 個人利用なら実質無料 |
| Lambda | 月100万リクエストまで永続無料 |
| API Gateway | 月100万コールで約$1 |
| S3 + CloudFront | ほぼ$0 |
| **合計** | **約 $0〜$2/月** |

> ElastiCache は月額 $12〜$13 のため不採用。セッション管理は Cognito トークンのみで実現。

## プロジェクト構造

```
Kiro_Kakeibo/
├── .env.example               # 環境変数テンプレート（.env.local の雛形）
├── frontend/                  # 静的フロントエンド（vanilla JS）
│   ├── index.html             # メイン画面（通常/一括入力 + 一覧）
│   ├── login.html             # ログイン
│   ├── signup.html            # サインアップ
│   ├── callback.html          # Google OAuth コールバック
│   ├── balance.html           # 残高 + 財布別予実
│   ├── budget.html            # 予実専用画面
│   ├── chart.html             # グラフ分析
│   ├── settings.html          # 科目・財布・予算管理
│   ├── profile.html           # プロフィール・テーマ
│   ├── change-password.html   # パスワード変更
│   ├── forgot-password.html   # パスワードリセット
│   ├── css/style.css          # スタイルシート
│   └── js/
│       ├── config.js              # 公開用プレースホルダー
│       ├── config.local.example.js # config.local.js のテンプレート
│       ├── auth.js                # Cognito 認証・トークン管理
│       ├── api.js                 # API 通信 + ローディング
│       ├── main.js                # メイン画面ロジック
│       ├── settings.js            # 設定画面ロジック
│       ├── balance.js             # 残高画面ロジック
│       ├── budget.js              # 予実画面ロジック
│       ├── theme.js               # テーマ切替（ライト/ダーク/ブラック）
│       ├── icons.js               # 科目・財布アイコン SVG
│       ├── custom-select.js       # カスタムドロップダウン
│       └── version.js             # アプリバージョン（デプロイ時に自動更新）
│
├── backend/lambda/            # Lambda 関数（Python 3.14）
│   ├── entries/handler.py     # Entry CRUD + 財布移動 + プロフィール更新
│   ├── categories/handler.py  # Category CRUD + デフォルト生成
│   ├── wallets/handler.py     # Wallet CRUD + 残高計算
│   ├── budgets/handler.py     # 予算 CRUD + 予実計算
│   └── shared/
│       ├── auth.py            # JWT 検証（Cognito JWKS）
│       └── db.py              # DynamoDB 操作ヘルパー
│
├── infra/cdk/                 # AWS CDK（Python）
│   ├── app.py
│   ├── cdk.json
│   ├── requirements.txt
│   └── stacks/
│       ├── dynamodb_stack.py
│       ├── cognito_stack.py
│       ├── s3_cloudfront_stack.py
│       └── api_lambda_stack.py
│
├── scripts/
│   ├── deploy.py              # フロントエンドデプロイ（.env.local 参照）
│   └── ...                    # データ修復・Cognito 設定用ユーティリティ（要 .env.local）
```

> **Git に含めないファイル:** `.env.local`, `frontend/js/config.local.js`, `infra/cdk/cdk.out/`, `.kiro/`, Lambda の `pip install -t .` 生成物（`backend/lambda/` 配下の jose, cryptography 等）

## セットアップ

### 前提条件

- AWS CLI（設定済み）
- AWS CDK（`npm install -g aws-cdk`）
- Python 3.14+
- Node.js 18+

### 1. CDK デプロイ

`infra/cdk/cdk.json` の context プレースホルダー（Google OAuth 等）を実際の値に置き換えてから実行します。**シークレットは Git にコミットしないでください**（ローカルのみ編集）。

```bash
cd infra/cdk
python -m venv .venv
.venv\Scripts\activate    # Windows
# source .venv/bin/activate  # macOS / Linux
pip install -r requirements.txt

cdk deploy --all --require-approval never
```

デプロイ後、CDK の出力（User Pool ID、Client ID、API URL、CloudFront URL など）を控えておきます。

### 2. ローカル設定（秘密情報）

```bash
# リポジトリルートで
copy .env.example .env.local          # Windows
# cp .env.example .env.local          # macOS / Linux
```

`.env.local` に CDK 出力値・Google OAuth・デプロイ先 S3/CloudFront（`DEPLOY_S3_BUCKET`, `DEPLOY_CLOUDFRONT_ID`）を記入します（**Git に含めない**）。

`.env.example` に必要なキー一覧があります。

フロントエンドは `frontend/js/config.local.js` に本番値を置きます（**Git に含めない**）。テンプレートは `frontend/js/config.local.example.js` をコピーして作成するか、`python scripts/deploy.py` 実行時に `.env.local` から自動生成されます。

`frontend/js/config.js` はプレースホルダーのみ（公開用）。`config.local.js` の値が `CONFIG` にマージされます。

### 3. バックエンド・フロントエンド デプロイ

```bash
# Lambda 依存関係をインストール
cd backend/lambda
pip install python-jose[cryptography] -t .

# CDK 再デプロイ（Lambda コード更新）
cd ../../infra/cdk
cdk deploy KakeiboApi --require-approval never
```

フロントエンドは `scripts/deploy.py` でデプロイできます（`.env.local` から `config.local.js` を生成し、S3 アップロード + CloudFront キャッシュ無効化。`version.js` のパッチ番号も自動インクリメント）：

```bash
# フロントエンドのみ
python scripts/deploy.py

# Lambda + フロントエンド
python scripts/deploy.py --backend
```

手動デプロイする場合：

```bash
aws s3 sync frontend/ s3://{バケット名}/ --delete
aws cloudfront create-invalidation --distribution-id {ID} --paths "/*"
```

> `scripts/deploy.py` は `.env.local` の `DEPLOY_S3_BUCKET` と `DEPLOY_CLOUDFRONT_ID` を参照します。

### 4. Google OAuth 設定

> 初回 CDK デプロイ前に Google ログインを有効にする場合は、ここを **§1 の前** に実施してください。

1. [Google Cloud Console](https://console.cloud.google.com/) でプロジェクト作成
2. OAuth 2.0 クライアント ID を作成（Web アプリケーション）
3. 承認済みリダイレクト URI に追加:
   ```
   https://{cognito-domain}/oauth2/idpresponse
   ```
4. クライアント ID / シークレットを `infra/cdk/cdk.json` の context に設定（**コミットしない** — ローカルで編集するか、デプロイ前に一時的に記入）
5. `cdk deploy KakeiboCognito` で再デプロイ

## DynamoDB テーブル

| テーブル | PK | SK | GSI |
|---------|-----|-----|-----|
| kakeibo-entries | userId | createdAt | yearMonth-index, walletId-date-index |
| kakeibo-categories | userId | categoryId | - |
| kakeibo-wallets | userId | walletId | - |
| kakeibo-monthly-wallet-balances | userId | yearMonth#walletId | - |
| kakeibo-category-budgets | userId | yearMonth#categoryId | - |
| kakeibo-wallet-budgets | userId | yearMonth#walletId | - |

Category / Wallet の主な属性: `name`, `categoryType`（expense/income）, `icon`, `iconColor`, `sortOrder`, `initialBalance`（Wallet のみ）

## API エンドポイント

| メソッド | パス | 説明 |
|---------|------|------|
| GET | /entries?yearMonth=YYYY-MM | Entry 一覧取得 |
| POST | /entries | Entry 登録 |
| PUT | /entries/{createdAt} | Entry 更新 |
| DELETE | /entries/{createdAt} | Entry 削除 |
| GET | /categories | Category 一覧 |
| POST | /categories | Category 追加 |
| PUT | /categories/{categoryId} | Category 更新 |
| DELETE | /categories/{categoryId} | Category 削除 |
| GET | /wallets | Wallet 一覧 |
| POST | /wallets | Wallet 追加 |
| PUT | /wallets/{walletId} | Wallet 更新 |
| DELETE | /wallets/{walletId} | Wallet 削除 |
| GET | /wallets/balances?yearMonth=YYYY-MM | 残高一覧 |
| GET | /budgets?yearMonth=YYYY-MM | 予算一覧 |
| PUT | /budgets | 予算保存 |
| GET | /budgets/actuals?yearMonth=YYYY-MM | 予実比較 |
| PUT | /profile/name | 表示名変更 |

## 設計判断

- **ElastiCache 不採用**: 月額 $12〜$13 vs Cognito トークンのみ $0〜$2。コスト優先
- **vanilla JS**: フレームワーク不使用。各画面は独立 HTML、共通ロジックは auth.js / api.js に集約
- **Python 3.14**: Lambda ランタイムは Python 3.14（AWS 無料枠永続利用）
- **複式簿記的アプローチ**: 財布移動は transfer_out / transfer_in の2件ペアで記録
- **月初残高キャッシュ**: MonthlyWalletBalance は遅延計算・保存。Entry 変更時に自動無効化
- **Google 属性マッピング制限**: name を除外し、ユーザー設定の表示名を保護（email と sub のみマッピング）

## ライセンス

All Rights Reserved.

本リポジトリは **ソースコードの参照のみ** を目的として公開しています。

- 再配布・商用利用・改変後の公開は禁止（個人の学習・調査目的の閲覧は可）
- 本ソフトウェアは「現状のまま」提供され、いかなる保証もありません

利用条件の詳細はリポジトリ所有者の判断に従います。不明点は Issue またはリポジトリ所有者へお問い合わせください。

## 将来検討項目

- **CSV インポート**: クレジットカード明細・銀行口座明細・PayPay取引履歴・Amazon注文履歴などの CSV をアップロードして Entry を一括登録
- **外部サービス連携**: Amazon/楽天/PayPay 等のショッピング・決済履歴との自動連携（現時点では各社 API が個人開発者に非公開のため見送り）
- **レシート OCR**: レシート写真やスクリーンショットから AI（Textract + Bedrock）で日付・品目・金額を自動読み取り、入力フォームに自動入力
- **AI 月次レポート**: 月末に Bedrock (Claude) が予実データを分析し、評価・改善アドバイスをメール送信（EventBridge Scheduler + SES）
- **AI アイコン生成（ハイブリッド）**: 事前SVGセットに加え、Bedrock で追加アイコンをリアルタイム生成する機能
- **PWA 化**: manifest.json + Service Worker を追加し、iOS/Android でホーム画面アプリとして利用可能に
- **データエクスポート**: CSV/PDF 形式での収支データエクスポート
- **多通貨対応**: JPY 以外の通貨での記録
- **定期入力**: 固定費（家賃・通信費等）の自動登録
- **グラフ拡張**: 月次推移グラフ、収入/支出比較などの追加ビジュアル分析
