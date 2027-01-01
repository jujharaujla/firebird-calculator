// One independent Home → Scratchpad session per tester. Drive the rendered
// controller and read the LCD. No answer is computed by the production engine
// on behalf of a test. The reference answers below are fixed independently.
const output=({lcd})=>lcd('.history output');
const entry=({lcd})=>lcd('.entry');
const error=({lcd})=>lcd('.lcd-error');
const checkDraft=(t,text)=>t.expect(entry(t)).toHaveAttribute('aria-valuetext',text);
const ratio=async(t,n,d)=>{
  const fraction=output(t).last().locator('.ratio');
  await t.expect(fraction).toBeVisible();
  const top=fraction.locator(':scope > span').first();
  const bottom=fraction.locator(':scope > span').last();
  await t.expect(top).toHaveText(n);
  await t.expect(bottom).toHaveText(d);
  const a=await top.boundingBox(),b=await bottom.boundingBox();
  t.expect(a.y+a.height).toBeLessThanOrEqual(b.y+1);
};

// Waiting for a new row catches dropped inputs even if two answers coincide.
async function answer(t,input,wanted) {
  const rows=output(t),before=await rows.count();
  if(Array.isArray(input))await t.key(...input);
  else await t.send(input);
  const label=Array.isArray(input)?input.join(' '):input;
  await t.expect(rows.nth(before),label).toHaveText(wanted);
  await t.expect(rows,label).toHaveCount(before+1);
  await t.expect(error(t)).toBeHidden();
  await checkDraft(t,'');
}
async function reject(t,text,reason) {
  const rows=output(t),before=await rows.count();
  await t.send(text);
  await t.expect(error(t)).toContainText(reason);
  await t.expect(rows).toHaveCount(before);
  await checkDraft(t,text);
  await t.key('Control','Backspace');
  await checkDraft(t,'');
  await t.expect(error(t)).toBeHidden();
}
function tester(id,title,expected,scenario) {
  return {id,title,expected,run:async t=>{
    await t.key('a');
    await checkDraft(t,'');
    await scenario(t);
  }};
}

