"""Check the first-review, paired-evidence, and catalogue-source release paths."""

import os
import re
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4175/").rstrip("/") + "/"


def read_download(page, button):
    with page.expect_download(timeout=12000) as download:
        button.click()
    return Path(download.value.path()).read_text(encoding="utf-8-sig")


def check_first_review(page):
    page.goto(BASE, wait_until="domcontentloaded")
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
    assert manuscript[start:end] == quote


def check_paired_export(page):
    request = "你愿意陪我去吗？"
    response = "我轻轻摇头：今天要照顾孩子。"
    text = "\n".join(("第一章 约定", request, response, "天色渐暗，窗外的街灯已经亮了。" * 12))
    page.goto(BASE + "#screening", wait_until="domcontentloaded")
    page.locator("#screening-files").set_input_files(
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


def main():
    checks = (
        ("首页原创样稿初评与简报下载", check_first_review, (1440, 390)),
        ("来稿初筛双引文、判断保存及清单导出", check_paired_export, (1440,)),
        ("目录按作品查知乎资料保留不同书名和焦点", check_catalogue_lookup, (1440, 390)),
    )
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            channel=os.environ.get("PLAYWRIGHT_CHANNEL", "msedge"), headless=True
        )
        for label, check, widths in checks:
            for width in widths:
                with browser.new_context(
                    accept_downloads=True, locale="zh-CN", viewport={"width": width, "height": 900}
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
