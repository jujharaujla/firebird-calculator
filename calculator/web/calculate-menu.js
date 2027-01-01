import {distributions} from './distributions.js';
import {call,put,distributionForm,financeSolver,derivative,linear,polynomialForm,matrix,recall,clearLetters} from './calc-panels.js';

// Menu keys follow the non-CAS handheld. Submenus use the same cursor
// and parent stack as the document, graph, geometry and data menus.
const sub=(title,kind)=>[title,'menu:'+kind];
const fn=(title,name)=>[title,'calc:call:'+name];
const run=(title,name)=>[title,'calc:'+name];
const write=(title,text)=>[title,'text:'+text];
const template=(title,id)=>[title,'calc:template:'+id];
const menu=(title,...rows)=>({title,rows,calculator:true});
const menus={
  menu:menu('Calculator',sub('Actions','actions'),sub('Number','number'),sub('Algebra','algebra'),
    sub('Calculus','calculus'),sub('Probability','probability'),sub('Statistics','calcStats'),
    sub('Matrix & Vector','matrix'),sub('Finance','finance'),sub('Functions & Programs','programs')),
  actions:menu('Actions',write('Define','Define '),run('Recall Definition','recall'),write('Delete Variable','DelVar '),
    run('Clear a–z…','clear'),['Clear History','clear-history'],write('Insert Comment','© '),
    sub('Library','libraries'),sub('Lock','lock')),
  libraries:menu('Library',run('Functions in This Problem…','functions'),sub('Catalog','catalog')),
  lock:menu('Lock',write('Lock','Lock '),write('Unlock','Unlock '),fn('Get Lock Info','getLockInfo')),
  number:menu('Number',run('Convert to Decimal','post:▶Decimal'),run('Approximate to Fraction','post:▶approxFraction'),
    fn('Factor','factor'),fn('Least Common Multiple','lcm'),fn('Greatest Common Divisor','gcd'),
    fn('Remainder','remain'),sub('Fraction Tools','fractions'),sub('Number Tools','numbers'),sub('Complex Number Tools','complex')),
  fractions:menu('Fraction Tools',run('Proper Fraction','post:▶properFrac'),fn('Numerator','numerator'),fn('Denominator','denominator')),
  numbers:menu('Number Tools',fn('Round','round'),fn('Integer Part','iPart'),fn('Fractional Part','fPart'),
    fn('Sign','sign'),fn('Absolute Value','abs'),fn('Floor','floor'),fn('Ceiling','ceiling'),fn('Integer Division','intDiv'),fn('Modulo','mod')),
  complex:menu('Complex Number Tools',fn('Complex Conjugate','conj'),fn('Real Part','real'),
    fn('Imaginary Part','imag'),fn('Polar Angle','angle'),fn('Magnitude','abs'),write('Imaginary Unit','ⅈ')),
  algebra:menu('Algebra',fn('Numerical Solve','nSolve'),run('Solve System of Linear Equations…','linear'),
    sub('Polynomial Tools','polynomials')),
  polynomials:menu('Polynomial Tools',run('Find Roots of Polynomial…','polynomial'),
    fn('Real Roots of Polynomial','polyRoots'),fn('Complex Roots of Polynomial','cPolyRoots')),
  calculus:menu('Calculus',run('Numerical Derivative at a Point…','derivative'),template('Numerical Integral',14),
    template('Sum',12),template('Product',13),fn('Numerical Function Minimum','nfMin'),fn('Numerical Function Maximum','nfMax')),
  probability:menu('Probability',run('Factorial','post:!'),template('Permutations',10),template('Combinations',9),
    sub('Random','random'),sub('Distributions','distributions')),
  distributions:menu('Distributions',...distributions.map(([label],n)=>run(label+'…','distribution:'+n))),
  random:menu('Random',fn('Number','rand'),fn('Integer','randInt'),fn('Normal','randNorm'),
    fn('Binomial','randBin'),fn('Matrix','randMat'),fn('Sample','randSamp')),
  calcStats:menu('Statistics',sub('Stat Calculations','calculations'),['Stat Results','stat:results'],
    sub('List Math','listMath'),sub('List Operations','listOps'),sub('Distributions','distributions')),
  calculations:menu('Stat Calculations',['One-Variable Statistics…','stat:one'],['Two-Variable Statistics…','stat:two'],
    ['Linear Regression (mx+b)…','stat:reg:mx'],['Linear Regression (a+bx)…','stat:reg:bx']),
  listMath:menu('List Math',fn('Minimum','min'),fn('Maximum','max'),fn('Mean','mean'),fn('Median','median'),
    fn('Sum of Elements','sum'),fn('Product of Elements','product'),fn('Sample Standard Deviation','stdDevSamp'),
    fn('Population Standard Deviation','stdDevPop'),fn('Sample Variance','varSamp'),fn('Population Variance','varPop')),
  listOps:menu('List Operations',fn('Sort Ascending','sortA'),fn('Sort Descending','sortD'),fn('Dimension','dim'),
    fn('Cumulative Sum','cumSum'),fn('Difference List','deltaList'),fn('New List','newList'),fn('Augment','augment'),fn('Sequence','seq')),
  matrix:menu('Matrix & Vector',sub('Create','createMatrix'),fn('Transpose','transpose'),fn('Determinant','det'),
    fn('Row-Echelon Form','ref'),fn('Reduced Row-Echelon Form','rref'),fn('Simultaneous','simult'),
    sub('Norms','norms'),sub('Dimensions','dimensions'),sub('Row Operations','rowOps'),
    sub('Element Operations','elementOps'),sub('Advanced','advancedMatrix'),sub('Vector','vectors')),
  createMatrix:menu('Create',run('Matrix…','matrix'),fn('Identity','identity'),fn('Diagonal','diag'),
    fn('Random Matrix','randMat'),fn('New Matrix','newMat'),fn('Augment','augment'),fn('Column Augment','colAugment'),
    fn('List to Matrix','list2mat'),fn('Matrix to List','mat2list')),
  norms:menu('Matrix Norms',fn('Norm','norm'),fn('Row Norm','rowNorm'),fn('Column Norm','colNorm')),
  dimensions:menu('Dimensions',fn('Dimension','dim'),fn('Row Dimension','rowDim'),fn('Column Dimension','colDim'),
    fn('Trace','trace')),
  rowOps:menu('Row Operations',fn('Swap Rows','rowSwap'),fn('Add Rows','rowAdd'),fn('Multiply Row','mRow'),
    fn('Multiply and Add Row','mRowAdd')),
  elementOps:menu('Element Operations',write('Element Addition','+'),write('Element Subtraction','-'),
    write('Element Multiplication','.*'),write('Element Division','./'),write('Element Power','.^')),
  advancedMatrix:menu('Advanced',fn('Inverse','inverse'),fn('Trace','trace'),fn('Diagonal','diag')),
  vectors:menu('Vector',fn('Unit Vector','unitV'),fn('Cross Product','crossP'),fn('Dot Product','dotP')),
  finance:menu('Finance',run('Finance Solver…','finance'),sub('TVM Functions','tvmFunctions'),
    sub('Cash Flows','cash'),sub('Interest Conversion','rates')),
  tvmFunctions:menu('TVM Functions',fn('Number of Periods','tvmN'),fn('Interest Rate','tvmI'),
    fn('Present Value','tvmPV'),fn('Payment','tvmPmt'),fn('Future Value','tvmFV')),
  cash:menu('Cash Flows',fn('Net Present Value','npv'),fn('Internal Rate of Return','irr')),
  rates:menu('Interest Conversion',fn('Nominal Rate','nom'),fn('Effective Rate','eff')),
  programs:menu('Functions & Programs',sub('Program Editor','programEditor'),write('Define','Define '),
    run('Recall Definition','recall'),sub('Library','libraries'),sub('Sample Programs','samples')),
  programEditor:menu('Program Editor',['New…','book:add:program'],['Open…','browse']),
  samples:menu('Sample Programs',run('Beam Grove','game:1'),run('Number Hop','game:2')),
};
export function calculatorMenu(kind,calc) {
  if (!Object.hasOwn(menus,kind))return;
  const m=menus[kind];
  const rows=m.rows.map((row,i)=>{
    const enabled=row[1]!=='stat:results'||!!(calc.scope.stat||calc.scope.summary);
    return [row[0],row[1],null,!enabled,i<9?String(i+1):String.fromCharCode(56+i)];
  });
  return {...m,rows};
}
export function calculatorCommand(calc,cmd) {
  const [key,arg]=cmd.split(':');
  calc.render();
  switch(key) {
    case 'call':return call(calc,arg);
    case 'post':{
      if (calc.anchor!=null)calc.cursor=Math.max(calc.cursor,calc.anchor);
      calc.anchor=null;
      return put(calc,(calc.cursor?'':'ans')+arg);
    }
    case 'template':return calc.addTemplate(+arg);
    case 'derivative':return derivative(calc);
    case 'distribution':return distributionForm(calc,+arg);
    case 'matrix':return matrix(calc);
    case 'finance':return financeSolver(calc);
    case 'linear':return linear(calc);
    case 'polynomial':return polynomialForm(calc);
    case 'recall':return recall(calc);
    case 'functions':return recall(calc,true);
    case 'clear':return clearLetters(calc);
    case 'game':return calc.play(+arg);
    default:throw Error('Choose a calculator command.');
  }
}
