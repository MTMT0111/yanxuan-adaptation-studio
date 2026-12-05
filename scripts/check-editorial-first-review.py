"""Check the editorial review, evidence exports, and Zhihu source release paths."""

import os
import re
import sys
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright


BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4175/").rstrip("/") + "/"


def read_download(page, button):
    with page.expect_download(timeout=12000) as download:
        button.click()
    return Path(download.value.path()).read_text(encoding="utf-8-sig")


def check_first_review(page):
    page.goto(BASE, wait_until="domcontentloaded")
    # Both the home search controller and the catalogue render their controls at startup.
    expect(page.locator('#feature-selector button[aria-pressed="true"]')).to_be_attached()
    expect(page.locator("#shelf-query")).to_be_attached()
    if page.locator("#market-search-toggle").is_visible():
        page.locator("#market-search-toggle").click()
    page.locator("#market-query").fill("为有暗香来")
    page.locator("#market-query").press("Enter")
    expect(page.locator("#shelf-query")).to_have_value("为有暗香来")
    expect(page.locator('.shelf-card-link[href="#exchange-ref-scent-of-time"]')).to_be_visible()
    assert parse_qs(urlsplit(page.url).query).get("shelfQuery") == ["为有暗香来"]
    page.locator(".wordmark").click()
    page.locator("#first-review-start").click()
    expect(page.locator("#first-review")).to_be_visible()
    expect(page).to_have_url(re.compile(r"#first-review$"))
    passage = page.locator("#first-review-passage")
    expect(passage).to_be_visible()
    assert passage.locator("option").count() > 1
    passage.select_option(index=0)
    chapter = page.locator("#first-review-source").inner_text().strip()
    quote = page.locator("#first-review-quote").inner_text().strip()
    assert "多出来的票根" in chapter
    assert "林芮没接笔" in quote

    decision = "建议进入试改"
    reason = "编辑演练：先拍柜台上的签字选择，再核对证物。"
    question = "观众能否在对话之前看懂她拒绝签字的原因？"
    page.locator("#first-review-decision").select_option(label=decision)
    page.locator("#first-review-reason").fill(reason)
    page.locator("#first-review-check").fill(question)
    passage.select_option(index=1)
    second_quote = page.locator("#first-review-quote").inner_text()
    expect(page.locator("#first-review-reason")).to_have_value("")
    page.locator("#first-review-decision").select_option("hold")
    page.locator("#first-review-reason").fill("先确认两份记录是否是同一时段。")
    page.reload(wait_until="domcontentloaded")
    expect(passage).to_have_value("1")
    expect(page.locator("#first-review-quote")).to_have_text(second_quote)
    expect(page.locator("#first-review-decision")).to_have_value("hold")
    expect(page.locator("#first-review-reason")).to_have_value("先确认两份记录是否是同一时段。")
    expect(page.locator("#first-review-check")).to_have_value("")
    passage.select_option(index=0)
    expect(page.locator("#first-review-decision")).to_have_value("pilot")
    expect(page.locator("#first-review-reason")).to_have_value(reason)
    expect(page.locator("#first-review-check")).to_have_value(question)
    report = read_download(page, page.locator("#first-review-download"))
    for text in ("末场放映", "多出来的票根", quote, decision, reason, question):
        assert text in report, (text, report)
    offsets = re.search(r"UTF-16.*\[(\d+),\s*(\d+)\)", report)
    assert offsets, report
    manuscript = page.evaluate(
        """async () => {
            const {samples} = await import(new URL('./samples.mjs', document.baseURI));
            return samples.find(sample => sample.id === 'final-screening').text;
        }"""
    )
    start, end = map(int, offsets.groups())
    assert manuscript.encode("utf-16-le")[2 * start:2 * end].decode("utf-16-le") == quote

    page.locator('.first-review-footer a[href="#international-example"]').click()
    expect(page.locator("#international-example-title")).to_have_text("英文采购简报实例")
    expect(page.locator("#international-example-text")).to_contain_text("What would she be agreeing to if she signed?")

    page.goto(BASE + "#screening", wait_until="domcontentloaded")
    page.locator('#screening-empty a[href="#first-review"]').click()
    expect(page.locator("#first-review-reason")).to_have_value(reason)


    passage.select_option(label="第四章 · 被遮住的验收表")
    selected_quote = page.locator("#first-review-quote").inner_text().strip()
    selected_chapter = page.locator("#first-review-source").inner_text().strip()
    later_reason = "先拍露出验收表的一角，让观众自己核对日期。"
    later_question = "看片时问观众先留意到哪一行？"
    page.locator("#first-review-decision").select_option("revise")
    page.locator("#first-review-reason").fill(later_reason)
    page.locator("#first-review-check").fill(later_question)
    page.locator("#first-review-continue").click()
    expect(page).to_have_url(re.compile(r"#workbench/sample-review$"))
    expect(page.locator("#first-review-workbench-editor")).to_be_visible()
    expect(page.locator("#first-review-workbench-quote")).to_have_text(selected_quote)
    expect(page.locator("#first-review-reason")).to_have_value(later_reason)
    expect(page.locator("#first-review-check")).to_have_value(later_question)
    expect(page.locator("#first-review-decision")).to_have_value("revise")
    page.locator("#first-review-workbench-locate").click()
    expect(page.locator("#chapter-view")).to_have_attribute("aria-pressed", "true")
    assert page.locator("#chapter-title").inner_text() in selected_chapter
    selected_in_manuscript = page.locator("#story").evaluate(
        "(field) => field.value.slice(field.selectionStart, field.selectionEnd)"
    )
    assert selected_in_manuscript == selected_quote
    edited_reason = later_reason + " 再切到人物反应。"
    page.locator("#first-review-reason").fill(edited_reason)
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#first-review-workbench-quote")).to_have_text(selected_quote)
    expect(page.locator("#first-review-reason")).to_have_value(edited_reason)
    expect(page.locator("#first-review-check")).to_have_value(later_question)
    page.goto(BASE + "#first-review", wait_until="domcontentloaded")
    expect(page.locator("#first-review-source")).to_have_text(selected_chapter)
    expect(page.locator("#first-review-reason")).to_have_value(edited_reason)
    passage.select_option(index=0)
    expect(page.locator("#first-review-reason")).to_have_value(reason)


