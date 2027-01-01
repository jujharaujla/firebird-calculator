/*
 * Scoped numerical functions for the ARM calculator. GPL-3.0.
 * All bodies are subranges of the original compiled program. Every nested
 * invocation shares the same work allowance and restores the index variable.
 */
static double sample(unsigned mark, double x) {
    if (!spend(4)) return NAN;
    variables[code[mark].letter] = x;
    return evaluate(mark+1, code[mark].end);
}

static double sequence(enum Op op, unsigned mark, double low, double high) {
    if (floor(low) != low || floor(high) != high) { fail(DOMAIN); return NAN; }
    if (fabs(high-low) > 10000 || fabs(low) > 9e15 || fabs(high) > 9e15) {
        fail(WORK_LIMIT); return NAN;
    }
    int reverse = high < low;
    if (reverse) {
        double first = high+1;
        high = low-1;
        low = first;
    }
    double total = op == SUM ? 0 : 1, correction = 0;
    for (double k=low; k<=high; ++k) {
        double x = sample(mark,k);
        if (err) return NAN;
        if (op == SUM) {
            // Compensate the rounding lost in a long sequence of additions.
            double y = x-correction, next = total+y;
            correction = (next-total)-y;
            total = next;
        } else total *= x;
        if (!isfinite(total)) { fail(RANGE); return NAN; }
    }
    if (!reverse) return total;
    if (op == SUM) return -total;
    if (!total) { fail(DIV_ZERO); return NAN; }
    return 1/total;
}

typedef struct { unsigned mark; double a,b; } Integral;
// Integrate over t in [0,1] after x=a+(b-a)*t^2*(3-2t). The derivative
// vanishes at the endpoints, improving behavior for integrable edge poles.
// Use the nearer endpoint for the interpolation to reduce cancellation.
static double integrand(Integral *ctx, double t) {
    double x = t < .5 ? ctx->a + (ctx->b-ctx->a)*t*t*(3-2*t)
                      : ctx->b - (ctx->b-ctx->a)*(1-t)*(1-t)*(1+2*t);
    if (x == ctx->a || x == ctx->b) { fail(NO_CONVERGENCE); return NAN; }
    return sample(ctx->mark,x) * (6*t*(1-t)) * (ctx->b-ctx->a);
}

// The 7-point Gauss rule is embedded in the 15-point Kronrod rule. Neither
// samples the endpoints. Compare both estimates before subdividing a panel.
static double integrate(Integral *ctx, double left, double right, double tol, int depth) {
    static const double abscissa[] = {
        .991455371120812639, .949107912342758525, .864864423359769073, .741531185599394440,
        .586087235467691130, .405845151377397167, .207784955007898468
    };
    static const double wk[] = {
        .022935322010529225, .063092092629978553, .104790010322250184, .140653259715525919,
        .169004726639267903, .190350578064785410, .204432940075298892, .209482141084727828
    };
    static const double wg[] = {
        .129484966168869693, .279705391489276668, .381830050505118945, .417959183673469388
    };
    double mid = (left+right)/2, half = (right-left)/2;
    double center = integrand(ctx,mid);
    double g = wg[3]*center, k = wk[7]*center;
    for (int i=0; i<7 && !err; ++i) {
        double step = abscissa[i]*half;
        double lower = integrand(ctx,mid-step);
        double pair = lower + integrand(ctx,mid+step);
        k += wk[i]*pair;
        if (i%2) g += wg[i/2]*pair;
    }
    if (err) return NAN;
    k *= half;
    g *= half;
    double error = fabs(k-g);
    if (error <= tol + 2e-11*fabs(k)) return k;
    if (!depth) {
        if (error <= 1e-9 + 1e-8*fabs(k)) return k;
        fail(NO_CONVERGENCE);
        return NAN;
    }
    double lower = integrate(ctx,left,mid,tol/2,depth-1);
    if (err) return NAN;
    return lower + integrate(ctx,mid,right,tol/2,depth-1);
}

