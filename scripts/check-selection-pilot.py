"""Exercise batch selection in an isolated Playwright context against a running app."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:4175/'
with sync_playwright() as p:
    b = p.chromium.launch(channel=os.environ.get('PLAYWRIGHT_CHANNEL', 'msedge'), headless=True)
    ctx = b.new_context(accept_downloads=True)
    errors = []
    # Create an existing v2 library before the new client opens its connection.
    legacy = ctx.new_page()
    legacy.route('**/upgrade-seed', lambda route: route.fulfill(body='<html></html>',content_type='text/html'))
    legacy.goto(base + 'upgrade-seed')
    legacy.evaluate("""async () => {
      const name='yanxuan-adaptation-projects';
      await new Promise((ok,fail) => {
        const r=indexedDB.open(name,2);
        r.onupgradeneeded=()=>{
          const db=r.result;
          db.createObjectStore('projects',{keyPath:'id'});
          db.createObjectStore('catalog',{keyPath:'id'}).add({id:'legacy',name:'Legacy',updatedAt:'2001'});
          const s=db.createObjectStore('screening',{keyPath:'projectId'});
          s.createIndex('fingerprint','fingerprint',{unique:true});
        };
        r.onsuccess=()=>{r.result.close();ok()};r.onerror=fail;
      });
    }""")
    page = ctx.new_page(); page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base+'#screening'); page.wait_for_selector('#screening-import')
    assert page.evaluate("async base => (await (await import(base+'project-store.js')).listProjects()).some(x=>x.id==='legacy')",base)
    print('migration retained v2 catalog')
    source1 = '第一章 库房\n柜台只剩一张没有签字的单据。\n' + '她拒绝签字，要先核对箱内账本。'*30
    source2 = '第一章 外景\n' + '门外的雪落下来，他推开木门。'*30
    demo = page.evaluate("async base => (await import(base+'samples.mjs')).samples[0].text",base)
    page.locator('#screening-files').set_input_files([{'name':n+'.txt','mimeType':'text/plain','buffer':s.encode()} for n,s in [('甲',source1),('乙',source2),('样本',demo)]])
    expect(page.locator('#screening-count')).to_contain_text('3 / 3')
    page.locator('#selection-desk > summary').click()
    f = lambda key: page.locator('#selection-controls [data-field="'+key+'"]')
    btn = lambda text: page.get_by_role('button',name=text,exact=True)
    pick = lambda name: page.get_by_label('从来稿库选择').select_option(label=name)
    def add(name):
        pick(name); btn('加入本批').click()
    def form(name):
        f('name').fill(name); f('client').fill('QA-studio'); f('brief').fill('单景拍摄'); f('kind').select_option('live')
    def open_ledger():
        s=page.locator('#selection-controls details')
        if s.get_attribute('open') is None: s.locator('summary').click()
    def paid(order, receipt):
        open_ledger(); f('quote').fill('200'); f('quoteDecision').select_option('accepted')
        f('paid').fill('150'); f('order').fill(order); f('receipt').fill(receipt)
    def save_ok():
        btn('保存批次').click(); expect(page.locator('#selection-status')).to_have_text('已保存选片会批次。')
    form('第一批'); add('样本'); btn('保存批次').click()
    expect(page.locator('#selection-status')).to_contain_text('只能用于演练')
    page.once('dialog', lambda d:d.accept()); btn('移出本批').click()
    add('甲'); f('maxCost').fill('100'); f('cost').fill('120'); f('estimateSource').fill('演练估算')
    quote=page.get_by_label('改用编辑选定的连续原文',exact=True)
    quote.fill('她拒绝签字'); btn('定位并采用摘录').click()
    expect(page.locator('#selection-status')).to_contain_text('唯一定位')
    quote.fill('柜台只剩一张没有签字的单据。'); btn('定位并采用摘录').click()
    expect(page.locator('.selection-matrix')).to_contain_text('编辑选段')
    f('outcome').select_option('pick'); f('rank').fill('1'); f('fit').fill('柜台可复用')
    f('producer').select_option('more'); f('feedback').fill('需要核实场租'); f('source').fill('会01'); f('reading').select_option('independent')
    add('乙'); f('fit').fill('外景受限'); f('outcome').select_option('hold'); f('reviewNote').fill('抽查仍需外景')
    expect(page.locator('.selection-matrix')).to_contain_text('超限'); expect(page.locator('.selection-matrix')).to_contain_text('待估')
    paid('01','r1'); f('baseline').fill('50'); f('assisted').fill('60'); f('support').fill('15')
    f('timingNote').fill('模拟同等工作量'); f('comparable').check(); save_ok()
    expect(page.locator('.selection-ledger')).to_contain_text('-10'); expect(page.locator('.selection-ledger')).to_contain_text('其中复购 0')
    with page.expect_download() as download:
        btn('导出内部会议记录').click()
    report=Path(download.value.path()).read_text(encoding='utf-8-sig')
    assert '柜台可复用' in report and '超限' in report and '01' in report and '抽查仍需外景' in report and source1 not in report
    btn('新建批次').click(); form('第二批'); add('乙'); paid('02','r1'); btn('保存批次').click()
    expect(page.locator('#selection-status')).to_contain_text('已登记在另一批次')
    f('receipt').fill('r2'); save_ok(); expect(page.locator('.selection-ledger')).to_contain_text('其中复购 1')
    second=ctx.new_page(); second.goto(base+'#screening'); second.locator('#selection-desk > summary').click()
    second.locator('[data-field=brief]').fill('另一标签编辑'); second.get_by_role('button',name='保存批次',exact=True).click()
    expect(second.locator('#selection-status')).to_contain_text('已保存')
    f('brief').fill('保留我的草稿'); btn('保存批次').click()
    expect(page.locator('#selection-status')).to_contain_text('另一标签页'); expect(f('brief')).to_have_value('保留我的草稿')
    page.once('dialog',lambda d:d.accept()); btn('重载已存批次').click(); expect(f('brief')).to_have_value('另一标签编辑')
    page.get_by_label('选择批次',exact=True).select_option(label='第一批 · QA-studio')
    expect(f('fit')).to_have_value('柜台可复用')
    expect(page.locator('.selection-matrix')).to_contain_text('柜台只剩一张没有签字的单据。')
    btn('回查原文').click(); page.wait_for_url('**/#workbench')
    page.evaluate("location.hash='screening'"); page.wait_for_selector('#selection-controls')
    page.locator('#language').click(); expect(btn('Save batch')).to_be_visible()
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    expect(page.locator('.selection-matrix')).to_contain_text('Over cap')
    with page.expect_download() as download:
        btn('Export internal meeting record').click()
    assert 'Over cap' in Path(download.value.path()).read_text(encoding='utf-8-sig')
    assert not errors, errors
    print('PASS: import, sample isolation, comparison, references, payment proof, repeat orders, stale writes, export, narrow layout and English')
    b.close()
