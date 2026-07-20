#!/usr/bin/env python3
"""Convert a Markdown file to a .docx using only the Python standard library."""

from __future__ import annotations

import argparse
import re
import zipfile
from pathlib import Path
from xml.sax.saxutils import escape


NS_W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
NS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
NS_REL = "http://schemas.openxmlformats.org/package/2006/relationships"
NS_CT = "http://schemas.openxmlformats.org/package/2006/content-types"


def xml_escape(text: str) -> str:
    return escape(text, {"\"": "&quot;", "'": "&apos;"})


def inline_runs(text: str) -> str:
    """Convert simple markdown inline (**bold**, *italic*, `code`) to w:r elements."""
    parts: list[str] = []
    pattern = re.compile(r"(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)")
    pos = 0
    for match in pattern.finditer(text):
        if match.start() > pos:
            parts.append(run_xml(text[pos : match.start()]))
        token = match.group(0)
        if token.startswith("**"):
            parts.append(run_xml(token[2:-2], bold=True))
        elif token.startswith("`"):
            parts.append(run_xml(token[1:-1], code=True))
        else:
            parts.append(run_xml(token[1:-1], italic=True))
        pos = match.end()
    if pos < len(text):
        parts.append(run_xml(text[pos:]))
    if not parts:
        parts.append(run_xml(""))
    return "".join(parts)


def run_xml(text: str, bold: bool = False, italic: bool = False, code: bool = False) -> str:
    rpr = []
    if bold:
        rpr.append("<w:b/>")
    if italic:
        rpr.append("<w:i/>")
    if code:
        rpr.append('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>')
        rpr.append('<w:sz w:val="18"/>')
    rpr_xml = f"<w:rPr>{''.join(rpr)}</w:rPr>" if rpr else ""
    # Preserve spaces Word would otherwise collapse
    t_attrs = ' xml:space="preserve"' if text.startswith(" ") or text.endswith(" ") else ""
    return f"<w:r>{rpr_xml}<w:t{t_attrs}>{xml_escape(text)}</w:t></w:r>"


def paragraph(
    text: str,
    style: str | None = None,
    spacing_after: int = 160,
    bold_all: bool = False,
) -> str:
    ppr = [f'<w:spacing w:after="{spacing_after}"/>']
    if style:
        ppr.insert(0, f'<w:pStyle w:val="{style}"/>')
    ppr_xml = f"<w:pPr>{''.join(ppr)}</w:pPr>"
    if bold_all:
        content = run_xml(text, bold=True)
    else:
        content = inline_runs(text)
    return f"<w:p>{ppr_xml}{content}</w:p>"


def empty_paragraph() -> str:
    return '<w:p><w:pPr><w:spacing w:after="80"/></w:pPr></w:p>'


def table_xml(headers: list[str], rows: list[list[str]]) -> str:
    def cell(text: str, header: bool = False) -> str:
        shading = (
            '<w:tcPr><w:shd w:val="clear" w:fill="1F4E79"/><w:tcW w:w="2400" w:type="dxa"/></w:tcPr>'
            if header
            else '<w:tcPr><w:tcW w:w="2400" w:type="dxa"/></w:tcPr>'
        )
        runs = run_xml(text, bold=True) if header else inline_runs(text)
        # White text for header
        if header:
            runs = run_xml(text, bold=True).replace(
                "<w:rPr><w:b/></w:rPr>",
                '<w:rPr><w:b/><w:color w:val="FFFFFF"/></w:rPr>',
            )
            if "<w:rPr>" not in runs:
                runs = runs.replace(
                    "<w:r>",
                    '<w:r><w:rPr><w:b/><w:color w:val="FFFFFF"/></w:rPr>',
                    1,
                )
        return f"<w:tc>{shading}<w:p>{runs}</w:p></w:tc>"

    body = ["<w:tbl>"]
    body.append(
        "<w:tblPr>"
        '<w:tblW w:w="0" w:type="auto"/>'
        '<w:tblBorders>'
        '<w:top w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>'
        '<w:left w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>'
        '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>'
        '<w:right w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>'
        '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>'
        '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>'
        "</w:tblBorders>"
        "</w:tblPr>"
    )
    body.append("<w:tr>" + "".join(cell(h, header=True) for h in headers) + "</w:tr>")
    for row in rows:
        # Pad short rows
        padded = row + [""] * (len(headers) - len(row))
        body.append("<w:tr>" + "".join(cell(c) for c in padded[: len(headers)]) + "</w:tr>")
    body.append("</w:tbl>")
    body.append(empty_paragraph())
    return "".join(body)


def parse_table_block(lines: list[str], start: int) -> tuple[str, int]:
    rows_raw: list[list[str]] = []
    i = start
    while i < len(lines) and lines[i].strip().startswith("|"):
        cols = [c.strip() for c in lines[i].strip().strip("|").split("|")]
        rows_raw.append(cols)
        i += 1
    if len(rows_raw) < 2:
        return paragraph(lines[start]), start + 1
    headers = rows_raw[0]
    # Skip separator row (|---|---|)
    data_rows = []
    for row in rows_raw[1:]:
        if all(re.fullmatch(r":?-{3,}:?", c.replace(" ", "")) for c in row):
            continue
        data_rows.append(row)
    return table_xml(headers, data_rows), i