export const cases=[
  tester(1,'Order of operations on the number pad',
    '2+3×4 gives 14. The parenthesized form gives 20.',async t=>{
      await answer(t,['2','+','3','*','4','Enter'],'14');
      await answer(t,['(','2','+','3',')','*','4','Enter'],'20');
    }),
  tester(2,'Chained exponents and parentheses',
    '2^3^2 gives 512, with a nested exponent. Grouping 2^3 first gives 64.',async t=>{
      await answer(t,['2','^','3','^','2','Enter'],'512');
      await t.expect(t.lcd('.history sup sup')).toHaveText('2');
      await answer(t,'(2^3)^2','64');
    }),
  tester(3,'Negative sign versus a negative base',
    'The sign outside the square gives −9. Squaring the negative base gives 9.',async t=>{
      await answer(t,['neg','3','square','Enter'],'−9');
      await answer(t,['(','neg','3',')','square','Enter'],'9');
    }),
  tester(4,'Implicit multiplication between grouped terms',
    '2(3+4) gives 14 and (1+2)(4−1) gives 9.',async t=>{
      await answer(t,['2','(','3','+','4',')','Enter'],'14');
      await answer(t,'(1+2)(4-1)','9');
    }),
  tester(5,'Auto mode and exact answer recall',
    '1/2+1/3 stacks 5 over 6. Ctrl + negative inserts Ans and adding 1/6 gives 1.',async t=>{
      await answer(t,['1','/','2','+','1','/','3','Enter'],'5/6');
      await ratio(t,'5','6');
      await answer(t,['Control','neg','+','1','/','6','Enter'],'1');
    }),
  tester(6,'Approximate a single answer',
    'Ctrl + Enter gives 0.1428571429. Normal Enter still returns the exact fraction 1/7.',async t=>{
      await answer(t,['1','/','7','Control','Enter'],'0.1428571429');
      await answer(t,['1','/','7','Enter'],'1/7');
      await ratio(t,'1','7');
    }),
  tester(7,'Decimal entry and propagation through Ans',
    'A decimal operand gives 0.3333333333. Adding 1/6 to that answer gives decimal 0.5.',async t=>{
      await answer(t,['1','.','0','/','3','Enter'],'0.3333333333');
      await answer(t,'ans+1/6','0.5');
      await t.expect(output(t).last().locator('.ratio')).toHaveCount(0);
    }),
  tester(8,'Store, use and overwrite a rational variable',
    'x:=5 gives 5, x+2 gives 7, then x:=−4/6 simplifies to −2/3 and 3x gives −2.',async t=>{
      await answer(t,['x','Control','template','5','Enter'],'5');
      await answer(t,['x','+','2','Enter'],'7');
      await answer(t,'x:=-4/6','−2/3');
      await answer(t,'3x','−2');
    }),
  tester(9,'Division error keeps the last successful result',
    'Divide by zero stays on the LCD without a new row. Clearing the error leaves Ans equal to 42.',async t=>{
      await answer(t,['6','*','7','Enter'],'42');
      await reject(t,'1/0','Cannot divide by zero.');
      await answer(t,['Control','neg','+','1','Enter'],'43');
    }),
  tester(10,'Exact integer cancellation beyond binary64 precision',
    'Adjacent integers above 2^53 differ by 1 even when the intermediate sum is stored.',async t=>{
      await answer(t,'(2^53+1)-2^53','1');
      await answer(t,'x:=2^53+1','9007199254740993');
      await answer(t,'x-2^53','1');
    }),
  tester(11,'Negative fractions and integer parts',
    'For −7/3, floor gives −3, iPart gives −2 and fPart gives −1/3.',async t=>{
      await answer(t,'floor(-7/3)','−3');
      await answer(t,'iPart(-7/3)','−2');
      await answer(t,'fPart(-7/3)','−1/3');
    }),
  tester(12,'Remainders with negative dividends',
    'mod(−17,5) gives 3, remain gives −2 and intDiv gives −3.',async t=>{
      await answer(t,'mod(-17,5)','3');
      await answer(t,'remain(-17,5)','−2');
      await answer(t,'intDiv(-17,5)','−3');
    }),
  tester(13,'Radicals and odd roots with a negative radicand',
    '√(81/100) returns 9/10. The real cube root of −8/27 is −2/3.',async t=>{
      await answer(t,'sqrt(81/100)','9/10');
      await ratio(t,'9','10');
      await answer(t,'cbrt(-8/27)','−2/3');
    }),
  tester(14,'Scientific entry with a signed exponent',
    'The EE key represents powers of ten. 3.2E−3 multiplied by 1000 gives 3.2.',async t=>{
      await answer(t,['3','.','2','EE','neg','3','Enter'],'0.0032');
      await answer(t,['Control','neg','*','1','0','0','0','Enter'],'3.2');
    }),
  tester(15,'Explicit degree input in a radian Scratchpad',
    'sin(π/6), sin(30°) and cos(59°60′) are each 0.5 without changing RAD.',async t=>{
      await t.expect(t.lcd('[data-cmd=angle]')).toHaveText('RAD');
      await answer(t,['s','i','n','(','pi','/','6',')','Enter'],'0.5');
      await answer(t,'sin(30°)','0.5');
      await answer(t,'cos(dms(59,60,0))','0.5');
      await t.expect(t.lcd('[data-cmd=angle]')).toHaveText('RAD');
    }),
  tester(16,'Factorial, combinations and permutations',
    '0! gives 1. Choosing three of ten gives 120 groups or 720 ordered triples.',async t=>{
      await answer(t,'0!','1');
      await answer(t,'nCr(10,3)','120');
      await answer(t,'nPr(10,3)','720');
      await answer(t,'ans/3!','120');
    }),
  tester(17,'Lazy conditions at a removable singularity',
    'At x=0 the unused 1/x branch cannot cause an error. The chosen rational branch remains exact.',async t=>{
      await answer(t,'x:=0','0');
      await answer(t,'when(x=0,2/7,1/x)','2/7');
      await answer(t,'piecewise(1/x,x<0,1/2,x=0,x^2,)','1/2');
      await answer(t,'ans+1/2','1');
    }),
  tester(18,'Local sequence indices preserve stored variables',
    'The first four reciprocal terms sum to 25/12 and the outer n remains 11.',async t=>{
      await answer(t,'n:=11','11');
      await answer(t,'sum(seq(1/n,n,1,4))','25/12');
      await ratio(t,'25','12');
      await answer(t,'n','11');
    }),
  tester(19,'Function arguments shadow a stored variable',
    'With x=10 and f(x)=x²−1, f(−3) gives 8 and f(x) gives 99. Stored x stays 10.',async t=>{
      await answer(t,'x:=10','10');
      await answer(t,'f(x):=x^2-1','Done');
      await answer(t,'f(-3)','8');
      await answer(t,'f(x)','99');
      await answer(t,'x','10');
    }),
  tester(20,'Solve simultaneous equations and index the answer',
    '2x+y=1 and x−y=0 give two exact thirds. The second answer times 3 gives 1.',async t=>{
      await answer(t,'linSolve({2x+y=1,x-y=0},{x,y})','{1/3,1/3}');
      await t.expect(output(t).last().locator('.ratio')).toHaveCount(2);
      await answer(t,'3*ans[2]','1');
    }),
  tester(21,'Real, repeated and complex polynomial roots',
    'The real root list of x²+1 is empty. Complex mode gives −ⅈ and ⅈ. A double root repeats.',async t=>{
      await answer(t,'polyRoots(x^2+1,x)','{}');
      await answer(t,'cPolyRoots(x^2+1,x)','{−ⅈ,ⅈ}');
      await answer(t,'polyRoots((x-3)^2,x)','{3,3}');
    }),
  tester(22,'Singular matrix rejection and recovery',
    'A singular matrix has determinant zero and no inverse. The next valid matrix has determinant −2.',async t=>{
      await answer(t,'det([[1,2][2,4]])','0');
      await reject(t,'inverse([[1,2][2,4]])',/singular|no inverse/i);
      await answer(t,'det([[1,2][3,4]])','−2');
      await t.expect(t.lcd('.history').last().locator('.math-row')).toHaveCount(2);
    }),
  tester(23,'Descriptive statistics and the choice of denominator',
    'For the list 1,2,3 the mean and median are 2. Population variance is 2/3 and sample deviation is 1.',async t=>{
      await answer(t,'mean({1,2,3})','2');
      await answer(t,'median({3,1,2})','2');
      await answer(t,'varPop({1,2,3})','2/3');
      await answer(t,'stdDevSamp({1,2,3})','1');
    }),
  tester(24,'Inclusive binomial intervals',
    'For four fair tosses, exactly two heads has probability 0.375 and one to three inclusive has probability 0.875.',async t=>{
      await answer(t,'binomPdf(4,0.5,2)','0.375');
      await answer(t,'binomCdf(4,0.5,1,3)','0.875');
      await answer(t,'binomCdf(4,0.5,2,2)','0.375');
    }),
  tester(25,'Definite integration and a derivative at a point',
    'The integral of x² from 0 to 3 gives 9. The derivative of x³ at −2 gives 12. The stored x remains 7.',async t=>{
      await answer(t,'x:=7','7');
      await answer(t,'nInt(x^2,x,0,3)','9');
      await answer(t,'nDerivative(x^3,x=-2)','12');
      await answer(t,'x','7');
    }),
];
