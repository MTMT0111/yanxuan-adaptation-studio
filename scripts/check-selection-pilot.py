"""Exercise batch selection in an isolated Playwright context against a running app."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:4175/'


def open_selection_desk(page):
    for selector in ('#screening-more', '#selection-desk'):
        section = page.locator(selector)
        if section.get_attribute('open') is None:
            section.locator('> summary').click()


with sync_playwright() as p:
    b = p.chromium.launch(channel=os.environ.get('PLAYWRIGHT_CHANNEL', 'msedge'), headless=True)
    ctx = b.new_context(accept_downloads=True)
    errors = []
    def seed_library(context, prior_store=None):
        legacy = context.new_page()
        legacy.route('**/upgrade-seed', lambda route: route.fulfill(body='<html></html>',content_type='text/html'))
        legacy.goto(base + 'upgrade-seed')
        legacy.evaluate("""async priorStore => {
      const name='yanxuan-adaptation-projects';
      await new Promise((ok,fail) => {
        const r=indexedDB.open(name,priorStore ? 3 : 2);
        r.onupgradeneeded=()=>{
          const db=r.result;
          db.createObjectStore('projects',{keyPath:'id'});
          db.createObjectStore('catalog',{keyPath:'id'}).add({id:'legacy',name:'Legacy',updatedAt:'2001'});
          const s=db.createObjectStore('screening',{keyPath:'projectId'});
          s.createIndex('fingerprint','fingerprint',{unique:true});
          if (priorStore) db.createObjectStore(priorStore,{keyPath:'id'}).add({id:'prior-record'});
        };
        r.onsuccess=()=>{r.result.close();ok()};r.onerror=fail;
      });
    }""", prior_store)
        return legacy

    for prior_store in ['buyerBriefs', 'selectionBatches']:
        with b.new_context() as migration:
            probe = seed_library(migration, prior_store)
            ids = probe.evaluate("""async base => {
                const store = await import(base+'project-store.js');
                return Promise.all([store.listBuyerBriefs(),store.listSelectionBatches()])
                    .then(tables => tables.map(rows => rows.map(row => row.id)));
            }""",base)
            assert ids == ([['prior-record'],[]] if prior_store == 'buyerBriefs' else [[],['prior-record']]), ids
    print('both v3 layouts retained the original record and acquired the missing store')
    seed_library(ctx)
    page = ctx.new_page(); page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base+'#screening')
    expect(page.locator('#screening-count')).to_contain_text('0 / 0', timeout=15000)
    assert page.evaluate("async base => (await (await import(base+'project-store.js')).listProjects()).some(x=>x.id==='legacy')",base)
    print('migration retained v2 catalog')
    scene1 = '柜台只剩一张没有签字的单据。'
    scene2 = '库房打烊之后，守夜人打开最后一只箱子。' + '旧账本上记着谁来过。'*18 + '末页留下了第二把钥匙。'
    source1 = '第一章 库房\n' + scene1 + '\n' + '她拒绝签字，要先核对箱内账本。'*30 + '\n' + scene2
    source2 = '第一章 外景\n' + '门外的雪落下来，他推开木门。'*30
    demo = page.evaluate("async base => (await import(base+'samples.mjs')).samples[0].text",base)
    with page.expect_file_chooser() as picker:
        page.locator('#screening-import').click()
    picker.value.set_files([{'name':n+'.txt','mimeType':'text/plain','buffer':s.encode()} for n,s in [('甲',source1),('乙',source2),('样本',demo)]])
    expect(page.locator('#screening-count')).to_contain_text('3 / 3')
    open_selection_desk(page)
    f = lambda key: page.locator('#selection-controls [data-field="'+key+'"]')
    btn = lambda text: page.get_by_role('button',name=text,exact=True)
    pick = lambda name: page.get_by_label('从来稿库选择').select_option(label=name)
    def add(name):
        pick(name); btn('加入本批').click()
    def form(name):
        open_ledger()
        f('name').fill(name); f('client').fill('QA-studio'); f('brief').fill('单景拍摄'); f('kind').select_option('live')
    def open_ledger():
        s=page.locator('#selection-controls details:has([data-field="client"])')
        if s.get_attribute('open') is None: s.locator('summary').click()
    def paid(order, receipt):
        open_ledger(); f('quote').fill('200'); f('quoteDecision').select_option('accepted')
        f('paid').fill('150'); f('order').fill(order); f('receipt').fill(receipt)
    def save_ok():
        btn('保存批次').click(); expect(page.locator('#selection-status')).to_have_text('已保存选片会批次。')
    form('第一批'); add('样本'); btn('保存批次').click()
    expect(page.locator('#selection-status')).to_contain_text('只能用于演练')
    page.once('dialog', lambda d:d.accept()); btn('移出本批').click()
    add('甲')
    expect(f('cost')).not_to_be_visible(); expect(f('producer')).to_have_count(0)
    f('outcome').select_option('pick'); expect(f('rank')).to_have_value('1')
    page.get_by_text('制作资源上限',exact=True).click()
    f('maxCost').fill('100'); f('cost').fill('120'); f('estimateSource').fill('演练估算')
    expect(page.locator('.selection-resource')).to_contain_text('超限')
    quote=page.get_by_label('改用编辑选定的连续原文',exact=True)
    quote.fill('她拒绝签字'); btn('定位并采用摘录').click()
    expect(page.locator('#selection-status')).to_contain_text('唯一定位')
    quote.fill(scene2); btn('定位并采用摘录').click()
    expect(page.locator('.selection-matrix')).to_contain_text('编辑选段')
    f('fit').fill('柜台可复用')
    add('乙'); f('fit').fill('外景受限'); f('outcome').select_option('hold')
    page.get_by_text('编辑复核与抽查',exact=True).click(); f('reviewNote').fill('抽查仍需外景')
    expect(page.locator('.selection-matrix th')).to_have_count(3)
    paid('01','r1'); f('baseline').fill('50'); f('assisted').fill('60'); f('support').fill('15')
    f('timingNote').fill('模拟同等工作量'); f('comparable').check(); save_ok()
    expect(page.locator('.selection-ledger')).to_contain_text('-10'); expect(page.locator('.selection-ledger')).to_contain_text('其中复购 0')
    with page.expect_download() as download:
        btn('导出内部会议记录').click()
    report=Path(download.value.path()).read_text(encoding='utf-8-sig')
    assert all(word in report for word in ['柜台可复用','超限','尚无版本化送审记录','抽查仍需外景']) and source1 not in report, report
    btn('新建批次').click(); form('第二批'); add('乙'); paid('02','r1'); btn('保存批次').click()
    expect(page.locator('#selection-status')).to_contain_text('已登记在另一批次')
    f('receipt').fill('r2'); save_ok(); expect(page.locator('.selection-ledger')).to_contain_text('其中复购 1')
    second=ctx.new_page(); second.goto(base+'#screening'); open_selection_desk(second)
    second.locator('[data-field=brief]').fill('另一标签编辑'); second.get_by_role('button',name='保存批次',exact=True).click()
    expect(second.locator('#selection-status')).to_contain_text('已保存')
    f('brief').fill('保留我的草稿'); btn('保存批次').click()
    expect(page.locator('#selection-status')).to_contain_text('另一标签页'); expect(f('brief')).to_have_value('保留我的草稿')
    page.once('dialog',lambda d:d.accept()); btn('重载已存批次').click(); expect(f('brief')).to_have_value('另一标签编辑')
    page.get_by_label('选择批次',exact=True).select_option(label='第一批 · QA-studio')
    expect(f('fit')).to_have_value('柜台可复用')
    expect(page.locator('.selection-matrix')).to_contain_text(scene2)
    btn('回查原文').click(); page.wait_for_url('**/#workbench')
    page.evaluate("location.hash='screening'"); page.wait_for_selector('#selection-controls')
    btn('用本段起草采购简报').click(); page.wait_for_url('**/#cooperation')
    letter = page.locator('#coop-letter')
    expect(letter).to_contain_text('柜台可复用'); expect(letter).to_contain_text('单景拍摄')
    expect(letter).to_contain_text('估算 120 / 上限 100'); expect(letter).not_to_contain_text(scene1)
    expect(letter.locator('blockquote')).to_have_count(0)
    page.locator('#coop-buyer').fill('演练制片组')
    expect(page.locator('#coop-rights')).to_be_disabled()
    with page.expect_download() as withheld:
        page.locator('#coop-export').click()
    assert scene2 not in Path(withheld.value.path()).read_text(encoding='utf-8-sig')
    page.locator('#coop-reply > summary').click()
    page.locator('#coop-reply-decision').select_option('pilot')
    page.locator('#coop-reply-scope').fill('内部单场试做')
    page.locator('#coop-reply-reference').fill('演练授权记录')
    page.locator('#coop-reply-recipient').fill('其他接收方'); expect(page.locator('#coop-rights')).to_be_disabled()
    page.locator('#coop-reply-recipient').fill('演练制片组')
    page.locator('#coop-rights').select_option('approved')
    expect(letter.locator('blockquote')).to_have_text(scene2)
    with page.expect_download() as authorized:
        page.locator('#coop-export').click()
    v1_text = Path(authorized.value.path()).read_text(encoding='utf-8-sig')
    assert scene2 in v1_text and scene1 not in v1_text
    page.locator('.coop-foot a').click()
    register = page.locator('#decision-register'); register.click()
    expect(page.locator('#decision-status')).to_contain_text('已登记实际送审')
    def respond(version, stage, words, source):
        record = page.locator('#decision-list > details').first
        if record.get_attribute('open') is None: record.locator(':scope > summary').click()
        record.get_by_label('反馈对应版本').select_option(version)
        record.get_by_label('制片决定').select_option(stage)
        record.get_by_label('制片原话或需要补充的证据').fill(words)
        record.get_by_label('反馈出处或任务编号').fill(source)
        record.get_by_label('反馈方式').select_option('independent')
        record.get_by_role('button',name='保存反馈').click()
        expect(page.locator('#decision-list')).to_contain_text(words)
    respond('1','evidence','需要核实场租','会01')
    page.locator('#decisions a[href="#cooperation"]').click()
    page.locator('#coop-editor').fill('场地方已提供排练档期')
    with page.expect_download():
        page.locator('#coop-export').click()
    page.locator('.coop-foot a').click(); register.click()
    expect(page.locator('#decision-status')).to_contain_text('补证依据')
    page.locator('#decision-revision').fill('根据场地档期补充说明'); register.click()
    expect(page.locator('#decision-status')).to_contain_text('已登记实际送审')
    respond('2','agreed','档期合适，同意试做','会02')
    page.locator('#decision-return').click()
    expect(page.locator('.selection-editor')).to_contain_text('需要核实场租')
    expect(page.locator('.selection-editor')).to_contain_text('档期合适，同意试做')
    btn('查看送审正文与登记反馈').click()
    history = page.locator('#decision-list > details').first
    expect(history).to_have_attribute('open','')
    copies = history.locator('pre')
    assert copies.nth(0).text_content() == v1_text
    assert '场地方已提供排练档期' in copies.nth(1).text_content()
    page.reload(); expect(page.locator('#decision-list')).to_contain_text('会02')
    page.evaluate("location.hash='screening'")
    open_selection_desk(page)
    page.get_by_label('选择批次',exact=True).select_option(label='第一批 · QA-studio')
    expect(page.locator('.selection-editor')).to_contain_text('根据场地档期补充说明')
    expect(f('kind')).to_be_disabled()
    expect(btn('移出本批')).to_be_disabled()
    protected = page.evaluate("""async base => {
      const {listSelectionBatches,saveSelectionBatch,registerSelectionSubmission}=await import(base+'project-store.js');
      const {listSelectionSubmissions}=await import(base+'submission-history.mjs');
      const record=(await listSelectionSubmissions()).find(r=>!r.practice);
      const batch=(await listSelectionBatches()).find(b=>b.id===record.selection.batchId);
      const withoutEntry=batch.entries.filter(e=>e.projectId!==record.selection.projectId);
      const changed=await Promise.allSettled([
        saveSelectionBatch({...batch,kind:'practice'}),
        saveSelectionBatch({...batch,entries:withoutEntry}),
        registerSelectionSubmission({...record.selection,projectId:'removed-project'},false,()=>{throw Error('unexpected write')})
      ]);
      return changed.map(r=>r.reason?.message);
    }""", base)
    assert protected == ['selectionHistory'] * 3
    page.locator('#language').click(); expect(btn('Save batch')).to_be_visible()
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    expect(page.locator('.selection-resource')).to_contain_text('Over cap')
    with page.expect_download() as download:
        btn('Export internal meeting record').click()
    exported = Path(download.value.path()).read_text(encoding='utf-8-sig')
    assert all(word in exported for word in ['Over cap','V1','V2','会01','会02','根据场地档期补充说明'])
    page.locator('#language').click()
    btn('新建批次').click(); f('name').fill('黑客松演练'); f('brief').fill('同一室内试做')
    add('样本'); f('outcome').select_option('pick'); f('fit').fill('道具可复用')
    btn('用本段起草采购简报').click(); page.wait_for_url('**/#cooperation')
    page.locator('#coop-toggle').click(); page.locator('#coop-buyer').fill('演练读者')
    page.locator('#coop-show-preview').click()
    with page.expect_download():
        page.locator('#coop-export').click()
    page.locator('.coop-foot a').click()
    expect(page.locator('#decision-practice')).to_be_checked()
    expect(page.locator('#decision-practice')).to_be_disabled()
    register.click(); expect(page.locator('#decision-status')).to_contain_text('已登记演练')
    page.locator('#decision-return').click()
    expect(f('name')).to_have_value('黑客松演练')
    expect(page.locator('.selection-editor')).to_contain_text('V1')
    race = page.evaluate("""async base => {
      const {listSelectionBatches,saveSelectionBatch,registerSelectionSubmission}=await import(base+'project-store.js');
      const {submissionRecords,listSelectionSubmissions}=await import(base+'submission-history.mjs');
      const reference=(await listSelectionSubmissions()).find(r=>!r.practice);
      const source=(await listSelectionBatches()).find(b=>b.id===reference.selection.batchId);
      const entry=source.entries.find(e=>e.projectId===reference.selection.projectId);
      const copy=await saveSelectionBatch({...source,id:crypto.randomUUID(),revision:0,paid:'',entries:[entry]});
      const selection={...reference.selection,batchId:copy.id};
      let acquired,release;
      const inProgress=new Promise(resolve=>acquired=resolve), resume=new Promise(resolve=>release=resolve);
      const registering=registerSelectionSubmission(selection,false,async()=>{
        acquired(); await resume;
        await submissionRecords('readwrite',s=>s.add({...reference,id:crypto.randomUUID(),selection}));
      });
      await inProgress;
      const removing=saveSelectionBatch({...copy,entries:[]}).then(()=>'removed',e=>e.message);
      release(); await registering;
      return removing;
    }""", base)
    assert race == 'selectionHistory'
    assert not errors, errors
    print('PASS: fast screening, exact second scene, rights-gated export, two submission versions, feedback history, reload, rehearsal without client, legacy pilot flows, mobile and English')
    b.close()