def md_to_body(md: str) -> str:
    lines = md.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    out: list[str] = []
    i = 0
    in_code = False
    code_buf: list[str] = []

    while i < len(lines):
        line = lines[i]

        if line.strip().startswith("```"):
            if in_code:
                code_text = "\n".join(code_buf)
                out.append(paragraph(code_text))
                code_buf = []
                in_code = False
            else:
                in_code = True
            i += 1
            continue

        if in_code:
            code_buf.append(line)
            i += 1
            continue

        if not line.strip():
            i += 1
            continue

        if line.strip() == "---":
            out.append(
                '<w:p><w:pPr><w:pBdr>'
                '<w:bottom w:val="single" w:sz="6" w:space="1" w:color="CCCCCC"/>'
                "</w:pBdr></w:pPr></w:p>"
            )
            i += 1
            continue

        if line.startswith("# "):
            out.append(paragraph(line[2:].strip(), style="Heading1", spacing_after=240))
            i += 1
            continue
        if line.startswith("## "):
            out.append(paragraph(line[3:].strip(), style="Heading2", spacing_after=200))
            i += 1
            continue
        if line.startswith("### "):
            out.append(paragraph(line[4:].strip(), style="Heading3", spacing_after=160))
            i += 1
            continue

        if line.strip().startswith("|") and i + 1 < len(lines) and lines[i + 1].strip().startswith("|"):
            block, i = parse_table_block(lines, i)
            out.append(block)
            continue

        if line.lstrip().startswith("> "):
            quote = line.lstrip()[2:].strip()
            out.append(
                "<w:p>"
                "<w:pPr>"
                '<w:ind w:left="360"/>'
                '<w:spacing w:after="160"/>'
                '<w:pBdr><w:left w:val="single" w:sz="12" w:space="8" w:color="1F4E79"/></w:pBdr>'
                "</w:pPr>"
                f"{inline_runs(quote)}"
                "</w:p>"
            )
            i += 1
            continue

        m_check = re.match(r"^- \[[ xX]\] (.+)$", line.strip())
        if m_check:
            out.append(paragraph("☐ " + m_check.group(1)))
            i += 1
            continue

        m_ul = re.match(r"^[-*] (.+)$", line.strip())
        if m_ul:
            out.append(
                "<w:p>"
                '<w:pPr><w:ind w:left="360"/><w:spacing w:after="80"/></w:pPr>'
                f"{run_xml('• ')}{inline_runs(m_ul.group(1))}"
                "</w:p>"
            )
            i += 1
            continue

        m_ol = re.match(r"^(\d+)\. (.+)$", line.strip())
        if m_ol:
            out.append(
                "<w:p>"
                '<w:pPr><w:ind w:left="360"/><w:spacing w:after="80"/></w:pPr>'
                f"{run_xml(m_ol.group(1) + '. ')}{inline_runs(m_ol.group(2))}"
                "</w:p>"
            )
            i += 1
            continue

        # Continuations / plain paragraphs — merge soft-wrapped lines until blank
        para_lines = [line.strip()]
        j = i + 1
        while j < len(lines):
            nxt = lines[j]
            if not nxt.strip():
                break
            if nxt.startswith("#") or nxt.strip().startswith("|") or nxt.strip() == "---":
                break
            if nxt.lstrip().startswith(">") or re.match(r"^[-*] ", nxt.strip()) or re.match(r"^\d+\. ", nxt.strip()):
                break
            if nxt.strip().startswith("```"):
                break
            para_lines.append(nxt.strip())
            j += 1
        out.append(paragraph(" ".join(para_lines)))
        i = j

    return "".join(out)


def document_xml(body: str) -> str:
    return f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="{NS_W}" xmlns:r="{NS_R}">
  <w:body>
    {body}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"
               w:header="720" w:footer="720" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>
'''


def content_types_xml() -> str:
    return f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="{NS_CT}">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml"
    ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml"
    ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>
'''


def rels_xml() -> str:
    return f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="{NS_REL}">
  <Relationship Id="rId1"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"
    Target="word/document.xml"/>
</Relationships>
'''


def doc_rels_xml() -> str:
    return f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="{NS_REL}">
  <Relationship Id="rId1"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles"
    Target="styles.xml"/>
</Relationships>
'''


def styles_xml() -> str:
    return f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="{NS_W}">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
    <w:rPr>
      <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>
      <w:sz w:val="22"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:qFormat/>
    <w:pPr><w:spacing w:before="240" w:after="120"/></w:pPr>
    <w:rPr>
      <w:b/>
      <w:sz w:val="32"/>
      <w:color w:val="1F4E79"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:qFormat/>
    <w:pPr><w:spacing w:before="200" w:after="100"/></w:pPr>
    <w:rPr>
      <w:b/>
      <w:sz w:val="26"/>
      <w:color w:val="2E75B6"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading3">
    <w:name w:val="heading 3"/>
    <w:basedOn w:val="Normal"/>
    <w:qFormat/>
    <w:pPr><w:spacing w:before="160" w:after="80"/></w:pPr>
    <w:rPr>
      <w:b/>
      <w:sz w:val="24"/>
      <w:color w:val="404040"/>
    </w:rPr>
  </w:style>
</w:styles>
'''


def write_docx(md_path: Path, docx_path: Path) -> None:
    md = md_path.read_text(encoding="utf-8")
    body = md_to_body(md)
    docx_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(docx_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", content_types_xml())
        zf.writestr("_rels/.rels", rels_xml())
        zf.writestr("word/document.xml", document_xml(body))
        zf.writestr("word/_rels/document.xml.rels", doc_rels_xml())
        zf.writestr("word/styles.xml", styles_xml())


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    write_docx(args.input, args.output)
    print(f"Wrote {args.output}")


if __name__ == "__main__":
    main()
