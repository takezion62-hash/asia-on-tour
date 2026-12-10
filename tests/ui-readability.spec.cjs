'use strict';
const {test,expect}=require('@playwright/test');

test('navigation stays readable and every page remains reachable',async({page})=>{
  await page.goto('/');
  const nav=page.locator('.sidebar .nav');
  const home=nav.locator('button[data-page="home"]');
  const about=nav.locator('button[data-page="about"]');
  const audit=nav.locator('a.audit-nav');
  await expect(home.locator('span')).toBeVisible();
  await expect(audit).toHaveAttribute('href','./verification.html');
  const mobile=page.viewportSize().width<=640;
  if(mobile){
    await expect(nav).toHaveCSS('overflow-x','auto');
    expect(await nav.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);
    expect((await home.boundingBox()).height).toBeGreaterThanOrEqual(44);
    expect(await nav.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1)).toBe(true);
    await about.scrollIntoViewIfNeeded();
    expect(await nav.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
    await expect(about.locator('span')).toBeVisible();
  }
  await about.click();
  await expect(page.locator('#page-about')).toBeVisible();
  await expect(about).toHaveClass(/active/);
  await home.click();
  await expect(page.locator('#page-home')).toBeVisible();
});
