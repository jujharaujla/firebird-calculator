/*
 * Firebird Calculator ROM, December 2026. GPL-3.0.
 * Runs as ARM code on Firebird. Parses once per request, then evaluates the
 * compiled stack program for a single input or a range of graph coordinates.
 * No uploaded code or text is executed by the host JavaScript engine.
 */
#include <stdint.h>
#include "samples/games.h"
#include <stddef.h>
#include <math.h>
#include <float.h>
#include <string.h>

#define PI 3.1415926535897932384626433832795
#define RAD (PI / 180.0)
#define LIMIT 256
#define SAMPLES 640
#define MAGIC 0x46424332

typedef struct {
    uint32_t magic, error, count, angle_mode;
    double start, step, ans, vars[26];
    char expression[LIMIT];
    uint32_t plot, serial;
    double results[SAMPLES];
} Mailbox;
_Static_assert(offsetof(Mailbox, results) == 512, "mailbox layout");
static volatile Mailbox *const io = (volatile Mailbox *)0x10000000;

enum Error { OK, SYNTAX, PARENS, UNKNOWN, UNDEFINED, DOMAIN, TOO_LONG, DIV_ZERO, RANGE,
    WORK_LIMIT, NO_DERIVATIVE, NO_CONVERGENCE, NO_BRANCH };
enum Op {
    CONST, VARIABLE, NEG, FACT, PERCENT, PLUS, MINUS, TIMES, DIVIDE, POWER,
    SIN, COS, TAN, ASIN, ACOS, ATAN, SINH, COSH, TANH, SQRT, CBRT, ABS,
    LN, LOG, EXP, FLOOR, CEIL, ROUND, SIGN, DEG, RADIAN, LOG2_, TRUNC,
    FRAC, SEC, CSC, COT, ASINH, ACOSH, ATANH, SECH, CSCH, COTH,
    ASEC, ACSC, ACOT, ASECH, ACSCH, ACOTH, DEG_INPUT, DMS, NOT_,
    ROOT, MIN, MAX, HYPOT, MOD, NCR, NPR, ATAN2_, LOGBASE, GCD, LCM,
    REMAIN, INTDIV, PLACES, LT, LE, EQ, NE, GE, GT, AND, OR,
    BLOCK, SUM, PRODUCT, INTEGRAL, DERIVATIVE, SUBSTITUTE, PIECEWISE, WHEN
};
typedef struct { const char *name; enum Op op; } Function;
static const Function functions[] = {
    {"sin", SIN}, {"cos", COS}, {"tan", TAN}, {"asin", ASIN}, {"acos", ACOS},
    {"atan", ATAN}, {"sinh", SINH}, {"cosh", COSH}, {"tanh", TANH},
    {"sec", SEC}, {"csc", CSC}, {"cot", COT}, {"sech", SECH}, {"csch", CSCH}, {"coth", COTH},
    {"asinh", ASINH}, {"acosh", ACOSH}, {"atanh", ATANH},
    {"asec", ASEC}, {"acsc", ACSC}, {"acot", ACOT}, {"asech", ASECH}, {"acsch", ACSCH}, {"acoth", ACOTH},
    {"sqrt", SQRT}, {"cbrt", CBRT}, {"abs", ABS}, {"ln", LN}, {"log", LOG},
    {"exp", EXP}, {"floor", FLOOR}, {"ceil", CEIL}, {"round", ROUND}, {"sign", SIGN},
    {"deg", DEG}, {"rad", RADIAN}, {"log2", LOG2_}, {"int", FLOOR}, {"root", ROOT},
    {"ipart", TRUNC}, {"fpart", FRAC}, {"ceiling", CEIL}, {"remain", REMAIN}, {"intdiv", INTDIV},
    {"min", MIN}, {"max", MAX}, {"hypot", HYPOT}, {"mod", MOD}, {"ncr", NCR},
    {"npr", NPR}, {"atan2", ATAN2_}, {"gcd", GCD}, {"lcm", LCM},
    {"sumseq", SUM}, {"prodseq", PRODUCT}, {"sum", SUM}, {"product", PRODUCT},
    {"nint", INTEGRAL}, {"integral", INTEGRAL}, {"nderivative", DERIVATIVE},
    {"derivative", DERIVATIVE}, {"at", SUBSTITUTE}, {"degree", DEG_INPUT}, {"dms", DMS},
    {"piecewise", PIECEWISE}, {"when", WHEN}, {"not", NOT_}
};
typedef struct { enum Op op; uint16_t end, letter; double value; } Instruction;
static Instruction code[LIMIT];
static char input[LIMIT];
static const char *p;
static unsigned used, depth, bound, conditional_depth, predicate_depth;
static int budget;
static double variables[26], scale;
static enum Error err;

