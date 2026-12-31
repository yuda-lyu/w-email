# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

## R01 埠號類輸入一律以 `iseint` 判定、`Number(v)` 取值

- **規則**:`srcPort` 以 `iseint(v, { min: 1, max: 65535 })`(wsemi)判定,通過後以 `Number(v)` 取值;不得以 `ispint`、`isint`、`cint`、`parseInt` 判定或取值——前三者依數學定義(經 `cdbl`)收 `'0x10'`、`'0b11'`、`'0o17'`、`'0xFFFF'` 等進位前綴字串並分別取為 16、3、15、65535,使信件寄往非預期之埠.
- **契約**(JSDoc `opt.srcPort`):可為正整數或其十進位字串(去除前後空白),範圍 1 至 65535;不合者不連線即 reject `srcPort is not valid port`;未給或 `null` 取預設 587;465 以 SSL/TLS 連線.
- **盤點指令**:`git grep -nE "ispint|isint|cint|parseInt" -- src` 應為 0 筆;`git grep -n "iseint(" -- src` 應為 1 筆(srcPort).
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
| E1 | `readFields` | 刻意不套 | `getOptReader` 之一般讀取對無效值改取預設,與契約(無效即 reject 固定字串)相反;本函數只把 `undefined`、`null` 視為未給,各業務欄位只讀一次,讀取拋錯者留待輪到該欄檢核時才拋出(檢核次序不變).安全類之 `requireTLS` 不經此函數,以 `getOptReader` 之嚴格讀取 `rd.strict` 讀(R04) |
| E2 | `toText` | 已套 `isenum` | 字串已先由 `isstr` 處理,其餘輸入行為相同(NaN、±Infinity、BigInt、Symbol、包裝物件皆為 null) |
| E3 | `isNone`、`isSkip` | 刻意不套 | JSDoc 列舉之「沒有」之值(R07),wsemi 無對應 |
| E4 | `normEmail`、`hasNonAscii`、`hasUrlUnsafe` | 刻意不套 | `isEmail` 須先轉 punycode,前處理屬本套件;兩個掃描函數以索引逐字元掃描,不以 `[...s]` 展開(長度上限在其後之 `isEmail` 才檢核,展開會為過長之輸入配置同長度之陣列) |
| E5 | `normEmails`、`normAttachments` | 刻意不套 | 收件人與附件之正規化屬領域規則.逐格走訪至 `length`:長度極大之稀疏陣列會同步耗時(五千萬格約 1 秒),只出自呼叫端自己之程式且當下可見,不另設上限或改走訪方式 |
| E6 | `snapAttachment`、`snapRaw` | 已套 `isestr`、`isfun`、`cloneData` | `raw` 之非空字串,`raw`、`content` 之 `pipe` 函數判定(不判定是否為真正之串流),標頭之深複製(R06);`isstr(c)` 與 `!!c &&` 保留(後者使 `content: null` 不讀 `null.pipe`) |
| E11 | `isPath` | 刻意不套 | 附件之 `path` 可為本機路徑或網址,只判非空白字串 |
| E12 | `isHref` | 刻意不套 `isHttpUrl` | `isHttpUrl` 拒收任何位置含空白之網址,而路徑含空白(檔名常見)或前後有空白者 nodemailer 可下載;改依 `new URL(v).protocol` 判定,與 nodemailer 下載時之判準相同 |
| E7 | 寄件人名稱換行轉空白 | 未做 | 與 `strOneline` 之整併另案處理 |
| E8 | `srcHost` 判定 | 刻意不套 | `!isstr(v) \|\| v.trim() === ''` 為主機名稱之非空判定,wsemi 之路徑類非空檢測屬路徑語意 |
| E9 | `srcPort` | 已套 `iseint` | 見 R01 |
| E10 | `genPm` 與 callback | 刻意不套 | 現行即可 |

- **對應測試**:TX1~TX6(文字欄位之 NaN、Infinity 拒收與數字轉字串)、AT1~AT5(附件 `content` 之 `pipe` 判定、`null`、無 `pipe`)、M9、MB6、M10、M11、AT4(`path`、`href` 之非空字串判定)、AS11~AS19、AS23、AS24(`path`、`href`)、RD3(不展開字串)、TB12、ID1、ID2(國際化網域).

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