def open_empty_screening(page):
    page.goto(BASE + "#screening", wait_until="domcontentloaded")
    expect(page.locator("#screening-count")).to_contain_text("0 / 0", timeout=15000)


def import_files(page, files):
    with page.expect_file_chooser() as chooser:
        page.locator("#screening-import").click()
    chooser.value.set_files(files)


def check_import_selection(page):
    open_empty_screening(page)

    def manuscript(title):
        text = "第一章 柜台\n" + (title + "里的柜台前，她把纸推开。") * 18
        return {"name": title + ".txt", "mimeType": "text/plain", "buffer": text.encode()}

    old, new = manuscript("旧稿"), manuscript("新稿")
    title = page.locator("#screening-title")
    rationale = page.locator("#screening-reason")
    import_files(page, old)
    expect(title).to_have_text("旧稿")
    rationale.fill("留在旧稿上的未完意见。")
    page.locator("#screening-search").fill("旧稿")
    import_files(page, [old, new])
    expect(title).to_have_text("新稿")
    expect(page.locator("#screening-status")).to_contain_text("已有 1 篇")
    expect(page.locator("#screening-status")).to_contain_text("已清除筛选")
    expect(rationale).to_have_value("")
    page.locator("#screening-decision").select_option("hold")
    rationale.fill("要核对新稿里的柜台动作。")
    page.locator("#screening-save").click()
    expect(page.locator("#screening-status")).to_contain_text("已保存判断")
    page.reload(wait_until="domcontentloaded")
    expect(title).to_have_text("新稿")
    page.locator("#screening-brief-preview").click()
    report = read_download(page, page.locator("#screening-brief-download"))
    assert "新稿" in report and "要核对新稿里的柜台动作。" in report and "旧稿" not in report, report
    page.locator("#screening-brief-dialog").get_by_role("button", name="关闭").click()
    import_files(page, old)
    expect(title).to_have_text("旧稿")
    expect(rationale).to_have_value("留在旧稿上的未完意见。")
    expect(page.locator("#screening-count")).to_contain_text("2 / 2")



