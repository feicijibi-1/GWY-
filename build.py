#!/usr/bin/env python3
"""Build single self-contained offline HTML file c:\\kaogong\\index.html."""
import os
import re
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))

TEMPLATE_PATH = os.path.join(ROOT, "src", "index.template.html")
CSS_PATH = os.path.join(ROOT, "src", "styles", "main.css")
JS_ORDER = [
    os.path.join(ROOT, "src", "js", "storage.js"),
    os.path.join(ROOT, "src", "data", "builtin-knowledge.js"),
    os.path.join(ROOT, "src", "js", "charts.js"),
    os.path.join(ROOT, "src", "js", "modules", "dashboard.js"),
    os.path.join(ROOT, "src", "js", "modules", "focus.js"),
    os.path.join(ROOT, "src", "js", "modules", "records.js"),
    os.path.join(ROOT, "src", "js", "modules", "plan.js"),
    os.path.join(ROOT, "src", "js", "modules", "xingce.js"),
    os.path.join(ROOT, "src", "js", "modules", "shenlun.js"),
    os.path.join(ROOT, "src", "js", "modules", "accumulate.js"),
    os.path.join(ROOT, "src", "js", "app.js"),
]
OUT_PATH = os.path.join(ROOT, "index.html")


def read_utf8(path: str) -> str:
    with open(path, "r", encoding="utf-8") as f:
        return f.read()


def main() -> int:
    template = read_utf8(TEMPLATE_PATH)
    css = read_utf8(CSS_PATH)

    js_parts = []
    for p in JS_ORDER:
        rel = os.path.relpath(p, ROOT)
        content = read_utf8(p)
        # 安全转义可能提前闭合 inline <script> 的标签序列
        content = re.sub(r"</script", "<\\/script", content, flags=re.IGNORECASE)
        js_parts.append(f"/* ---- {rel} ---- */\n{content}")

    js_bundle = "\n\n".join(js_parts)

    if "/*__CSS__*/" not in template or "/*__JS__*/" not in template:
        print("ERROR: template missing /*__CSS__*/ or /*__JS__*/ placeholders", file=sys.stderr)
        return 1

    out = template.replace("/*__CSS__*/", css).replace("/*__JS__*/", js_bundle)

    # 离线零 CDN 断言（仅允许用户可选填的 placeholder 示例 https://api.openai.com）
    ext_tags = re.findall(r"<(?:script|link|img)[^>]+(?:src|href)\s*=\s*['\"]https?://", out, flags=re.IGNORECASE)
    if ext_tags:
        print(f"ERROR: Found external CDN tags: {ext_tags}", file=sys.stderr)
        return 1

    with open(OUT_PATH, "w", encoding="utf-8") as f:
        f.write(out)

    size_kb = os.path.getsize(OUT_PATH) / 1024
    print(f"Built {OUT_PATH} successfully ({size_kb:.1f} KB, {len(JS_ORDER)} JS modules, 0 external CDN tags).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
