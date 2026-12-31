import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({
  channel:'chrome',
  args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']
});
try {
  const context = await browser.newContext({
    baseURL:'http://127.0.0.1:8088',
    viewport:{width:390,height:844},
    permissions:['microphone']
  });
  const errors = [];
  context.on('page', page => {
    page.setDefaultTimeout(12000);
    page.on('pageerror', e=>errors.push(e.message));
  });
  await context.route('https://**/*', route => route.abort());
  const page = await context.newPage();
  await page.goto('/');
  const checkMap=async()=>{
    await page.locator('.world-land').first().waitFor({state:'attached'});
    assert.ok(await page.locator('.world-land').count()>=170);
    assert.ok(await page.locator('.world-land').evaluateAll(paths=>paths.some(p=>p.getBoundingClientRect().width>50&&getComputedStyle(p).fill!=='none')));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  };
  await checkMap();
  await page.locator('.player-play').waitFor();
  await page.setViewportSize({width:1440,height:900});
  await page.locator('.lang-switch button',{hasText:'EN'}).click();
  await page.locator('h1',{hasText:'Hear how'}).waitFor();
  await checkMap();
  await page.locator('.lang-switch button',{hasText:'UA'}).click();
  await page.fill('.search input','Bonjour');
  await page.press('.search input','Enter');
  for(const label of ['Привіт','Доброго ранку']){
    await page.locator('.suggestions button',{hasText:label}).first().waitFor();
  }
  await page.press('.search input','ArrowDown');
  await page.press('.search input','Enter');
  await page.locator('.quick .active').waitFor();
  await page.fill('.search input','Grüezi');
  await page.press('.search input','Enter');
  await page.locator('.quick .active',{hasText:'Привіт'}).waitFor();
  await page.locator('.result-tabs button').last().click();
  await page.locator('.word-row',{hasText:'Salut'}).click();
  assert.equal(await page.inputValue('.record-form input'),'Salut');
  assert.equal(await page.inputValue('.record-form select'),'fr');
  await page.click('.dialog-head button');
  await page.locator('.word-row',{hasText:'Bonjour'}).click();
  await page.locator('.player-id strong',{hasText:'Bonjour'}).waitFor();
  await page.setViewportSize({width:390,height:844});
  for(const [q,expected] of [['Gracias','Дякую'],['Hello','Привіт']]){
    await page.fill('.search input',q);
    await page.press('.search input','Enter');
    await page.locator('.quick .active',{hasText:expected}).waitFor();
  }
  // Stage 5: dictionary catalog modal, missing-voice filter, and Escape focus return
  await page.click('.quick-all');
  await page.locator('.catalog-filters button',{hasText:'Потрібен голос'}).click();
  await page.locator('.catalog-row',{hasText:'Вода'}).waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.dialog').waitFor({state:'detached'});
  assert.equal(await page.evaluate(()=>document.activeElement?.classList.contains('quick-all')),true);
  await page.click('.main-add');
  await page.fill('.record-form input','Привіт із Харкова');
  // QA-08: city/country mismatch warning and one-click fix
  await page.getByLabel('Країна',{exact:true}).fill('Франція');
  await page.locator('[list=atlas-places]').fill('Харків');
  await page.locator('.place-warning').waitFor();
  await page.locator('.place-warning button').click();
  assert.equal(await page.getByLabel('Країна',{exact:true}).inputValue(),'Україна');
  await page.locator('.place-warning').waitFor({state:'detached'});
  // QA-09: confirm closing a dirty form and keep entered input when dismissed
  page.once('dialog', d=>d.dismiss());
  await page.click('.dialog-head button');
  assert.equal(await page.inputValue('.record-form input'),'Привіт із Харкова');
  await page.click('.record-actions button');
  await page.locator('.recording').waitFor();
  await page.waitForTimeout(1100);
  await page.click('.recording');
  await page.locator('.record-form audio').waitFor();
  await page.check('.consent input');
  // Lose the POST response after the server commits the recording.
  await page.route('**/api/recordings',async route=>{
    const res=await route.fetch();
    assert.equal(res.status(),201);
    await route.abort();
  },{times:1});
  await page.click('.form-submit');
  await page.getByText(/Не вдалося зберегти/).waitFor();
  await page.reload();
  await page.locator('#mine').waitFor();
  const admin = await context.newPage();
  await admin.goto('/admin/');
  await admin.fill('input[name=token]',process.env.ADMIN_TOKEN);
  await admin.click('#login button');
  await admin.click('#imports summary');
  await admin.locator('#importStats',{hasText:'Кандидати · 28'}).waitFor();
  assert.equal(await admin.locator('#importRows article').count(),20);
  await admin.click('#importNext');
  await admin.locator('#importPage',{hasText:'2'}).waitFor();
  assert.equal(await admin.locator('#importRows article').count(),8);
  await admin.selectOption('#importPhrase','water');
  await admin.selectOption('#importLang','uk');
  await admin.selectOption('#provider','tatoeba');
  await admin.click('#imports summary');
  await admin.locator('#rows article button',{hasText:'Прослухати'}).click();
  await admin.waitForFunction(()=>document.querySelector('article audio')?.currentTime > 0);
  await admin.click('[data-action=approved]');
  await admin.locator('#rows article').waitFor({state:'detached'});
  await page.reload();
  await page.locator('.mobile-modes button').last().click();
  await page.locator('.voice-row',{hasText:'Харків'}).click();
  await page.locator('.player-id strong',{hasText:'Привіт із Харкова'}).waitFor();
  await page.waitForFunction(()=>[...document.querySelectorAll('audio')].some(a=>a.ended&&a.currentTime>0));
  await page.click('.player-info');
  await page.getByText('Поскаржитися на запис').click();
  await page.getByText('Скаргу передано модератору.').waitFor();
  await page.click('.dialog-head button');
  await page.click('#mine');
  // QA-14: owner sees published moderation status in My recordings
  await page.locator('#owned p',{hasText:'Опубліковано'}).waitFor();
  page.once('dialog', d=>d.accept());
  await page.click('#owned button');
  await page.locator('#owned button').waitFor({state:'detached'});
  // AUD-005: rapid multi-voice click race test (desktop layout keeps voice list visible)
  await page.click('.dialog-head button');
  await page.setViewportSize({width:1440,height:900});
  await page.locator('.quick button',{hasText:'Привіт'}).click();
  await page.locator('.result-tabs button').first().click();
  await page.locator('.voice-row').nth(2).waitFor();
  const thirdVoiceText = await page.locator('.voice-row').nth(2).locator('.row-text strong').innerText();
  await page.locator('.voice-row').nth(0).click();
  await page.locator('.voice-row').nth(1).click();
  await page.locator('.voice-row').nth(2).click();
  await page.locator('.player-id strong',{hasText:thirdVoiceText}).waitFor();
  assert.equal(await page.locator('audio').count(),1);
  // AUD-005: deep link and browser Back/Forward history (AUD-003)
  await page.goto('/?phrase=good_morning');
  await page.locator('.quick .active',{hasText:'Доброго ранку'}).waitFor();
  await page.locator('.quick button',{hasText:'Привіт'}).click();
  await page.locator('.quick .active',{hasText:'Привіт'}).waitFor();
  await page.goBack();
  await page.locator('.quick .active',{hasText:'Доброго ранку'}).waitFor();
  // AUD-005: transient network error shows retry button and recovers cleanly
  await page.route('**/api/phrases/water/details', route=>route.abort(), {times:1});
  await page.click('.quick-all');
  await page.locator('.catalog-row',{hasText:'Вода'}).click();
  await page.locator('.retry-list').waitFor();
  await page.click('.retry-list');
  await page.locator('.retry-list').waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('Mobile Chromium microphone, moderation, playback and deletion passed');
} finally {
  await browser.close();
}
