'use strict';
const {test,expect}=require('@playwright/test');

test('navigation stays readable and every page remains reachable',async({page})=>{
  await page.goto('/');
  const nav=page.locator('.sidebar .nav');
  const home=nav.locator('button[data-page="home"]');
  const about=nav.locator('button[data-page="about"]');
  const audit=nav.locator('a.audit-nav');
  await expect(home).toBeVisible();
  await expect(audit).toHaveAttribute('href','./verification.html');
  const mobile=page.viewportSize().width<=640;
  if(mobile){
    expect(await nav.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await expect(about).toBeHidden();
    await nav.locator('#nav-more').click();
    expect((await home.boundingBox()).height).toBeGreaterThanOrEqual(44);
    expect(await nav.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1)).toBe(true);
    expect(await nav.evaluate(el=>el.scrollLeft)).toBe(0);
    await expect(about.locator('span')).toBeVisible();
  }
  await about.click();
  await expect(page.locator('#page-about')).toBeVisible();
  await expect(about).toHaveClass(/active/);
  await home.click();
  await expect(page.locator('#page-home')).toBeVisible();
});