// Forward-mode automatic differentiation. Propagate the first two
// derivatives with the value, without selecting a finite difference step.
typedef struct { double v,d,dd; } Jet;
static Jet constant(double v) { return (Jet){v,0,0}; }
static Jet compose(Jet a, double value, double slope, double second) {
    return (Jet){value, slope*a.d, second*a.d*a.d+slope*a.dd};
}
static Jet multiply(Jet a, Jet b) {
    return (Jet){a.v*b.v, a.d*b.v+a.v*b.d, a.dd*b.v+2*a.d*b.d+a.v*b.dd};
}
static Jet reciprocal(Jet a) {
    double r = 1/a.v;
    return compose(a,r,-r*r,2*r*r*r);
}
static Jet differentiated(enum Op op, Jet a, Jet b) {
    double x = a.v, y = b.v, v = apply(op,x,y,scale);
    if (!isfinite(v)) { fail(NO_DERIVATIVE); return constant(NAN); }
    if (!a.d && !a.dd && !b.d && !b.dd) return constant(v);
    double k, h;
    switch (op) {
        case NEG: return compose(a,v,-1,0);
        case PERCENT: return compose(a,v,.01,0);
        case PLUS: return (Jet){v,a.d+b.d,a.dd+b.dd};
        case MINUS: return (Jet){v,a.d-b.d,a.dd-b.dd};
        case TIMES: return multiply(a,b);
        case DIVIDE: return multiply(a,reciprocal(b));
        case POWER: case ROOT:
            if (op == ROOT) { b = reciprocal(b); y = b.v; }
            if (!b.d && !b.dd) {
                if (y == 0) return constant(1);
                if (y == 1) return a;
                if (!x) {
                    if (y == 2) return multiply(a,a);
                    if (y > 2 && trunc(y) == y) return constant(0);
                    break;
                }
                return compose(a,v,y*v/x,y*(y-1)*v/(x*x));
            }
            if (x <= 0) break;
            return compose(multiply(b,compose(a,log(x),1/x,-1/(x*x))),v,v,v);
        case SQRT: return compose(a,v,.5/v,-.25/(v*x));
        case CBRT: return compose(a,v,v/(3*x),-2*v/(9*x*x));
        case ABS:
            if (x == 0) break;
            return compose(a,v,x>0?1:-1,0);
        case EXP: return compose(a,v,v,v);
        case LN: case LOG: case LOG2_:
            k = op==LN ? 1 : op==LOG ? 1/log(10) : 1/log(2);
            return compose(a,v,k/x,-k/(x*x));
        case LOGBASE:
            return multiply(compose(a,log(x),1/x,-1/(x*x)),
                            reciprocal(compose(b,log(y),1/y,-1/(y*y))));
        case DEG: return compose(a,v,1/RAD,0);
        case RADIAN: return compose(a,v,RAD,0);
        case SIN: return compose(a,v,scale*cos(x*scale),-scale*scale*v);
        case COS: return compose(a,v,-scale*sin(x*scale),-scale*scale*v);
        case TAN: case COT:
            k = scale*(1+v*v);
            return compose(a,v,op==TAN?k:-k,2*scale*k*v);
        case SEC: case CSC:
            k = op==SEC ? tan(x*scale) : -cos(x*scale)/sin(x*scale);
            return compose(a,v,v*k*scale,v*(k*k+v*v)*scale*scale);
        case ASEC: case ACSC:
            return differentiated(op==ASEC?ACOS:ASIN,reciprocal(a),constant(0));
        case ASIN: case ACOS:
            h = 1-x*x;
            k = (op==ASIN?1:-1)/(scale*sqrt(h));
            return compose(a,v,k,k*x/h);
        case ATAN: case ACOT:
            h = 1+x*x;
            k = (op==ATAN?1:-1)/(scale*h);
            return compose(a,v,k,-2*k*x/h);
        case SINH: return compose(a,v,cosh(x),v);
        case COSH: return compose(a,v,sinh(x),v);
        case TANH: case COTH: return compose(a,v,1-v*v,-2*v*(1-v*v));
        case SECH: return compose(a,v,-v*tanh(x),v*(1-2*v*v));
        case CSCH: return compose(a,v,-v/tanh(x),v*(1+2*v*v));
        case ASINH: case ACOSH:
            h = x*x + (op==ASINH ? 1 : -1);
            k = 1/sqrt(h);
            return compose(a,v,k,-k*x/h);
        case ATANH: case ACOTH:
            k = 1/(1-x*x);
            return compose(a,v,k,2*x*k*k);
        case ASECH: case ACSCH:
            return differentiated(op==ASECH?ACOSH:ASINH,reciprocal(a),constant(0));
        case HYPOT:
            k = (x*a.d+y*b.d)/v;
            return (Jet){v,k,(a.d*a.d+x*a.dd+b.d*b.d+y*b.dd-k*k)/v};
        case ATAN2_:
            h = x*x+y*y;
            k = (a.d*y-x*b.d)/(scale*h);
            return (Jet){v,k,(a.dd*y-x*b.dd)/(scale*h)-2*k*(x*a.d+y*b.d)/h};
        case MIN: case MAX:
            if (x == y) break;
            return v == x ? a : b;
        case FLOOR: case CEIL: case TRUNC: case FRAC:
            if (x == trunc(x) && (x || op==FLOOR || op==CEIL)) break;
            if (op == FRAC) return compose(a,v,1,0);
            return constant(v);
        case SIGN:
            if (!x) break;
            return constant(v);
        default: break;
    }
    fail(NO_DERIVATIVE);
    return constant(NAN);
}

static double derivative(unsigned mark, double point, double order) {
    if (order != 1 && order != 2) { fail(DOMAIN); return NAN; }
    Jet stack[LIMIT];
    unsigned letter = code[mark].letter, top = 0;
    variables[letter] = point;
    for (unsigned i=mark+1; i<code[mark].end; ++i) {
        enum Op op = code[i].op;
        if (!spend(op < POWER ? 5 : 24)) return NAN;
        if (op == CONST) stack[top++] = constant(code[i].value);
        else if (op == VARIABLE) {
            unsigned id = (unsigned)code[i].value;
            stack[top++] = (Jet){variables[id], id == letter, 0};
        } else {
            if (op >= BLOCK || op == DMS) { fail(NO_DERIVATIVE); return NAN; }
            int two = two_args(op);
            if (top < (unsigned)(1+two)) { fail(SYNTAX); return NAN; }
            Jet b = two ? stack[--top] : constant(0);
            Jet r = differentiated(op,stack[top-1],b);
            if (err || !isfinite(r.d) || (order==2 && !isfinite(r.dd))) {
                fail(NO_DERIVATIVE); return NAN;
            }
            stack[top-1] = r;
        }
    }
    if (top != 1) { fail(SYNTAX); return NAN; }
    return order == 1 ? stack[0].d : stack[0].dd;
}
static double scoped_value(enum Op op, unsigned mark, double a, double b) {
    unsigned letter = code[mark].letter;
    double saved = variables[letter], result;
    if (op == DERIVATIVE) result = derivative(mark,a,b);
    else if (op == SUBSTITUTE) result = sample(mark,a);
    else if (op == INTEGRAL) {
        Integral ctx = {mark,a,b};
        result = a == b ? 0 : integrate(&ctx,0,1,1e-12,15);
    } else result = sequence(op,mark,a,b);
    variables[letter] = saved;
    return result;
}
