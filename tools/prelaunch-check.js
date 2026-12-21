// Run from the repository root. --launch also checks deployment settings.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = path => fs.readFileSync(path, 'utf8');
const window = {};
for (const file of ['fl-search-data.js','join/config.js']) vm.runInNewContext(read(file),{window});
const companies = window.FL_SEARCH.companies;
const pages = companies.filter(c=>c.slug);
assert.equal(new Set(pages.map(c=>c.slug)).size,pages.length);
for (const c of pages) assert.ok(fs.existsSync('mock-design/company/'+c.slug+'.html'),c.slug);
for (const page of ['index','mock-design/join','mock-design/confirm','mock-design/free']) {
  const html = read(page+'.html');
  for (const count of [companies.length,pages.length]) assert.ok(html.includes(count+'社'),page+' の企業数を更新してください');
}
assert.doesNotMatch(read('join/flow.js'),/2027年2月1日/);
for (const page of ['apply','free','confirm']) {
  const buttons = read('mock-design/'+page+'.html').match(/<button[^>]*(?:type="submit"|data-fl-pay)[^>]*>/g);
  assert.equal(buttons.length,page==='free'?2:1);
  for (const tag of buttons) assert.match(tag,/disabled/);
}
for (const file of fs.readdirSync('mock-design').filter(f=>/^theme-.*-0[234]\.html$/.test(f))) {
  assert.ok(fs.existsSync('mock-design/'+file.replace(/-0[234]\.html$/, '-01.html')),file);
}
const C = window.FL_JOIN;
for (const [year,url,msg] of [[2099,'/test','予定'],[2020,'','準備中'],[2020,'/test','受け付けています']]) {
  const notice = {};
  vm.runInNewContext(read('join/availability.js'),{
    window:{FL_JOIN:{...C,SALES_START:year+'-01-01',WORKER_URL:url}},
    document:{querySelectorAll:q=>q==='[data-fl-sales]'?[notice]:[]}
  });
  assert.ok(notice.textContent.includes(msg));
}
console.log('表示チェック完了',companies.length,pages.length);
if (process.argv.includes('--launch')) {
  const missing = ['WORKER_URL','CONTACT_CONFIRMED','PORTAL_LOGIN_CONFIRMED'].filter(k=>!C[k]);
  if (missing.length) {
    console.error('未設定・未確認',missing.join(', '));
    process.exitCode = 1;
  }
}