static void fail(enum Error reason) { if (!err) err = reason; }
static int spend(int work) {
    budget -= work;
    if (budget < 0) fail(WORK_LIMIT);
    return !err;
}
static int two_args(enum Op op) {
    return (op >= PLUS && op <= POWER) || (op >= ROOT && op < BLOCK)
        || (op > BLOCK && op != SUBSTITUTE);
}
static int digit(char c) { return c >= '0' && c <= '9'; }
static int alpha(char c) { return c >= 'a' && c <= 'z'; }
static char peek(void) {
    while (*p == ' ' || *p == '\t') ++p;
    return *p;
}
static int eat(char c) {
    if (peek() != c) return 0;
    ++p;
    return 1;
}
static void emit(enum Op op, double value) {
    if (used >= LIMIT) { fail(TOO_LONG); return; }
    code[used++] = (Instruction){.op=op, .value=value};
}
static void expression(int precedence);

static void variable(unsigned letter) {
    if (bound & (1u << letter)) emit(VARIABLE, letter);
    else {
        double value = io->vars[letter];
        if (!isfinite(value) && !conditional_depth) fail(UNDEFINED);
        emit(CONST, value);
    }
}

// Find the index variable before compiling the first argument. Its scope is
// just that argument, including inside nested calls. Compile the limits in
// the outer scope so e.g. sumSeq(sumSeq(j,j,1,i),i,1,3) works as expected.
static void scoped_call(enum Op op) {
    const char *q = p;
    unsigned parens = 0;
    for (; *q; ++q) {
        if (*q == '(') ++parens;
        if (*q == ')') { if (!parens) break; --parens; }
        if (*q == ',' && !parens) break;
    }
    if (*q != ',') { fail(SYNTAX); return; }
    do { ++q; } while (*q == ' ' || *q == '\t');
    if (!alpha(*q) || *q == 'e') { fail(SYNTAX); return; }
    unsigned letter = *q - 'a', mark = used, outer = bound;
    emit(BLOCK, 0);
    bound |= 1u << letter;
    expression(0);
    bound = outer;
    if (err) return;
    code[mark].end = used;
    code[mark].letter = letter;
    if (!eat(',') || !eat(*q)) { fail(SYNTAX); return; }
    if (op == DERIVATIVE) {
        if (eat('=')) expression(0);
        else variable(letter);
        if (eat(',')) expression(0);
        else emit(CONST, 1);
    } else {
        if (!eat(',')) { fail(SYNTAX); return; }
        expression(0);
        if (op != SUBSTITUTE) {
            if (!eat(',')) { fail(SYNTAX); return; }
            expression(0);
        }
    }
    if (!eat(')')) fail(PARENS);
    emit(op, mark);
}

static void number(void) {
    double value = 0;
    int digits = 0, decimals = 0;
    while (digit(*p)) { value = value*10 + (*p++ - '0'); ++digits; }
    if (*p == '.') {
        ++p;
        while (digit(*p)) { value = value*10 + (*p++ - '0'); ++decimals; }
    }
    if (!digits && !decimals) { fail(SYNTAX); return; }
    if (*p == 'e' && (digit(p[1]) || ((p[1] == '-' || p[1] == '+') && digit(p[2])))) {
        ++p;
        int exponent = 0, sign = *p == '-' ? -1 : 1;
        if (*p == '-' || *p == '+') ++p;
        while (digit(*p)) {
            if (exponent < 1000) exponent = exponent*10 + (*p - '0');
            ++p;
        }
        decimals -= sign * exponent;
    }
    if (decimals) {
        // Keep the power of ten normal when the result is subnormal.
        if (decimals > 308) { value *= 1e-308; decimals -= 308; }
        value *= pow(10, -decimals);
    }
    if (!isfinite(value)) fail(RANGE);
    emit(CONST, value);
}

