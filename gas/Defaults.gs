// 自動生成（npm run build:gas）。直接編集しないこと。元は index.html の DEFAULT_STORES・WORDING_TEMPLATES・DEFAULT_OTHER_STORE_LINKS。
// シートがまだ無いときの中身と、setupMasterSheets でシートを作るときの中身に使う。
var DEFAULT_MASTERS = {
  "stores": {
    "ishikawa": {
      "storeName": "PLAYMART 石川小松店",
      "address": "〒923-0854　石川県小松市大領町ロ32",
      "phone": "076-148-4545",
      "hours": "10:00-18:00",
      "closedDay": "水曜日",
      "shippingArea": "石川県",
      "shippingCity": "小松市",
      "freqCityText": "石川県小松市",
      "freqHz": "60",
      "contactEmail": "xooew05075@yahoo.co.jp",
      "showOnLandingPage": true,
      "shortName": "石川小松店",
      "showStringHeightField": true,
      "carriers": [
        "ゆうパック",
        "佐川急便",
        "ヤマト運輸",
        "JITBOX",
        "直接引取のみ"
      ],
      "defaultCarrier": "ゆうパック",
      "defaultMode": "check",
      "hasConveniPayment": true,
      "questionPolicy": "decline",
      "warrantyOnPickupJitbox": true,
      "showOtherStores": true,
      "pickupLocationText": "石川県小松市",
      "pickupHoursText": "対応可能時間【10:00~19:00】土日祝のお引き取りも可能でございます。",
      "pickupSiteRuleText": "",
      "pickupCarrierCollect": false,
      "jitboxVehicle": "",
      "jitboxHokkaidoFeeText": "",
      "unconfirmed": [
        "pickupLocationText",
        "pickupHoursText",
        "pickupSiteRuleText",
        "pickupCarrierCollect",
        "jitboxVehicle",
        "jitboxHokkaidoFeeText"
      ],
      "shippingGroupMap": {
        "multi": "6",
        "pickupOrJitbox": "7",
        "byCarrier": {
          "ゆうパック": "2",
          "佐川急便": "3",
          "ヤマト運輸": "4"
        }
      }
    },
    "osaka": {
      "storeName": "PLAYMART 大阪門真店【日曜定休日】",
      "address": "",
      "phone": "",
      "hours": "10:00-18:00",
      "closedDay": "日曜日",
      "shippingArea": "大阪府",
      "shippingCity": "門真市",
      "freqCityText": "大阪府門真市",
      "freqHz": "60",
      "contactEmail": "hoshino@unisound.co.jp",
      "showOnLandingPage": true,
      "shortName": "大阪門真店",
      "showStringHeightField": true,
      "carriers": [
        "ゆうパック",
        "佐川急便",
        "ヤマト運輸",
        "JITBOX",
        "直接引取のみ",
        "西濃運輸"
      ],
      "defaultCarrier": "ゆうパック",
      "defaultMode": "check",
      "hasConveniPayment": true,
      "questionPolicy": "decline",
      "warrantyOnPickupJitbox": true,
      "showOtherStores": true,
      "pickupLocationText": "大阪府門真市",
      "pickupHoursText": "対応可能時間【10:00~19:00】土日祝のお引き取りも可能でございます。",
      "pickupSiteRuleText": "",
      "pickupCarrierCollect": false,
      "jitboxVehicle": "",
      "jitboxHokkaidoFeeText": "",
      "unconfirmed": [
        "address",
        "phone",
        "pickupLocationText",
        "pickupHoursText",
        "pickupSiteRuleText",
        "pickupCarrierCollect",
        "jitboxVehicle",
        "jitboxHokkaidoFeeText",
        "shippingGroupMap"
      ]
    },
    "sachiura": {
      "storeName": "PLAYMART 横浜倉庫",
      "shortName": "ESR幸浦用",
      "address": "",
      "phone": "",
      "hours": "",
      "closedDay": "",
      "shippingArea": "神奈川県",
      "shippingCity": "横浜市",
      "freqCityText": "神奈川県横浜市",
      "freqHz": "50",
      "contactEmail": "playmart045@gmail.com",
      "showOnLandingPage": true,
      "showStringHeightField": true,
      "carriers": [
        "ヤマト運輸",
        "JITBOX",
        "直接引取のみ"
      ],
      "defaultCarrier": "ヤマト運輸",
      "defaultMode": "draft-input",
      "hasConveniPayment": false,
      "questionPolicy": "accept",
      "warrantyOnPickupJitbox": true,
      "showOtherStores": false,
      "pickupLocationText": "横浜市金沢区",
      "pickupHoursText": "土・日・月曜は終日対応不可となります。その他曜日の対応可能時間は11:00～13:00・14:00～18:00となります。",
      "pickupSiteRuleText": "当方の案内にて商品をお渡しさせていただきます。許可のない敷地内への立ち入りはご遠慮ください。",
      "pickupCarrierCollect": true,
      "jitboxVehicle": "4トン車",
      "jitboxHokkaidoFeeText": "(道内のエリアにより49,720から55,880円(税込)/本程度の配送料を頂戴いたします。)",
      "unconfirmed": [
        "shippingCity",
        "shippingGroupMap",
        "hasConveniPayment"
      ]
    }
  },
  "wording": {
    "banner": "<CENTER><TABLE BORDER=0 CELLPADDING=0 CELLSPACING=0 WIDTH=1000><TR><TD><TABLE WIDTH=100% BGCOLOR=#fbe8da CELLPADDING=20><TR><TD ALIGN=center><B><FONT SIZE=5 COLOR=#951327>P L A Y M A R T</FONT><FONT SIZE=5 COLOR=#EA5F3A> の あ ん し ん 初 期 保 証 !!</FONT></B></TD></TR></TABLE></CENTER>\n<CENTER><TABLE WIDTH=90% BGCOLOR=#951327 CELLPADDING=20><TR><TD ALIGN=center><B><FONT COLOR=#fbe8da>到着した商品に不具合や破損等の問題があった場合は、<BR><FONT COLOR=#EA5F3A>商品到着後7日以内</FONT>にご連絡ください。<BR><FONT COLOR=#EA5F3A>返品返金</FONT>にて対応いたします。<BR>商品到着後、できるだけお早めの状態・動作確認をお願いいたします!!<BR>※詳細は<FONT COLOR=#EA5F3A>下記注意事項</FONT>をご確認ください。<BR></FONT></B></TD></TR></TABLE></CENTER></TABLE>",
    "shippingNormalBody": "★ご入札前に必ず商品ページ内「<B><FONT COLOR=#FBC46C>現在価格</FONT></B>」下部の「<B><FONT COLOR=#FBC46C>送料詳細</FONT></B>」より、配送先地域の送料をご確認ください。<BR>\n・発送は当店指定の運送会社の元払いのみでの発送となります。<BR>\n※他の運送会社、送料代引き等は対応を致しかねます。<BR>\n・配送業者はご指定いただけません。<BR>\n・原則倉庫ご来店での直接引取には対応いたしかねます。<BR>\n・商品によっては、到着日時指定の対応ができない場合がございます。<BR>\n・商品の同梱には対応いたしかねます。まとめて購入をご利用いただく場合であっても商品ごとの送料を頂戴いたします。<BR>\n・入金確認後に出荷手配を致します。<BR>\n（<B><FONT COLOR=#FBC46C>原則入金確認後3営業日以内に発送</FONT></B>いたしますが、大型や重量のある製品はお時間をいただく場合もございます。）",
    "shippingSeinoBody": "★ご入札前に必ず商品ページ内「<B><FONT COLOR=#FBC46C>現在価格</FONT></B>」下部の「<B><FONT COLOR=#FBC46C>送料詳細</FONT></B>」より、配送先地域の送料をご確認ください。<BR>\n・発送は当店指定の運送会社の元払いのみでの発送となります。<BR>\n※他の運送会社、送料代引き等は対応を致しかねます。<BR>\n・配送業者はご指定いただけません。<BR>\n・西濃運輸での配送は、西濃運輸営業所止めでの発送となります。<BR>法人様のリフトがある会社様でしたら会社までのお届けが可能でございます。<BR>\n個人宅への配送はできませんので営業所まで取りに行っていただく必要がございますのでご理解の上、ご入札くださいませ。<BR>\n・直接店舗引取の方は決済の際に配送方法の箇所で直接引取をお選びください。<BR>\n・商品によっては、到着日時指定の対応ができない場合がございます。<BR>\n・商品の同梱には対応いたしかねます。まとめて購入をご利用いただく場合であっても商品ごとの送料を頂戴いたします。<BR>\n・入金確認後に出荷手配を致します。<BR>\n（<B><FONT COLOR=#FBC46C>原則入金確認後3営業日以内に発送</FONT></B>いたしますが、大型や重量のある製品はお時間をいただく場合もございます。）",
    "tradeFlow": "    ・ご落札後は取引ナビにて必要事項をご入力後に送信ください。<BR>\n    ※取引ナビのご送信方法につきましては「ヤフオク!ヘルプ-ヤフオク!ストアから落札した場合」もご参照ください。<BR>\n    ・<B><FONT COLOR=#FBC46C>落札後48時間以内</FONT></B>のご入力をお願い致します。<BR>\n    ・取引ナビご入力の際は、必ず<B><FONT COLOR=#FBC46C>「配送方法」</FONT></B>をお選びください。未選択の場合、エラーにより先に進むことができない状態となります。<BR>\n    ・連絡は原則メールにて差し上げておりますので、<B><FONT COLOR=#FBC46C>「{{contactEmail}}」</FONT></B>の受信許可設定をお願いいたします。<BR>\n    ・万が一当方からのメールをご確認いただけない場合は、迷惑メールフォルダ等を含めてご確認ください。<BR>",
    "payment": "    ・落札代金（<B><FONT COLOR=#FBC46C>商品代金＋消費税＋送料</FONT></B>）のご入金をお願い致します。<BR>\n    ※一部の大型商品の場合は、送料確定後の決済となるため取引ナビにご入力頂き、当ストアより送料の案内が来るまでお待ちください。（土、日、祝日の場合は翌営業日より順次ご案内いたします）<BR>\n    ・お支払い方法は<B><FONT COLOR=#FBC46C>クレジットカード</FONT></B>・<B><FONT COLOR=#FBC46C>PayPay(残高)</FONT></B>{{#hasConveniPayment}}・<B><FONT COLOR=#FBC46C>コンビニ決済</FONT></B>{{/hasConveniPayment}}・<B><FONT COLOR=#FBC46C>銀行振込のみ</FONT></B>となります。<BR>\n    ※銀行振込の場合、GMOあおぞらネット銀行へのお支払いとなります。その他金融機関の口座はご用意いたしておりません。<BR>\n    ※ご落札者様名とお振込名義が異なる場合は、取引ナビの備考欄にご記載ください。<BR>\n    ※商品代金引換（代引き）のお取り扱いはしておりません。<BR>\n    ※銀行振込の際の振込手数料はご負担願います。<BR>",
    "receipt": "・適格請求書・領収書につきまして、ストア決済のお支払い方法にて、「<B><FONT COLOR=#FBC46C>PayPay残高等</FONT></B>」「<B><FONT COLOR=#FBC46C>クレジットカード決済</FONT></B>」「<B><FONT COLOR=#FBC46C>PayPayクレジット</FONT></B>」{{#hasConveniPayment}}「<B><FONT COLOR=#FBC46C>コンビニ決済</FONT></B>」{{/hasConveniPayment}}のいずれかを<B><FONT COLOR=#FBC46C>ご選択いただいている場合</FONT></B>、ご注文者様は取引ナビより、事業者登録番号が記載された領収書が<B><FONT COLOR=#FBC46C>発行可能</FONT></B>となります。<BR>\nお手数ですが下記ヘルプをご確認の上、ご対応くださいますようお願いいたします。<BR>\n<FONT SIZE=2 COLOR=#333333><B><A HREF=https://support.yahoo-net.jp/SccAuctions/s/article/H000014365 TARGET=new>■Yahoo!オークションヘルプ -領収書を発行してほしい（Yahoo!オークションストアとの取引）</A></B></FONT><BR>\n<BR>\n・銀行振込でのお支払いの際に請求書をご希望の場合は、取引ナビのご要望欄もしくは取引メッセージよりその旨ご連絡ください。<B><FONT COLOR=#FBC46C>PDF形式にて</FONT></B>適格請求書を発行いたします。<BR>\n・当社では、<B><FONT COLOR=#FBC46C>ヤフーオークションの代金の受け取りに関して、領収書の発行を行っておりません。</FONT></B>お支払い方法により以下の物が領収書としてご利用いただけます。<BR>\n【<B><FONT COLOR=#FBC46C>銀行振込/郵便振替</FONT></B>】各銀行/郵便局からお受取りのお振込控え(振込証明書)<BR>\n【<B><FONT COLOR=#FBC46C>インターネットバンキング</FONT></B>】お客様側でプリンターにて印刷していただいた明細書<BR>\n【<B><FONT COLOR=#FBC46C>ヤフーストア決済</FONT></B>】クレジット会社から発行される明細書<BR>\n上記記載により、銀行振込でのお支払における領収書発行の義務を免れることができるとのことでございますので、ご理解くださいますようお願いいたします。<BR>",
    "notesBase": "・<B><FONT COLOR=#951327>中古品のため新品のような綺麗さを求める方、キズ、スレ、汚れ等が気になる方、神経質な方はご入札をお控えください。</FONT></B><BR>\n・既に梱包済みのため写真（画像）の追加・確認等にはご対応できませんので、ご了承ください。<BR>\n・予告なく出品を取り消す場合がございます。<BR>\n・ご落札者様側にてクリーニングをされることを前提にご入札ください。<BR>\n・オークションという性質上、外観・状態等の現物確認をしていただけない状態での販売となります。<B><FONT COLOR=#951327>商品画像、商品説明・注意事項の内容をよくご理解・ご納得いただいた上</FONT></B>でご入札ください。<BR>\n・動作は現時点での確認状況であり、今後も保証するものではありません。<BR>\n・<B><FONT COLOR=#951327>消耗品の状態につきましては状態ランクやページの記載等には加味されておりません</FONT></B>のでご落札者様側にて交換や調整等されることを前提にご入札ください。<BR>\n・商品説明と注意事項の内容に相違がある場合は商品説明の内容が優先となります。<BR>\n・機材・スピーカー等、接地した状態での使用を前提とした商品は、逆さにする等の確認は避けております。<BR>\n・底部・接地面の状態に関しましては、状態ランクには加味されておりませんので、キズ・ハガレ等があることを前提にご入札ください。<BR>\n・取引ナビのご送信もしくは最後にご連絡をいただいて以降、<B><FONT COLOR=#951327>一定期間ご連絡をいただけない場合は、ご落札者様のご都合によるキャンセルとさせていただきます。</FONT></B><BR>",
    "notesQuestion": {
      "decline": "\n・大変申し訳ありませんが、オークションの特性上、ご質問への個別対応は原則行っておりません。記載内容をご確認のうえ、ご納得いただける方のみご入札をお願いいたします。<BR>",
      "accept": "\n・その他、ご不明点等がございましたら、ご質問欄よりご連絡ください。わかる範囲でお答えいたしますが、詳細等、回答いたしかねる場合がございます。<BR>\n・本文中に回答のあるご質問、未確認部分・当方では確認することができない事柄に関するご質問、オークション終了間際・終了当日のご質問には対応いたしかねる場合がございます。<BR>"
    },
    "otherStoresIntro": "・お探しのものは別店舗にあるかも…？<BR>\nPLAYMART他店舗もぜひご覧ください★<BR>",
    "shippingMulti": "<B><FONT SIZE=5>こちらの商品は<FONT COLOR=RED>【{{carrier}}・{{multiVal}}】</FONT>での発送となります。 </FONT><BR>\n{{shippingArea}}にございます当方倉庫での直接引取をご希望の場合、取引ナビのメッセージにて必ずその旨をお知らせ下さい。<BR>\n・お知らせがない場合、送料につきましてのご連絡を差し上げてしまいますので、ご注意ください。</B><BR><BR>\n<FONT SIZE=2>・配送業者はお選びいただけません。また商品によっては、到着日時指定に対応いたしかねます。<BR>\n・入金確認後1週間以内での発送を予定しておりますが、それ以降になる場合は発送予定日を再度ご連絡いたします。<BR>\n・北海道や沖縄、離島等、別途送料が発生いたします場合は、あらためてご案内を差し上げます。<BR>\n<FONT COLOR=RED>※着払い送料につきましてのお問い合わせを多数頂戴いたしますが、当方では対応・お答えをいたしかねます。</FONT><BR><BR>\n・発送完了後、伝票番号の案内とあわせて、ご登録メールへご連絡をいたしております。<BR>\n・メールアドレスのご登録誤りによる連絡の不着が多数発生いたしております。連絡先には必ず正しいメールアドレスをご登録の上、「<FONT COLOR=RED><B>{{contactEmail}}</B></FONT>」の受信許可設定をお願いいたします。<BR>\n・取引ナビご入力より2日経過いたしましても当方からのメールが届きません場合は、受信設定を見直していただきますとともに、「迷惑メールフォルダ」「ゴミ箱」等もご確認ください。<BR>\n・万が一、商品の不着等がございましたらご連絡ください。<BR>\n・営業所留めや宅配BOXのご利用に伴う配送上の事故・トラブル等につきましては、当店は一切の責任を負いかねます。\n</FONT>",
    "caution": {
      "guitar": "ギターやベースに関しましては、「トラスロッドに触ってほしくない」というお声を多くいただきましたので、特記がない限り、ロッドの引きしろ確認はいたしておりません。",
      "audio": "オーディオ機器の音質に関しまして、測定器等での正確な数値等の計測は行っておりません。<BR>\n・動作はすべて電源周波数：{{freqHz}}Hzエリアでございます当方業務地：{{freqCityText}}にて確認いたしております。周波数の相違に起因する不具合等につきましては保証の対象外となります。",
      "speaker": "スピーカーの音質に関しまして、測定器等での正確な数値等の計測は行っておりません。",
      "turntable": "ベルト等の消耗品につきましては経年劣化によるものであり、状態ランクには加味されておりません。あらかじめご了承の上ご入札ください。<BR>\n・オーディオ機器の音質に関しまして、測定器等での正確な数値等の計測は行っておりません。<BR>\n・動作はすべて電源周波数：{{freqHz}}Hzエリアでございます当方業務地：{{freqCityText}}にて確認いたしております。周波数の相違に起因する不具合等につきましては保証の対象外となります。",
      "wind": "管楽器に関しましては、商品到着後、ご落札者様側にてメンテナンスをされることを前提にご入札ください。",
      "violin": "",
      "shamisen": "皮・糸等の消耗品につきましては経年劣化によるものであり、状態ランクには加味されておりません。あらかじめご了承の上ご入札ください。<BR>\n・棹の材質および仕様に関する記載は、専門的な鑑定によるものではなく、外観からの推定によるものです。",
      "cartridge": "",
      "tube": "",
      "cymbal": "",
      "other": "",
      "keyboard": "鍵盤楽器の音質・音程に関しまして、測定器等での正確な数値等の計測は行っておりません。",
      "drum": "チューニングの状態やヘッドの張り具合等につきましては、状態ランクには加味されておりません。ご落札者様側にて調整されることを前提にご入札ください。",
      "effector": "エフェクターの音質・音色の感じ方には個人差がございます。測定器等での正確な数値等の計測は行っておりません。",
      "percussion": "",
      "guitaramp": "ギターアンプの音質に関しまして、測定器等での正確な数値等の計測は行っておりません。<BR>\n・スタンド・台座・キャスター等の可動部は見た目以上の抵抗がある場合がございます。<BR>\n・動作はすべて電源周波数：{{freqHz}}Hzエリアでございます当方業務地：{{freqCityText}}にて確認いたしております。周波数の相違に起因する不具合等につきましては保証の対象外となります。",
      "camera": "カメラ本体の動作確認は簡易的なものであり、全ての機能・精度を保証するものではございません。<BR>\n・センサーのゴミ・汚れ、レンズ内のカビ・クモリ等は使用状況により見え方が異なる場合がございます。<BR>\n・付属レンズ、バッテリー、充電器等は特記がない限り本体のみの出品となります。"
    },
    "warranty": "・商品受け取りから<B><FONT COLOR=#FBC46C>7日以内</FONT></B>にご連絡ください。<BR>\n・商品ページに記載もしくは画像に掲載されていない破損・不具合等の問題があった場合は、ご返品後に返金にて対応いたします。<BR>\n<B><FONT COLOR=#FBC46C>★ジャンク品、現状渡し品は保証の対象外となります。</FONT></B><BR>\n・ご連絡方法は、メール・連絡掲示板・お電話にてお願い致します。<BR>\n・事前承諾のなく商品をご返送いただいた場合、対応を致しかねる場合がございます。<BR>\n・本体をメインとした出品となりますので、本体の使用に影響のない付属品等の破損・不具合等につきましてはご容赦ください。<BR>\n・当方へのお支払い総額を超過する金額の返金や、その他補償には対応いたしかねます。",
    "opDisclaimer": {
      "G": "・外観・演奏コンディションを含め詳細な状態確認を一切致しておらず、記載・掲載以外の確認や画像の追加等も致しかねます。<BR>\n・上記の理由により、状態未確認の【現状渡し品】として出品致します。<BR>\n※こちらの商品は、十分な確認をしていない商品の為、故障や破損、欠品、通常使用可能なコンディションであるお約束が出来ない等、様々な理由にて現状品として出品をさせて頂いております。<BR>\n・細かな状態確認は致しておりませんので記載の無い不良・破損等がある場合がございますが現状品ですのでご容赦ください。<BR>\n・返品・返金などのご対応は出来かねますので、修理・パーツ取りなどを想定しご検討いただけますようお願い致します。",
      "J": "※こちらの商品は、故障や破損、欠品、正常な動作のお約束ができない等、様々な理由にてジャンク品として出品をさせていただいております。<BR>\n細かな状態確認は致しておりませんので記載の無い不良・破損等がある場合がございますがジャンク品ですのでご容赦ください。<BR>\n返品・返金などのご対応は出来かねますので、修理・パーツ取りなどを想定しご検討いただけますようお願いいたします。"
    },
    "appearanceLeadDefault": "キズ、汚れ等、使用感・経年感の見受けられる外観です。",
    "accessoriesFixed": "付属品について<BR><BR>\n・上記品および、掲載画像にあるものがすべてとなります。記載・掲載のないものにつきましては、欠品しているものとお考えください。<BR>\n・台車やスタンド等、当方の撮影用備品は付属いたしませんのでご了承ください。<BR>\n・電源が点いているものでも記載がない、又は詳細画像に単体の画像がないもの(ケーブルが一部写り込んでいるなど)や電源アダプター、電源ケーブルは付属いたしません。<BR>",
    "jitboxWarning": "<FONT COLOR=RED SIZE=5><B>\n引渡・配送方法についての詳細はページ中程にございます。<BR>\nご入札前に、必ず商品ページの最後までお目通しください。<BR>\n<BR>\n※ご不在により着荷予定日時に配送が完了しない等、<BR>\nJITBOXでの配送による荷受トラブルが増えております。<BR>\nご連絡の不通等によりお取引の継続が困難であると判断した場合等、<BR>\n予告なくお取引のキャンセルとさせていただきます。<BR>\n</B></FONT>",
    "pickupBlock": "<B><FONT COLOR=#cc0000>★</FONT><FONT COLOR=RED>必ずお読みください!!</FONT> 商品のお渡し方法につきまして</B><BR><HR>\n<FONT SIZE=3><B>①【直接引取】の場合</B></FONT><BR>\n・事前にご連絡の上、{{pickupLocationText}}にございます当方の倉庫までお引取にお越しください。<BR>\n・ご落札から2週間以内でのお引取をお願いいたしております。<BR>\n・{{pickupHoursText}}<BR>\n{{#pickupSiteRuleText}}・{{pickupSiteRuleText}}<BR>\n{{/pickupSiteRuleText}}・お渡しの際に「オークションID」や「取引番号」を照会させていただく場合がございます。<BR>\n{{#pickupCarrierCollect}}・また、ご落札者様側にて手配をしていただけましたら、ご指定の配送業者による集荷への対応が可能でございます。その際の送料は、ご落札者様側負担となります。<BR>\n<BR>\n<FONT SIZE=3 COLOR=#FF0000><B>\n※商品代金に送料は含まれておりません。<BR>\n※商品を安全にお届けする保証ができかねると判断いたしておりますので、配送によるお渡しの場合は、初期不具合等、いかなる場合も当方では補償等の対応をいたしかねます。<BR>\n※当方では、ご指定の配送業者様へのお引き渡しにのみ対応させていただきます。配送業者の手配や梱包・養生等には一切対応をいたしかねます。<BR>\n※配送によるお渡しをご希望の場合は、配送業者・ご担当者様名や、ご希望の集荷日時等を、ご落札後にご連絡ください。<BR>\n※また集荷の際、ご担当者様に「オークションID」や「取引番号」を照会させていただく場合がございますので、申し送りをお願いいたします。<BR>\n</B></FONT>\n{{/pickupCarrierCollect}}上記内容につきましてご理解の上、ご入札くださいますようお願いいたします。",
    "jitboxCharterBlock": "<BR><BR>\n<FONT SIZE=3><B>②【JITBOXチャーター便】の場合</B></FONT><BR>\n<FONT COLOR=RED><B>・個人宅へのお届けはできません。取引ナビのお届け先欄には「法人名」やお店等の「屋号・商号」をご入力ください。<BR>\n・ご落札後メッセージにて「①配送希望日時」「②日中確実にご対応が可能なお電話番号(携帯電話番号等)」をご連絡ください。<BR>\n※9時～18時の間の3時間以上の幅で配送時間指定が可能です(ex.10～13時指定・13時～17時指定etc…)。配送の際のお立ち会いが必須となりますので、確実にお受け取りいただけます日時をご指定ください。(日曜の配送はご指定いただけません。)<BR>\n・ご連絡確認のタイミング等によりましては、ご希望日時の配送指定をいたしかねる場合がございます。お日にちには余裕をもって、念のため第三候補くらいまでの日時をご指定ください。<BR>\n・配送指定日時にお受け取りいただけず持ち戻りとなりました場合、商品は当方への返送となります。その場合、当方への返送料・再送料につきましてはお客様負担となります。<BR>\n・配送が完了しない・連絡が繋がらない等、正常なお取引の継続が不可能であると判断いたしました場合等、お取引のキャンセルとさせていただきます。その際の返送料や各種手数料につきましてはお客様負担となります。<BR></B></FONT>\n・取引ナビの「お届け方法」は必ず「JITBOXチャーター便」をお選びください。なお、商品代金に送料は含まれておりません。<BR>\n{{#jitboxVehicle}}・お届けは{{jitboxVehicle}}となります。{{jitboxVehicle}}が進入できない場所には配送できません。またお届けは建物1階の段差がないところまでとなります。<BR>\n※階上等の「縦持ち」・人力による台車移動等の「横持ち」をはじめ、配送のオプションは原則ご利用いただけません。<BR>\n{{/jitboxVehicle}}・北海道等一部地域への配送料がご落札後の案内となる場合がございます。{{jitboxHokkaidoFeeText}}<BR>\n・ご連絡の確認から集荷まで1週間以内を予定いたしております。それ以降になる場合は別途ご案内を差し上げます。<BR>\n・原則ドライバー1名での配送となります。重量物の場合、荷下ろしをお手伝いいただきます。<BR>\n・商品は現状にて配送業者にお渡しいたします。当方での梱包・養生等はいたしておりません。<BR>\n・離島や山岳地域など、エリアによっては配送不可の場合がございます。"
  },
  "otherStoreLinks": [
    {
      "name": "横浜店",
      "url": "https://auctions.yahoo.co.jp/seller/8WGsSy8sxai265LUxqhG5RYXsNyjj"
    },
    {
      "name": "大阪門真店",
      "url": "https://auctions.yahoo.co.jp/seller/GBD1PQ1DfEk75QCpq7iY9ynecCTDn"
    },
    {
      "name": "豊川店",
      "url": "https://auctions.yahoo.co.jp/seller/6yeb1TLzYY54uxWQzGa5nZvcx1mxv"
    },
    {
      "name": "守山店",
      "url": "https://auctions.yahoo.co.jp/seller/E9N2XL3XV41xkca1dBFp1AzW8qibS"
    },
    {
      "name": "福岡柳川店",
      "url": "https://auctions.yahoo.co.jp/seller/9T4weMLC2JGQow5yc3D6tAKk4Qa15"
    },
    {
      "name": "石川小松店",
      "url": "https://auctions.yahoo.co.jp/seller/G2HoZBhzvACRXWTbWcBtjkXhqBUP6"
    },
    {
      "name": "高松店",
      "url": "https://auctions.yahoo.co.jp/seller/SWQ34MbNBLhz7dmpZUjbgSvLGQM9"
    },
    {
      "name": "宮城岩沼店",
      "url": "https://auctions.yahoo.co.jp/seller/Af6dRgvqBGVrGy3Akm3Brq2Ce5STY"
    }
  ]
};
