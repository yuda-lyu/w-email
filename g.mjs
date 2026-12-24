import path from 'path'
import fs from 'fs'
import WEmail from './src/WEmail.mjs'
//import WEmail from './dist/w-email.umd.js'


//ad
let fp = path.resolve('../', './_data', 'ad.txt')
let j = fs.readFileSync(fp, 'utf8')
let ad = JSON.parse(j) //含密碼, 不輸出

//opt
let opt = {
    srcName: 'test name',
    srcEmail: ad.srcEmail,
    srcPW: ad.srcPW,
    srcHost: ad.srcHost,
    srcPort: ad.srcPort,
    requireTLS: true,
    emTitle: 'test title',
    emContent: '<h4>test head</h4>' + '<div>test content</div>',
    toEmails: ad.srcEmail, //寄給自己
    //toEmailsCC: 'cc email',
    //toEmailsBCC: 'bcc email',
    emAttachments: {
        filename: 'att.txt',
        path: path.resolve('../', './_data', 'att.txt')
    }
}

//WEmail
new WEmail(opt)
    .then((res) => {
        console.log('then', res)
        // => then { response: '250 ...', accepted: [ ... ], rejected: [] }
    })
    .catch((err) => {
        console.log('catch', err)
    })


//node g.mjs
