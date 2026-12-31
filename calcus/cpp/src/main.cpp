#include <charconv>
#include <iostream>
#include <string>
#include <string_view>

#include "calcus.hpp"

namespace {

bool is_leading_negative_number(std::string_view arg) noexcept {
    if (arg.size() < 2 || arg[0] != '-') {
        return false;
    }
    const char next = arg[1];
    return (next >= '0' && next <= '9') || next == '.';
}

bool parse_precision(std::string_view raw, int& out) noexcept {
    if (raw.empty()) {
        return false;
    }
    int value = 0;
    const auto [ptr, ec] =
        std::from_chars(raw.data(), raw.data() + raw.size(), value);
    if (ec != std::errc{} || ptr != raw.data() + raw.size()) {
        return false;
    }
    if (value < calcus::kMinPrecision || value > calcus::kMaxPrecision) {
        return false;
    }
    out = value;
    return true;
}

void print_usage(std::ostream& out) {
    out << "usage: calcus [OPTIONS] [--] <EXPR>...\n"
        << "\n"
        << "Options:\n"
        << "  --deg             Use degrees for real trig inputs/outputs\n"
        << "  --precision <N>   Decimal precision (0..=15, default 9)\n"
        << "  --json            Emit result as single-line JSON\n"
        << "  -h, --help        Show this help message\n"
        << "  -V, --version     Show version\n";
}

}  // namespace

int main(int argc, char* argv[]) {
    calcus::Options opts;
    std::string expr;
    bool end_of_opts = false;

    for (int i = 1; i < argc; ++i) {
        const std::string_view arg(argv[i]);
        if (!end_of_opts && arg == "--") {
            end_of_opts = true;
            continue;
        }
        if (!end_of_opts && arg.size() > 1 && arg[0] == '-' &&
            !is_leading_negative_number(arg)) {
            if (arg == "-h" || arg == "--help") {
                print_usage(std::cout);
                return 0;
            }
            if (arg == "-V" || arg == "--version") {
                std::cout << "calcus " << calcus::kVersion << '\n';
                return 0;
            }
            if (arg == "--deg") {
                opts.degrees = true;
                continue;
            }
            if (arg == "--json") {
                opts.json = true;
                continue;
            }
            if (arg == "--precision") {
                if (i + 1 >= argc ||
                    !parse_precision(argv[i + 1], opts.precision)) {
                    std::cerr << "error: --precision expects an integer in "
                                 "0..=15\n";
                    return 2;
                }
                ++i;
                continue;
            }
            if (arg.starts_with("--precision=")) {
                const std::string_view val = arg.substr(12);
                if (!parse_precision(val, opts.precision)) {
                    std::cerr << "error: --precision expects an integer in "
                                 "0..=15\n";
                    return 2;
                }
                continue;
            }
            std::cerr << "error: unknown option '" << arg << "'\n";
            return 2;
        }
        if (!expr.empty()) {
            expr.push_back(' ');
        }
        expr.append(arg);
    }

    if (expr.empty()) {
        print_usage(std::cerr);
        return 2;
    }

    const auto eval_res = calcus::evaluate_output(expr, opts);
    if (!eval_res.is_ok()) {
        std::cerr << calcus::format_diagnostic(eval_res.error()) << '\n';
        return 1;
    }

    if (opts.json) {
        const auto json_res =
            calcus::format_json(eval_res.value(), opts.precision);
        if (!json_res.is_ok()) {
            std::cerr << calcus::format_diagnostic(json_res.error()) << '\n';
            return 1;
        }
        std::cout << json_res.value() << '\n';
    } else {
        std::cout << eval_res.value().formatted << '\n';
    }
    return 0;
}