def check_paired_export(page):
    request = "你愿意陪我去吗？"
    response = "我轻轻摇头：今天要照顾孩子。"
    text = "\n".join(("第一章 约定", request, response, "天色渐暗，窗外的街灯已经亮了。" * 12))
    open_empty_screening(page)
    import_files(page,
        {"name": "回归用稿件.txt", "mimeType": "text/plain", "buffer": text.encode()}
    )
    expect(page.locator("#screening-count")).to_contain_text("1 / 1")
    disclosure = page.locator("#screening-rubric .rubric-paired > summary")
    judgment = page.locator("#screening-rubric select[data-pair-judgment]")
    disclosure.click()
    expect(judgment).to_have_count(1)
    judgment.select_option("confirmed")
    page.locator("#screening-save").click()
    expect(page.locator("#screening-status")).to_contain_text("已保存")
    page.reload(wait_until="domcontentloaded")
    disclosure.click()
    expect(judgment).to_have_value("confirmed")

    page.locator(".screening-toolbar details > summary").click()
    listing = read_download(page, page.locator("#screening-export"))
    for expected in (request, response, "确认同场回应"):
        assert expected in listing, (expected, listing)
    for passage in (request, response):
        start = text.index(passage)
        end = start + len(passage)
        assert re.search(rf"\[\s*{start}\s*[,，]\s*{end}\s*\)", listing), listing


def upload_manuscript(page, name, paragraphs):
    manuscript = "\n".join(paragraphs)
    page.goto(BASE + "#screening", wait_until="domcontentloaded")
    page.locator("#screening-files").set_input_files(
        {"name": name + ".txt", "mimeType": "text/plain", "buffer": manuscript.encode()}
    )
    expect(page.locator("#screening-title")).to_have_text(name)
    return manuscript


def select_manual_excerpt(page, side, excerpt):
    field = page.locator(f"#screening-pair-source-{side}")
    field.evaluate(
        """(input, excerpt) => {
            const start = input.value.indexOf(excerpt);
            if (start < 0) throw Error('Excerpt is absent from the selected chapter');
            input.focus();
            input.setSelectionRange(start, start + excerpt.length);
        }""",
        excerpt,
    )
    page.locator(f"#screening-pair-capture-{side}").click()


def assert_exported_span(listing, manuscript, excerpt):
    assert excerpt in listing, (excerpt, listing)
    start = len(manuscript[:manuscript.index(excerpt)].encode("utf-16-le")) // 2
    end = start + len(excerpt.encode("utf-16-le")) // 2
    assert re.search(rf"\[\s*{start}\s*[,，]\s*{end}\s*\)", listing), listing


def open_screening_export(page):
    toolbar = page.locator(".screening-toolbar details")
    if toolbar.get_attribute("open") is None:
        toolbar.locator("summary").click()


def check_manual_pair(page):
    lead = "交出铜钥匙，这是进库的条件。"
    initial = "铜钥匙落在柜面。"
    replacement = "门闩随后弹开。"
    manuscript = upload_manuscript(page, "铜钥匙入库", (
        "第一章 入库",
        "🧭 值班人看了一眼桌上的指针。",
        lead,
        initial + replacement,
        "窗外暮色沉了下来，纸上的名字靠在一条细线旁。" * 12,
    ))
    disclosure = page.locator("#screening-rubric .rubric-paired > summary")
    disclosure.click()
    expect(page.locator("[data-pair-judgment]")).to_have_count(0)
    page.locator("#screening-add-pair").click()
    expect(page.locator("#screening-pair-editor")).to_be_visible()
    select_manual_excerpt(page, 0, lead)
    select_manual_excerpt(page, 1, initial)
    page.locator("#screening-pair-edit-judgment").select_option("confirmed")
    page.locator("#screening-pair-apply").click()
    expect(page.locator("#screening-pair-editor")).to_be_hidden()
    edit = page.locator("[data-edit-pair]")
    expect(edit).to_have_count(1)
    edit.click()
    select_manual_excerpt(page, 1, replacement)
    page.locator("#screening-pair-apply").click()
    page.locator("#screening-decision").select_option("shortlist")
    rationale = "用铜钥匙和门闩的先后动作核对入库条件。"
    page.locator("#screening-reason").fill(rationale)
    page.locator("#screening-save").click()
    expect(page.locator("#screening-status")).to_contain_text("已保存")
    page.reload(wait_until="domcontentloaded")
    disclosure.click()
    expect(edit).to_have_count(1)
    expect(page.locator("#screening-rubric .rubric-paired")).to_contain_text(replacement)
    open_screening_export(page)
    listing = read_download(page, page.locator("#screening-export"))
    for excerpt in (lead, replacement):
        assert_exported_span(listing, manuscript, excerpt)
    assert "确认同场回应" in listing, listing
    page.locator("#screening-brief-preview").click()
    expect(page.locator("#screening-brief-dialog")).to_be_visible()
    brief = read_download(page, page.locator("#screening-brief-download"))
    for expected in (lead, replacement, rationale, "确认同场回应"):
        assert expected in brief, (expected, brief)

    if page.viewport_size["width"] == 1440:
        page.keyboard.press("Escape")
        edit.click()
        stalled = page.locator("#screening-pair-editor")
        expect(stalled.locator("#screening-pair-apply")).to_be_enabled()
        other = page.context.new_page()
        other.goto(BASE + "#screening", wait_until="domcontentloaded")
        other.locator("#screening-rubric .rubric-paired > summary").click()
        other.locator("[data-edit-pair]").click()
        other.locator("#screening-pair-edit-judgment").select_option("ordinary")
        other.locator("#screening-pair-apply").click()
        other.locator("#screening-save").click()
        expect(other.locator("#screening-status")).to_contain_text("已保存")
        other.close()
        page.evaluate("window.dispatchEvent(new Event('focus'))")
        expect(page.locator("[data-manual-pair-judgment]")).to_have_text("同场普通问答")
        stalled.locator("#screening-pair-apply").click()
        expect(stalled.get_by_role("status")).to_contain_text("已存判断有更新")


