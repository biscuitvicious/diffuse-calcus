#include <cmath>
#include <cstdio>
#include <string>
#include <string_view>

#include "calcus.hpp"
#include "complex_math.hpp"

namespace calcus {
namespace {

void strip_fraction_zeros(std::string& out) {
    if (out.find('.') == std::string::npos) {
        return;
    }
    while (!out.empty() && out.back() == '0') {
        out.pop_back();
    }
    if (!out.empty() && out.back() == '.') {
        out.pop_back();
    }
}

[[nodiscard]] std::string escape_json(std::string_view input) {
    static constexpr char kHex[] = "0123456789abcdef";
    std::string out;
    out.reserve(input.size());
    for (const unsigned char ch : input) {
        switch (ch) {
            case '"':
                out.append("\\\"");
                break;
            case '\\':
                out.append("\\\\");
                break;
            case '\b':
                out.append("\\b");
                break;
            case '\f':
                out.append("\\f");
                break;
            case '\n':
                out.append("\\n");
                break;
            case '\r':
                out.append("\\r");
                break;
            case '\t':
                out.append("\\t");
                break;
            default:
                if (ch < 0x20) {
                    out.append("\\u00");
                    out.push_back(kHex[(ch >> 4) & 0x0f]);
                    out.push_back(kHex[ch & 0x0f]);
                } else {
                    out.push_back(static_cast<char>(ch));
                }
                break;
        }
    }
    return out;
}

}  // namespace

std::string format_diagnostic(const Diagnostic& diag) {
    if (diag.col.has_value()) {
        return "error[col " + std::to_string(*diag.col) + "]: " + diag.message;
    }
    return "error: " + diag.message;
}

Result<std::string> format_real(double value, int precision) {
    if (!std::isfinite(value)) {
        return Result<std::string>::err("non-finite result");
    }
    if (precision < kMinPrecision || precision > kMaxPrecision) {
        return Result<std::string>::err("precision must be between 0 and 15");
    }
    const double snapped = snap_zero(value);
    if (snapped == 0.0) {
        return Result<std::string>::ok("0");
    }

    const double mag = std::fabs(snapped);
    char buf[128];
    if (mag >= kFixedMinAbs && mag < kFixedMaxAbs) {
        std::snprintf(buf, sizeof(buf), "%.*f", precision, snapped);
        std::string out(buf);
        strip_fraction_zeros(out);
        if (out == "-0") {
            return Result<std::string>::ok("0");
        }
        return Result<std::string>::ok(std::move(out));
    }

    std::snprintf(buf, sizeof(buf), "%.*e", precision, snapped);
    const std::string raw(buf);
    const std::size_t exp_pos = raw.find('e');
    std::string mantissa = raw.substr(0, exp_pos);
    strip_fraction_zeros(mantissa);

    std::string_view exp_part = std::string_view(raw).substr(exp_pos + 1);
    bool neg_exp = false;
    if (!exp_part.empty() && exp_part.front() == '-') {
        neg_exp = true;
        exp_part.remove_prefix(1);
    } else if (!exp_part.empty() && exp_part.front() == '+') {
        exp_part.remove_prefix(1);
    }
    while (exp_part.size() > 1 && exp_part.front() == '0') {
        exp_part.remove_prefix(1);
    }

    std::string out = std::move(mantissa);
    out.push_back('e');
    if (neg_exp) {
        out.push_back('-');
    }
    out.append(exp_part);
    return Result<std::string>::ok(std::move(out));
}

Result<std::string> format_complex(Complex value, int precision) {
    if (!is_finite_complex(value)) {
        return Result<std::string>::err("non-finite result");
    }
    const double re = snap_zero(value.real());
    const double im = snap_zero(value.imag());
    if (im == 0.0) {
        return format_real(re, precision);
    }
    if (re == 0.0) {
        if (std::fabs(im - 1.0) < kZeroSnapEps) {
            return Result<std::string>::ok("i");
        }
        if (std::fabs(im + 1.0) < kZeroSnapEps) {
            return Result<std::string>::ok("-i");
        }
        auto im_str = format_real(im, precision);
        if (!im_str.is_ok()) {
            return im_str;
        }
        return Result<std::string>::ok(im_str.value() + "i");
    }

    auto re_str = format_real(re, precision);
    if (!re_str.is_ok()) {
        return re_str;
    }
    const double abs_im = std::fabs(im);
    std::string im_part;
    if (std::fabs(abs_im - 1.0) < kZeroSnapEps) {
        im_part = "i";
    } else {
        auto im_str = format_real(abs_im, precision);
        if (!im_str.is_ok()) {
            return im_str;
        }
        im_part = im_str.value() + "i";
    }
    const char* sign = (im > 0.0) ? " + " : " - ";
    return Result<std::string>::ok(re_str.value() + sign + im_part);
}

Result<std::string> format_json(const EvalOutput& output, int precision) {
    auto real_str = format_real(output.value.real(), precision);
    if (!real_str.is_ok()) {
        return real_str;
    }
    auto imag_str = format_real(output.value.imag(), precision);
    if (!imag_str.is_ok()) {
        return imag_str;
    }
    std::string json;
    json.append("{\"expr\":\"");
    json.append(escape_json(output.expr));
    json.append("\",\"real\":");
    json.append(real_str.value());
    json.append(",\"imag\":");
    json.append(imag_str.value());
    json.append(",\"formatted\":\"");
    json.append(escape_json(output.formatted));
    json.append("\"}");
    return Result<std::string>::ok(std::move(json));
}

}  // namespace calcus