// Each conditional is a header followed by one block per argument. Parse
// every argument once, but execute only the selected value at each point.
// Nested expressions and integration use the same instruction budget.
static int comparison(void) {
    if (eat('<')) {
        if (eat('=')) return LE;
        if (eat('>')) return NE;
        return LT;
    }
    if (eat('>')) return eat('=') ? GE : GT;
    if (eat('=')) { eat('='); return EQ; }
    if (peek() == '!' && p[1] == '=') { p += 2; return NE; }
    return 0;
}
static void condition(void) {
    ++predicate_depth;
    unsigned disjunctions = 0, conjunctions = 0;
    while (!err) {
        expression(0);
        unsigned links = 0;
        int op = comparison();
        while (op && !err) {
            expression(0);
            if (err) break;
            int next = comparison();
            // For a < b <= c, keep b for the second comparison.
            emit((enum Op)op, next ? 1 : 0);
            ++links;
            op = next;
        }
        while (links > 1 && !err) { emit(AND, 0); --links; }
        if (eat('&')) { ++conjunctions; continue; }
        while (conjunctions && !err) { emit(AND, 0); --conjunctions; }
        if (eat('?')) { ++disjunctions; continue; }
        break;
    }
    while (disjunctions && !err) { emit(OR, 0); --disjunctions; }
    --predicate_depth;
}
static void conditional(enum Op op) {
    unsigned mark = used, argc = 0;
    emit(op, 0);
    ++conditional_depth;
    while (!err) {
        if (argc >= (op == WHEN ? 4u : 20u)) { fail(SYNTAX); break; }
        unsigned block = used;
        emit(BLOCK, 0);
        if ((op == WHEN && argc == 0) || (op == PIECEWISE && (argc & 1)))
            condition();
        else expression(0);
        if (err) break;
        code[block].end = used;
        ++argc;
        if (!eat(',')) break;
        // An empty final condition in a template means "otherwise".
        if (op == PIECEWISE && (argc & 1) && peek() == ')') break;
    }
    --conditional_depth;
    if (err) return;
    if (!eat(')')) { fail(PARENS); return; }
    if (op == WHEN && argc < 2) { fail(SYNTAX); return; }
    code[mark].end = used;
    code[mark].letter = argc;
}

static void identifier(void) {
    char name[12] = {0};
    unsigned n = 0;
    while (alpha(*p) && n < sizeof name - 1) name[n++] = *p++;
    if ((!strcmp(name,"log") || !strcmp(name,"atan")) && *p == '2') name[n++] = *p++;
    if (!strcmp(name, "true")) { emit(CONST, 1); return; }
    if (!strcmp(name, "false")) { emit(CONST, 0); return; }
    if (!strcmp(name, "undef")) { emit(CONST, NAN); return; }
    if (!strcmp(name, "pi")) { emit(CONST, PI); return; }
    if (!strcmp(name, "ans")) {
        if (!isfinite(io->ans) && !conditional_depth) fail(UNDEFINED);
        emit(CONST, io->ans);
        return;
    }
    if (n == 1) {
        if (*name == 'e') emit(CONST, 2.71828182845904523536);
        else variable(*name - 'a');
        return;
    }
    for (unsigned i = 0; i < sizeof functions / sizeof *functions; ++i) {
        if (strcmp(name, functions[i].name)) continue;
        enum Op op = functions[i].op;
        if (!eat('(')) { fail(PARENS); return; }
        if (op == PIECEWISE || op == WHEN) { conditional(op); return; }
        if (op > BLOCK) { scoped_call(op); return; }
        if (op == NOT_) condition();
        else expression(0);
        if (op == DMS) {
            if (!eat(',')) { fail(SYNTAX); return; }
            expression(0);
            if (!eat(',')) { fail(SYNTAX); return; }
            expression(0);
        }
        if (peek() == ',') {
            if (op == LOG) op = LOGBASE;
            if (op == ROUND) op = PLACES;
        }
        if (op >= ROOT) {
            if (!eat(',')) { fail(SYNTAX); return; }
            expression(0);
        }
        if (!eat(')')) fail(PARENS);
        emit(op, 0);
        return;
    }
    fail(UNKNOWN);
}

