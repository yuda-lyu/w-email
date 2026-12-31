import fs from 'fs'
import path from 'path'
import tls from 'tls'
import assert from 'assert'
import { Readable } from 'stream'
import nodemailer from 'nodemailer'
import { simpleParser } from 'mailparser'
import WEmail from '../src/WEmail.mjs'


//settle, 執行WEmail並記錄結果, 區分同步拋出(thrown)、resolve(fulfilled)與reject(rejected)
async function settle(opt) {
    let p
    try {
        p = new WEmail(opt)
    }
    catch (err) {
        return { state: 'thrown', value: err }
    }
    try {
        let v = await p
        return { state: 'fulfilled', value: v }
    }
    catch (err) {
        return { state: 'rejected', value: err }
    }
}


let base = {
    srcName: 'test name',
    srcEmail: 'sender@example.com',
    srcPW: 'pw-123',
    srcHost: '127.0.0.1',
    srcPort: 8025,
    emTitle: 'test title',
    emContent: '<div>test content</div>',
    toEmails: 'to1@example.com',
}


describe('unit-WEmail-opt', function() {
    //spec(src/WEmail.mjs JSDoc): opt各欄位給予undefined或null時皆視為未給定而使用預設值;
    //欄位型別或值不合規時, 不連線即reject錯誤訊息字串; 不論輸入為何皆回傳Promise而不同步拋出

    //攔截nodemailer.createTransport: 與src/WEmail.mjs所import者為同一ESM預設匯出物件,
    //記錄transport與mail選項並以stub回呼成功而不連線; mocha --parallel之worker會跨檔重用, 故每案後必還原
    let calls = []
    let createTransportOri = null
    beforeEach(function() {
        calls = []
        createTransportOri = nodemailer.createTransport
        nodemailer.createTransport = (transportOptions) => {
            let call = { transportOptions, mailOptions: null }
            calls.push(call)
            return {
                sendMail: (mailOptions, cb) => {
                    call.mailOptions = mailOptions
                    //同nodemailer回傳之欄位, 含WEmail不回傳者(rejectedErrors、envelope、messageId)
                    cb(null, { response: '250 stub response', accepted: ['a@example.com'], rejected: ['b@example.com'], rejectedErrors: [new Error('stub')], envelope: {}, messageId: '<stub>' })
                },
            }
        }
    })
    afterEach(function() {
        nodemailer.createTransport = createTransportOri
    })

    it('正向對照: 合法輸入時建立1個transport並resolve其回應', async function() {
        //攔截若未生效, 下方「不建立連線」之斷言將恆真, 故先確認攔截生效
        let r = await settle(base)
        assert.strict.deepEqual(r, { state: 'fulfilled', value: { response: '250 stub response', accepted: ['a@example.com'], rejected: ['b@example.com'] } }) //spec: resolve回傳物件{ response, accepted, rejected }
        assert.strict.equal(calls.length, 1)
    })

    describe('輸入檢核失敗: reject錯誤訊息字串且不建立連線', function() {

        let att = { filename: 'x.txt' }

        //[案例id, 說明, opt, 預期reject字串]
        let cases = [
            ['E0', 'srcEmail未給定', { ...base, srcEmail: undefined }, 'srcEmail is not email'],
            ['E1', 'srcEmail為null', { ...base, srcEmail: null }, 'srcEmail is not email'],
            ['E3', 'srcEmail非email', { ...base, srcEmail: 'not-an-email' }, 'srcEmail is not email'],
            ['E4', 'srcEmail為數字', { ...base, srcEmail: 123 }, 'srcEmail is not email'],
            ['N3', 'srcName為物件', { ...base, srcName: {} }, 'srcName is not string'],
            ['NB5', 'srcName為布林', { ...base, srcName: true }, 'srcName is not string'],
            ['W5', 'srcPW為物件', { ...base, srcPW: {} }, 'srcPW is not string'],
            ['W5b', 'srcPW為布林', { ...base, srcPW: true }, 'srcPW is not string'],
            ['H1', 'srcHost為空字串', { ...base, srcHost: '' }, 'srcHost is not effective string'],
            ['H4', 'srcHost為空白字串', { ...base, srcHost: '  ' }, 'srcHost is not effective string'],
            ['H5', 'srcHost為數字(原會使行程崩潰)', { ...base, srcHost: 123 }, 'srcHost is not effective string'],
            ['HB1', 'srcHost為true(原會使行程崩潰)', { ...base, srcHost: true }, 'srcHost is not effective string'],
            ['HB2', 'srcHost為物件(原會使行程崩潰)', { ...base, srcHost: {} }, 'srcHost is not effective string'],
            ['HB3', 'srcHost為陣列', { ...base, srcHost: ['127.0.0.1'] }, 'srcHost is not effective string'],
            ['HB5', 'srcHost為0(原會改連localhost)', { ...base, srcHost: 0 }, 'srcHost is not effective string'],
            ['HB6', 'srcHost為false(原會改連localhost)', { ...base, srcHost: false }, 'srcHost is not effective string'],
            ['P7', 'srcPort為空字串', { ...base, srcPort: '' }, 'srcPort is not valid port'],
            ['P2', 'srcPort為0', { ...base, srcPort: 0 }, 'srcPort is not valid port'],
            ['P3', 'srcPort為負數', { ...base, srcPort: -1 }, 'srcPort is not valid port'],
            ['P4', 'srcPort為65536', { ...base, srcPort: 65536 }, 'srcPort is not valid port'],
            ['P5', 'srcPort為小數', { ...base, srcPort: 8025.5 }, 'srcPort is not valid port'],
            ['P6', 'srcPort為非數字字串', { ...base, srcPort: 'abc' }, 'srcPort is not valid port'],
            ['PB1', 'srcPort為true(原會連到埠1)', { ...base, srcPort: true }, 'srcPort is not valid port'],
            ['Q5', 'srcPort為物件', { ...base, srcPort: {} }, 'srcPort is not valid port'],
            ['Q7', 'srcPort為陣列', { ...base, srcPort: [8025] }, 'srcPort is not valid port'],
            ['Q8', 'srcPort為Infinity', { ...base, srcPort: Infinity }, 'srcPort is not valid port'],
            ['Q9', 'srcPort為NaN', { ...base, srcPort: NaN }, 'srcPort is not valid port'],
            //spec: srcPort可為正整數或其字串(十進位), 範圍1至65535; 以下進位前綴字串非十進位, 原被當成16、3、15、65535收下而連到非預期之埠
            ['PX1', 'srcPort為十六進位字串0x10(原被當16收下)', { ...base, srcPort: '0x10' }, 'srcPort is not valid port'],
            ['PX2', 'srcPort為大寫前綴之十六進位字串0X10', { ...base, srcPort: '0X10' }, 'srcPort is not valid port'],
            ['PX3', 'srcPort為二進位字串0b11(原被當3收下)', { ...base, srcPort: '0b11' }, 'srcPort is not valid port'],
            ['PX4', 'srcPort為八進位字串0o17(原被當15收下)', { ...base, srcPort: '0o17' }, 'srcPort is not valid port'],
            ['PX5', 'srcPort為十六進位字串0xFFFF(原被當65535收下)', { ...base, srcPort: '0xFFFF' }, 'srcPort is not valid port'],
            ['PX6', 'srcPort為前後空白之十六進位字串', { ...base, srcPort: ' 0x1F90 ' }, 'srcPort is not valid port'],
            ['PX7', 'srcPort為字串0', { ...base, srcPort: '0' }, 'srcPort is not valid port'],
            ['PX8', 'srcPort為字串65536', { ...base, srcPort: '65536' }, 'srcPort is not valid port'],
            ['PX9', 'srcPort為字串-1', { ...base, srcPort: '-1' }, 'srcPort is not valid port'],
            //精度遺失之十進位字串: 非十進位整數之精確表示, 原被四捨五入後收下(如1.9999999999999999999連到埠2)
            ['PX10', 'srcPort為精度遺失之字串1.0000000000000001(原被當1收下)', { ...base, srcPort: '1.0000000000000001' }, 'srcPort is not valid port'],
            ['PX11', 'srcPort為精度遺失之字串65535.0000000000000001(原被當65535收下)', { ...base, srcPort: '65535.0000000000000001' }, 'srcPort is not valid port'],
            ['PX12', 'srcPort為精度遺失之字串1.9999999999999999999(原被當2收下)', { ...base, srcPort: '1.9999999999999999999' }, 'srcPort is not valid port'],
            //spec: 文字欄位為字串或有限數字, NaN與正負Infinity不是有限數字
            ['TX1', 'srcName為NaN', { ...base, srcName: NaN }, 'srcName is not string'],
            ['TX2', 'srcName為Infinity', { ...base, srcName: Infinity }, 'srcName is not string'],
            ['TX3', 'srcPW為-Infinity', { ...base, srcPW: -Infinity }, 'srcPW is not string'],
            ['TX4', 'emTitle為NaN', { ...base, emTitle: NaN }, 'emTitle is not string'],
            ['TX5', 'emContent為Infinity', { ...base, emContent: Infinity }, 'emContent is not string'],
            ['S3', 'emTitle為物件', { ...base, emTitle: {} }, 'emTitle is not string'],
            ['SB1', 'emTitle為布林', { ...base, emTitle: true }, 'emTitle is not string'],
            ['C3', 'emContent為物件', { ...base, emContent: {} }, 'emContent is not string'],
            ['C5', 'emContent為內容物件{path}(原會讀取本機檔案)', { ...base, emContent: { path: './package.json' } }, 'emContent is not string'],
            ['M2', 'emAttachments為字串', { ...base, emAttachments: '/path/a.txt' }, 'emAttachments is not object or array'],
            ['M3', 'emAttachments為數字', { ...base, emAttachments: 123 }, 'emAttachments is not object or array'],
            ['M4', 'emAttachments為空物件', { ...base, emAttachments: {} }, 'emAttachments is not valid attachment'],
            ['M6', 'emAttachments含空物件', { ...base, emAttachments: [{}] }, 'emAttachments[0] is not valid attachment'],
            ['M7', '附件僅有filename無內容來源', { ...base, emAttachments: att }, 'emAttachments is not valid attachment'],
            ['M9', '附件path為空字串', { ...base, emAttachments: { filename: 'x.txt', path: '' } }, 'emAttachments is not valid attachment'],
            ['MB6', '附件href為空字串', { ...base, emAttachments: { filename: 'x.txt', href: '' } }, 'emAttachments is not valid attachment'],
            ['MB8', '附件path為false', { ...base, emAttachments: { path: false } }, 'emAttachments is not valid attachment'],
            ['M10', '附件content為數字', { ...base, emAttachments: { filename: 'x.txt', content: 123 } }, 'emAttachments is not valid attachment'],
            ['M11', '附件path為數字', { ...base, emAttachments: { filename: 'x.txt', path: 123 } }, 'emAttachments is not valid attachment'],
            ['M12', '附件filename為數字', { ...base, emAttachments: [{ filename: 'a.txt', content: 'a' }, { filename: 123, content: 'x' }] }, 'emAttachments[1] is not valid attachment'],
            //spec: content須為字串、Buffer或可讀串流(具pipe函數)
            ['AT1', '附件content為pipe非函數之物件', { ...base, emAttachments: { filename: 'x.txt', content: { pipe: 'not-a-function' } } }, 'emAttachments is not valid attachment'],
            ['AT2', '附件content為null', { ...base, emAttachments: { filename: 'x.txt', content: null } }, 'emAttachments is not valid attachment'],
            ['AT3', '附件content為無pipe之物件', { ...base, emAttachments: { filename: 'x.txt', content: {} } }, 'emAttachments is not valid attachment'],
            ['AT4', '附件href為數字', { ...base, emAttachments: { filename: 'x.txt', href: 123 } }, 'emAttachments is not valid attachment'],
            //spec: 內容來源依raw、path、href、content之次序採第一個非falsy者並只檢核該項; raw為非空字串、非空之Buffer或位元組檢視、可讀串流, 或內容物件{ path }、{ href }
            ['AS1', '附件raw為true', { ...base, emAttachments: { filename: 'x.txt', raw: true } }, 'emAttachments is not valid attachment'],
            ['AS2', '附件raw為數字', { ...base, emAttachments: { raw: 123 } }, 'emAttachments is not valid attachment'],
            ['AS3', '附件raw為空物件', { ...base, emAttachments: { raw: {} } }, 'emAttachments is not valid attachment'],
            ['AS4', '附件raw為陣列', { ...base, emAttachments: { raw: ['a'] } }, 'emAttachments is not valid attachment'],
            ['AS5', '附件raw為空Buffer', { ...base, emAttachments: { filename: 'x.txt', raw: Buffer.alloc(0) } }, 'emAttachments is not valid attachment'],
            ['AS6', '附件raw為空Uint8Array', { ...base, emAttachments: [{ raw: new Uint8Array(0) }] }, 'emAttachments[0] is not valid attachment'],
            ['AS7', '附件raw為ArrayBuffer(非位元組檢視)', { ...base, emAttachments: { raw: new ArrayBuffer(3) } }, 'emAttachments is not valid attachment'],
            ['AS8', '附件raw為內容物件而path為空白字串', { ...base, emAttachments: { raw: { path: '  ' } } }, 'emAttachments is not valid attachment'],
            ['AS9', '附件raw為內容物件而href非網址(href優先於path)', { ...base, emAttachments: { raw: { path: 'a.txt', href: 'not a url' } } }, 'emAttachments is not valid attachment'],
            ['AS10', '附件raw無效時不改用content', { ...base, emAttachments: { raw: true, content: 'x' } }, 'emAttachments is not valid attachment'],
            ['AS11', '附件path為空白字串', { ...base, emAttachments: { filename: 'x.txt', path: '   ' } }, 'emAttachments is not valid attachment'],
            ['AS12', '附件path為空白字串時不改用content', { ...base, emAttachments: { path: ' ', content: 'x' } }, 'emAttachments is not valid attachment'],
            ['AS13', '附件path為數字時不改用content', { ...base, emAttachments: { path: 123, content: 'x' } }, 'emAttachments is not valid attachment'],
            ['AS14', '附件href為空白字串', { ...base, emAttachments: { filename: 'x.txt', href: '   ' } }, 'emAttachments is not valid attachment'],
            ['AS15', '附件href非網址', { ...base, emAttachments: { filename: 'x.txt', href: 'not a url' } }, 'emAttachments is not valid attachment'],
            ['AS16', '附件href為file網址', { ...base, emAttachments: { filename: 'x.txt', href: 'file:///a.txt' } }, 'emAttachments is not valid attachment'],
            ['AS17', '附件href為ftp網址', { ...base, emAttachments: { filename: 'x.txt', href: 'ftp://example.com/a.txt' } }, 'emAttachments is not valid attachment'],
            ['AS18', '附件href為data網址(須以path給予)', { ...base, emAttachments: { filename: 'x.txt', href: 'data:text/plain,hi' } }, 'emAttachments is not valid attachment'],
            ['AS19', '附件href無效時不改用content', { ...base, emAttachments: { href: 'not a url', content: 'x' } }, 'emAttachments is not valid attachment'],
            ['AS24', '附件href為可轉為網址字串之物件', { ...base, emAttachments: { href: new URL('https://example.com/a.txt') } }, 'emAttachments is not valid attachment'],
            //spec: raw內容物件之path收本機路徑與data網址, http與https網址須以href給予(不分大小寫)
            ['AS25', '附件raw內容物件之path為http網址', { ...base, emAttachments: { raw: { path: 'http://127.0.0.1/a.eml' } } }, 'emAttachments is not valid attachment'],
            ['AS26', '附件raw內容物件之path為https網址(大寫)', { ...base, emAttachments: [{ content: 'x' }, { raw: { path: 'HTTPS://127.0.0.1/a.eml', href: '' } }] }, 'emAttachments[1] is not valid attachment'],
            ['AS27', '附件raw內容物件之href為data網址(須以path給予)', { ...base, emAttachments: { raw: { href: 'data:text/plain,hi' } } }, 'emAttachments is not valid attachment'],
            //spec: 只採附件物件之自有可列舉欄位(nodemailer亦只取這些欄位, 收下即寄出空附件)
            ['AS20', '附件content為繼承而來', { ...base, emAttachments: Object.assign(Object.create({ content: 'x' }), { filename: 'x.txt' }) }, 'emAttachments is not valid attachment'],
            ['AS21', '附件content不可列舉', { ...base, emAttachments: Object.defineProperty({ filename: 'x.txt' }, 'content', { value: 'x' }) }, 'emAttachments is not valid attachment'],
            ['AS22', '附件自JSON剖析而有名為__proto__之欄位', { ...base, emAttachments: JSON.parse('{"filename":"x.txt","__proto__":{"content":"x"}}') }, 'emAttachments is not valid attachment'],
            //spec: 給予null、undefined、false、0或空字串時視為沒有, NaN、0n等其他值不合規; 陣列元素同此
            ['NV1', 'toEmails為NaN', { ...base, toEmails: NaN }, 'toEmails is not string or array'],
            ['NV2', 'toEmails為0n', { ...base, toEmails: 0n }, 'toEmails is not string or array'],
            ['NV3', 'toEmailsCC為NaN', { ...base, toEmailsCC: NaN }, 'toEmailsCC is not string or array'],
            ['NV4', 'toEmailsCC為0n', { ...base, toEmailsCC: 0n }, 'toEmailsCC is not string or array'],
            ['NV5', 'toEmailsBCC為NaN', { ...base, toEmailsBCC: NaN }, 'toEmailsBCC is not string or array'],
            ['NV6', 'emAttachments為NaN', { ...base, emAttachments: NaN }, 'emAttachments is not object or array'],
            ['NV7', 'emAttachments為0n', { ...base, emAttachments: 0n }, 'emAttachments is not object or array'],
            ['NV8', 'toEmails陣列含NaN', { ...base, toEmails: ['a@example.com', NaN] }, 'toEmails[1] is not email'],
            ['NV9', 'toEmailsBCC陣列含0n', { ...base, toEmailsBCC: [0n] }, 'toEmailsBCC[0] is not email'],
            ['NV10', 'emAttachments陣列含NaN', { ...base, emAttachments: [null, NaN] }, 'emAttachments[1] is not valid attachment'],
            ['NV11', 'emAttachments為空白字串', { ...base, emAttachments: '  ' }, 'emAttachments is not object or array'],
            ['T2', 'toEmails為數字', { ...base, toEmails: 123 }, 'toEmails is not string or array'],
            ['T3', 'toEmails為位址物件', { ...base, toEmails: { name: 'A', address: 'a@example.com' } }, 'toEmails is not string or array'],
            ['A08', 'toEmails為逗號串接', { ...base, toEmails: 'a@example.com,b@example.com' }, 'toEmails is not email'],
            ['TB1', 'toEmails為分號串接', { ...base, toEmails: 'a@example.com;b@example.com' }, 'toEmails is not email'],
            ['TB3', 'toEmails為空白分隔(原會遺失收件人)', { ...base, toEmails: 'a@example.com b@example.com' }, 'toEmails is not email'],
            ['A26', 'toEmails帶顯示名稱', { ...base, toEmails: 'Alice <alice@example.com>' }, 'toEmails is not email'],
            ['A27', 'toEmails帶註解', { ...base, toEmails: 'bob@example.com (Bob)' }, 'toEmails is not email'],
            ['A28', 'toEmails為引號local-part', { ...base, toEmails: '"john..doe"@example.com' }, 'toEmails is not email'],
            ['A33', 'toEmails含CRLF與群組語法', { ...base, toEmails: 'x@example.com\r\nRCPT TO:<evil@example.com>' }, 'toEmails is not email'],
            ['TB4', 'toEmails無頂級網域', { ...base, toEmails: 'user@localhost' }, 'toEmails is not email'],
            ['TB6', 'toEmails之帳號含非ASCII', { ...base, toEmails: 'Ünïcödé@example.com' }, 'toEmails is not email'],
            ['TB12', 'toEmails之國際化網域含URL剖析會截斷之字元', { ...base, toEmails: 'user@例子.測試/evil.example' }, 'toEmails is not email'],
            ['T14', 'toEmails陣列含數字', { ...base, toEmails: [123] }, 'toEmails[0] is not email'],
            ['TB2', 'toEmails為巢狀陣列', { ...base, toEmails: [['a@example.com']] }, 'toEmails[0] is not email'],
            ['T15', 'toEmails陣列含位址物件', { ...base, toEmails: ['a@example.com', { name: 'B', address: 'b@example.com' }] }, 'toEmails[1] is not email'],
            ['CC1', 'toEmailsCC非email', { ...base, toEmailsCC: 'not-an-email' }, 'toEmailsCC is not email'],
            ['CC2', 'toEmailsCC為數字', { ...base, toEmailsCC: 123 }, 'toEmailsCC is not string or array'],
            ['BCC1', 'toEmailsBCC陣列含非email', { ...base, toEmailsBCC: ['ok@example.com', 'bad'] }, 'toEmailsBCC[1] is not email'],
            ['BCC2', 'toEmailsBCC為物件', { ...base, toEmailsBCC: {} }, 'toEmailsBCC is not string or array'],
            ['A07', '收件人皆為空陣列', { ...base, toEmails: [] }, 'no recipients'],
            ['T1', 'toEmails為null且無副本與密件(原會同步拋出)', { ...base, toEmails: null }, 'no recipients'],
            ['T7', 'toEmails為空白字串', { ...base, toEmails: '   ' }, 'no recipients'],
            ['T16', 'toEmails為false', { ...base, toEmails: false }, 'no recipients'],
            ['T17', 'toEmails陣列元素皆略過', { ...base, toEmails: [null, '', ' ', false, 0] }, 'no recipients'],
            //spec: requireTLS給了而非布林即拒絕, 不改用預設(false會以明文送出帳密), 訊息為固定文字
            ['RT1', 'requireTLS為字串true', { ...base, requireTLS: 'true' }, 'invalid opt.requireTLS: must be a boolean'],
            ['RT2', 'requireTLS為字串false', { ...base, requireTLS: 'false' }, 'invalid opt.requireTLS: must be a boolean'],
            ['RT3', 'requireTLS為1', { ...base, requireTLS: 1 }, 'invalid opt.requireTLS: must be a boolean'],
            ['RT4', 'requireTLS為0', { ...base, requireTLS: 0 }, 'invalid opt.requireTLS: must be a boolean'],
            ['RT5', 'requireTLS為空字串', { ...base, requireTLS: '' }, 'invalid opt.requireTLS: must be a boolean'],
            ['RT6', 'requireTLS為NaN', { ...base, requireTLS: NaN }, 'invalid opt.requireTLS: must be a boolean'],
            ['RT7', 'requireTLS為空物件', { ...base, requireTLS: {} }, 'invalid opt.requireTLS: must be a boolean'],
            ['RT8', 'requireTLS為陣列', { ...base, requireTLS: [true] }, 'invalid opt.requireTLS: must be a boolean'],
            ['RT9', 'requireTLS為布林之包裝物件', { ...base, requireTLS: Object(true) }, 'invalid opt.requireTLS: must be a boolean'],
            ['RT10', 'requireTLS無效且srcPort為465', { ...base, srcPort: 465, requireTLS: 'true' }, 'invalid opt.requireTLS: must be a boolean'],
            //spec: 其他欄位皆合規而opt非一般物件時拒絕, 避免繼承而來之requireTLS被忽略
            ['OP1', 'opt以Object.create繼承設定(含requireTLS)', Object.create({ ...base, requireTLS: true }), 'invalid opt: must be a readable object'],
            ['OP2', 'opt為類別實例', Object.assign(new (class Setting {})(), base), 'invalid opt: must be a readable object'],
            //spec: 該訊息僅於其他欄位皆合規時出現, 故非物件之opt仍先得srcEmail之訊息
            ['OP3', 'opt為null', null, 'srcEmail is not email'],
            ['OP4', 'opt為陣列', [], 'srcEmail is not email'],
            ['OP5', 'opt為字串', 'abc', 'srcEmail is not email'],
        ]

        for (let [id, desc, opt, msg] of cases) {
            it(`${id}: ${desc}`, async function() {
                let r = await settle(opt)
                assert.strict.deepEqual(r, { state: 'rejected', value: msg })
                assert.strict.equal(calls.length, 0) //spec: 不連線即reject
            })
        }

    })

    describe('異常值: 不同步拋出', function() {

        //R-never-throw: 各欄位給予Symbol、null-prototype物件、BigInt或函式時, 皆reject錯誤訊息字串
        let keys = ['srcName', 'srcEmail', 'srcPW', 'srcHost', 'srcPort', 'requireTLS', 'emTitle', 'emContent', 'toEmails', 'toEmailsCC', 'toEmailsBCC', 'emAttachments']
        let values = [
            ['Symbol', Symbol('s')],
            ['null-prototype物件', Object.create(null)],
            ['BigInt', 10n],
            ['函式', () => 1],
        ]
        for (let key of keys) {
            it(`${key}: 異常值皆reject字串`, async function() {
                for (let [name, v] of values) {
                    let opt = { ...base, [key]: v }
                    if (key === 'toEmailsCC' || key === 'toEmailsBCC') {
                        opt.toEmails = 'to1@example.com'
                    }
                    let r = await settle(opt)
                    assert.strict.equal(r.state, 'rejected', `${key}=${name}`)
                    assert.strict.equal(typeof r.value, 'string', `${key}=${name}`)
                }
                assert.strict.equal(calls.length, 0)
            })
        }

        it('T23/T24: 收件人陣列含Symbol或null-prototype物件時reject字串(原會同步拋出)', async function() {
            for (let e of [Symbol('s'), Object.create(null)]) {
                let r = await settle({ ...base, toEmails: [e] })
                assert.strict.deepEqual(r, { state: 'rejected', value: 'toEmails[0] is not email' })
            }
        })

        it('T1/T2/T3/T10/T11: 原會同步拋出之收件人輸入一律回傳Promise, 依收件人規則寄送或reject字串', async function() {
            //[opt, 預期之寄送對象[to, cc, bcc]或reject字串]; spec: null視為該欄無收件人, 三欄合計至少一位即寄送; 數字與位址物件不合規
            let exps = [
                [{ ...base, toEmails: null, toEmailsCC: 'cc@example.com' }, [[], ['cc@example.com'], []]],
                [{ ...base, toEmails: 123 }, 'toEmails is not string or array'],
                [{ ...base, toEmails: { name: 'A', address: 'a@example.com' } }, 'toEmails is not string or array'],
                [{ ...base, toEmailsCC: null }, [['to1@example.com'], [], []]],
                [{ ...base, toEmailsBCC: null }, [['to1@example.com'], [], []]],
            ]
            for (let [opt, exp] of exps) {
                calls = []
                let r = await settle(opt)
                if (typeof exp === 'string') {
                    assert.strict.deepEqual(r, { state: 'rejected', value: exp })
                    assert.strict.equal(calls.length, 0)
                    continue
                }
                assert.strict.equal(r.state, 'fulfilled')
                let m = calls[0].mailOptions
                assert.strict.deepEqual([m.to, m.cc, m.bcc], exp)
            }
        })

        it('OB1: opt之getter拋錯時reject該錯誤而不同步拋出', async function() {
            let opt = { ...base }
            Object.defineProperty(opt, 'srcName', {
                get() {
                    throw new Error('getter boom')
                },
            })
            let r = await settle(opt)
            assert.strict.equal(r.state, 'rejected')
            assert.strict.ok(r.value instanceof Error) //spec: 輸入檢核以外之錯誤為Error物件
            assert.strict.equal(r.value.message, 'getter boom')
            assert.strict.equal(calls.length, 0)
        })

        it('OB2: requireTLS之getter拋錯時reject固定訊息, 不改用預設', async function() {
            let opt = { ...base }
            Object.defineProperty(opt, 'requireTLS', {
                get() {
                    throw new Error('getter boom')
                },
            })
            let r = await settle(opt)
            assert.strict.deepEqual(r, { state: 'rejected', value: 'invalid opt.requireTLS: must be a boolean' }) //spec: 讀取該欄位時拋錯者同給了而非布林
            assert.strict.equal(calls.length, 0)
        })

        it('OB3: requireTLS只讀取一次, 且opt.debug晚於各欄位讀取', async function() {
            //檢測之值即使用之值(每次讀取可能不同), 診斷用之debug不得先於業務欄位讀取
            let names = []
            let opt = { ...base }
            for (let key of ['toEmailsBCC', 'requireTLS', 'debug']) {
                Object.defineProperty(opt, key, {
                    get() {
                        names.push(key)
                        return key === 'requireTLS' ? names.filter((v) => v === key).length === 1 : undefined
                    },
                })
            }
            let r = await settle(opt)
            assert.strict.equal(r.state, 'fulfilled')
            assert.strict.deepEqual(names, ['toEmailsBCC', 'requireTLS', 'debug'])
            assert.strict.equal(calls[0].transportOptions.requireTLS, true)
        })

        it('DB1: debug為true時提示未宣告之欄位名而不含其值, 已宣告之欄位皆不提示, 寄送照常; debug未給者不提示', async function() {
            let msgs = []
            let funLog = (msg) => msgs.push(msg)
            let all = { ...base, srcHost: '127.0.0.1', srcPort: 25, requireTLS: false, toEmailsCC: null, toEmailsBCC: null, emAttachments: null }
            await settle({ ...all, requireTls: true, funLog })
            assert.strict.deepEqual(msgs, [])
            let r = await settle({ ...all, requireTls: 'zzMARKzz', debug: true, funLog })
            assert.strict.equal(r.state, 'fulfilled')
            assert.strict.deepEqual(msgs, ['[w-email WEmail] invalid opt.requireTls: unknown option, ignored'])
        })

        it('DB3: 檢核失敗而reject時亦已提示未宣告之欄位名, 且只提示一次', async function() {
            //spec: 於各欄位檢核之前提示(檢核失敗而reject時亦已提示); 例如toEmails誤寫為toEmail者得no recipients, 由提示得知原因
            let boom = {
                enumerable: true,
                get() {
                    throw new Error('getter boom')
                }
            }
            let { toEmails, ...noTo } = base
            //[誤寫之欄位名(每行程只提示一次故各案相異), opt, 預期reject值]
            let exps = [
                ['toEmail', { ...noTo, toEmail: toEmails }, 'no recipients'],
                ['srcMail', { ...base, srcEmail: undefined, srcMail: 'a@example.com' }, 'srcEmail is not email'],
                ['typoName', { ...base, srcName: {}, typoName: 1 }, 'srcName is not string'],
                ['typoPW', { ...base, srcPW: {}, typoPW: 1 }, 'srcPW is not string'],
                ['typoHost', { ...base, srcHost: '', typoHost: 1 }, 'srcHost is not effective string'],
                ['typoPort', { ...base, srcPort: 0, typoPort: 1 }, 'srcPort is not valid port'],
                ['typoTitle', { ...base, emTitle: {}, typoTitle: 1 }, 'emTitle is not string'],
                ['typoContent', { ...base, emContent: {}, typoContent: 1 }, 'emContent is not string'],
                ['typoAtt', { ...base, emAttachments: 1, typoAtt: 1 }, 'emAttachments is not object or array'],
                ['typoTo', { ...base, toEmails: 1, typoTo: 1 }, 'toEmails is not string or array'],
                ['typoCC', { ...base, toEmailsCC: 1, typoCC: 1 }, 'toEmailsCC is not string or array'],
                ['typoBCC', { ...base, toEmailsBCC: 1, typoBCC: 1 }, 'toEmailsBCC is not string or array'],
                ['typoTls', { ...base, requireTLS: 1, typoTls: 1 }, 'invalid opt.requireTLS: must be a boolean'],
                ['typoBoom', Object.defineProperty({ ...base, typoBoom: 1 }, 'srcName', boom), 'getter boom'],
            ]
            for (let [key, opt, msg] of exps) {
                let msgs = []
                //直接加鍵而不展開: 展開會先行觸發getter
                opt.debug = true
                opt.funLog = (m) => msgs.push(m)
                let r = await settle(opt)
                assert.strict.equal(r.state, 'rejected', key)
                assert.strict.equal(r.value instanceof Error ? r.value.message : r.value, msg, key)
                assert.strict.deepEqual(msgs, [`[w-email WEmail] invalid opt.${key}: unknown option, ignored`], key)
            }
            assert.strict.equal(calls.length, 0)
        })

        it('RD1: 各欄位只讀取一次且早於opt.debug, 先行讀取不改變檢核之次序', async function() {
            //檢測之值即使用之值; 診斷用之debug不得先於業務欄位讀取
            let keys = ['srcEmail', 'srcName', 'srcPW', 'srcHost', 'srcPort', 'emTitle', 'emContent', 'emAttachments', 'toEmails', 'toEmailsCC', 'toEmailsBCC', 'requireTLS']
            let names = []
            let opt = {}
            for (let key of [...keys, 'debug']) {
                Object.defineProperty(opt, key, {
                    get() {
                        names.push(key)
                        return base[key]
                    }
                })
            }
            let r = await settle(opt)
            assert.strict.equal(r.state, 'fulfilled')
            assert.strict.deepEqual([...names].sort(), [...keys, 'debug'].sort())
            assert.strict.equal(names[names.length - 1], 'debug')
            //srcName讀取拋錯而srcEmail不合規者, 仍先得srcEmail之訊息
            let opt2 = Object.defineProperty({ ...base, srcEmail: 'bad' }, 'srcName', {
                get() {
                    throw new Error('getter boom')
                }
            })
            assert.strict.deepEqual(await settle(opt2), { state: 'rejected', value: 'srcEmail is not email' })
        })

        it('RD2: 收件人與附件之陣列元素、附件之各欄位只讀取一次, 檢核之值即寄送之值', async function() {
            //每次讀取回傳不同值者: 第1次為合規之值, 其後為不合規之值
            let count = {}
            let once = (o, key, name, v, bad) => Object.defineProperty(o, key, {
                enumerable: true,
                get() {
                    count[name] = (count[name] || 0) + 1
                    return count[name] === 1 ? v : bad
                }
            })
            let att = {}
            once(att, 'filename', 'filename', 'a.txt', 123)
            once(att, 'content', 'content', 'body', 123)
            once(att, 'cid', 'cid', 'c1', 123)
            let raw = {}
            once(raw, 'path', 'raw.path', 'a.eml', 123)
            once(raw, 'href', 'raw.href', undefined, 123)
            let atts = once([null, { raw }], '0', 'atts[0]', att, {})
            let r = await settle({
                ...base,
                toEmails: once(['x'], '0', 'to[0]', 'a@example.com', 'bad'),
                toEmailsCC: once(['x', 'c@example.com'], '0', 'cc[0]', '', 'bad'),
                emAttachments: atts,
            })
            assert.strict.equal(r.state, 'fulfilled')
            let m = calls[0].mailOptions
            assert.strict.deepEqual(m.to, ['a@example.com'])
            assert.strict.deepEqual(m.cc, ['c@example.com'])
            assert.strict.deepEqual({ ...m.attachments[0] }, { filename: 'a.txt', content: 'body', cid: 'c1' })
            assert.strict.equal(m.attachments[1].raw.path, path.resolve('a.eml')) //本機之相對路徑於呼叫當下解析
            assert.strict.equal(m.attachments[1].raw.href, undefined)
            assert.strict.deepEqual(count, { 'to[0]': 1, 'cc[0]': 1, 'atts[0]': 1, 'filename': 1, 'content': 1, 'cid': 1, 'raw.path': 1, 'raw.href': 1 })
        })

        it('RD3: 網域檢核逐字元掃描, 不將字串展開成陣列', async function() {
            //展開([...s])經由字串之迭代器, 過長之輸入會配置同長度之陣列; 以計數代替記憶體量測
            let iterOri = String.prototype[Symbol.iterator]
            let n = 0
            let rs = []
            try {
                // eslint-disable-next-line no-extend-native
                String.prototype[Symbol.iterator] = function() {
                    if (String(this).includes('zzdomain')) {
                        n++
                    }
                    return iterOri.call(this)
                }
                rs.push(await settle({ ...base, toEmails: 'user@zzdomain.com' }))
                rs.push(await settle({ ...base, toEmails: 'user@zzdomain例.測試' }))
                rs.push(await settle({ ...base, toEmails: 'user@zzdomain例.測試/a' }))
            }
            finally {
                // eslint-disable-next-line no-extend-native
                String.prototype[Symbol.iterator] = iterOri
            }
            assert.strict.deepEqual(rs.map((r) => r.state), ['fulfilled', 'fulfilled', 'rejected'])
            assert.strict.equal(n, 0)
        })

        it('DB2: 程式宣告之欄位名與JSDoc之opt欄位相同', function() {
            let s = fs.readFileSync(new URL('../src/WEmail.mjs', import.meta.url), 'utf8')
            let keys = s.match(/let optKeys = \[([^\]]*)\]/)[1].match(/\w+/g)
            let docs = [...s.matchAll(/@param \{[^}]+\} \[?opt\.(\w+)/g)].map((m) => m[1])
            assert.strict.deepEqual([...keys, 'debug', 'funLog'].sort(), docs.sort())
        })

    })

    describe('transport選項', function() {

        //[案例id, 說明, srcPort輸入, 預期port, 預期secure]; spec: srcPort可為正整數或其字串, 範圍1至65535, 465使用SSL/TLS連線, 預設587
        let portCases = [
            ['P0', '未給定', undefined, 587, false],
            ['P8', 'null', null, 587, false],
            ['Q1', '數字587', 587, 587, false],
            ['Q1s', '字串587', '587', 587, false],
            ['Q2', '數字465', 465, 465, true],
            ['Q3', '字串465(原會以明文連TLS埠)', '465', 465, true],
            ['Q4', '前後空白之字串465', ' 465 ', 465, true],
            ['P1', '字串8025', '8025', 8025, false],
            ['QB1', '下界1', 1, 1, false],
            ['QB2', '上界65535', 65535, 65535, false],
            ['P9', '字串80', '80', 80, false],
            ['P10', '字串下界1', '1', 1, false],
            ['P11', '字串上界65535', '65535', 65535, false],
            //行為保持(非JSDoc承諾): 十進位之等值寫法, 判定與取值同改前(iseint收、Number(v)取值, 與改前cint(v)同值); 取值若誤用parseInt會得5、0587得0587等
            ['D1', '前導零字串0587(行為保持)', '0587', 587, false],
            ['D2', '帶正號字串+587(行為保持)', '+587', 587, false],
            ['D3', '帶小數點零字串587.0(行為保持)', '587.0', 587, false],
            ['D4', '科學記號字串5.87e2(行為保持)', '5.87e2', 587, false],
        ]

        for (let [id, desc, srcPort, port, secure] of portCases) {
            it(`${id}: srcPort為${desc} → port ${port}、secure ${secure}`, async function() {
                let r = await settle({ ...base, srcPort })
                assert.strict.equal(r.state, 'fulfilled')
                assert.strict.equal(calls[0].transportOptions.port, port)
                assert.strict.equal(calls[0].transportOptions.secure, secure)
            })
        }

        it('H0/H2/HB4: srcHost未給定或null用smtp.gmail.com, 前後空白去除後使用', async function() {
            let exps = [
                [undefined, 'smtp.gmail.com'],
                [null, 'smtp.gmail.com'],
                [' 127.0.0.1 ', '127.0.0.1'],
            ]
            for (let [srcHost, host] of exps) {
                calls = []
                let r = await settle({ ...base, srcHost })
                assert.strict.equal(r.state, 'fulfilled')
                assert.strict.equal(calls[0].transportOptions.host, host)
            }
        })

        it('W/E2: 登入帳號為去除前後空白之srcEmail, 密碼為srcPW, 未給定或null時為空字串, 數字轉為字串', async function() {
            let exps = [
                [{ srcEmail: ' sender@example.com ' }, { user: 'sender@example.com', pass: 'pw-123' }],
                [{ srcPW: undefined }, { user: 'sender@example.com', pass: '' }],
                [{ srcPW: null }, { user: 'sender@example.com', pass: '' }],
                [{ srcPW: 0 }, { user: 'sender@example.com', pass: '0' }],
                [{ srcPW: 123456 }, { user: 'sender@example.com', pass: '123456' }],
            ]
            for (let [o, auth] of exps) {
                calls = []
                let r = await settle({ ...base, ...o })
                assert.strict.equal(r.state, 'fulfilled')
                assert.strict.deepEqual(calls[0].transportOptions.auth, auth)
            }
        })

        it('TLS: 不停用憑證驗證與STARTTLS', async function() {
            //spec: 465使用SSL/TLS, 其他連接埠於伺服器支援時使用STARTTLS; 不得以tls.rejectUnauthorized:false或ignoreTLS停用
            for (let srcPort of [465, 587]) {
                for (let requireTLS of [undefined, true]) {
                    calls = []
                    await settle({ ...base, srcPort, requireTLS })
                    let t = calls[0].transportOptions
                    assert.strict.equal(t.tls === undefined || t.tls.rejectUnauthorized !== false, true)
                    assert.strict.notEqual(t.ignoreTLS, true)
                }
            }
        })

        it('RT: requireTLS未給定或null時為false, 給予布林時原樣交給nodemailer, 不影響secure', async function() {
            let exps = [
                [undefined, false],
                [null, false],
                [false, false],
                [true, true],
            ]
            for (let srcPort of [465, 587]) {
                for (let [requireTLS, exp] of exps) {
                    calls = []
                    let r = await settle({ ...base, srcPort, requireTLS })
                    assert.strict.equal(r.state, 'fulfilled')
                    assert.strict.equal(calls[0].transportOptions.requireTLS, exp) //spec: 預設false
                    assert.strict.equal(calls[0].transportOptions.secure, srcPort === 465)
                }
            }
        })

    })

    describe('通過檢核之輸入', function() {

        it('文字欄位接受有限數字, emContent接受Buffer', async function() {
            let opts = [
                { ...base, srcName: 123 },
                { ...base, emTitle: 123 },
                { ...base, emContent: 123 },
                { ...base, emContent: Buffer.from('<p>buffer</p>') },
            ]
            for (let opt of opts) {
                let r = await settle(opt)
                assert.strict.equal(r.state, 'fulfilled')
            }
        })

        it('TX6: 有限數字轉為字串後交給寄送(寄件人名稱、密碼、標題、內容)', async function() {
            //spec: srcName、srcPW、emTitle、emContent可為數字(轉為字串), 含-0與小數
            let r = await settle({ ...base, srcName: 7, srcPW: -0, emTitle: 123, emContent: 45.5 })
            assert.strict.equal(r.state, 'fulfilled')
            assert.strict.equal(calls[0].transportOptions.auth.pass, '0')
            assert.strict.equal(calls[0].mailOptions.from.name, '7')
            assert.strict.equal(calls[0].mailOptions.subject, '123')
            assert.strict.equal(calls[0].mailOptions.html, '45.5')
        })

        it('AT5: 附件content為可讀串流或具pipe函數之物件時通過檢核', async function() {
            //spec: content可為字串、Buffer或可讀串流; 檢核為具pipe函數之判定(行為保持, 非嚴格之串流判定), 故第2項之物件亦通過
            let opts = [
                { ...base, emAttachments: { filename: 'x.txt', content: Readable.from(['x']) } },
                { ...base, emAttachments: { filename: 'x.txt', content: { pipe() {} } } },
                { ...base, emAttachments: { filename: 'x.txt', content: Buffer.from('x') } },
            ]
            for (let opt of opts) {
                calls = []
                let r = await settle(opt)
                assert.strict.equal(r.state, 'fulfilled')
                assert.strict.equal(calls.length, 1)
            }
        })

        it('A29/M8/R08b: 國際化網域、附件以href或raw給予、filename為false時通過檢核', async function() {
            //href需實際下載故僅驗檢核, 寄送行為由api測試驗raw與國際化網域
            let opts = [
                { ...base, toEmails: 'user@例子.測試' },
                { ...base, emAttachments: { filename: 'c.txt', href: 'https://example.com/c.txt' } },
                { ...base, emAttachments: { raw: 'Content-Type: text/plain\r\n\r\nd' } },
                { ...base, emAttachments: { filename: false, content: 'x' } },
            ]
            for (let opt of opts) {
                calls = []
                let r = await settle(opt)
                assert.strict.equal(r.state, 'fulfilled')
                assert.strict.equal(calls.length, 1)
            }
        })

        it('ID1: 網域含非ASCII字元(不論位置)才轉為punycode, ASCII網域原樣交出', async function() {
            let exps = [
                ['user@例.com', 'user@xn--fsq.com'],
                ['user@a.測試', 'user@a.xn--g6w251d'],
                ['user@Example.COM', 'user@Example.COM'],
            ]
            for (let [email, exp] of exps) {
                calls = []
                let r = await settle({ ...base, toEmails: email })
                assert.strict.equal(r.state, 'fulfilled', email)
                assert.strict.deepEqual(calls[0].mailOptions.to, [exp])
            }
        })

        it('ID2: 國際化網域內含空白、控制字元或網址之分隔字元(不論位置)時拒絕, 不改寄至剖析後之網域', async function() {
            for (let domain of ['/例.測試', '例.測試/a', '例.測試:80', '例%41.測試', '例\t子.測試', '例\n子.測試', '例\\a.測試', '例?a.測試', '例#a.測試', '例 a.測試', '例[a].測試']) {
                let r = await settle({ ...base, toEmails: `user@${domain}` })
                assert.strict.deepEqual(r, { state: 'rejected', value: 'toEmails is not email' }, JSON.stringify(domain))
            }
            assert.strict.equal(calls.length, 0)
        })

        it('AS23: 附件之各種內容來源通過檢核, 其他nodemailer欄位原樣交出', async function() {
            let stream = Readable.from(['x'])
            //[附件, 交給nodemailer之附件]
            let exps = [
                [{ raw: 'a' }, { raw: 'a' }],
                [{ raw: Readable.from(['x']) }, null],
                [{ raw: { path: 'a.eml' } }, { raw: { path: path.resolve('a.eml') } }],
                [{ raw: { path: 5, href: 'http://127.0.0.1/a' } }, { raw: { path: 5, href: 'http://127.0.0.1/a' } }],
                [{ raw: { path: 'http://127.0.0.1/b', href: 'http://127.0.0.1/a' } }, { raw: { path: 'http://127.0.0.1/b', href: 'http://127.0.0.1/a' } }], //兩者皆給時採href, 不檢核path
                [{ raw: { path: 'DATA:text/plain,hi' } }, { raw: { path: 'DATA:text/plain,hi' } }],
                [{ raw: { path: 'http:a.eml' } }, { raw: { path: path.resolve('http:a.eml') } }], //無雙斜線者為本機檔案
                [{ raw: '', path: 'a.txt' }, { raw: '', path: path.resolve('a.txt') }],
                [{ path: 'a.txt', href: 'not a url', content: 5 }, { path: path.resolve('a.txt'), href: 'not a url', content: 5 }],
                [{ path: path.resolve('a b.txt') }, { path: path.resolve('a b.txt') }],
                [{ path: 'HTTPS://example.com/a' }, { path: 'HTTPS://example.com/a' }],
                [{ path: 'http:a.txt' }, { path: path.resolve('http:a.txt') }], //無雙斜線者nodemailer視為本機檔案
                [{ path: 'data:text/plain,hi' }, { path: 'data:text/plain,hi' }],
                [{ path: '', content: '' }, { path: '', content: '' }],
                [{ path: false, href: 'HTTPS://example.com/a' }, { path: false, href: 'HTTPS://example.com/a' }],
                [{ href: ' http://127.0.0.1/a b.txt ' }, { href: ' http://127.0.0.1/a b.txt ' }],
                [{ filename: null, content: 'x' }, { filename: null, content: 'x' }],
                [{ content: stream }, { content: stream }],
                [{ content: 'YQ==', encoding: 'base64', cid: 'c1', contentType: 'text/csv', contentDisposition: 'inline', contentTransferEncoding: false }, { content: 'YQ==', encoding: 'base64', cid: 'c1', contentType: 'text/csv', contentDisposition: 'inline', contentTransferEncoding: false }],
                [{ content: 'x', headers: { 'X-A': ['1', '2'], 'X-B': { prepared: true, value: '3' } } }, { content: 'x', headers: { 'X-A': ['1', '2'], 'X-B': { prepared: true, value: '3' } } }],
                [{ content: 'x', headers: [{ key: 'X-A', value: '1' }] }, { content: 'x', headers: [{ key: 'X-A', value: '1' }] }],
            ]
            for (let [i, [att, exp]] of exps.entries()) {
                calls = []
                let r = await settle({ ...base, emAttachments: att })
                assert.strict.equal(r.state, 'fulfilled', `#${i}`)
                let a = calls[0].mailOptions.attachments
                assert.strict.equal(a.length, 1, `#${i}`)
                if (exp === null) {
                    assert.strict.ok(a[0].raw === att.raw, `#${i}`) //串流原樣交出
                    continue
                }
                for (let k of Object.keys(exp)) {
                    if (exp[k] === stream) {
                        assert.strict.ok(a[0][k] === stream, `#${i}`)
                        continue
                    }
                    assert.strict.deepEqual(JSON.parse(JSON.stringify(a[0][k])), exp[k], `#${i} ${k}`) //只比有值之鍵
                }
                assert.strict.deepEqual(Object.keys(a[0]), Object.keys(exp), `#${i}`)
            }
        })

        it('AS28: 附件raw內容物件之path為data網址者, 寄出解碼後之MIME段落', async function() {
            //spec: raw內容物件之path收data網址. 以真正之nodemailer組信而不連線(streamTransport), 收下整封信後剖析
            let part = 'Content-Type: text/plain; name="r.txt"\r\nContent-Disposition: attachment; filename="r.txt"\r\n\r\nhi 中文'
            for (let [i, url] of [
                `data:message/rfc822,${encodeURIComponent(part)}`,
                `data:message/rfc822;base64,${Buffer.from(part).toString('base64')}`,
            ].entries()) {
                let msg = null
                nodemailer.createTransport = () => {
                    let tr = createTransportOri.call(nodemailer, { streamTransport: true, buffer: true })
                    return {
                        sendMail: (mailOptions, cb) => tr.sendMail(mailOptions, (err, info) => {
                            msg = info?.message
                            cb(err, { response: '250 stub response', accepted: [], rejected: [] })
                        }),
                    }
                }
                let r = await settle({ ...base, emAttachments: { raw: { path: url } } })
                assert.strict.equal(r.state, 'fulfilled', `#${i} ${r.value}`)
                let mail = await simpleParser(msg)
                assert.strict.deepEqual(mail.attachments.map((a) => [a.filename, a.content.toString('utf8')]), [['r.txt', 'hi 中文']], `#${i}`)
            }
        })

    })

    describe('呼叫後改動傳入之物件不影響已交出之信件', function() {
        //spec: 各欄位於呼叫當下讀取一次並取副本(含附件物件、附件內之Buffer與emContent之Buffer)

        //sent, 呼叫(不等待)後立即執行mutate, 回傳交給nodemailer之信件選項
        let sent = async(opt, mutate) => {
            let p = settle(opt)
            mutate()
            let r = await p
            assert.strict.equal(r.state, 'fulfilled')
            return calls[calls.length - 1].mailOptions
        }

        it('SN1: 附件物件之改值、刪鍵、加上原本沒有之鍵', async function() {
            let att = { filename: 'a.txt', content: 'AAAA', cid: 'c1' }
            let atts = [att]
            let m = await sent({ ...base, emAttachments: atts }, () => {
                att.filename = 'b.txt'
                att.content = 'BBBB'
                delete att.cid
                att.path = 'b.txt'
                atts.push({ filename: 'c.txt', content: 'CCCC' })
            })
            assert.strict.deepEqual(m.attachments, [{ filename: 'a.txt', content: 'AAAA', cid: 'c1' }])
        })

        it('SN2: 附件之headers、httpHeaders、tls與raw內容物件之改值、刪鍵、加鍵', async function() {
            let mk = () => ({
                headers: { 'X-A': '1', 'X-B': ['2', { prepared: true, value: '3' }], 'X-C': { prepared: true, value: '4' } },
                httpHeaders: { 'x-a': '1', 'x-b': '2' },
                tls: { rejectUnauthorized: true, ca: ['ca1'] },
            })
            let edit = (o) => {
                o.headers['X-A'] = 'changed'
                o.headers['X-B'].push('changed')
                o.headers['X-B'][1].value = 'changed'
                delete o.headers['X-C'].prepared
                o.headers['X-D'] = 'changed'
                o.httpHeaders['x-a'] = 'changed'
                delete o.httpHeaders['x-b']
                o.httpHeaders['x-c'] = 'changed'
                o.tls.rejectUnauthorized = false
                o.tls.ca[0] = 'changed'
                o.tls.servername = 'changed'
            }
            let a1 = { href: 'http://127.0.0.1/a', ...mk() }
            let a2 = { content: 'x', headers: [{ key: 'X-A', value: [{ prepared: true, value: '1' }] }] }
            let raw = { href: 'http://127.0.0.1/a', httpHeaders: mk().httpHeaders, tls: mk().tls }
            let m = await sent({ ...base, emAttachments: [a1, a2, { raw }] }, () => {
                edit(a1)
                a2.headers[0].value[0].value = 'changed'
                a2.headers.push({ key: 'X-B', value: 'changed' })
                edit({ headers: mk().headers, httpHeaders: raw.httpHeaders, tls: raw.tls })
                raw.href = 'http://127.0.0.1/changed'
                raw.path = 'changed'
            })
            assert.strict.deepEqual(m.attachments[0], { href: 'http://127.0.0.1/a', ...mk() })
            assert.strict.deepEqual(m.attachments[1], { content: 'x', headers: [{ key: 'X-A', value: [{ prepared: true, value: '1' }] }] })
            assert.strict.deepEqual(m.attachments[2], { raw: { path: undefined, href: 'http://127.0.0.1/a', httpHeaders: mk().httpHeaders, tls: mk().tls } })
        })

        it('SN7: 附件tls為新物件, 其內之實例與函數原樣交出', async function() {
            //spec: 附件tls內之物件不取副本, tls本身取副本. secureContext握有原生資源, 其複本不可用於連線
            let secureContext = tls.createSecureContext()
            let checkServerIdentity = () => undefined
            let set = { secureContext, checkServerIdentity }
            let m = await sent({ ...base, emAttachments: [{ href: 'https://127.0.0.1/a', tls: set }, { raw: { href: 'https://127.0.0.1/a', tls: set } }] }, () => {
                delete set.secureContext
            })
            for (let t of [m.attachments[0].tls, m.attachments[1].raw.tls]) {
                assert.strict.ok(t !== set, 'tls須為新物件')
                assert.strict.ok(t.secureContext === secureContext)
                assert.strict.ok(t.checkServerIdentity === checkServerIdentity)
            }
        })

        it('SN3: 附件content、raw與emContent之Buffer及位元組檢視改寫位元組', async function() {
            let html = Buffer.from('<p>AAAA</p>')
            let content = Buffer.from('AAAA')
            let raw = Buffer.from('\r\nAAAA')
            //非Buffer之位元組檢視, 只取其範圍內之位元組
            let bytes = new Uint8Array(Buffer.from('--\r\nAAAA--'))
            let view = bytes.subarray(2, 8)
            let dv = new DataView(bytes.buffer, 2, 6)
            let m = await sent({ ...base, emContent: html, emAttachments: [{ content }, { raw }, { raw: view }, { raw: dv }] }, () => {
                for (let b of [html, content, raw, bytes]) {
                    b.fill(66)
                }
            })
            assert.strict.ok(Buffer.isBuffer(m.html))
            assert.strict.equal(m.html.toString('utf8'), '<p>AAAA</p>')
            assert.strict.ok(Buffer.isBuffer(m.attachments[0].content))
            assert.strict.equal(m.attachments[0].content.toString('utf8'), 'AAAA')
            for (let i of [1, 2, 3]) {
                assert.strict.ok(Buffer.isBuffer(m.attachments[i].raw), String(i))
                assert.strict.equal(m.attachments[i].raw.toString('utf8'), '\r\nAAAA', String(i))
            }
        })

    })

})
