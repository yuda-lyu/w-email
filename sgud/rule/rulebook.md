# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

## R01 埠號類輸入一律以 `iseint` 判定、`Number(v)` 取值

- **規則**:`srcPort` 以 `iseint(v, { min: 1, max: 65535 })`(wsemi)判定,通過後以 `Number(v)` 取值;不得以 `ispint`、`isint`、`cint`、`parseInt` 判定或取值——前三者依數學定義(經 `cdbl`)收 `'0x10'`、`'0b11'`、`'0o17'`、`'0xFFFF'` 等進位前綴字串並分別取為 16、3、15、65535,使信件寄往非預期之埠.
- **契約**(JSDoc `opt.srcPort`):可為正整數或其十進位字串(去除前後空白),範圍 1 至 65535;不合者不連線即 reject `srcPort is not valid port`;未給或 `null` 取預設 587;465 以 SSL/TLS 連線.
- **盤點指令**:`git grep -nE "ispint|isint|cint|parseInt" -- src` 應為 0 筆;`git grep -n "iseint" -- src` 應為 1 筆(srcPort).
- **站點全集**:`src/WEmail.mjs` 內 `srcPort` 之判定與取值 1 處 ⇒ 已套.
- **對應測試**(`test/unit-WEmail-opt.test.mjs`):reject 案 Q8、Q9、P2~P7、PB1、Q5、Q7、PX1~PX12(進位前綴字串、字串 `'0'`、`'65536'`、`'-1'`、精度遺失之十進位字串);通過案 P0、P8、Q1~Q4、P1、QB1、QB2、P9~P11、D1~D4,並斷言 `transportOptions.port` 與 `secure`.執行:`npm test`.
- **破壞性變更**:進位前綴字串(`'0x10'` 等)與精度遺失之十進位字串(`'1.0000000000000001'`、`'1.9999999999999999999'`:舊版四捨五入後收下,取為 1、2)由收下改為 reject(README〈Breaking changes〉).十進位之合法輸入(含 `'587.0'`、`'5.87e2'`、`'0587'`、`'+587'`、前後空白等十進位之等值寫法)之判定與取值與舊版逐位相同,以測試 D1~D4 釘住(行為保持,非 JSDoc 承諾).
- 兩種差異之證據:以改前複本與新版對 5963 案之語料逐案比對整體輸出,僅 14 案不同(9 案進位前綴字串、5 案精度遺失之十進位字串),差異只在上述兩類字串之埠(見 `sgud/exp/experience.md`).

## R02 型別與空字串之判定優先用 wsemi 判斷函數,有領域語意者刻意不套

- **規則**:判斷「有限數字」「非空字串」「是否為函數」用 `isenum`、`isestr`、`isfun`,不自寫 `typeof v === 'number' && Number.isFinite(v)`、`isstr(x) && x !== ''`、`typeof x === 'function'`;其語意已於 wsemi 1.9.104 原始碼核對:`isestr`、`isfun` 為原始值之 `typeof` 判定(包裝物件為 false);`isenum` 對字串會剖析十進位寫法,但本專案只在字串已先由 `isstr` 處理後才對其餘輸入呼叫,故對該些輸入等同「`typeof` 為 number 且有限」;三者對任何輸入皆不拋錯,與舊寫法逐位相同.
- **盤點指令**:`git grep -nE "typeof .* === '(number|function)'|!== ''" -- src` 應 0 筆.
- **站點全集**(編號沿用下游盤查之 E1~E10):

| 站點 | 位置 | 判準 | 理由 |
|---|---|---|---|
| E1 | `getOpt` | 刻意不套 | `getOptReader` 之一般讀取對無效值改取預設,與契約(無效即 reject 固定字串)相反;本函數只把 `undefined`、`null` 視為未給.安全類之 `requireTLS` 不經 `getOpt`,以 `getOptReader` 之嚴格讀取 `rd.strict` 讀(R04) |
| E2 | `toText` | 已套 `isenum` | 字串已先由 `isstr` 處理,其餘輸入行為相同(NaN、±Infinity、BigInt、Symbol、包裝物件皆為 null) |
| E3 | `isSkip` | 刻意不套 | JSDoc 定義之略過規則(falsy 或空白字串),wsemi 無對應 |
| E4 | `normEmail`、`hasNonAscii`、`hasUrlUnsafe` | 刻意不套 | `isEmail` 須先轉 punycode,前處理屬本套件 |
| E5 | `normEmails`、`normAttachments` | 刻意不套 | 收件人與附件之正規化屬領域規則 |
| E6 | `isAttachment` | 已套 `isestr`、`isfun` | `a.path`、`a.href` 之非空字串,與 `c.pipe` 之函數判定;`isstr(c) \|\| Buffer.isBuffer(c)` 與 `!!c &&` 保留(後者使 `content: null` 不讀 `null.pipe`) |
| E7 | 寄件人名稱換行轉空白 | 未做 | 與 `strOneline` 之整併另案處理 |
| E8 | `srcHost` 判定 | 刻意不套 | `!isstr(v) \|\| v.trim() === ''` 為主機名稱之非空判定,wsemi 之路徑類非空檢測屬路徑語意 |
| E9 | `srcPort` | 已套 `iseint` | 見 R01 |
| E10 | `genPm` 與 callback | 刻意不套 | 現行即可 |

- **對應測試**:TX1~TX6(文字欄位之 NaN、Infinity 拒收與數字轉字串)、AT1~AT5(附件 `content` 之 `pipe` 判定、`null`、無 `pipe`)、M9、MB6、M10、M11、AT4(`path`、`href` 之非空字串判定).