// Right-associative powers bind more tightly than unary minus. A juxtaposed
// variable, function or opening parenthesis is implicit multiplication.
static void expression(int precedence) {
    if (err) return;
    if (++depth > 64) { fail(TOO_LONG); return; }
    if (eat('-')) { expression(3); emit(NEG, 0); }
    else if (eat('+')) expression(3);
    else if (eat('(')) {
        if (predicate_depth) condition();
        else expression(0);
        if (!eat(')')) fail(PARENS);
    }
    else if (digit(peek()) || peek() == '.') number();
    else if (alpha(peek())) identifier();
    else fail(SYNTAX);
    while (!err) {
        if (peek() == '!' && p[1] != '=') { ++p; emit(FACT, 0); continue; }
        if (eat('%')) { emit(PERCENT, 0); continue; }
        char c = peek();
        int implicit = c == '(' || alpha(c);
        int level = c == '+' || c == '-' ? 1 : c == '*' || c == '/' || implicit ? 2 : c == '^' ? 4 : 0;
        if (!level || level < precedence) break;
        if (!implicit) ++p;
        expression(level + (c != '^'));
        emit(c == '+' ? PLUS : c == '-' ? MINUS : c == '/' ? DIVIDE : c == '^' ? POWER : TIMES, 0);
    }
    --depth;
}

