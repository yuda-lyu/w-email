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
| WEmail | [opt], [opt.srcName], opt.srcEmail, [opt.srcPW], [opt.srcHost], [opt.srcPort], [opt.emTitle], [opt.emContent], [opt.toEmails], [opt.toEmailsCC], [opt.toEmailsBCC], [opt.emAttachments] | 寄送email |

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
    .then((msg)=>{
        console.log('then',msg)
    })
    .catch((err)=>{
        console.log('catch',err)
    })
```

## 用法

需可用之SMTP伺服器與帳號,下列值改為實際者:

```alias
import WEmail from 'w-email'

let msg = await WEmail({
    srcEmail: 'sender@example.com',
    srcPW: 'your password',
    srcHost: 'smtp.example.com', //預設'smtp.gmail.com'
    srcPort: 587,
    toEmails: ['receiver@example.com'],
    emTitle: 'test title',
    emContent: '<h4>test head</h4><div>test content</div>',
})
console.log(msg) //郵件伺服器之回應字串
```

## Breaking changes

1.1.63起（需`wsemi`^1.9.104）。以下為呼叫端可觀察之改變與需配合事項：

| 項目 | 原本 | 現在 | 安裝方須配合 |
|---|---|---|---|
| `srcPort`之字串寫法 | 收進位前綴字串，如`'0x10'`（當16）、`'0b11'`（當3）、`'0o17'`（當15）、`'0xFFFF'`（當65535）；亦收精度遺失之十進位字串，如`'1.0000000000000001'`（當1）、`'1.9999999999999999999'`（當2）；並連線至該數字之埠 | 只收十進位之數字或字串；進位前綴字串與精度遺失之十進位字串不連線即reject`'srcPort is not valid port'`；十進位之合法輸入（如`587`、`'587'`、`' 465 '`）之寄送行為不變 | 以進位前綴字串或過長小數之字串給埠號者，改為十進位整數之數字或字串 |

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-email/global.html).
