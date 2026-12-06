"""Exercise the three guide roles in a local or Pages preview with an isolated public catalogue."""

import os
import re
import sys
from datetime import datetime, timezone
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4175/").rstrip("/") + "/"
GUIDE = "#onboarding-guide"
PUBLIC_TITLE = "演练目录公开来稿"
EDITORIAL_TITLE = "演练目录仅编辑核验"


def fixture(entries):
    return {
        "version": 1, "partial": False, "generatedAt": datetime.now(timezone.utc).isoformat(),
        "counts": {"entries": len(entries), "requests": 0}, "entries": entries,
    }


def listing(number, title, direct):
    url = "https://github.com/MTMT0111/yanxuan-adaptation-studio/issues/" + str(number)
    return {
        "kind": "submission", "number": number, "title": title, "url": url, "authorAlias": "演练署名",
        "authorLogin": "guide-fixture", "genre": "悬疑", "format": "真人竖屏短剧", "synopsis": "演练梗概。",
        "shareConsent": True, "directListingConsent": direct, "discussionConsent": direct,
        "listingMode": "author-direct" if direct else "editorial", "sourceUrl": "", "requests": [],
        "contactUrl": url + "#new_comment_field" if direct else "",
        "review": None if direct else {"reviewer": "演练编辑", "pilot": "演练场", "constraints": "待确认", "url": url},
    }


def configure(context, entries):
    context.route("https://api.github.com/**", lambda route: route.abort())
    catalogue = {"status": "unavailable"} if entries is None else fixture(entries)
    context.route("**/exchange-catalogue.json", lambda route: route.fulfill(json=catalogue))


def open_home(page, fragment=""):
    page.goto(BASE + fragment, wait_until="load")
    guide = page.locator(GUIDE)
    expect(guide).to_be_visible()
    page.wait_for_function("document.querySelector('link[href$=\"/onboarding-guide.css\"]')?.sheet?.cssRules.length > 0")
    return guide


def role(guide, name):
    return guide.locator(f'[data-guide-role="{name}"]')


def chip(guide, field, option):
    return guide.locator(f'[data-guide-field="{field}"][data-guide-option="{option}"]')


def return_to_guide(page, guide):
    page.go_back()
    expect(guide).to_have_attribute("data-guide-state", "collapsed")
    guide.get_by_role("button", name="修改需求").click()
    expect(guide.get_by_role("radiogroup", name="选择你的角色")).to_be_visible()


def ready(guide, state):
    expect(guide).to_have_attribute("data-guide-state", state)


def check_role_contrast(page):
    assert page.locator('.guide-role').first.evaluate("""role => {
        const luminance = color => color.match(/\\d+(?:\\.\\d+)?/g).slice(0, 3).map(value => {
            const channel = Number(value) / 255;
            return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
        }).reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
        const background = luminance(getComputedStyle(role).backgroundColor);
        return [...role.querySelectorAll('strong, small, .guide-role-description')].every(text => {
            const foreground = luminance(getComputedStyle(text).color);
            return (Math.max(foreground, background) + .05) / (Math.min(foreground, background) + .05) >= 4.5;
        });
    }""")


def check_layout(page, guide, width):
    tiles = [role(guide, name).bounding_box() for name in ("author", "buyer", "learner")]
    assert all(tiles), tiles
    if width > 600:
        assert max(tile["y"] for tile in tiles) - min(tile["y"] for tile in tiles) < 2, tiles
        assert max(tile["height"] for tile in tiles) - min(tile["height"] for tile in tiles) < 2, tiles
    else:
        assert len({round(tile["y"]) for tile in tiles}) == 3, tiles
        assert all(tile["height"] >= 64 for tile in tiles), tiles
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    check_role_contrast(page)