static double combinations(double n, double r, int divide) {
    if (r < 0 || r > n || r != trunc(r) || n != trunc(n) || n > 1e7) return NAN;
    if (divide && r > n/2) r = n-r;
    if (r > 1024) return INFINITY;
    if (!spend((int)r*4)) return NAN;
    double result = 1;
    for (int k = 1; k <= (int)r; ++k) result *= (n-k+1) / (divide ? k : 1);
    return round(result);
}
static double gcd(double a, double b) {
    if (a != trunc(a) || b != trunc(b)) return NAN;
    a = fabs(a);
    b = fabs(b);
    for (int i = 0; b && i < 128; ++i) {
        if (!spend(4)) return NAN;
        double r = fmod(a,b); a = b; b = r;
    }
    return a;
}
// round(x) uses twelve significant digits. round(x,k) uses k decimal places.
// Shift very small arguments first to keep the scale factor finite.
static double rounded(double value, int places) {
    if (value == 0) return value;
    if (places < 0) {
        if (fabs(value) < 1e-290) return rounded(value*1e100, -1)*1e-100;
        places = 11 - (int)floor(log10(fabs(value)));
    }
    double factor = pow(10, places);
    return fabs(value) > 1e16/factor ? value : round(value*factor)/factor;
}
// A decimal step and the equivalent arithmetic expression can round to
// adjacent floating-point values. Use one comparison for every ordering so
// a=b, a<b and a>b agree. Never merge distinct integral or opposite signs.
static int compare_values(double a, double b) {
    if (a == b) return 0;
    if ((trunc(a) != a || trunc(b) != b) &&
        fabs(a - b) <= 2 * DBL_EPSILON * fmin(fabs(a), fabs(b))) return 0;
    return a < b ? -1 : 1;
}
static double apply(enum Op op, double a, double b, double scale) {
    switch (op) {
        case NEG: return -a;
        case FACT: return combinations(a, a, 0);
        case PERCENT: return a / 100;
        case PLUS: return a+b;
        case MINUS: return a-b;
        case TIMES: return a*b;
        case DIVIDE: if (!b) { fail(DIV_ZERO); return NAN; } return a/b;
        case POWER: return pow(a,b);
        case SIN: return sin(a*scale);
        case COS: return cos(a*scale);
        case TAN: return fabs(cos(a*scale)) < 1e-14 ? NAN : tan(a*scale);
        case SEC: return fabs(cos(a*scale)) < 1e-14 ? NAN : 1/cos(a*scale);
        case CSC: return fabs(sin(a*scale)) < 1e-14 ? NAN : 1/sin(a*scale);
        case COT: return fabs(sin(a*scale)) < 1e-14 ? NAN : cos(a*scale)/sin(a*scale);
        case ASIN: return asin(a)/scale;
        case ACOS: return acos(a)/scale;
        case ATAN: return atan(a)/scale;
        case ASEC: return acos(1/a)/scale;
        case ACSC: return asin(1/a)/scale;
        case ACOT: return atan2(1,a)/scale;
        case SINH: return sinh(a);
        case COSH: return cosh(a);
        case TANH: return tanh(a);
        case SECH: return 1/cosh(a);
        case CSCH: return a == 0 ? NAN : 1/sinh(a);
        case COTH: return a == 0 ? NAN : 1/tanh(a);
        case ASINH: return asinh(a);
        case ACOSH: return acosh(a);
        case ATANH: return atanh(a);
        case ASECH: return a == 0 ? NAN : acosh(1/a);
        case ACSCH: return a == 0 ? NAN : asinh(1/a);
        case ACOTH: return atanh(1/a);
        case SQRT: return sqrt(a);
        case CBRT: return cbrt(a);
        case ABS: return fabs(a);
        case LN: return a <= 0 ? NAN : log(a);
        case LOG: return a <= 0 ? NAN : log10(a);
        case EXP: return exp(a);
        case FLOOR: return floor(a);
        case CEIL: return ceil(a);
        case ROUND: return rounded(a,-1);
        case PLACES: return b < 0 || b > 12 || b != trunc(b) ? NAN : rounded(a,(int)b);
        case SIGN: return (a > 0) - (a < 0);
        case DEG: return a/RAD;
        case DEG_INPUT: return a*(RAD/scale);
        case NOT_: return !a;
        case LT: return compare_values(a,b) < 0;
        case LE: return compare_values(a,b) <= 0;
        case EQ: return compare_values(a,b) == 0;
        case NE: return compare_values(a,b) != 0;
        case GE: return compare_values(a,b) >= 0;
        case GT: return compare_values(a,b) > 0;
        case AND: return a && b;
        case OR: return a || b;
        case RADIAN: return a*RAD;
        case LOG2_: return a <= 0 ? NAN : log2(a);
        case TRUNC: return trunc(a);
        case FRAC: return a - trunc(a);
        case ROOT: return b == 0 ? NAN : a < 0 && fmod(fabs(b),2) == 1 ? -pow(-a,1/b) : pow(a,1/b);
        case MIN: return fmin(a,b);
        case MAX: return fmax(a,b);
        case HYPOT: return hypot(a,b);
        case MOD: {
            if (!b) return a;
            double r = fmod(a,b);
            return r && (r < 0) != (b < 0) ? r + b : r;
        }
        case REMAIN: return b ? fmod(a,b) : a;
        case INTDIV: if (!b) { fail(DIV_ZERO); return NAN; } return trunc(a/b);
        case NCR: return combinations(a, b, 1);
        case NPR: return combinations(a, b, 0);
        case ATAN2_: return atan2(a,b)/scale;
        case LOGBASE: return a > 0 && b > 0 && b != 1 ? log(a)/log(b) : NAN;
        case GCD: return gcd(a,b);
        case LCM: return a && b ? fabs(a/gcd(a,b)*b) : 0;
        default: return NAN;
    }
}
static double evaluate(unsigned start, unsigned end);
#include "calculus.h"

static double selected_value(unsigned mark) {
    const unsigned count = code[mark].letter;
    unsigned block = mark + 1;
    if (code[mark].op == WHEN) {
        double test = evaluate(block+1, code[block].end);
        unsigned selected = test ? 1 : 2;
        if ((err == UNDEFINED || err == NO_BRANCH) && count == 4) { err = OK; selected = 3; }
        if (err) return NAN;
        if (selected >= count) { fail(NO_BRANCH); return NAN; }
        for (unsigned j = 0; j < selected; ++j) block = code[block].end;
        return evaluate(block+1, code[block].end);
    }
    for (unsigned j = 0; j < count; j += 2) {
        unsigned test = code[block].end;
        double take = j+1 == count ? 1 : evaluate(test+1, code[test].end);
        if (err) return NAN;
        if (take) return evaluate(block+1, code[block].end);
        block = code[test].end;
    }
    fail(NO_BRANCH);
    return NAN;
}

