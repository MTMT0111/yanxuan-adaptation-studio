"""Exercise private intake, platform preparation and bilingual feedback with one fictional manuscript."""
import argparse
import hashlib
import json
import os
import sys
from pathlib import Path
from shutil import copytree
from tempfile import TemporaryDirectory
from urllib.parse import urlencode

from playwright.sync_api import expect, sync_playwright


TITLE = '交班前的两张存根'
AUTHOR = '演练作者'
FIRST = """第一章 末班窗口
末班渡船还有七分钟开。售票员周荻卷起铁窗，窗外的小孩却把两张船票推回柜台。两张票的号码一样，一张盖着蓝章，另一张沾着锅底灰。周荻取出当晚的账册，蓝章旁边已经有人按过手印。
喇叭响了第一遍。孩子说奶奶还在对岸等药，空手上不了船。领班把印泥往她面前一推，要她先在差错单上签名。周荻抽回手，举起两张存根对着灯看，却没告诉孩子她看见了什么。"""
PASSAGE = '周荻把两张存根压在灯箱上。她将蓝票转过半圈，两条断线恰好接成了一只船锚。'
SECOND = """第二章 灯箱
领班按住广播键，等她报最后一张票的号码。柜台外，孩子把冷掉的药瓶藏进袖口。
""" + PASSAGE + """
她拉出作废票盒，找到压反的号码轮，把两张票和差错单一起推到领班面前。「票是我打的，人得先过江。」她写上自己的工号，当着领班的面把药递给了水手。
第二遍喇叭响时，水手举起药瓶。对岸的白围巾从栏杆后挥了两下。领班把差错单夹进账册，留下两张存根，让下一班的人来核对。"""
QUESTION = '两张同号票的异常由谁查明，药最后如何过江？'
ANSWER = '第二章灯箱前，周荻拼合断线、查出号码轮压反，并签工号把药交给水手。'
REASON = '两张存根在灯箱上接成船锚，拍到这个动作就能交代发现。'
ZH_READER = '渡口中文试读组（演练）'
EN_READER = 'Harbor English Readers (rehearsal)'
LOGLINE = 'A ferry clerk races the last crossing to explain two tickets with the same serial number.'
REVISION = 'Keep the anchor in a close-up so the ticket defect can be understood without dialogue.'
ZH_REPLY = '灯箱上的船锚能读清，同意进入单场试改。'
EN_REPLY = 'Show how the broken lines meet before the clerk hands over the medicine.'
EN_FINAL = 'The revised close-up answers the question. Proceed to a rehearsal read.'
TIKTOK_REFERENCE = 'https://support.tiktok.com/en/using-tiktok/exploring-videos/how-tiktok-recommends-content'


def upload(name, text):
    return {'name': name, 'mimeType': 'text/plain', 'buffer': text.encode('utf-8')}


def download(page, selector, destination):
    with page.expect_download() as pending:
        page.locator(selector).click()
    pending.value.save_as(destination)
    return destination.read_text(encoding='utf-8-sig')


def open_details(page, selector):
    item = page.locator(selector)
    if item.get_attribute('open') is None:
        item.locator(':scope > summary').click()
    return item


def read_received_file(browser, path):
    with browser.new_context() as context:
        page = context.new_page()
        page.set_content('<input type="file" aria-label="Received document">')
        field = page.get_by_label('Received document')
        field.set_input_files(path)
        return field.evaluate('input => input.files[0].text()')


def register(page, kind, previous=0, revision=None):
    page.locator('.coop-foot a').click()
    expect(page.locator('#decision-document')).to_have_value(kind)
    expect(page.locator('#decision-practice')).to_be_checked()
    if revision:
        page.locator('#decision-revision').fill(revision)
    page.locator('#decision-register').click()
    expect(page.locator('#decision-list pre')).to_have_count(previous + 1)


def feedback(page, version, stage, message, source):
    record = open_details(page, '#decision-list > details')
    record.get_by_label('反馈对应版本').select_option(str(version))
    record.get_by_label('制片决定').select_option(stage)
    record.get_by_label('制片原话或需要补充的证据').fill(message)
    record.get_by_label('反馈出处或任务编号').fill(source)
    record.get_by_label('反馈方式').select_option('independent')
    record.get_by_role('button', name='保存反馈').click()
    expect(page.locator('#decision-list')).to_contain_text(source)