## R03 測試不外連

- **規則**:`api-` 測試之假 SMTP 伺服器只綁定 `127.0.0.1`(自 8025 起循序找空埠),所有案之 `srcHost` 皆為 `127.0.0.1`;`unit-` 測試攔截 `nodemailer.createTransport` 以替身回應,不建立連線(含 `srcHost` 未給而取預設主機之案).新增測試不得連到外部主機.測試須走連接埠 465 之路徑者(TLS7),不占用 465,攔截 `createTransport` 只把 `port` 改為假伺服器之埠,其餘選項原樣交給 nodemailer.
- **盤點指令**:`git grep -n "srcHost" -- test/api-WEmail-smtp.test.mjs` 之值皆為 `127.0.0.1`;`git grep -n "createTransport" -- test/unit-WEmail-opt.test.mjs` 確認攔截仍在.

## R04 要求加密連線(`requireTLS`)

- **規則**:`requireTLS` 為安全類選項,預設 `false`(中間層不因安全性改預設,由使用端開啟),以 wsemi `getOptReader` 之 `rd.strict('requireTLS', false, isbol, 'a boolean')` 讀取;未給取預設,給了而非布林、讀取拋錯、opt 非一般物件者一律 reject 固定字串,**不得改用預設**(改用預設即以明文送出帳密).只認 opt 之自有屬性:只有 `get` 陷阱之 Proxy 讀不到而視為未給(其他欄位以 `get` 讀得到),README 與 JSDoc 載明須展開成一般物件.讀取器另給 `known`(`optKeys`,全部宣告之欄位名),`opt.debug` 為 `true` 時提示寫錯之欄位名;新增欄位時同步 `optKeys`.讀得之值原樣交給 nodemailer 之 `requireTLS`,不另給 `ignoreTLS`、`opportunisticTLS`.
- **契約**:

| `srcPort` | `requireTLS` | 伺服器 | 結果 |
|---|---|---|---|
| 465 | 皆同 | 連線即 TLS | 全程加密,不送 STARTTLS |
| 其他 | `false` | 宣告 STARTTLS | 升級後登入寄送 |
| 其他 | `false` | 未宣告 STARTTLS,或不支援 EHLO | 明文登入寄送(已知風險,README〈傳輸加密〉載明) |
| 其他 | `true` | 宣告 STARTTLS | 升級後登入寄送 |
| 其他 | `true` | 拒絕 STARTTLS(不論是否宣告) | reject Error `ETLS`,不送出 AUTH、MAIL、RCPT、DATA |
| 其他 | `true` | 未宣告而接受 STARTTLS | 升級後登入寄送(nodemailer 不看宣告即送 STARTTLS;憑證照常檢核) |
| 其他 | `true` | 收到 STARTTLS 即斷線 | reject Error `ECONNECTION`,不送出帳密 |
| 其他 | `true` | 不支援 EHLO | reject Error `ECONNECTION`,不改用 HELO |
| 其他 | 皆同 | 憑證未受信任 | reject Error `ESOCKET`,不送出帳密 |

- **訊息**(字串,不含傳入之值):`invalid opt.requireTLS: must be a boolean`、`invalid opt: must be a readable object`.讀取位置在其他欄位檢核之後、`createTransport` 之前:其他欄位之訊息優先,且 `opt.debug`(讀取器建立時讀)晚於全部業務欄位.
- **盤點指令**:`git grep -nE "requireTLS|ignoreTLS|opportunisticTLS|rejectUnauthorized" -- src`:非註解之站點只有讀取 1 處與交給 `createTransport` 1 處;`ignoreTLS`、`rejectUnauthorized` 只在註解.
- **站點全集**:`src/WEmail.mjs` 之讀取與轉交各 1 處 ⇒ 已套.
- **對應測試**:`test/unit-WEmail-opt.test.mjs` 之 RT1~RT10(無效值)、OP1~OP5(opt 本身)、OB2(讀取拋錯)、OB3(讀取一次與次序)、RT(預設與轉交)、TLS;DB1、DB2(未宣告欄位之提示、`optKeys` 與 JSDoc 相同);`test/api-WEmail-smtp.test.mjs` 之 TLS1~TLS9(假 SMTP 逐列驗上表).
- **破壞性變更**:opt 為類別實例或以 `Object.create` 繼承設定者,原照常寄送,改為 reject(README〈Breaking changes〉).

## R05 回傳值為 `{ response, accepted, rejected }`

- **規則**:寄送成功 resolve 一般物件,恰三鍵:`response`(郵件伺服器回應字串)、`accepted`、`rejected`(收下與拒收之收件人 email 字串陣列,含副本與密件副本,取自 nodemailer 之同名欄位).nodemailer 之其他欄位(`envelope`、`messageId`、`rejectedErrors` 等)不回傳.
- **部分收件人被拒收仍 resolve**:其餘收件人已寄出,改為 reject 會使呼叫端重寄而重複寄達;全部被拒收才 reject(`EENVELOPE`).
- **位址為實際寄送之值**:網域轉為小寫與 punycode,重複者併為一筆,故不一定與輸入之字串相同.
- **站點全集**:`src/WEmail.mjs` 之 `sendMail` 回呼 1 處 ⇒ 已套.
- **對應測試**:`api-WEmail-smtp` 之 A01、B02、B03、B03b;`unit-WEmail-opt` 之正向對照(只回傳三鍵).
- **破壞性變更**:原 resolve 回應字串(README〈Breaking changes〉).