static double evaluate(unsigned start, unsigned end) {
    double stack[LIMIT];
    unsigned top = 0;
    for (unsigned i = start; i < end; ++i) {
        enum Op op = code[i].op;
        if (op == BLOCK) { i = code[i].end-1; continue; }
        if (!spend(op < POWER ? 1 : 8)) return NAN;
        if (op == WHEN || op == PIECEWISE) {
            stack[top++] = selected_value(i);
            if (err) return NAN;
            i = code[i].end-1;
        }
        else if (op == CONST) {
            if (!isfinite(code[i].value)) { fail(UNDEFINED); return NAN; }
            stack[top++] = code[i].value;
        }
        else if (op == VARIABLE) stack[top++] = variables[(int)code[i].value];
        else if (op == DMS) {
            if (top < 3) { fail(SYNTAX); return NAN; }
            double seconds = stack[--top], minutes = stack[--top];
            if (minutes < 0 || seconds < 0) { fail(DOMAIN); return NAN; }
            double d = stack[top-1];
            stack[top-1] = (fabs(d)+minutes/60+seconds/3600)*copysign(RAD/scale,d);
            if (!isfinite(stack[top-1])) { fail(RANGE); return NAN; }
        }
        else {
            int two = two_args(op);
            if (top < (unsigned)(1 + two)) { fail(SYNTAX); return NAN; }
            double b = two ? stack[--top] : 0;
            double result = op > BLOCK ? scoped_value(op, (unsigned)code[i].value, stack[top-1], b)
                                       : apply(op, stack[top-1], b, scale);
            // A rounded underflow must not create a spurious exact root.
            if (io->plot >= 2 && !result && (op == EXP || op == SECH || op == CSCH ||
                (stack[top-1] && (op == POWER || op == DIVIDE || (op == TIMES && b))))) {
                fail(RANGE);
                return NAN;
            }
            if (!isfinite(result)) { fail(isnan(result) ? DOMAIN : RANGE); return NAN; }
            stack[top-1] = result;
            if (op >= LT && op <= GT && code[i].value) stack[top++] = b;
        }
    }
    if (top != 1) { fail(SYNTAX); return NAN; }
    return stack[0];
}
static void calculate(void) {
    unsigned count = io->count;
    if (!count || count > SAMPLES) { io->error = TOO_LONG; return; }
    for (int i = 0; i < LIMIT-1; ++i) input[i] = io->expression[i];
    input[LIMIT-1] = 0;
    used = depth = conditional_depth = predicate_depth = err = 0;
    // Mode 0 is a scalar, 1 retains x for graphs. Values 2..27 bind a
    // chosen letter for nSolve batches. All other letters stay constants.
    unsigned axis = io->plot >= 2 && io->plot <= 27 ? io->plot - 2 : 'x'-'a';
    bound = io->plot ? 1u << axis : 0;
    scale = io->angle_mode == 2 ? PI/200.0 : io->angle_mode == 1 ? RAD : 1;
    budget = 160000;
    p = input;
    condition();
    if (peek()) fail(*p == ')' ? PARENS : SYNTAX);
    if (!err) {
        for (unsigned i = 0; i < count; ++i) {
            variables[axis] = io->start + io->step*i;
            io->results[i] = evaluate(0, used);
            if (err == WORK_LIMIT) break;
            if (io->plot) err = OK; // Singularities produce gaps in the plot.
            else if (err) break;
        }
    }
    io->error = err;
}

void calculator_main(void) {
    io->serial = 0;
    io->magic = MAGIC;
    for (;;) {
        // Idle until the web display has deposited an expression in RAM.
        __asm__ volatile ("mcr p15, 0, %0, c7, c0, 4" :: "r"(0) : "memory");
        // Zero count selects one of two compiled samples. A title and
        // key number are the entire game input. No guest code is loaded.
        if (!io->count && (io->angle_mode == BEAM_GROVE || io->angle_mode == NUMBER_HOP)) {
            io->error = OK;
            io->results[1] = game_step(io->angle_mode, io->plot);
            io->results[0] = (uintptr_t)game_screen - (uintptr_t)io;
        } else calculate();
        io->serial++;
    }
}
