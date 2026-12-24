# 狀態(現況)

本檔只記當前已開發功能之最新狀態(各功能做到哪裡、對應之規則帳本條目與測試檔、已知缺口與待辦、最近一次驗證或發布之版本),不寫過程(過程記於`sgud/exp/experience.md`).接續工作時先讀本檔.

## 版本與相依

- 已發布版本 1.1.80(含 R01~R03);R04、R05 之改動已完成而未發布.相依 `nodemailer` ^10.6.7、`wsemi` ^1.9.125.

## 功能現況

| 功能 | 現況 | 規則帳本 | 測試 |
|---|---|---|---|
| 寄送(SMTP;465 以 SSL/TLS,其餘埠於伺服器支援時 STARTTLS,未宣告時依 `requireTLS`) | 已做 | R03 | `test/api-WEmail-smtp.test.mjs`(假 SMTP 夾具,只連 127.0.0.1) |
| 要求加密連線 `requireTLS`:布林,預設 `false`;`true` 時未能升級為加密即 reject 且不送出帳密與信件;無效值拒絕 | 已做 | R04 | `api-WEmail-smtp` 之 TLS1~TLS9;`unit-WEmail-opt` 之 RT、OP、OB 系列 |
| 回傳 `{ response, accepted, rejected }`;部分收件人被拒收仍 resolve | 已做 | R05 | `api-WEmail-smtp` 之 A01、B02、B03、B03b;`unit-WEmail-opt` 之正向對照 |
| 輸入檢核:寄件人、密碼、主機、標題、內容、收件人、附件;失敗不連線即 reject 固定字串 | 已做 | R02、R03 | `test/unit-WEmail-opt.test.mjs` |
| 埠號 `srcPort`:正整數或其十進位字串,1 至 65535 | 已做;進位前綴字串(`'0x10'`、`'0b11'`、`'0o17'`)與精度遺失之十進位字串(`'1.0000000000000001'`)不再收 | R01 | `unit-WEmail-opt` 之 Q、P、PX、D 系列 |
| 國際化網域轉 punycode 後以 `isEmail` 檢核 | 已做 | — | `unit-WEmail-opt`(TB12、A29)、`api-WEmail-smtp` |
| 文字欄位接受有限數字(NaN、±Infinity 拒收) | 已做(以 `isenum` 判定) | R02 | `unit-WEmail-opt` 之 TX 系列 |
| 附件內容來源檢核(`raw`、`path`、`href`、`content`) | 已做(以 `isestr`、`isfun` 判定) | R02 | `unit-WEmail-opt` 之 M、AT 系列 |

## 已知缺口與待辦

- 寄件人名稱換行轉空白(R02 站點 E7)尚未與 wsemi 之 `strOneline` 整併,另案處理.
- R02 之 E1、E3、E4、E5、E8、E10 為刻意不套 wsemi 判斷函數(理由見帳本),非待辦.
- `requireTLS` 預設 `false`,未開啟時伺服器未宣告 STARTTLS 即以明文登入與寄送(刻意保留之預設,由使用端開啟;README〈傳輸加密〉載明風險).

## 最近一次驗證

- 2026-12-24(R04、R05,未發布):兩支測試檔(即全部測試檔)各自單獨執行,176 案通過、0 略過(`unit-WEmail-opt` 145、`api-WEmail-smtp` 31);對改動處之 18 項變異與改前原始碼皆轉紅.`dist` 尚未以新碼重建.
- 發布:1.1.80.
