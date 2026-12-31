# 累積經驗

本檔為執行工作時特有之累積經驗,留給後續之嘗試、執行與判斷,由agent自行編列、擴充與維護.過長時抽出舊者為`experience_<年月日>.md`,並於本檔註明何時抽出.

## 2026-12-07 以 wsemi 判斷函數取代自寫判斷:語意差異與驗證法

- **`ispint`／`isint`／`cint` 不適合判埠號**:它們依數學定義(經 `cdbl`)收 `'0x10'`、`'0X10'`、`'0b11'`、`'0o17'`、`'0xFFFF'`、`' 0x1F90 '` 並取為 16、3、15、65535、8080;wsemi 之 `iseint` 說明明言計算類參數(個數、埠號等)用它.`iseint(v, { min: 1, max: 65535 })` 與 `{ use: 'port' }` 範圍相同(1 至 65535);通過後取值 `Number(v)`.
- **`iseint` 仍收之十進位等值寫法**(與舊版逐位相同,不必當成缺陷):`'587.0'`、`'587.'`、`'5.87e2'`、`'1e2'`、`'+587'`、`'0587'`、前後空白與換行;不收 `'1.5'`、`'Infinity'`、`'1,000'`、全形數字、包裝物件、BigInt、布林、陣列、`null`.
- **`iseint` 另不收「精度遺失」之十進位字串**(舊版 `ispint`＋`cint` 四捨五入後收下):`'1.0000000000000001'`(舊取 1)、`'65535.0000000000000001'`(舊取 65535)、`'1.9999999999999999999'`(舊取 2)、`'0.99999999999999999'`(舊取 1).此差異不在派工原列之進位前綴,首輪對拍之語料也未含,由外審(第三方讀碼)指出後以探測證實;對拍語料宜含「位數超過雙精度之十進位字串」.
- **證明「行為不變」之法**:取改前複本與新版,對同一語料逐案比對整體輸出(`state`、`value`、`transportOptions`、`mailOptions`),攔截 `nodemailer.createTransport`(兩版共用同一預設匯出物件)不連線.本輪語料 5963 案(埠數十值、四個文字欄位各 37 值、附件之 `path`×`href`×`content` 笛卡兒積等),僅 14 案不同,全為埠:9 案進位前綴字串、5 案精度遺失之十進位字串;其餘 5949 案(3474 收、2475 拒)逐位相同.序列化須自寫:`JSON.stringify` 對已撤銷之 Proxy 於讀取 `toJSON` 時即拋錯.
- **對拍工具先以變異自驗**:改值(轉字串後多一字元)、少一欄位(不帶 bcc)、多一欄位(transport 多一鍵)、`isfun` 改恆 false、`isestr` 改 `isstr`、埠上界改 65536、取值改 `parseInt`、`isenum` 改恆 true,8 項皆使差異數超過基準 14,工具有鑑別力.「取值改 `parseInt`」之變異於首輪測試全綠(只有純整數字串之埠案),外審指出後補 D1~D4(`'0587'`、`'+587'`、`'587.0'`、`'5.87e2'`),其中 D4 使該變異轉紅.
- **機械變異檢查**:對 `src/` 改動行 29 項變異全殺(`!!c` 防護、`isfun` 引數、`iseint` 之 min/max 與引數、`Number(srcPort)` 引數皆有案);整套測試約 7 秒,單變異約 7 秒.`content: null` 之案(AT2)釘住 `!!c &&` 防護:缺它時 `null.pipe` 拋 `TypeError`,結果由字串 reject 變為 `Error` reject.
- **修前紅之取得**:先寫測試、對未改之 `src/` 跑,PX1~PX6 六案紅(`fulfilled` 取代預期之 `rejected`),其餘案(含 E2、E6 之對照案、通過案)皆綠,即同時證明對照案於舊版成立.

## 2026-12-24 要求加密連線與回傳物件:測試作法