def check_catalogue_lookup(page):
    query = page.locator("#exchange-zhihu input[type=search]")
    for reference, title in (("lock-gold-palace", "锁金宫"), ("author-of-fate", "执笔者")):
        page.goto(BASE + "#exchange-ref-" + reference, wait_until="domcontentloaded")
        page.get_by_text("研究依据与来源", exact=True).click()
        page.get_by_role("button", name="按本作查知乎资料", exact=True).click()
        expect(page).to_have_url(re.compile(r"#exchange-source-tools/" + reference + "$"))
        expect(query).to_have_value(title)
        expect(query).to_be_focused()
        page.go_back()
        expect(page).to_have_url(re.compile(r"#exchange-ref-" + reference + "$"))
        page.go_forward()
        expect(query).to_have_value(title)
        page.reload()
        expect(query).to_have_value(title)
    page.goto(BASE + "#screening", wait_until="domcontentloaded")
    page.goto(BASE + "#exchange-source-tools", wait_until="domcontentloaded")
    expect(query).to_have_value("")


def check_zhihu_handoff(page):
    upload_manuscript(page, "执笔者·演练用虚构来稿", (
        "第一章 纸包",
        "檐下的水滑过铜盆边沿。案上的纸包由红线系好。",
        "灯影向门后挪了一格。一阵脚步停在石阶上。" * 12,
    ))
    rationale = "先留着这份初筛草稿，再比较开场的信息顺序。"
    supports = "将《执笔》作为同一故事跨媒介发布的参照。"
    verify = "另找正片核对开场，标出原稿中承担同一作用的场景。"
    page.locator("#screening-decision").select_option("shortlist")
    page.locator("#screening-reason").fill(rationale)
    page.locator("#screening-browse-zhihu").click()
    expect(page).to_have_url(re.compile(r"#exchange-source-tools(?:/.*)?$"))
    query = page.locator("#exchange-zhihu input[type=search]")
    expect(query).to_have_value(re.compile(r"执笔者"))
    page.go_back()
    expect(page.locator("#screening-reason")).to_have_value(rationale)
    page.go_forward()
    expect(query).to_have_value(re.compile(r"执笔者"))
    page.reload(wait_until="domcontentloaded")
    expect(query).to_have_value(re.compile(r"执笔者"))
    query.fill("执笔者")
    source_url = "https://zhuanlan.zhihu.com/p/690220978"
    source = page.locator(f'#exchange-zhihu a[href="{source_url}"]')
    expect(source).to_be_visible()
    source_title = source.inner_text()
    source.locator("..").locator(".zhihu-add-to-screening").click()
    expect(page).to_have_url(re.compile(r"#screening(?:/.*)?$"))
    expect(page.locator("#screening-title")).to_have_text("执笔者·演练用虚构来稿")
    expect(page.locator("#screening-reason")).to_have_value(rationale)
    page.locator("#screening-zhihu-attach").click()
    reference = page.locator("#screening-zhihu-reference")
    expect(reference.locator(f'a[href="{source_url}"]')).to_have_text(source_title)
    expect(reference).to_contain_text("知乎公开讨论索引")
    page.locator("#screening-zhihu-supports").fill(supports)
    page.locator("#screening-zhihu-verify").fill(verify)
    page.locator("#screening-save").click()
    expect(page.locator("#screening-status")).to_contain_text("已保存")
    page.reload(wait_until="domcontentloaded")
    expect(reference.locator(f'a[href="{source_url}"]')).to_have_text(source_title)
    expect(page.locator("#screening-zhihu-supports")).to_have_value(supports)
    expect(page.locator("#screening-zhihu-verify")).to_have_value(verify)
    open_screening_export(page)
    listing = read_download(page, page.locator("#screening-export"))
    page.locator("#screening-brief-preview").click()
    brief = read_download(page, page.locator("#screening-brief-download"))
    for document in (listing, brief):
        for expected in (source_title, source_url, "知乎公开讨论索引", supports, verify, rationale):
            assert expected in document, (expected, document)
    page.keyboard.press("Escape")
    page.locator("#screening-open").click()
    expect(page).to_have_url(re.compile(r"#workbench$"))
    handoff = page.locator("#screening-handoff-citation")
    expect(handoff.locator(f'a[href="{source_url}"]')).to_have_text(source_title)
    expect(handoff).to_contain_text(supports)
    expect(handoff).to_contain_text(verify)


