"""Exercise international planning and local AI handoffs on a local or Pages preview."""

import argparse
import os
import sys
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright


TITLE = 'Two tickets at the last ferry'
NOTE = 'Private rehearsal note 67419'
GOAL = 'Show the clerk choosing which ticket to check.'
SOURCE = 'A fictional ticket clerk arranges two receipts on a lamp.'


def open_playbook(page, base):
    page.goto(base, wait_until='load')
    entry = page.locator('.global-entry a[href="#global-desk"]')
    expect(entry).to_be_visible()
    entry.click()
    expect(page.locator('#global-desk')).to_be_visible()
    expect(page.locator('#global-market')).to_have_value('en-US')
    expect(page.locator('#global-channel')).to_have_value('direct')
    expect(page.locator('#global-english-brief')).to_be_hidden()


def check_market_source(page, storefront):
    source = page.locator('#global-market-source a')
    expect(source).to_be_visible()
    target = urlsplit(source.get_attribute('href'))
    assert target.scheme == 'https' and target.hostname == 'apps.apple.com', target
    assert target.path.split('/')[1] == storefront, target


def check_platform_studio(plan, url):
    studio = plan.locator('.global-studio a')
    expect(studio).to_be_visible()
    expect(studio).to_have_attribute('href', url)


def source_hosts(scope):
    references = scope.locator('a[href^="https://"]').all()
    for link in references:
        expect(link).to_be_visible()
        expect(link).to_have_attribute('target', '_blank')
        assert 'noopener' in link.get_attribute('rel').split()
    return {urlsplit(link.get_attribute('href')).hostname for link in references}


def download(page, selector):
    with page.expect_download() as pending:
        page.locator(selector).click()
    item = pending.value
    return item.suggested_filename, item.path().read_text(encoding='utf-8-sig')


def check_pending_acquisition(page):
    page.locator('#global-english-brief').click()
    pending = page.locator('#overseas-platform-pilot')
    expect(pending).to_be_visible()
    expect(pending).to_contain_text('TikTok')
    expect(pending.get_by_role('status')).to_contain_text('manuscript passage')
    expect(page.locator('#overseas-platform-apply')).to_be_disabled()
    expect(page.locator('#overseas-download')).to_be_hidden()
    page.locator('#overseas-platform-dismiss').click()
    expect(pending).to_be_hidden()
    assert urlsplit(page.url).fragment == 'cooperation'
    page.go_back()
    expect(page.locator('#global-desk')).to_be_visible()


def check_shot_handoff(page):
    expected = {'market': ['uk'], 'channel': ['tiktok'], 'route': ['development']}
    page.locator('#global-prompt-studio').click()
    marker = page.locator('#prompt-global-goal')
    expect(marker).to_be_visible()
    expect(marker).to_contain_text('TikTok')
    route, _, query = urlsplit(page.url).fragment.partition('?')
    assert route == 'prompt-studio' and parse_qs(query) == expected, page.url

    goal, passage = page.locator('#prompt-goal'), page.locator('#prompt-source')
    goal.fill(GOAL)
    passage.fill(SOURCE)
    expect(goal).to_have_value(GOAL)
    page.locator('#prompt-global-apply').click()
    applied = goal.input_value()
    assert applied.startswith(GOAL + ' / ') and 'TikTok' in applied, applied
    page.locator('#prompt-global-apply').click()
    expect(goal).to_have_value(applied)
    expect(passage).to_have_value(SOURCE)

    page.go_back()
    expect(page.locator('#global-market')).to_have_value('en-GB')
    expect(page.locator('#global-channel')).to_have_value('tiktok')
    expect(page.locator('#global-note')).to_have_value(NOTE)