def clearance(page, recipient):
    page.locator('#coop-buyer').fill(recipient)
    open_details(page, '#coop-reply')
    page.locator('#coop-reply-decision').select_option('pilot')
    page.locator('#coop-reply-scope').fill('演练用双语单场试读')
    page.locator('#coop-reply-reference').fill('虚构演练授权单 HARBOR-QA')
    page.locator('#coop-reply-recipient').fill(recipient)
    page.locator('#coop-rights').select_option('approved')


def pilot_fragment(channel, **extra):
    query = urlencode({'market': 'uk', 'channel': channel, 'route': 'development', **extra})
    return '#cooperation?' + query


def assert_cold_platform_handoff(browser, base):
    with browser.new_context(viewport={'width': 390, 'height': 840}) as context:
        page = context.new_page()
        page.goto(base + pilot_fragment('tiktok'))
        panel = page.locator('#overseas-platform-pilot')
        expect(panel).to_contain_text('先从项目库')
        expect(page.locator('#overseas-platform-apply')).to_be_disabled()
        page.locator('#language').click()
        expect(panel).to_contain_text('Open an acquisition proposal')
        expect(page).to_have_url(base + '?lang=en' + pilot_fragment('tiktok'))
        page.emulate_media(media='print')
        expect(panel).to_be_hidden()
        page.emulate_media(media='screen')

        page.locator('#coop-empty a[href="#workbench"]').click()
        expect(page.locator('#workbench')).to_be_visible()
        page.evaluate("location.hash = 'cooperation'")
        expect(panel).to_be_visible()
        page.evaluate("location.hash = 'global-desk'")
        expect(page.locator('#global-desk')).to_be_visible()
        page.evaluate("location.hash = 'cooperation'")
        expect(page.locator('#cooperation')).to_be_visible()
        expect(panel).to_be_hidden()

        page.evaluate('(fragment) => { location.hash = fragment; }', pilot_fragment('tiktok'))
        page.locator('#overseas-platform-dismiss').click()
        expect(page).to_have_url(base + '?lang=en#cooperation')
        expect(panel).to_be_hidden()


def apply_platform_handoff(page, base, folder):
    panel = page.locator('#overseas-platform-pilot')
    apply = page.locator('#overseas-platform-apply')
    position = page.locator('#coop-quote')
    recipient = page.locator('#coop-buyer')
    market = page.locator('#overseas-market')
    rights = page.locator('#coop-rights')
    preview = page.locator('#overseas-preview')
    original_position = position.input_value()

    page.evaluate('(fragment) => { location.hash = fragment; }', pilot_fragment('tiktok', note='PRIVATE_PILOT'))
    for item in (TITLE, '第二章', EN_READER):
        expect(panel).to_contain_text(item)
    expect(market).to_have_value('en-US')
    expect(rights).to_have_value('approved')
    expect(preview).not_to_contain_text('Discovery pilot')
    apply.click()
    expect(page).to_have_url(base + '#cooperation')
    expect(position).to_have_value(original_position)
    expect(recipient).to_have_value(EN_READER)
    expect(market).to_have_value('en-GB')
    expect(rights).to_have_value('pending')
    expect(preview).not_to_contain_text(PASSAGE)
    expect(preview).to_contain_text('Discovery pilot · TikTok')
    expect(preview).not_to_contain_text('PRIVATE_PILOT')
    pilot_task = download(page, '#overseas-task', folder / 'pilot-localization.txt')
    assert 'Discovery pilot · TikTok' in pilot_task and TIKTOK_REFERENCE in pilot_task
    assert 'two endings at similar lengths' in pilot_task
    assert all(private not in pilot_task for private in (PASSAGE, EN_READER, 'PRIVATE_PILOT'))

    page.emulate_media(media='print')
    expect(panel).to_be_hidden()
    page.emulate_media(media='screen')
    page.locator('#overseas-platform-remove').click()
    expect(preview).not_to_contain_text('Discovery pilot')
    page.evaluate('(fragment) => { location.hash = fragment; }', pilot_fragment('youtube'))
    apply.click()
    expect(preview).to_contain_text('Discovery pilot · YouTube Shorts')
    expect(preview).to_contain_text('using an action in one and a line of dialogue in the other')
    expect(preview).not_to_contain_text('TikTok')

    clearance(page, EN_READER)
    page.evaluate('(fragment) => { location.hash = fragment; }', pilot_fragment('tiktok'))
    apply.click()
    expect(rights).to_have_value('approved')
    expect(preview).to_contain_text('Discovery pilot · TikTok')
    expect(preview).to_contain_text(PASSAGE)
    recipient.fill('A separate recipient')
    expect(panel).to_be_hidden()
    expect(preview).not_to_contain_text(PASSAGE)
    recipient.fill(EN_READER)
    expect(panel).to_contain_text('TikTok')
    clearance(page, EN_READER)