def check_author(page, guide):
    role(guide, "author").focus()
    page.keyboard.press("ArrowRight")
    expect(role(guide, "buyer")).to_be_focused()
    expect(role(guide, "buyer")).to_have_attribute("aria-checked", "true")
    page.keyboard.press("ArrowLeft")
    expect(role(guide, "author")).to_be_focused()
    ready(guide, "intake")
    chip(guide, "genre", "fantasy").click()
    chip(guide, "format", "aigc-short").click()
    chip(guide, "intent", "public").click()
    ready(guide, "matched")
    expect(guide.locator('[data-guide-badge="reference"]').first).to_be_visible()
    guide.get_by_role("link", name="带着条件去投稿").click()
    target = page.locator("#exchange-submit")
    expect(target).to_be_visible()
    expect(target.locator(".guide-prefill-note").first).to_be_visible()
    expect(target.locator('[name="genre"]')).to_have_value("奇幻")
    expect(target.locator('[name="format"]')).to_have_value("AIGC 竖屏短剧")
    for checkbox in ("shareConsent", "directListingConsent"):
        expect(target.locator(f'[name="{checkbox}"]')).not_to_be_checked()
    target.locator('[name="genre"]').select_option("现实")

    return_to_guide(page, guide)
    chip(guide, "genre", "suspense").click()
    chip(guide, "intent", "private").click()
    guide.get_by_role("link", name="带着条件去投稿").click()
    expect(target.locator('[name="genre"]')).to_have_value("现实")
    expect(target.locator('[name="shareConsent"]')).not_to_be_checked()
    return_to_guide(page, guide)
    guide.get_by_role("link", name="先自测我的稿件").click()
    expect(page.locator("#workbench")).to_be_visible()
    expect(page.locator("#task-guide")).to_be_visible()
    expect(page.locator("#workbench .guide-prefill-note").first).to_be_visible()


def check_buyer(page):
    guide = open_home(page, "?shelfQuery=unrelated-search#guide?role=buyer&format=live-short&genre=costume&market=hongguo")
    expect(role(guide, "buyer")).to_have_attribute("aria-checked", "true")
    expect(guide.get_by_text(re.compile("没有符合|暂无符合|没有匹配|暂无匹配"))).to_be_visible()
    reference = guide.locator('[data-guide-badge="reference"]').first
    expect(reference).to_be_visible()
    picks = guide.locator("[data-shelf-pick]")
    picks.first.click()
    expect(picks.first).to_have_attribute("aria-pressed", "true")
    guide.get_by_role("link", name="查看选片夹").click()
    expect(page.locator("#exchange-picks .picks-item").first).to_be_visible()
    return_to_guide(page, guide)

    guide.get_by_role("link", name="带条件浏览市场目录").click()
    expect(page.locator("#exchange")).to_have_class(re.compile("market-catalogue"))
    assert urlsplit(page.url).fragment == "exchange-catalogue"
    expect(page).to_have_url(re.compile(r"^(?!.*unrelated-search).*#exchange-catalogue$"))
    return_to_guide(page, guide)
    chip(guide, "genre", "suspense").click()
    chip(guide, "limit", "low-cost").click()
    guide.get_by_role("link", name="登记选片需求").click()
    expect(page.locator("#buyer-desk .guide-prefill-note").first).to_be_visible()
    expect(page.locator("#buyer-market")).to_have_value("hongguo")
    expect(page.locator("#buyer-constraints")).to_have_value(re.compile("场景|成本"))
    page.locator("#buyer-name").fill("本地演练需求")
    page.locator("#buyer-save").click()
    expect(page.locator("#buyer-brief-select option", has_text="本地演练需求")).to_be_attached()
    page.reload()
    expect(page.locator("#buyer-brief-select option", has_text="本地演练需求")).to_be_attached()


