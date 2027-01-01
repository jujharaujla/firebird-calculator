import {test,expect} from '@playwright/test';

test('samples run entirely in the LCD and Esc restores the calculation and caret',async({page:p})=>{
  await p.goto('./');
  await p.locator('.home-menu').waitFor();
  await p.keyboard.press('a');
  await p.keyboard.type('2+5');
  await p.keyboard.press('ArrowLeft');
  const lcd=p.locator('#screen'),game=lcd.locator('#program-screen');
  for (const n of [1,2]) {
    await p.locator('[data-action=help]').click();
    await p.locator('dialog [data-action=game-'+n+']').click();
    await expect(game).toHaveAttribute('data-level','1');
    await expect(game).toHaveAttribute('data-moves','0');
    await expect(game).toHaveAccessibleName(n===1?/^Beam Grove/:/^Number Hop/);
    const {width,height}=await game.boundingBox();
    expect(width/height).toBeCloseTo(4/3,1);
    await game.click({position:{x:width*(n===1?96:112)/320,y:height*(n===1?154:74)/240}});
    await expect(game).toHaveAttribute('data-moves','1');
    if(n===1) {
      await expect(game).toHaveAttribute('data-solved','true');
      await p.locator('[data-key=Enter]').click();
      await expect(game).toHaveAttribute('data-level','2');
    } else {
      await p.keyboard.press('ArrowDown');
      await expect(game).toHaveAttribute('data-moves','2');
      await p.keyboard.press('Backspace');
      await expect(game).toHaveAttribute('data-moves','1');
    }
    await p.keyboard.press('r');
    await expect(game).toHaveAttribute('data-moves','0');
    await p.locator('[data-key=Escape]').click();
    await expect(game).toHaveCount(0);
    await expect(p.locator('.entry')).toHaveAttribute('aria-valuetext','2+5');
  }
  await p.keyboard.press('3');
  await p.keyboard.press('Enter');
  await expect(p.locator('output')).toHaveText('37');
});
