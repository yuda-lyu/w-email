# w-email
A wrapper nodemailer for email.

![language](https://img.shields.io/badge/language-JavaScript-orange.svg) 
[![npm version](http://img.shields.io/npm/v/w-email.svg?style=flat)](https://npmjs.org/package/w-email) 
[![license](https://img.shields.io/npm/l/w-email.svg?style=flat)](https://npmjs.org/package/w-email) 
[![npm download](https://img.shields.io/npm/dt/w-email.svg)](https://npmjs.org/package/w-email) 
[![npm download](https://img.shields.io/npm/dm/w-email.svg)](https://npmjs.org/package/w-email) 
[![jsdelivr download](https://img.shields.io/jsdelivr/npm/hm/w-email.svg)](https://www.jsdelivr.com/package/npm/w-email)

## 定位
以nodemailer寄送電子郵件之工具

## 何時用 / 不適用
- 適用:Node.js程式以SMTP帳號密碼寄送HTML信件(通知、報表),可帶副本、密件副本與附件
- 適用:寄送前檢核email與連接埠,不合規時不連線即reject
- 不適用:收信(IMAP、POP3),以及只接受OAuth2(XOAUTH2)登入之郵件服務
- 不適用:不含寄送佇列、重試與大量寄送之節流

## API 一覽
<!-- wpt:api:start -->

| 名稱 | 參數 | 說明 |
| --- | --- | --- |
| WEmail | [opt], [opt.srcName], opt.srcEmail, [opt.srcPW], [opt.srcHost], [opt.srcPort], [opt.requireTLS], [opt.emTitle], [opt.emContent], [opt.toEmails], [opt.toEmailsCC], [opt.toEmailsBCC], [opt.emAttachments], [opt.debug], [opt.funLog] | 寄送email |

<!-- wpt:api:end -->

## Installation

### Using npm(ES6 module):
```alias
npm i w-email
```

#### Example:
> **Link:** [[dev source code](https://github.com/yuda-lyu/w-email/blob/master/g.mjs)]
```alias
import WEmail from 'w-email'

//opt
let opt = {
    srcName: 'test name',
    srcEmail: 'your email',
    srcPW: 'your password',
    requireTLS: true,
    emTitle: 'test title',
    emContent: '<h4>test head</h4>'+'<div>test content</div>',
    toEmails: 'to email',
    //toEmailsCC: 'to email',
    //toEmailsBCC: 'to email',
    emAttachments: {
        filename: 'your filename',
        path: 'your filepath'
    }
}

//WEmail
new WEmail(opt)
    .then((res)=>{
        console.log('then',res)
        // => then { response: '250 ...', accepted: [ 'to email' ], rejected: [] }
    })
    .catch((err)=>{
        console.log('catch',err)
    })
```

## 用法

需可用之SMTP伺服器與帳號,下列值改為實際者:

```alias
import WEmail from 'w-email'

let res = await WEmail({
    srcEmail: 'sender@example.com',
    srcPW: 'your password',
    srcHost: 'smtp.example.com', //預設'smtp.gmail.com'
    srcPort: 587,
    requireTLS: true, //未能加密即reject, 不送出帳號、密碼與信件, 預設false
    toEmails: ['receiver@example.com'],
    emTitle: 'test title',
    emContent: '<h4>test head</h4><div>test content</div>',
})
console.log(res.response) //郵件伺服器之回應字串
if (res.rejected.length > 0) {
    console.log('被拒收之收件人', res.rejected)
}
```

### 回傳

resolve回傳物件`{ response, accepted, rejected }`:

- `response`:郵件伺服器之回應字串.
- `accepted`、`rejected`:郵件伺服器收下與拒收之收件人email字串陣列,含副本與密件副本;為實際寄送之位址(網域轉為小寫與punycode,重複者併為一筆).收下不代表已送達信箱.
- 部分收件人被拒收時仍為resolve(其餘收件人已寄出,改為reject會使呼叫端重寄而重複寄達),須檢查`rejected`是否為空陣列;全部收件人皆被拒收時reject,錯誤之`code`為`'EENVELOPE'`.

### 傳輸加密(requireTLS)

- `srcPort`為465時全程以SSL/TLS連線,`requireTLS`給`true`或`false`皆同.
- 其他連接埠先以明文連線,伺服器宣告支援STARTTLS才升級為加密.
- **`requireTLS`預設為`false`,此時伺服器未宣告STARTTLS者,帳號、密碼與信件皆以明文送出,且呼叫照常resolve,呼叫端無從得知**.伺服器設定錯誤,或連線途中有第三者移除該宣告,都會使原本會加密之連線變成明文.
- **建議給予`requireTLS: true`**:升級不成即reject,帳號、密碼與信件皆不送出.伺服器拒絕STARTTLS時錯誤之`code`為`'ETLS'`,伺服器不支援EHLO或收到STARTTLS即斷線時為`'ECONNECTION'`;未宣告而仍接受升級者,加密後照常寄送.
- 只有郵件伺服器確實只提供明文連線(例如內部網路之轉信主機)時才維持`false`.
- `requireTLS`給了而非布林(如`'true'`、`1`)即reject,不改用預設.
- 欄位名寫錯(如`requireTls`)者視為未給,仍以明文連線;給予`debug: true`時以`console.warn`(或`opt.funLog`)提示未宣告之欄位名.
- `requireTLS`只認`opt`之自有屬性:以只有`get`陷阱之Proxy提供設定者讀不到,須先展開成一般物件.

## Breaking changes

晚於1.1.80。以下為呼叫端可觀察之改變與需配合事項：

| 項目 | 原本 | 現在 | 安裝方須配合 |
|---|---|---|---|
| resolve之回傳值 | 郵件伺服器之回應字串，部分收件人被拒收時無從得知 | 物件`{ response, accepted, rejected }`，`response`為原本之字串，`accepted`與`rejected`為收下與拒收之收件人email字串陣列 | 使用回傳字串者改讀`response`；寄給多位收件人者檢查`rejected` |
| `requireTLS`鍵 | 未提供，給了即忽略 | 布林，預設`false`（行為不變）；給了而非布林即reject`'invalid opt.requireTLS: must be a boolean'` | 建議給予`true`（見〈傳輸加密〉）；原已傳入同名而非布林之值者改為布林或移除 |
| `opt`非一般物件（類別實例、以`Object.create`繼承設定之物件） | 照常讀取並寄送 | 不連線即reject`'invalid opt: must be a readable object'`，避免繼承而來之`requireTLS`被忽略 | 改給一般物件，例如`{ ...設定 }`（繼承之鍵須自行列出） |

1.1.63起（需`wsemi`^1.9.104）。以下為呼叫端可觀察之改變與需配合事項：

| 項目 | 原本 | 現在 | 安裝方須配合 |
|---|---|---|---|
| `srcPort`之字串寫法 | 收進位前綴字串，如`'0x10'`（當16）、`'0b11'`（當3）、`'0o17'`（當15）、`'0xFFFF'`（當65535）；亦收精度遺失之十進位字串，如`'1.0000000000000001'`（當1）、`'1.9999999999999999999'`（當2）；並連線至該數字之埠 | 只收十進位之數字或字串；進位前綴字串與精度遺失之十進位字串不連線即reject`'srcPort is not valid port'`；十進位之合法輸入（如`587`、`'587'`、`' 465 '`）之寄送行為不變 | 以進位前綴字串或過長小數之字串給埠號者，改為十進位整數之數字或字串 |

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-email/global.html).