- **訊息**(字串,不含傳入之值):`invalid opt.requireTLS: must be a boolean`、`invalid opt: must be a readable object`.次序:業務欄位先全部讀取(`readFields`),再建立讀取器(此時預讀 `requireTLS`,其後才讀 `opt.debug`、`opt.funLog` 並提示未宣告之欄位名),最後才逐欄檢核;`rd.strict` 之判定留在其他欄位檢核之後、`createTransport` 之前,故其他欄位之訊息優先.讀取器不得移到任何檢核之後,否則檢核失敗時沒有提示(必填欄位名寫錯者最需要).
- **盤點指令**:`git grep -nE "requireTLS|ignoreTLS|opportunisticTLS|rejectUnauthorized" -- src`:非註解之站點只有讀取 1 處與交給 `createTransport` 1 處;`ignoreTLS`、`rejectUnauthorized` 只在註解.
- **站點全集**:`src/WEmail.mjs` 之讀取與轉交各 1 處 ⇒ 已套.
- **對應測試**:`test/unit-WEmail-opt.test.mjs` 之 RT1~RT10(無效值)、OP1~OP5(opt 本身)、OB2(讀取拋錯)、OB3(讀取一次與次序)、RT(預設與轉交)、TLS;DB1、DB2(未宣告欄位之提示、`optKeys` 與 JSDoc 相同)、DB3(各欄位檢核失敗時皆已提示且只一次)、RD1(各欄位讀取一次且早於 `debug`);`test/api-WEmail-smtp.test.mjs` 之 TLS1~TLS9(假 SMTP 逐列驗上表).
- **破壞性變更**:opt 為類別實例或以 `Object.create` 繼承設定者,原照常寄送,改為 reject(README〈Breaking changes〉).

## R05 回傳值為 `{ response, accepted, rejected }`

- **規則**:寄送成功 resolve 一般物件,恰三鍵:`response`(郵件伺服器回應字串)、`accepted`、`rejected`(收下與拒收之收件人 email 字串陣列,含副本與密件副本,取自 nodemailer 之同名欄位).nodemailer 之其他欄位(`envelope`、`messageId`、`rejectedErrors` 等)不回傳.
- **部分收件人被拒收仍 resolve**:其餘收件人已寄出,改為 reject 會使呼叫端重寄而重複寄達;全部被拒收才 reject(`EENVELOPE`).
- **位址為實際寄送之值**:網域轉為小寫與 punycode,重複者併為一筆,故不一定與輸入之字串相同.
- **站點全集**:`src/WEmail.mjs` 之 `sendMail` 回呼 1 處 ⇒ 已套.
- **對應測試**:`api-WEmail-smtp` 之 A01、B02、B03、B03b;`unit-WEmail-opt` 之正向對照(只回傳三鍵).
- **破壞性變更**:原 resolve 回應字串(README〈Breaking changes〉).

## R06 輸入於呼叫當下讀取一次並取副本,檢核之值即寄送之值

- **規則**:
  1. `opt` 之各業務欄位、收件人與附件陣列之每個元素、附件物件與 `raw` 內容物件之每個欄位,皆只讀一次;檢核與寄送用同一個讀得之值.
  2. 呼叫後呼叫端改動傳入之物件或 Buffer,不影響該封信.nodemailer 自己只於 `sendMail` 當下淺複製附件物件之自有可列舉鍵,內層物件與 Buffer 仍為原參照,故本套件於檢核時取副本.
- **站點全集**(`src/WEmail.mjs`):

| 值 | 處置 | 判準 |
|---|---|---|
| 附件物件 | `copyKeys`:自有可列舉鍵(略過 `__proto__`),所取之鍵同 nodemailer | 已套 |
| 附件之 `headers`、`httpHeaders`,與 `raw` 內容物件之 `httpHeaders` | wsemi `cloneData` 深複製:`headers` 之值可為物件或物件陣列(`[{ key, value: [{ prepared, value }] }]`),只複製一層時內層之改動仍會寄出 | 已套 |
| 附件與 `raw` 內容物件之 `tls` | 只複製其鍵與陣列(`snapSetting`).**不得整個以 `cloneData` 深複製**:可含 `secureContext` 等握有原生資源之實例,其複本用於連線時 node 行程會直接崩潰(實測) | 已套 |
| `raw` 內容物件 | 取 nodemailer 所讀之 `path`、`href`、`httpHeaders`、`tls` 四欄 | 已套 |
| `content`、`raw`、`emContent` 之 Buffer,`raw` 之 TypedArray、DataView | 複製位元組 | 已套 |
| 收件人陣列 | 正規化時另建字串陣列 | 已套 |
| 可讀串流 | 原樣交出:無從複製,且只能讀取一次(README、JSDoc 載明) | 刻意不套 |
| 附件與 `raw` 內容物件之 `path` | `toAbsPath`:本機之相對路徑於呼叫當下解析為絕對路徑,其後改變工作目錄不影響;`http://`、`https://`、`data:` 開頭者原樣(判定同 nodemailer) | 已套 |
| `path` 所指之檔案、網址之內容 | 寄送時才讀取(README、JSDoc 載明) | 刻意不套 |
| `tls` 內之 Buffer(如憑證)、物件、類別實例、函數 | 原樣交出 | 刻意不套 |