def check_material_revisions(page):
    open_empty_screening(page)
    facts = page.evaluate("""async () => {
        const {importScreeningFile,importScreeningSupplement,listScreeningCandidates,setScreeningDecision} =
            await import('./screening-intake.mjs');
        const {getProject,getScreening,saveSelectionBatch} = await import('./project-store.js');
        const {newBatch,newEntry} = await import('./selection-batch.mjs');
        const file = text => new File([text],'同名.txt');
        const old = '第一章 夜站\\n'+'他站在柜台前，一直等到最后一班车进站。'.repeat(12);
        const other = '第一章 船站\\n'+'她翻开航班日历，手指停在周六的日期上。'.repeat(12);
        const extra = '第二章 来信\\n她拆开行李寄存处的信封，把票根上的编号交给他。';
        const submitted = {id:crypto.randomUUID(),authorAlias:'本地试稿'};
        const first = await importScreeningFile(file(old),{submission:submitted});
        const sameTitle = await importScreeningFile(file(other));
        const profile = {origin:'other',scope:'excerpt',requestPassage:'夜站之后的来信',verifyQuestion:'为什么交出票根？'};
        const request = await setScreeningDecision(first.projectId,1,'insufficient','动机待核。','unknown',profile);
        const batch={...newBatch(),name:'历史批次',brief:'回查索章前的原稿',entries:[newEntry(request)]};
        await saveSelectionBatch(batch);
        const failed = async action => {
            try { await action(); } catch(error) { return error.message; }
            throw new Error('Expected rejection');
        };
        await failed(()=>importScreeningFile(file(old+'附件。'),{submission:submitted}));
        await failed(()=>importScreeningFile(file(old),{submission:{id:crypto.randomUUID()}}));
        await failed(()=>importScreeningSupplement(sameTitle.projectId,1,file(extra)));
        await failed(()=>importScreeningSupplement(first.projectId,request.revision,file(other),'full'));
        await failed(()=>importScreeningSupplement(first.projectId,request.revision,file(old),'full'));
        const simultaneous = await Promise.allSettled([1,2].map(()=>
            importScreeningSupplement(first.projectId,request.revision,file(extra))));
        const accepted = simultaneous.filter(value=>value.status==='fulfilled');
        if(accepted.length!==1) throw new Error('Exactly one request should have consumed the supplement');
        const childId=accepted[0].value.projectId;
        const parent=await getScreening(first.projectId), child=await getScreening(childId);
        await failed(()=>saveSelectionBatch({...batch,id:crypto.randomUUID()}));
        await failed(()=>setScreeningDecision(first.projectId,parent.revision,'shortlist','旧页保存','unknown'));
        const active=await listScreeningCandidates();
        const history=await listScreeningCandidates({includeSuperseded:true});
        return {
            links:parent.nextVersionId===childId && child.parentProjectId===parent.projectId && child.rootProjectId===parent.projectId,
            versions:[parent.versionNumber,child.versionNumber], request:child.previousRequest.verifyQuestion,
            parentStillOpen:parent.decision==='insufficient', childPending:child.decision==='pending' && !child.requestReview,
            original:(await getProject(parent.projectId)).text===old, combined:(await getProject(childId)).text===old+'\\n\\n'+extra,
            author:child.submission.id===submitted.id, active:active.length, history:history.length,
            other:(await getScreening(sameTitle.projectId)).decision
        };
    }""")
    assert facts == {
        "links": True, "versions": [1, 2], "request": "为什么交出票根？", "parentStillOpen": True,
        "childPending": True, "original": True, "combined": True, "author": True, "active": 2,
        "history": 3, "other": "pending",
    }, facts
    page.reload(wait_until="domcontentloaded")
    history = page.locator("#screening-revision-history")
    expect(history).to_contain_text("为什么交出票根？")
    page.locator("#screening-decision").select_option("shortlist")
    page.locator("#screening-reason").fill("第二章中她用票根编号辨认收信人。")
    page.locator("#screening-save").click()
    expect(history).to_contain_text("第二章中她用票根编号辨认收信人。")
    page.reload(wait_until="domcontentloaded")
    expect(history).to_contain_text("第二章中她用票根编号辨认收信人。")
    for selector in ("#screening-more", "#selection-desk"):
        section = page.locator(selector)
        if section.get_attribute("open") is None:
            section.locator("> summary").click()
    expect(page.get_by_role("button", name="回查原文", exact=True)).to_be_enabled()
    history.get_by_role("button").click()
    expect(page.locator("#story")).to_have_value(re.compile("一直等到最后一班车进站"))
    expect(page.locator("#story")).not_to_have_value(re.compile("第二章 来信"))
    repaired = page.evaluate("""async () => {
        const {importScreeningSupplement,listScreeningCandidates,setScreeningDecision}=await import('./screening-intake.mjs');
        const {getProject,getScreening,saveProject,deleteProject}=await import('./project-store.js');
        const second=(await listScreeningCandidates()).find(row=>row.previousRequest);
        const first=await getProject(second.parentProjectId);
        const profile={origin:'other',scope:'excerpt',requestPassage:'第三章',verifyQuestion:'后来怎样？'};
        const nextRequest=await setScreeningDecision(second.projectId,second.revision,'insufficient','二次索章','unknown',profile);
        const revised=(await getProject(second.projectId)).text+'\\n第三章 交付\\n她把编号交给了同伴。';
        const third=await importScreeningSupplement(second.projectId,nextRequest.revision,new File([revised],'整稿.txt'),'full');
        const reject=async action=>{try {await action();return false;}catch {return true;}};
        const middle=await getProject(second.projectId);
        const guard=[
            await reject(()=>saveProject({...first,text:first.text+'覆写'})),
            await reject(()=>saveProject({...middle,text:middle.text+'覆写'})),
            await reject(()=>deleteProject(middle.id,middle.revision)),
        ];
        const tip=await getProject(third.projectId);
        await deleteProject(tip.id,tip.revision);
        const restored=await getScreening(middle.id);
        await deleteProject(middle.id,middle.revision);
        const original=await getScreening(first.id);
        return {guard,text:tip.text===revised,second:!restored.nextVersionId && restored.verifyQuestion===profile.verifyQuestion,
            first:!original.nextVersionId && original.verifyQuestion==='为什么交出票根？' && (await getProject(first.id)).text===first.text};
    }""")
    assert repaired == {"guard": [True, True, True], "text": True, "second": True, "first": True}, repaired


