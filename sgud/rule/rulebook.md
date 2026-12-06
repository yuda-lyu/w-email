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
| E1 | `getOpt` | 刻意不套 | `getOptReader` 對無效值改取預設,與契約(無效即 reject 固定字串)相反;本函數只把 `undefined`、`null` 視為未給 |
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

- **規則**:`api-` 測試之假 SMTP 伺服器只綁定 `127.0.0.1`(自 8025 起循序找空埠),所有案之 `srcHost` 皆為 `127.0.0.1`;`unit-` 測試攔截 `nodemailer.createTransport` 以替身回應,不建立連線(含 `srcHost` 未給而取預設主機之案).新增測試不得連到外部主機.
- **盤點指令**:`git grep -n "srcHost" -- test/api-WEmail-smtp.test.mjs` 之值皆為 `127.0.0.1`;`git grep -n "createTransport" -- test/unit-WEmail-opt.test.mjs` 確認攔截仍在.