def pause_exchange_setup(route):
    response = route.fetch()
    assert response.ok, response.status
    pause = 'await new Promise(resolve => { window.releaseAuthorDownloads = resolve; });\n'
    route.fulfill(content_type='text/javascript; charset=utf-8', body=pause + response.text())


def run(browser, base, folder):
    errors = []
    assert_cold_platform_handoff(browser, base)
    with browser.new_context(accept_downloads=True) as author:
        author_page = author.new_page()
        author_page.on('pageerror', lambda error: errors.append(str(error)))
        author_page.route('**/exchange-desk.js', pause_exchange_setup)
        author_page.goto(base + '#guide?role=author&genre=suspense&format=live-short&stage=serial&intent=private')
        guide = author_page.locator('#onboarding-guide')
        guide.get_by_role('link', name='带着条件去投稿').click()
        author_page.wait_for_function("typeof window.releaseAuthorDownloads === 'function'")
        expect(author_page.locator('#ex-private-download')).to_be_disabled()
        author_page.evaluate("() => { window.releaseAuthorDownloads(); delete window.releaseAuthorDownloads; }")
        expect(author_page.locator('#ex-private-download')).to_be_enabled()
        form = author_page.locator('#ex-submission-form')
        expect(form.locator('[name=genre]')).to_have_value('悬疑')
        expect(form.locator('[name=format]')).to_have_value('真人竖屏短剧')
        expect(form.locator('[name=shareConsent]')).not_to_be_checked()
        form.locator('[name=title]').fill(TITLE)
        form.locator('[name=authorAlias]').fill(AUTHOR)
        author_page.locator('#ex-manuscript').set_input_files(upload(TITLE + '.txt', FIRST))
        packet_file = folder / 'author-submission.json'
        packet = json.loads(download(author_page, '#ex-private-download', packet_file))
        assert packet['text'] == FIRST and packet['submission']['authorAlias'] == AUTHOR
        assert json.loads(download(author_page, '#ex-private-download', packet_file)) == packet

    with browser.new_context(accept_downloads=True) as editor:
        page = editor.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(base + '#screening')
        expect(page.locator('#screening-brief-preview')).to_be_attached()
        with page.expect_file_chooser() as manuscript_picker:
            page.locator('#screening-import').click()
        manuscript_picker.value.set_files(packet_file)
        expect(page.locator('#screening-title')).to_contain_text(TITLE)
        page.locator('#screening-origin').select_option('other')
        page.locator('#screening-scope').select_option('opening')
        page.locator('#screening-decision').select_option('insufficient')
        page.locator('#screening-reason').fill('第一章只见重复票号，尚未看到处置。')
        page.locator('#screening-requestPassage').fill('第二章灯箱核票至交药的经过。')
        page.locator('#screening-verifyQuestion').fill(QUESTION)
        page.locator('#screening-save').click()
        expect(page.locator('#screening-supplement-file')).to_be_visible()
        desktop_size = page.viewport_size
        page.set_viewport_size({'width': 390, 'height': 850})
        page.locator('#screening-brief-preview').click()
        request_path = folder / 'material-request.txt'
        internal = download(page, '#screening-brief-download', folder / 'editor-material-request.txt')
        assert '第一章只见重复票号，尚未看到处置。' in internal
        download(page, '#screening-author-request-download', request_path)
        request_text = read_received_file(browser, request_path)
        assert all(s in request_text for s in (TITLE, QUESTION, packet['submission']['id'], '第二章灯箱核票至交药的经过。'))
        assert FIRST not in request_text and '第一章只见重复票号，尚未看到处置。' not in request_text
        bounds = page.locator('#screening-author-request-download').bounding_box()
        assert bounds and 0 <= bounds['x'] and bounds['x'] + bounds['width'] <= 390
        page.locator('#screening-brief-dialog').get_by_role('button', name='关闭').click()
        page.set_viewport_size(desktop_size)
        page.reload()
        chapter_file = folder / 'chapter-2.txt'
        chapter_file.write_bytes(SECOND.encode())
        page.locator('#screening-supplement-file').set_input_files(chapter_file)
        page.locator('#screening-supplement-import').click()
        expect(page.locator('#screening-revision-history')).to_contain_text(QUESTION)
        expect(page.locator('#screening-decision')).to_have_value('pending')
        page.locator('#screening-scope').select_option('complete')
        page.locator('#screening-decision').select_option('shortlist')
        page.locator('#screening-reason').fill(ANSWER)
        page.locator('#screening-save').click()
        expect(page.locator('#screening-revision-history')).to_contain_text(ANSWER)
        page.reload()
        expect(page.locator('#screening-revision-history')).to_contain_text(ANSWER)
        rows = page.evaluate("""async base => {
          const {listScreeningCandidates} = await import(base+'screening-intake.mjs');
          const {getProject} = await import(base+'project-store.js');
          const rows = await listScreeningCandidates({includeSuperseded:true});
          return Promise.all(rows.map(async r => ({...r,text:(await getProject(r.projectId)).text})));
        }""", base)
        assert len(rows) == 2
        old, new = sorted(rows, key=lambda r: r.get('versionNumber', 1))
        assert old['nextVersionId'] == new['projectId'] and new['parentProjectId'] == old['projectId']
        assert old['submission'] == new['submission'] == packet['submission']
        assert old['text'] == FIRST and new['text'] == FIRST + '\n\n' + SECOND
        assert old['fingerprint'] == hashlib.sha256(FIRST.encode()).hexdigest()
        assert new['fingerprint'] == hashlib.sha256((FIRST + '\n\n' + SECOND).encode()).hexdigest()
        assert new['requestReview']['reason'] == ANSWER and new['previousRequest']['verifyQuestion'] == QUESTION
        print('PASS author handoff, linked supplement and persisted re-review', flush=True)

        open_details(page, '#screening-more').locator('a[href="#scene-review"]').click()
        expect(page.locator('#scene-source')).to_have_value(new['projectId'])
        page.locator('#scene-sample').click()
        expect(page.locator('#scene-source')).to_have_value('sample')
        page.locator('#scene-files').set_input_files(upload(TITLE + '.txt', FIRST))
        expect(page.locator('#scene-source')).to_have_value(new['projectId'])
        expect(page.locator('#ballot-chapter option')).to_have_count(2)
        for slot, excerpt, note in [('A', PASSAGE, REASON), ('B', '她写上自己的工号，当着领班的面把药递给了水手。', '承担责任与交药发生在同一动作。')]:
            page.locator('#ballot-slot').select_option(slot)
            page.locator('#ballot-chapter').select_option(index=1)
            page.locator('#ballot-source').evaluate("""(el, quote) => {
              const start = el.value.indexOf(quote);
              if (start < 0) throw Error('Scene is absent from this chapter');
              el.setSelectionRange(start, start + quote.length);
            }""", excerpt)
            page.locator('#ballot-capture').click()
            page.locator('#ballot-reason').fill(note)
            page.locator('#ballot-save').click()
            expect(page.locator('#ballot-progress')).to_contain_text('1 / 2' if slot == 'A' else '2 / 2')
        page.locator('#ballot-reveal').click()
        page.locator('#ballot-adopt-A').click()
        expect(page.locator('#coop-content')).to_be_visible()
        page.locator('#cooperation a[href="#workbench"]').first.click()
        page.locator('#overview-view').click()
        open_details(page, '#assessment-details')
        page.locator('#assessment-decision').select_option('pilot')
        page.locator('#assessment-chapter').select_option('chapter-2')
        page.locator('#assessment-reason').fill(REASON)
        page.locator('#assessment-risk').fill('围读时核实观众能否从特写看懂票号错误。')
        page.go_back()
        expect(page.locator('#coop-content')).to_be_visible()
        page.locator('.coop-foot a').click()
        page.locator('#decision-practice').uncheck()
        expect(page.locator('#decision-register')).to_be_disabled()
        page.locator('#decision-practice').check()
        page.locator('#decisions a[href="#cooperation"]').click()
        page.locator('#coop-format').select_option('真人竖屏短剧')
        page.locator('#coop-buyer').fill(ZH_READER)
        expect(page.locator('#coop-rights')).to_be_disabled()
        expect(page.locator('#coop-letter')).not_to_contain_text(PASSAGE)
        open_details(page, '#overseas-desk')
        expect(page.locator('#overseas-preview')).not_to_contain_text(PASSAGE)
        page.evaluate('window.print = () => {}')
        page.locator('#coop-print').click()
        page.locator('.coop-foot a').click()
        expect(page.locator('#decision-register')).to_be_disabled()
        page.locator('#decisions a[href="#cooperation"]').click()
        clearance(page, ZH_READER)
        zh = download(page, '#coop-export', folder / 'zh-brief.txt')
        assert zh == read_received_file(browser, folder / 'zh-brief.txt')
        assert all(s in zh for s in (PASSAGE, ZH_READER, REASON, '建议试改', '真人竖屏短剧'))
        register(page, 'proposal')
        feedback(page, 1, 'agreed', ZH_REPLY, 'QA-ZH-01')
        page.locator('#decisions a[href="#cooperation"]').click()
        page.locator('#coop-buyer').fill(EN_READER)
        expect(page.locator('#coop-rights')).to_be_disabled()
        expect(page.locator('#overseas-preview')).not_to_contain_text(PASSAGE)
        clearance(page, EN_READER)
        open_details(page, '#overseas-desk')
        apply_platform_handoff(page, base, folder)
        print('PASS exact passage and reader, YouTube/TikTok trials, locale clearance and quote-free task', flush=True)
        page.locator('#overseas-logline').fill(LOGLINE)
        page.locator('#overseas-rationale').fill('The physical match makes the discovery visible on camera.')
        page.locator('#overseas-localization').fill('Retain the ferry counter and the printed anchor.')
        en = download(page, '#overseas-download', folder / 'en-brief.txt')
        assert en == read_received_file(browser, folder / 'en-brief.txt')
        assert all(s in en for s in (PASSAGE, EN_READER, LOGLINE, 'Pilot the selected scene', 'Discovery pilot · TikTok', TIKTOK_REFERENCE))
        register(page, 'international', previous=1)
        feedback(page, 2, 'evidence', EN_REPLY, 'QA-EN-01')
        page.locator('#decisions a[href="#cooperation"]').click()
        page.locator('#overseas-localization').fill(REVISION)
        page.locator('.coop-foot a').click()
        expect(page.locator('#decision-register')).to_be_disabled()
        page.locator('#decisions a[href="#cooperation"]').click()
        revised = download(page, '#overseas-download', folder / 'en-brief-revised.txt')
        assert revised == read_received_file(browser, folder / 'en-brief-revised.txt')
        assert REVISION in revised and REVISION not in en
        assert page.locator('#project-select').input_value() == new['projectId']
        page.locator('#cooperation [data-project-action="save"]').click()
        expect(page.locator('#cooperation [data-project-status]')).to_have_text('项目已保存在此浏览器。')
        register(page, 'international', previous=2, revision='按 QA-EN-01 补充船锚特写。')
        feedback(page, 3, 'agreed', EN_FINAL, 'QA-EN-02')
        page.reload()
        expect(page.locator('#decision-list')).to_contain_text('QA-EN-02')
        expect(page.locator('#decision-metric')).to_contain_text('实际送审 0 份')
        expect(page.locator('#decision-metric')).to_contain_text('演练 1 份')
        ledger = json.loads(download(page, '#decision-export', folder / 'feedback.json'))
        assert len(ledger['records']) == 1
        record = ledger['records'][0]
        assert record['practice'] is True and new['fingerprint'] in record['id']
        copies = [e for e in record['events'] if e['stage'] == 'submitted']
        replies = [e for e in record['events'] if e['stage'] != 'submitted']
        assert [c['version'] for c in copies] == [1, 2, 3]
        assert [c['brief']['text'] for c in copies] == [zh, en, revised]
        assert [c['brief']['recipient'] for c in copies] == [ZH_READER, EN_READER, EN_READER]
        assert [c['brief']['documentKind'] for c in copies] == ['proposal', 'international', 'international']
        assert [c['brief']['locale'] for c in copies] == ['zh-CN', 'en-GB', 'en-GB']
        assert copies[2]['reference'] == '按 QA-EN-01 补充船锚特写。'
        assert [r['stage'] for r in replies] == ['agreed', 'evidence', 'agreed']
        assert [(e['version'], e['feedback'], e['reference']) for e in replies] == [
            (1, ZH_REPLY, 'QA-ZH-01'), (2, EN_REPLY, 'QA-EN-01'), (3, EN_FINAL, 'QA-EN-02')]
        for delivery in copies:
            brief = delivery['brief']
            assert brief['projectId'] == new['projectId'] and brief['chapterId'] == 'chapter-2'
            assert new['text'][brief['start']:brief['end']] == PASSAGE
            assert brief['ballot']['slot'] == 'A' and brief['ballot']['reason'] == REASON
        page.locator('#decisions a[href="#cooperation"]').click()
        page.locator('#project-select').select_option(new['projectId'])
        expect(page.locator('#overseas-platform-pilot')).to_contain_text('TikTok')
        expect(page.locator('#overseas-market')).to_have_value('en-GB')
        expect(page.locator('#overseas-localization')).to_have_value(REVISION)
        assert not errors, errors
        print('PASS two ballots, adopted passage, three matching files and three version-bound responses after reload', flush=True)
        receipt = {
            'scope': '本地浏览器演练。故事、编辑、收件方、授权和反馈为 AI 编写的测试数据。未公开投稿或向外部发送。',
            'title': TITLE, 'authorSubmission': old['submission'],
            'originalProjectId': old['projectId'], 'revisedProjectId': new['projectId'],
            'originalTextSHA256': old['fingerprint'], 'revisedTextSHA256': new['fingerprint'],
            'request': new['previousRequest']['verifyQuestion'], 'review': new['requestReview'],
            'materialRequestFile': request_path.name,
            'adoptedBallot': copies[0]['brief']['ballot'], 'passage': PASSAGE,
            'platformPilot': {'channel': 'TikTok', 'locale': 'en-GB', 'taskFile': 'pilot-localization.txt'},
            'deliveries': [{'version': c['version'], 'recipient': c['brief']['recipient'],
                            'file': f, 'fileSHA256': hashlib.sha256((folder / f).read_bytes()).hexdigest(),
                            'feedbackRef': r['reference']} for c, r, f in zip(copies, replies,
                            ['zh-brief.txt', 'en-brief.txt', 'en-brief-revised.txt'])],
            'browser': browser.version, 'verifiedAfterReload': True,
        }
        (folder / 'receipt.json').write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', nargs='?', default='http://127.0.0.1:4175/')
    parser.add_argument('--output', type=Path, help='Save the verified fictional case to a new directory')
    args = parser.parse_args()
    with TemporaryDirectory() as temp, sync_playwright() as playwright:
        channel = os.getenv('PLAYWRIGHT_CHANNEL', 'msedge' if sys.platform == 'win32' else None)
        browser = playwright.chromium.launch(channel=channel, headless=True)
        run(browser, args.base.rstrip('/') + '/', Path(temp))
        browser.close()
        if args.output:
            copytree(temp, args.output)