def main():
    expect.set_options(timeout=12000)
    checks = (
        ("首页样稿同场复审、草稿恢复及练习简报下载", check_first_review, (1440, 390)),
        ("导入新稿、恢复旧草稿以及按稿出具初筛简报", check_import_selection, (1440, 390)),
        ("来稿初筛双引文、判断保存及清单导出", check_paired_export, (1440,)),
        ("规则漏检的来稿手工补选、替换与导出", check_manual_pair, (1440, 390)),
        ("补章绑定原请求、并发、同名隔离及版本复核", check_material_revisions, (1440,)),
        ("目录按作品查知乎资料保留不同书名和焦点", check_catalogue_lookup, (1440, 390)),
        ("知乎原出处带回当前来稿并进入两份导出", check_zhihu_handoff, (1440, 390)),
    )
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            channel=os.environ.get("PLAYWRIGHT_CHANNEL", "msedge" if sys.platform == "win32" else None), headless=True
        )
        for label, check, widths in checks:
            for width in widths:
                with browser.new_context(
                    accept_downloads=True, locale="zh-CN", viewport={"width": width, "height": 844 if width == 390 else 900}
                ) as context:
                    page = context.new_page()
                    page.set_default_navigation_timeout(30000)
                    page.set_default_timeout(12000)
                    errors = []
                    page.on("pageerror", lambda error: errors.append(str(error)))
                    check(page)
                    assert not errors, errors
                    print(f"PASS [{width}px] {label}", flush=True)
        browser.close()


if __name__ == "__main__":
    main()
