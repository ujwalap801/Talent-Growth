# Analyze a real PDF with Gemini

The local live workflow extracts text by page, asks Gemini to select supported skills and structure a sourced case study, and opens an editable review. Generated sections are assembled from verified source quotes. Add interpretation and missing details yourself before approving.

## Set up and test

Install the Python parser from the repository root and apply the analysis consent migration.

```powershell
python -m pip install -r scripts/pdf-requirements.txt
npm.cmd run db:generate
npm.cmd run db:migrate
```

If Python uses a virtual environment, set PDF_PYTHON to that environment's Python executable. The selected interpreter must have pypdf installed.

Use AI_DEV_MOCK=false, AI_PROVIDER=gemini, AI_MODEL set to your account's model ID, and the existing AI_API_KEY. Leave AI_BASE_URL blank for Gemini and keep EVIDENCE_DEV_STORAGE=true. Restart the API and check http://localhost:3000/health/ready.

1. Upload a fresh text-based PDF to a draft project. Use a document you are allowed to share with your AI provider.
2. Grant analysis consent, choose Analyze or open review, and confirm sending extracted text to the configured provider. An existing attachment with a saved analysis opens that result, so use a fresh attachment to retest.
3. Compare the suggested skills and case study quotes with their page numbers in your PDF. Add missing context, review each skill, and approve.
4. Preview and publish the case study. Open the public link in a signed-out window and confirm the original file stays private.
5. Repeat with a second text-based PDF about a different project. The evidence excerpts and generated sections should differ.

## Data flow

| Stage | Behavior | Source |
|---|---|---|
| Intake | Keeps PDF bytes private. Requires an owned draft, active evidence consent, and explicit consent for the live document job. | [Analysis worker](../../apps/api/src/analysis.ts) |
| Extract | Runs pypdf in a separate process with a timeout and capped output. Accepts up to 10 MB, up to 20 pages, and up to 30,000 text characters. Encrypted and scanned PDFs are rejected or reported as unreadable. | [PDF parser](../../scripts/extract-pdf.py) |
| Generate | Sends extracted page text over HTTPS. Gemini proposes skills and cited sections. The backend verifies each quote against the corresponding page and drops unsupported items. | [AI adapter](../../apps/api/src/ai-provider.ts) |
| Review | Shows the provider, model, file name, page count, citations, and editable draft. Approval is explicit. | [Review screen](../../apps/web/src/analysis.tsx) |
| Publish | Publishes the approved snapshot. Original file bytes and private review metadata stay private. | [Publication service](../../apps/api/src/portfolio.ts) |

Mock mode still uses the bundled synthetic PDF. OCR, image analysis, production malware scanning, and Cloudinary remain separate release work. If a job fails, check the readiness endpoint, Python setup, model availability, provider quota, and whether the PDF has selectable text.
