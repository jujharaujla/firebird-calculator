"""Compare the browser's probability routines with SciPy, outside the app.

From a checkout with Node and a Python environment containing scipy, run
python scripts/compare-distributions.py. No browser, firmware or account needed.
"""
import json
import math
from pathlib import Path
import random
import subprocess

import scipy
from scipy import stats

rng = random.Random(233)
cases = []


def add(name, params, expected):
    if not math.isfinite(expected):
        raise ValueError(f"Non-finite SciPy result for {name} {params}")
    cases.append([name, params, float(expected)])


def interval():
    return sorted(rng.uniform(0.00001, 0.99999) for _ in range(2))


for _ in range(140):
    first, second = rng.randrange(1, 101), rng.randrange(1, 101)
    mean, sd = rng.uniform(-20, 20), rng.uniform(0.1, 10)
    for name, ref, params in (
        ("norm", stats.norm, [mean, sd]),
        ("t", stats.t, [first]),
        ("f", stats.f, [first, second]),
        ("chi2", stats.chi2, [first]),
    ):
        a, b = interval()
        x, y = float(ref.ppf(a, *params)), float(ref.ppf(b, *params))
        add(name + "pdf", [x] + params, ref.pdf(x, *params))
        add(name + "cdf", [x, y] + params, ref.cdf(y, *params) - ref.cdf(x, *params))
        add("inv" + name, [a] + params, x)
    n = rng.randrange(1, 300)
    p = rng.uniform(0.01, 0.99)
    for name, ref, params in (
        ("poiss", stats.poisson, [n*p]),
        ("geom", stats.geom, [p]),
        ("binom", stats.binom, [n, p]),
    ):
        a, b = interval()
        x, y = int(ref.ppf(a, *params)), int(ref.ppf(b, *params))
        add(name + "pdf", params + [x], ref.pmf(x, *params))
        # Both endpoints are included in the handheld's discrete CDF.
        add(name + "cdf", params + [x, y], ref.cdf(y, *params) - ref.cdf(x-1, *params))
        if name == "binom":
            add("invbinom", [a] + params, x)

code = """
import {distribution} from './calculator/web/distributions.js';
import {readFileSync} from 'node:fs';
const inputs=JSON.parse(readFileSync(0,'utf8'));
console.log(JSON.stringify(inputs.map(([name,params])=>distribution(name,params))));
"""
output = subprocess.check_output(
    ["node", "--input-type=module", "-e", code],
    input=json.dumps([c[:2] for c in cases], allow_nan=False).encode(),
    cwd=Path(__file__).resolve().parents[1],
)
observed = json.loads(output)
if len(observed) != len(cases) or len(cases) != 2660:
    raise ValueError("Incomplete reference sample")
errors = []
for actual, (name, args, expected) in zip(observed, cases):
    if type(actual) not in (float, int) or not math.isfinite(actual):
        raise ValueError(f"No finite value for {name} {args}")
    scaled_error = abs(expected - actual) / max(1, abs(expected))
    errors.append((scaled_error, name, args, expected, actual))
error, name, args, expected, actual = max(errors)
print(f"SciPy {scipy.__version__} · {len(cases)} cases · largest scaled error {error:.4g}")
print(f"{name}{args} returned {actual} · expected {expected}")
if error >= 1e-9:
    raise SystemExit("Discrepancy above the 1e-9 tolerance")
