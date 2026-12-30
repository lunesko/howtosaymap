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
  await page.locator('#city-strip button').first().waitFor();
  await page.locator('#recording-panel summary').click();
  await page.locator('#variants button',{hasText:'Salut · неформально'}).click();
  assert.equal(await page.inputValue('#m-phrase-text'),'Salut');
  assert.equal(await page.inputValue('#m-language'),'fr');
  await page.click('#close-modal-btn');
  await page.locator('#variants button',{hasText:'Bonjour · нейтрально'}).click();
  assert.equal(await page.textContent('#insp-phrase'),'Bonjour');
  await page.locator('#recording-panel summary').click();
  await page.fill('#phrase-filter-input','Gracias');
  await page.locator('#phrase-chips .active',{hasText:'Дякую'}).waitFor();
  await page.fill('#phrase-filter-input','Hello');
  await page.locator('#phrase-chips .active',{hasText:'Привіт'}).waitFor();
  await page.click('#open-add-modal-btn');
  await page.fill('#m-phrase-text','Привіт із Харкова');
  await page.getByRole('button',{name:'Харків',exact:true}).click();
  await page.click('#rec-start-btn');
  await page.waitForFunction(()=>Number(document.querySelector('#rec-timer').textContent) >= 0.6);
  await page.click('#rec-stop-btn');
  await page.locator('#rec-preview-wrap').waitFor();
  await page.check('#voice-consent');
  await page.click('#submit-voice-btn');
  await page.locator('#form-success').waitFor();
  await page.click('#close-modal-btn');
  const admin = await context.newPage();
  await admin.goto('/admin/');
  await admin.fill('input[name=token]',process.env.ADMIN_TOKEN);
  await admin.click('#login button');
  await admin.locator('#rows article button',{hasText:'Прослухати'}).click();
  await admin.waitForFunction(()=>document.querySelector('article audio')?.currentTime > 0);
  await admin.click('[data-action=approved]');
  await admin.locator('#rows article').waitFor({state:'detached'});
  await page.reload();
  await page.locator('#city-strip button',{hasText:'Харків'}).click();
  assert.equal(await page.textContent('#insp-phrase'),'Привіт із Харкова');
  await page.click('#play-voice-btn');
  await page.getByText('Прослухано',{exact:true}).waitFor();
  await page.click('#mine');
  page.once('dialog', d=>d.accept());
  await page.click('#owned button');
  await page.locator('#owned button').waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('Mobile Chromium microphone, moderation, playback and deletion passed');
} finally {
  await browser.close();
}
