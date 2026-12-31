#include <cmath>
#include <numbers>
#include <unordered_map>
#include <vector>

#include "calcus.hpp"
#include "complex_math.hpp"
#include "parser.hpp"

namespace calcus {
namespace {

using BuiltinFn = Result<Complex> (*)(const std::vector<Complex>&,
                                      const Options&, std::size_t);

struct BuiltinEntry {
    std::size_t arity = 0;
    BuiltinFn fn = nullptr;
};

[[nodiscard]] std::optional<Complex> lookup_constant(std::string_view name) {
    static const std::unordered_map<std::string_view, Complex> kConstants = {
        {"pi", Complex{std::numbers::pi, 0.0}},
        {"e", Complex{std::numbers::e, 0.0}},
        {"tau", Complex{2.0 * std::numbers::pi, 0.0}},
        {"i", Complex{0.0, 1.0}},
    };
    const auto it = kConstants.find(name);
    if (it == kConstants.end()) {
        return std::nullopt;
    }
    return it->second;
}

[[nodiscard]] Result<Complex> fn_real_unary(const std::vector<Complex>& args,
                                            std::string_view name,
                                            double (*real_fn)(double),
                                            std::size_t col) {
    auto real_arg = require_real(args[0], name, col);
    if (!real_arg.is_ok()) {
        return Result<Complex>::err(real_arg.error().message, col);
    }
    return Result<Complex>::ok(Complex{real_fn(real_arg.value()), 0.0});
}

[[nodiscard]] Result<Complex> fn_real_binary(const std::vector<Complex>& args,
                                             std::string_view name,
                                             double (*real_fn)(double, double),
                                             std::size_t col) {
    auto a = require_real(args[0], name, col);
    if (!a.is_ok()) {
        return Result<Complex>::err(a.error().message, col);
    }
    auto b = require_real(args[1], name, col);
    if (!b.is_ok()) {
        return Result<Complex>::err(b.error().message, col);
    }
    return Result<Complex>::ok(Complex{real_fn(a.value(), b.value()), 0.0});
}

[[nodiscard]] const std::unordered_map<std::string_view, BuiltinEntry>&
builtins() {
    static const std::unordered_map<std::string_view, BuiltinEntry> kBuiltins = {
        {"sqrt",
         {1, [](const auto& a, const auto&, std::size_t c) {
              return complex_sqrt(a[0], c);
          }}},
        {"abs",
         {1, [](const auto& a, const auto&, std::size_t) {
              return Result<Complex>::ok(
                  Complex{std::hypot(a[0].real(), a[0].imag()), 0.0});
          }}},
        {"floor",
         {1, [](const auto& a, const auto&, std::size_t c) {
              return fn_real_unary(a, "floor", std::floor, c);
          }}},
        {"ceil",
         {1, [](const auto& a, const auto&, std::size_t c) {
              return fn_real_unary(a, "ceil", std::ceil, c);
          }}},
        {"round",
         {1, [](const auto& a, const auto&, std::size_t c) {
              return fn_real_unary(a, "round", std::round, c);
          }}},
        {"ln",
         {1, [](const auto& a, const auto&, std::size_t c) {
              return complex_ln(a[0], c);
          }}},
        {"log10",
         {1, [](const auto& a, const auto&, std::size_t c) {
              return complex_log10(a[0], c);
          }}},
        {"exp",
         {1, [](const auto& a, const auto&, std::size_t c) {
              return complex_exp(a[0], c);
          }}},
        {"conj",
         {1, [](const auto& a, const auto&, std::size_t) {
              return Result<Complex>::ok(std::conj(a[0]));
          }}},
        {"re",
         {1, [](const auto& a, const auto&, std::size_t) {
              return Result<Complex>::ok(Complex{a[0].real(), 0.0});
          }}},
        {"im",
         {1, [](const auto& a, const auto&, std::size_t) {
              return Result<Complex>::ok(Complex{a[0].imag(), 0.0});
          }}},
        {"arg",
         {1, [](const auto& a, const auto& o, std::size_t c) {
              return complex_arg(a[0], o.degrees, c);
          }}},
        {"sin",
         {1, [](const auto& a, const auto& o, std::size_t c) {
              return complex_sin(a[0], o.degrees, c);
          }}},
        {"cos",
         {1, [](const auto& a, const auto& o, std::size_t c) {
              return complex_cos(a[0], o.degrees, c);
          }}},
        {"tan",
         {1, [](const auto& a, const auto& o, std::size_t c) {
              return complex_tan(a[0], o.degrees, c);
          }}},
        {"asin",
         {1, [](const auto& a, const auto& o, std::size_t c) {
              return complex_asin(a[0], o.degrees, c);
          }}},
        {"acos",
         {1, [](const auto& a, const auto& o, std::size_t c) {
              return complex_acos(a[0], o.degrees, c);
          }}},
        {"atan",
         {1, [](const auto& a, const auto& o, std::size_t c) {
              return complex_atan(a[0], o.degrees, c);
          }}},
        {"sinh",
         {1, [](const auto& a, const auto&, std::size_t c) {
              return complex_sinh(a[0], c);
          }}},
        {"cosh",
         {1, [](const auto& a, const auto&, std::size_t c) {
              return complex_cosh(a[0], c);
          }}},
        {"tanh",
         {1, [](const auto& a, const auto&, std::size_t c) {
              return complex_tanh(a[0], c);
          }}},
        {"min",
         {2, [](const auto& a, const auto&, std::size_t c) {
              return fn_real_binary(a, "min", std::fmin, c);
          }}},
        {"max",
         {2, [](const auto& a, const auto&, std::size_t c) {
              return fn_real_binary(a, "max", std::fmax, c);
          }}},
        {"pow",
         {2, [](const auto& a, const auto&, std::size_t c) {
              return complex_pow(a[0], a[1], c);
          }}},
        {"atan2",
         {2, [](const auto& a, const auto& o, std::size_t c) {
              return complex_atan2(a[0], a[1], o.degrees, c);
          }}},
    };
    return kBuiltins;
}

[[nodiscard]] Result<Complex> eval_call(const CallExpr& call, std::size_t col,
                                        const std::vector<Complex>& args,
                                        const Options& opts) {
    const auto& table = builtins();
    const auto it = table.find(call.callee);
    if (it == table.end()) {
        return Result<Complex>::err("unknown function '" + call.callee + "'",
                                    col);
    }
    const BuiltinEntry& entry = it->second;
    if (args.size() != entry.arity) {
        return Result<Complex>::err(
            "function '" + call.callee + "' expects " +
                std::to_string(entry.arity) + " argument(s), got " +
                std::to_string(args.size()),
            col);
    }
    return entry.fn(args, opts, col);
}

[[nodiscard]] Result<Complex> eval_expr(const Expr& expr, const Options& opts) {
    const std::size_t col = expr.col;
    Result<Complex> result = std::visit(
        [&](const auto& node) -> Result<Complex> {
            using T = std::decay_t<decltype(node)>;
            if constexpr (std::is_same_v<T, ValueExpr>) {
                return Result<Complex>::ok(node.value);
            } else if constexpr (std::is_same_v<T, IdentExpr>) {
                if (auto val = lookup_constant(node.name)) {
                    return Result<Complex>::ok(*val);
                }
                return Result<Complex>::err(
                    "unknown identifier '" + node.name + "'", col);
            } else if constexpr (std::is_same_v<T, UnaryExpr>) {
                auto val = eval_expr(*node.operand, opts);
                if (!val.is_ok()) {
                    return val;
                }
                return Result<Complex>::ok(
                    node.op == TokenKind::Minus ? -val.value() : val.value());
            } else if constexpr (std::is_same_v<T, BinaryExpr>) {
                auto lhs = eval_expr(*node.lhs, opts);
                if (!lhs.is_ok()) {
                    return lhs;
                }
                auto rhs = eval_expr(*node.rhs, opts);
                if (!rhs.is_ok()) {
                    return rhs;
                }
                switch (node.op) {
                    case TokenKind::Plus:
                        return Result<Complex>::ok(lhs.value() + rhs.value());
                    case TokenKind::Minus:
                        return Result<Complex>::ok(lhs.value() - rhs.value());
                    case TokenKind::Star:
                        return Result<Complex>::ok(lhs.value() * rhs.value());
                    case TokenKind::Slash:
                        return complex_div(lhs.value(), rhs.value(), col);
                    case TokenKind::Percent: {
                        auto a = require_real(lhs.value(), "modulo", col);
                        if (!a.is_ok()) {
                            return Result<Complex>::err(a.error().message, col);
                        }
                        auto b = require_real(rhs.value(), "modulo", col);
                        if (!b.is_ok()) {
                            return Result<Complex>::err(b.error().message, col);
                        }
                        if (b.value() == 0.0) {
                            return Result<Complex>::err("modulo by zero", col);
                        }
                        return Result<Complex>::ok(
                            Complex{std::fmod(a.value(), b.value()), 0.0});
                    }
                    case TokenKind::Caret:
                        return complex_pow(lhs.value(), rhs.value(), col);
                    default:
                        return Result<Complex>::err("invalid binary operator",
                                                    col);
                }
            } else {
                std::vector<Complex> vals;
                vals.reserve(node.args.size());
                for (const auto& arg : node.args) {
                    auto evaluated = eval_expr(*arg, opts);
                    if (!evaluated.is_ok()) {
                        return evaluated;
                    }
                    vals.push_back(evaluated.value());
                }
                return eval_call(node, col, vals, opts);
            }
        },
        expr.node);

    if (result.is_ok() && !is_finite_complex(result.value())) {
        return Result<Complex>::err("non-finite result", col);
    }
    return result;
}

}  // namespace

Result<Complex> evaluate(std::string_view expr, const Options& opts) {
    Parser parser(expr);
    auto ast = parser.parse();
    if (!ast.is_ok()) {
        return Result<Complex>::err(ast.error().message, ast.error().col);
    }
    auto val = eval_expr(*ast.value(), opts);
    if (!val.is_ok()) {
        return val;
    }
    return Result<Complex>::ok(snap_complex(val.value()));
}

Result<EvalOutput> evaluate_output(std::string_view expr, const Options& opts) {
    auto val = evaluate(expr, opts);
    if (!val.is_ok()) {
        return Result<EvalOutput>::err(val.error().message, val.error().col);
    }
    auto formatted = format_complex(val.value(), opts.precision);
    if (!formatted.is_ok()) {
        return Result<EvalOutput>::err(formatted.error().message,
                                       formatted.error().col);
    }
    return Result<EvalOutput>::ok(
        EvalOutput{std::string(expr), val.value(), std::move(formatted.value())});
}

}  // namespace calcus