- **nodemailer 之 `requireTLS` 不看伺服器有無宣告**:一律送出 STARTTLS,伺服器拒絕得 `ETLS`;不支援 EHLO 者得 `ECONNECTION`,不退回 HELO.未給 `requireTLS` 時則會退回 HELO 並以明文登入,故 HELO 一格須另測,只測「未宣告 STARTTLS」看不出來.
- **「帳密未送出」以伺服器端所收之指令全列判定**(恰為 `EHLO`、`STARTTLS`),並以同一伺服器不開 `requireTLS` 時確實收到密碼作對照;只看用戶端 reject 不足以證明.
- **連接埠 465 之路徑不占用 465 即可測**:攔截 `nodemailer.createTransport`,只把 `port` 換成假伺服器(連線即 TLS)之埠,`secure`、`requireTLS` 原樣交給 nodemailer.
- **nodemailer 10.6.7 於 `sendMail` 完成後直接關閉連線,不送 QUIT**(明文與 TLS 各 5 次皆未收到),指令序列之斷言不得要求有 QUIT.
- **`accepted`、`rejected` 不等於輸入之字串**:nodemailer 將網域轉小寫與 punycode 並合併重複者,呼叫端要對回原輸入須自行正規化.
- **以 `module.registerHooks` 於載入時替換單一原始檔**可在不改動套件工作樹、不複製 `node_modules` 之下跑修前版與變異,裸名匯入仍自套件根解析;同一預載檔另擋下連往 `127.0.0.1` 以外之連線,避免變異退回預設之外部郵件主機.

## 2026-12-29 呼叫當下取副本、附件來源檢核(em1757)

- **nodemailer 10.6.7 只在 `sendMail` 當下淺複製附件物件**(`copyOwnKeys`:自有可列舉鍵,略過 `__proto__`):呼叫後改 `content`、`path`、`filename` 之參照、刪鍵、加鍵皆無影響;會影響的是內層——Buffer 之位元組、`raw` 內容物件之鍵、`httpHeaders`、`headers` 內 `{ prepared, value }` 之 `value`.以替身攔截 `createTransport` 測試時,前一類也會「重現」,因替身保存的是參照;**此類主張須以真正之 nodemailer 加本機假 SMTP 判定**.
- **`headers` 只淺複製不夠**:其值可為物件或物件陣列,以 wsemi 之 `cloneData` 深複製(首版自寫遞迴複製,查 wsemi 後改用).
- **含 `SecureContext` 之 `tls` 不可深複製**:`cloneData`(與 lodash 之 `cloneDeep`)會依原型建立實例之複本,內部之原生握柄亦被複製成空殼,以之建立 TLS 連線時 node 行程直接崩潰(無例外可接).深複製外部物件前,先確認其值不含握有原生資源之實例.
- **nodemailer 之附件來源次序為 `raw`、`path`、`href`、`content`,取第一個 truthy 者**,失敗不改用下一項,且失敗發生在登入之後(`ESTREAM`).`path` 為 http(s) 者轉為下載,`path` 或 `href` 為 `data:` 者解碼;`raw` 內容物件之 `path` 為 `data:` 者亦解碼,為 http(s) 者不下載而當本機檔案開啟(`ENOENT`).
- **wsemi 之 `isHttpUrl` 拒收任何位置含空白之網址**,而 nodemailer 可下載路徑含空白者(`new URL` 會編碼).兩者判準不同時,檢核應與實際使用者(nodemailer)相同,否則會拒絕原本寄得出去之輸入.
- **讀取器(`getOptReader`)之 `debug` 提示於建立時送出**,而規格要求 `debug` 晚於業務欄位讀取;兩者並存之作法是先把業務欄位全部讀出、再建讀取器、最後才檢核.讀取拋錯須留到輪到該欄時才拋,否則檢核次序會變.
- **逐位元組對拍整封信**:固定 `Math.random`、`crypto.randomBytes`、`crypto.randomUUID` 與 `Date`,以 `streamTransport` 或假 SMTP 收下整封信後比雜湊;另以隨機字串對拍只改寫過之掃描函數.對拍案須含「應被新拒絕」之類(如 `href` 為 ftp),否則放寬檢核之植入驗不出來(首版即漏).
- **「不展開字串」以攔截 `String.prototype[Symbol.iterator]` 計數驗證**,不必量測記憶體.

## 2026-12-31 內容物件之網址、`tls` 副本之測試(fd1939)

- **相依套件「不支援某種輸入」之主張,寫進經驗或據以拒絕之前,先以真正之相依套件實跑一次**:本檔曾記 `raw` 內容物件之 `path` 只當本機檔案,而實際會解碼 data 網址;依該列動工就會拒絕原本寄得出去之信件.以替身攔截 `createTransport` 看不出來,以 `streamTransport` 組信即可判定,不需連線.
- **`raw` 之內容即整個 MIME 段落**:以 data 網址測試時,解碼後之內容須含段落標頭與空行,剖析後才會成為附件.
- **驗證「只複製一層」須同時斷言兩件事**:外層為新物件、內層為原參照;只斷言後者時,完全不複製也會通過.