def desktop_check(page, base):
    open_playbook(page, base)
    check_market_source(page, 'us')
    page.locator('#language').click()
    expect(page.locator('html')).to_have_attribute('lang', 'en')
    expect(page.locator('#global-plan')).to_contain_text('Audience hypothesis')
    page.locator('#global-work').fill(TITLE)

    channel, market = page.locator('#global-channel'), page.locator('#global-market')
    plan, note = page.locator('#global-channel-plan'), page.locator('#global-note')
    market.select_option('en-GB')
    check_market_source(page, 'gb')
    channel.select_option('youtube')
    expect(plan.get_by_role('heading', name='YouTube Shorts')).to_be_visible()
    assert 'support.google.com' in source_hosts(plan)
    check_platform_studio(plan, 'https://studio.youtube.com/')
    youtube_plan = plan.inner_text()

    channel.select_option('tiktok')
    expect(plan.get_by_role('heading', name='TikTok')).to_be_visible()
    assert 'support.tiktok.com' in source_hosts(plan)
    check_platform_studio(plan, 'https://www.tiktok.com/tiktokstudio')
    expect(plan.locator('a[href="https://drama.tiktok.com/"]')).to_be_hidden()
    assert plan.inner_text() != youtube_plan
    examples = page.locator('#global-export-cases')
    expect(examples.locator('article').first).to_be_visible()
    assert examples.locator('article').count() >= 3
    hosts = source_hosts(examples)
    assert any(host in hosts for host in ('youtube.com', 'www.youtube.com')), hosts
    assert any(host in hosts for host in ('mewatch.sg', 'www.mewatch.sg')), hosts

    note.fill(NOTE)
    channel.select_option('youtube')
    expect(note).to_have_value('')
    channel.select_option('tiktok')
    expect(note).to_have_value(NOTE)
    page.reload()
    expect(market).to_have_value('en-GB')
    expect(channel).to_have_value('tiktok')
    expect(note).to_have_value(NOTE)
    expect(page.locator('#global-work')).to_have_value(TITLE)

    filename, ai_task = download(page, '#global-prompt-download')
    assert filename.endswith('.txt') and 'en-GB' in filename and 'tiktok' in filename, filename
    assert all(term in ai_task for term in ('en-GB', 'TikTok', 'Market hypothesis', 'authorized text'))
    assert NOTE not in ai_task and TITLE not in ai_task

    _, worksheet = download(page, '#global-download')
    assert all(term in worksheet for term in (TITLE, NOTE, 'TikTok', 'Audience hypothesis'))
    check_pending_acquisition(page)
    check_shot_handoff(page)


def mobile_check(page, base):
    open_playbook(page, base)
    page.locator('#global-work').fill(TITLE)
    market = page.locator('#global-market')
    page.locator('#global-channel').select_option('youtube')
    for locale, storefront in (('es-MX', 'mx'), ('pt-BR', 'br')):
        market.select_option(locale)
        check_market_source(page, storefront)
        expect(page.locator('#global-market-limit')).to_be_visible()
        expect(page.locator('#global-english-brief')).to_be_hidden()
        filename, task = download(page, '#global-prompt-download')
        assert locale in filename and locale in task and 'YouTube Shorts' in task, filename

    page.locator('#global-options button[value="distribution"]').click()
    expect(page.locator('#global-options button[value="distribution"]')).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('#global-distribution-note')).to_be_visible()
    expect(page.locator('#global-localization-copy')).to_contain_text('时码')
    filename, task = download(page, '#global-prompt-download')
    assert 'pt-BR' in filename and '时码' in task
    page.locator('#global-channel').select_option('tiktok')
    expect(page.locator('#global-channel-plan a[href="https://drama.tiktok.com/"]')).to_be_visible()
    _, worksheet = download(page, '#global-download')
    assert 'https://drama.tiktok.com/' in worksheet
    market.select_option('en-US')
    expect(page.locator('#global-english-brief')).to_be_hidden()
    page.locator('#global-options button[value="development"]').click()
    expect(page.locator('#global-english-brief')).to_be_visible()
    page.locator('.kanshan-launcher').click()
    assistant = page.locator('#kanshan-assistant')
    expect(assistant).to_be_visible()
    assistant.get_by_role('button', name='怎么用 YouTube 或 TikTok 做出海试投？').click()
    expect(assistant.locator('.kanshan-links a[href="#global-desk"]')).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')


def run(browser, base, check, size):
    errors, writes = [], []

    def prevent_external_write(route):
        request = route.request
        if request.method in ('GET', 'HEAD', 'OPTIONS'):
            route.continue_()
        else:
            writes.append((request.method, request.url))
            route.abort()

    with browser.new_context(viewport=size, accept_downloads=True) as context:
        context.route('**/*', prevent_external_write)
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        check(page, base)

    assert not errors, errors
    assert not writes, writes


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', nargs='?', default='http://127.0.0.1:45221/')
    base = parser.parse_args().base.rstrip('/') + '/'
    with sync_playwright() as playwright:
        channel = os.getenv('PLAYWRIGHT_CHANNEL', 'msedge' if sys.platform == 'win32' else None)
        browser = playwright.chromium.launch(channel=channel, headless=True)
        run(browser, base, desktop_check, {'width': 1440, 'height': 900})
        run(browser, base, mobile_check, {'width': 390, 'height': 844})
    print('International playbook passed on desktop and mobile.')


if __name__ == '__main__':
    main()