- **盤點指令**:`git grep -nE "Buffer\.(isBuffer|from)|ArrayBuffer\.isView|cloneData\(|copyKeys\(|snapSetting\(" -- src`:新增收物件或 Buffer 之欄位時,逐一對照上表.
- **對應測試**:`unit-WEmail-opt` 之 RD1、RD2(讀取一次)、SN1~SN3(改值、刪鍵、加鍵、改寫位元組)、SN7(`tls` 為新物件而其內之實例原樣交出);`api-WEmail-smtp` 之 SN4、SN5、SN8(經真正之 nodemailer 寄至假 SMTP;SN8 為呼叫後改變工作目錄).
- **破壞性變更**:README〈Breaking changes〉之「呼叫後改寫」一列.

## R07 收件人與附件「沒有」之值為列舉,不以 falsy 判斷

- **規則**:`toEmails`、`toEmailsCC`、`toEmailsBCC`、`emAttachments` 只有 `undefined`、`null`、`false`、`0`、空字串視為沒有(`isNone`);陣列元素另加空白字串(`isSkip`).`NaN`、`0n` 及其他型別一律 reject 既有之固定訊息:`NaN` 多為計算錯誤之結果,當成沒有會使信件少了收件人或附件而照常寄出.
- **盤點指令**:`git grep -nE "if \(!v\)|\|\| \[\]" -- src` 應 0 筆.
- **站點全集**:`normEmails`、`normAttachments` 之整欄與元素各 1 處 ⇒ 已套.附件物件內部之內容來源取第一個非 falsy 者(R08),與 nodemailer 相同,不屬本條.
- **對應測試**:`unit-WEmail-opt` 之 NV1~NV11(拒絕)、T1、T7、T16、T17、T1/T2/T3/T10/T11(視為沒有);`api-WEmail-smtp` 之 M1/M13/M14.
- **破壞性變更**:README〈Breaking changes〉之 `NaN`、`0n` 一列.

## R08 附件之內容來源於連線前檢核

- **規則**:依 nodemailer 讀取之次序 `raw`、`path`、`href`、`content` 取第一個非 falsy 者,**只檢核該項,不合規即拒絕而不改看下一項**(nodemailer 亦不會改用下一項,收下即於連線後才失敗).

| 來源 | 收 | 拒 |
|---|---|---|
| `raw` | 非空字串;非空之 Buffer、TypedArray、DataView;具 `pipe` 函數者;內容物件 `{ path }`、`{ href }`(`href` 優先):`path` 收本機路徑與 data 網址,`href` 收 http 與 https 網址 | `true`、數字、`{}`、陣列、空 Buffer、`ArrayBuffer`;內容物件之 `path` 為 http 或 https 網址(`isHttpPath`,不分大小寫)、`href` 為 data 網址 |
| `path` | 非空白字串(本機路徑、http 或 https 網址、data 網址) | 空白字串、非字串 |
| `href` | 剖析後協定為 http 或 https 之字串 | 空白字串、非網址、其他協定(含 data、file、ftp)、`URL` 物件 |
| `content` | 字串(可為空字串)、Buffer、具 `pipe` 函數者 | 其他 |

- **內容物件之 `path` 與附件本身之 `path` 規則不同**:nodemailer 只對附件本身之 `path` 下載 http 與 https 網址;內容物件之 `path` 只解碼 data 網址,其餘皆以本機檔案開啟(10.6.7 之 `dist/esm/mime-node/index.js:1049`～`1068`),故 http 與 https 網址收下必於連線後失敗.
- **只採自有可列舉欄位**:nodemailer 只取這些欄位,繼承而來或不可列舉之 `content` 若收下,寄出之附件為空.
- **站點全集**:`snapAttachment`、`snapRaw` 各 1 處,`isHttpPath` 之呼叫 2 處(`snapRaw` 拒絕、`toAbsPath` 原樣) ⇒ 已套.升級 nodemailer 時重核其附件來源之次序與 `raw` 內容物件之欄位.
- **對應測試**:`unit-WEmail-opt` 之 M、AT 系列、AS1~AS22、AS24~AS27(拒絕)、AS23(收下)、AS28(內容物件之 data 網址經真正之 nodemailer 組信);`api-WEmail-smtp` 之 SN6(不建立連線)、A23(路徑不存在者仍為連線後之 Error).
- **破壞性變更**:README〈Breaking changes〉之附件各列.
