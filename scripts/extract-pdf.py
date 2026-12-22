"""Bounded, text-only extraction for the local evidence worker."""
import io
import json
import sys
from pypdf import PdfReader

MAX_BYTES = 10 * 1024 * 1024
MAX_PAGES = 20
MAX_TEXT = 30_000


def extract():
    data = sys.stdin.buffer.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES or not data.startswith(b"%PDF-"):
        return {"error": "Use a PDF no larger than 10 MB."}

    reader = PdfReader(io.BytesIO(data))
    if reader.is_encrypted:
        return {"error": "Use an unlocked PDF."}
    if len(reader.pages) > MAX_PAGES:
        return {"error": "Use a PDF with up to 20 pages."}

    pages = []
    remaining = MAX_TEXT
    truncated = False
    for index, page in enumerate(reader.pages, start=1):
        text = " ".join((page.extract_text() or "").split())
        if not text:
            continue
        if remaining == 0:
            truncated = True
            break
        pages.append({"page": index, "text": text[:remaining]})
        truncated |= len(text) > remaining
        remaining -= min(remaining, len(text))

    if not pages:
        return {"error": "No selectable text found. Scanned PDFs need OCR."}
    return {"pages": pages, "totalPages": len(reader.pages), "truncated": truncated}


if __name__ == "__main__":
    try:
        print(json.dumps(extract()))
    except Exception:
        print(json.dumps({"error": "The PDF could not be read. Try a different export."}))