def check_learner(page):
    guide = open_home(page, "#exchange?role=learner&topic=trial")
    guide.locator('a[href="#first-review"]').click()
    expect(page.locator("#first-review")).to_be_visible()
    return_to_guide(page, guide)
    guide.locator('a[href="#screening"]').click()
    expect(page.locator("#screening-demo")).to_be_visible()
    return_to_guide(page, guide)
    chip(guide, "topic", "shots").click()
    guide.locator('a[href="#study-qianjinmou-rescue-reframed"]').click()
    expect(page.locator("#screen-studies")).to_be_visible()
    return_to_guide(page, guide)
    chip(guide, "topic", "aigc").click()
    expect(guide.locator('a[href="#prompt-studio"]').first).to_be_visible()
    chip(guide, "topic", "methods").click()
    skill_download = guide.locator('a[download][href*="/skills/"]').first
    with page.expect_download() as downloaded:
        skill_download.click()
    assert downloaded.value.path().read_text(encoding="utf-8").startswith("---")
    skill = guide.locator('a[href^="#craft-skills/"]').first
    skill_id = skill.get_attribute("href").split("/")[-1]
    skill.click()
    expect(page.locator(f"#craft-method-{skill_id}")).to_have_attribute("open", "")
    return_to_guide(page, guide)
    guide.get_by_role("button", name=re.compile("收起|跳过")).first.click()
    ready(guide, "collapsed")
    page.reload()
    ready(guide, "collapsed")
    page.locator("#language").click()
    expect(guide.get_by_role("button", name="Edit preferences")).to_be_visible()
    menu = page.locator("#display-settings")
    menu.locator("summary").click()
    page.locator("#appearance").select_option("dark")
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    menu.locator("summary").click()
    guide.get_by_role("button", name="Edit preferences").click()
    expect(role(guide, "learner")).to_have_attribute("aria-checked", "true")
    expect(role(guide, "learner")).to_have_accessible_name(re.compile("Learner / explorer"))
    check_role_contrast(page)
    page.emulate_media(forced_colors="active", reduced_motion="reduce")
    check_role_contrast(page)
    expect(page.locator(".kanshan-launcher")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")


def check_public_evidence(page):
    guide = open_home(page, "#exchange?role=buyer&genre=suspense")
    expect(guide.locator('[data-guide-badge="open"]')).to_have_count(1)
    expect(guide.get_by_text(PUBLIC_TITLE, exact=True)).to_be_visible()
    expect(guide.get_by_text(EDITORIAL_TITLE, exact=True)).to_have_count(0)
    guide.locator('a[href="#exchange-title-987654"]').click()
    expect(page.locator("#ex-detail h3")).to_have_text(PUBLIC_TITLE)


def main():
    with sync_playwright() as playwright:
        channel = os.getenv("PLAYWRIGHT_CHANNEL", "msedge" if sys.platform == "win32" else None)
        browser = playwright.chromium.launch(channel=channel, headless=True)
        for width in (1440, 390):
            with browser.new_context(viewport={"width": width, "height": 900}, reduced_motion="reduce") as context:
                configure(context, [])
                page = context.new_page()
                page.set_default_timeout(12000)
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                guide = open_home(page)
                ready(guide, "idle")
                check_layout(page, guide, width)
                check_author(page, guide)
                check_buyer(page)
                check_learner(page)
                assert not errors, errors
                print(f"PASS [{width}px] three roles, catalogue filters, local demand, handoffs, language and theme", flush=True)
        with browser.new_context() as context:
            configure(context, [listing(987654, PUBLIC_TITLE, True), listing(987655, EDITORIAL_TITLE, False)])
            check_public_evidence(context.new_page())
            print("PASS published author-open evidence and working catalogue detail link", flush=True)
        with browser.new_context() as context:
            configure(context, None)
            guide = open_home(context.new_page(), "#exchange?role=buyer")
            expect(guide.get_by_text("暂时无法核验公开目录", exact=False)).to_be_visible()
            expect(guide.locator('[data-guide-badge="open"]')).to_have_count(0)
            expect(guide.locator('[data-guide-badge="reference"]').first).to_be_visible()
            print("PASS unavailable catalogue is distinguished from verified zero", flush=True)


if __name__ == "__main__":
    main()
